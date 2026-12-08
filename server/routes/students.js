import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAdmin } from '../auth.js';
import { wrap, HttpError } from '../http.js';
import { workbookBuffer, readSheet } from '../excel.js';
import { hashPassword, randomPassword, encryptPassword, decryptPassword } from '../password.js';
import { usernameRule, passwordRule, emailRule } from './auth.js';

const r = Router();
r.use(requireAdmin);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const MAX_ROWS = 500;
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const uuid = z.string().uuid();
const COLS = `id, name, username, email, source, created_at AS "createdAt"`;

async function loadStudents() {
  const [students, attempts, totals] = await Promise.all([
    query(`SELECT ${COLS} FROM users WHERE role='student' ORDER BY created_at DESC`),
    query(`SELECT id, user_id AS "studentId", student_name AS "studentName", category, submitted_at AS date,
                  correct, wrong, unanswered, earned, total, percent, passed
             FROM results WHERE status='submitted' ORDER BY submitted_at DESC`),
    query(`SELECT count(*)::int AS exams, COALESCE(round(avg(percent)),0)::int AS avg FROM results WHERE status='submitted'`),
  ]);
  return { students: students.rows, attempts: attempts.rows, totals: totals.rows[0] };
}

r.get('/', wrap(async (_req, res) => res.json(await loadStudents())));

/** Explain which field collided (only used after a failed insert/update). */
async function conflictMessage(username, email, exceptId = null) {
  const { rows } = await query(
    `SELECT username, email FROM users WHERE id IS DISTINCT FROM $3 AND (lower(username) = lower($1) OR (lower(email) = lower($2) AND $2 <> '')) LIMIT 1`,
    [username, email || '', exceptId],
  );
  if (rows[0] && rows[0].username.toLowerCase() === username.toLowerCase()) return 'That username is already taken.';
  return 'An account with that email already exists.';
}

r.post('/', wrap(async (req, res) => {
  const b = z.object({ name: z.string().trim().min(2).max(100), username: usernameRule, email: emailRule, password: passwordRule }).parse(req.body);
  const hash = await hashPassword(b.password);
  const { rows } = await query(
    `INSERT INTO users (role, name, username, email, password_hash, password_enc, source) VALUES ('student',$1,$2,$3,$4,$5,'admin')
     ON CONFLICT DO NOTHING RETURNING ${COLS}`,
    [b.name, b.username, b.email || null, hash, encryptPassword(b.password)],
  );
  if (!rows[0]) throw new HttpError(409, await conflictMessage(b.username, b.email));
  res.status(201).json(rows[0]);
}));

r.patch('/:id', wrap(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const b = z.object({
    name: z.string().trim().min(2).max(100), username: usernameRule, email: emailRule,
    password: z.union([z.literal(''), passwordRule]),
  }).partial().parse(req.body);
  const cur = (await query(`SELECT * FROM users WHERE id = $1 AND role = 'student'`, [id])).rows[0];
  if (!cur) throw new HttpError(404, 'Student not found.');

  const next = {
    name: b.name ?? cur.name, username: b.username ?? cur.username,
    email: b.email === undefined ? cur.email : (b.email || null),
    hash: b.password ? await hashPassword(b.password) : cur.password_hash,
    enc: b.password ? encryptPassword(b.password) : cur.password_enc,
  };
  let row;
  try {
    row = (await query(
      `UPDATE users SET name=$2, username=$3, email=$4, password_hash=$5, password_enc=$6 WHERE id=$1 RETURNING ${COLS}`,
      [id, next.name, next.username, next.email, next.hash, next.enc],
    )).rows[0];
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, await conflictMessage(next.username, next.email, id));
    throw e;
  }
  if (next.name !== cur.name) await query('UPDATE results SET student_name = $2 WHERE user_id = $1', [id, next.name]);
  res.json(row);
}));

/** Admin-only: the student's current password (null for accounts created before this feature). */
r.get('/:id/password', wrap(async (req, res) => {
  const row = (await query(`SELECT password_enc FROM users WHERE id = $1 AND role = 'student'`, [uuid.parse(req.params.id)])).rows[0];
  if (!row) throw new HttpError(404, 'Student not found.');
  res.set('Cache-Control', 'no-store');
  res.json({ password: decryptPassword(row.password_enc) });
}));

r.delete('/:id', wrap(async (req, res) => {
  const { rowCount } = await query(`DELETE FROM users WHERE id = $1 AND role = 'student'`, [uuid.parse(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Student not found.');
  res.json({ ok: true });
}));

/* ---------- Excel template / import / export ---------- */
r.get('/template', wrap(async (_req, res) => {
  const buf = await workbookBuffer([{
    name: 'Students', columns: ['name', 'username', 'email', 'password'],
    rows: [{ name: 'Priya Raman', username: 'priya', email: 'priya@example.com', password: '' }],
  }]);
  res.set({ 'Content-Type': XLSX_TYPE, 'Content-Disposition': 'attachment; filename="ASIF-students-template.xlsx"' });
  res.send(buf);
}));

const pick = (x, ...keys) => { for (const k of keys) if (x[k]) return x[k]; return ''; };
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._-]+/g, '');

r.post('/import', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose an .xlsx file to upload.');
  let rows;
  try { rows = await readSheet(req.file.buffer); } catch (e) { throw new HttpError(400, e.message); }
  if (!rows.length) throw new HttpError(400, 'The sheet has no data rows. Row 1 must contain headers such as name, username, email, password.');
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Too many rows (${rows.length}). Upload at most ${MAX_ROWS} students at a time.`);

  const skipped = []; const valid = []; const seenU = new Set(); const seenE = new Set();
  const nameRule = z.string().min(2).max(100);
  for (const x of rows) {
    const name = pick(x, 'name', 'full_name', 'student_name', 'student', 'nom').trim();
    const email = pick(x, 'email', 'e_mail', 'mail', 'email_address').trim().toLowerCase();
    let username = pick(x, 'username', 'user_name', 'user', 'login').trim();
    if (!username && email) username = slug(email.split('@')[0]);
    const password = pick(x, 'password', 'pass', 'pwd');
    const fail = (reason) => skipped.push({ row: x.__row, name: name || username || '', reason });

    if (!nameRule.safeParse(name).success) { fail('Missing or invalid name.'); continue; }
    if (!usernameRule.safeParse(username).success) { fail('Missing or invalid username (3-40 letters, numbers, . _ -).'); continue; }
    if (email && !z.string().email().safeParse(email).success) { fail('Invalid email address.'); continue; }
    if (password && password.length < 8) { fail('Password must be at least 8 characters.'); continue; }
    if (seenU.has(username.toLowerCase()) || (email && seenE.has(email))) { fail('Duplicate of an earlier row in this file.'); continue; }
    seenU.add(username.toLowerCase()); if (email) seenE.add(email);
    valid.push({ row: x.__row, name, username, email, password });
  }

  // Hash in parallel on the thread pool; students without a password get a generated one.
  const prepared = await Promise.all(valid.map(async (v) => {
    const generated = !v.password;
    const plain = v.password || randomPassword();
    return { ...v, plain, generated, hash: await hashPassword(plain, { random: generated }), enc: encryptPassword(plain) };
  }));

  // One round trip for every row; existing usernames/emails are skipped by ON CONFLICT.
  let inserted = [];
  if (prepared.length) {
    const { rows: ins } = await query(
      `INSERT INTO users (role, name, username, email, password_hash, password_enc, source)
       SELECT 'student', n, u, NULLIF(e, ''), h, pe, 'admin' FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[]) AS t(n, u, e, h, pe)
       ON CONFLICT DO NOTHING RETURNING lower(username) AS u`,
      [prepared.map((p) => p.name), prepared.map((p) => p.username), prepared.map((p) => p.email), prepared.map((p) => p.hash), prepared.map((p) => p.enc)],
    );
    inserted = ins.map((i) => i.u);
  }
  const done = new Set(inserted);
  const added = prepared.filter((p) => done.has(p.username.toLowerCase()));
  prepared.filter((p) => !done.has(p.username.toLowerCase())).forEach((p) =>
    skipped.push({ row: p.row, name: p.name, reason: 'Username or email already exists.' }));

  res.status(201).json({
    added: added.length,
    skipped: skipped.sort((a, b) => a.row - b.row).slice(0, 50), skipped_count: skipped.length,
    credentials: added.filter((p) => p.generated).map((p) => ({ name: p.name, username: p.username, email: p.email, password: p.plain })),
  });
}));

r.get('/export', wrap(async (_req, res) => {
  const { students, attempts } = await loadStudents();
  const d = (iso) => (iso ? new Date(iso).toISOString().slice(0, 16).replace('T', ' ') : '');
  const summary = students.map((s) => {
    const a = attempts.filter((x) => x.studentId === s.id);
    const best = {};
    a.forEach((x) => { best[x.category] = Math.max(best[x.category] ?? 0, x.percent); });
    return {
      Name: s.name, Username: s.username, Email: s.email || '', Registered: d(s.createdAt).slice(0, 10),
      'Exams completed': a.length, 'Exams passed': a.filter((x) => x.passed).length,
      'Average score %': a.length ? Math.round(a.reduce((n, x) => n + x.percent, 0) / a.length) : '',
      'Categories attempted': Object.entries(best).map(([c, p]) => `${c} (${p}%)`).join('; '), 'Last exam': d(a[0]?.date),
    };
  });
  const rowsOut = attempts.map((x) => ({
    Student: x.studentName, Category: x.category, Date: d(x.date), Correct: x.correct, Incorrect: x.wrong, Unanswered: x.unanswered,
    'Marks earned': x.earned, 'Marks total': x.total, 'Score %': x.percent, Result: x.passed ? 'Passed' : 'Needs practice',
  }));
  const buf = await workbookBuffer([
    { name: 'Students', columns: ['Name', 'Username', 'Email', 'Registered', 'Exams completed', 'Exams passed', 'Average score %', 'Categories attempted', 'Last exam'], rows: summary },
    { name: 'Exam attempts', columns: ['Student', 'Category', 'Date', 'Correct', 'Incorrect', 'Unanswered', 'Marks earned', 'Marks total', 'Score %', 'Result'], rows: rowsOut },
  ]);
  res.set({ 'Content-Type': XLSX_TYPE, 'Content-Disposition': 'attachment; filename="ASIF-student-progress.xlsx"' });
  res.send(buf);
}));

export default r;
