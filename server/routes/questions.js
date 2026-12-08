import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { requireAdmin } from '../auth.js';
import { wrap, HttpError } from '../http.js';
import { readSheet, workbookBuffer } from '../excel.js';
import { aiEnabled, generateQuestionDetails } from '../groq.js';
import { loadSettings } from './catalog.js';

const r = Router();
r.use(requireAdmin);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const MAX_ROWS = 1000;
const LETTERS = ['a', 'b', 'c', 'd'];
const uuid = z.string().uuid();

/* ---------- helpers ---------- */
const pick = (x, ...keys) => { for (const k of keys) if (x[k]) return x[k]; return ''; };
// Empty cells must fall back to the default (Number('') is 0, which would clamp to the minimum).
const clamp = (raw, lo, hi, dflt) => {
  const n = String(raw ?? '').trim() === '' ? NaN : Number(raw);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt;
};

function parseAnswer(raw, options) {
  const a = String(raw ?? '').trim();
  if (!a) return null;
  if (/^[A-Da-d]$/.test(a)) return 'abcd'.indexOf(a.toLowerCase());
  if (/^[1-4]$/.test(a)) return Number(a) - 1;
  const i = options.findIndex((o) => o && o.toLowerCase() === a.toLowerCase());
  return i >= 0 ? i : null;
}

const nonEmpty = (arr) => (arr || []).filter((o) => String(o ?? '').trim()).length;

/** A question can be published only if it is complete and consistent. */
function publishProblem(q) {
  if (!String(q.question_fr || '').trim()) return 'The French question text is empty.';
  if (nonEmpty(q.options_fr) < 2) return 'At least two answer options are required.';
  if (q.answer == null || !String(q.options_fr[q.answer] ?? '').trim()) return 'Choose which option is the correct answer.';
  return null;
}

const SELECT_Q = `SELECT q.*, c.name AS category FROM questions q JOIN categories c ON c.id = q.category_id`;

/* ---------- list ---------- */
r.get('/', wrap(async (req, res) => {
  const f = z.object({
    category_id: uuid.optional(),
    status: z.enum(['pending_ai', 'draft', 'published', 'failed']).optional(),
    q: z.string().max(200).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }).parse(req.query);

  const where = []; const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replaceAll('?', `$${params.length}`)); };
  if (f.category_id) add('q.category_id = ?', f.category_id);
  const base = where.slice(); const baseParams = params.slice();
  if (f.status) add('q.status = ?', f.status);
  if (f.q) add('(q.question_fr ILIKE ? OR q.question_en ILIKE ?)', `%${f.q.replace(/[\\%_]/g, '\\$&')}%`);

  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [items, total, counts] = await Promise.all([
    query(`${SELECT_Q} ${clause} ORDER BY q.created_at DESC, q.source_id NULLS LAST, q.id LIMIT ${f.limit} OFFSET ${(f.page - 1) * f.limit}`, params),
    query(`SELECT count(*)::int AS n FROM questions q ${clause}`, params),
    query(`SELECT status, count(*)::int AS n FROM questions q ${base.length ? 'WHERE ' + base.join(' AND ') : ''} GROUP BY status`, baseParams),
  ]);
  res.json({
    items: items.rows, total: total.rows[0].n, page: f.page, limit: f.limit,
    counts: Object.fromEntries(counts.rows.map((c) => [c.status, c.n])),
  });
}));

/* ---------- edit / delete ---------- */
const editBody = z.object({
  question_fr: z.string().trim().min(1).max(1000),
  question_en: z.string().trim().max(1000),
  options_fr: z.array(z.string().trim().max(400)).length(4),
  options_en: z.array(z.string().trim().max(400)).length(4),
  answer: z.number().int().min(0).max(3).nullable(),
  explanation_fr: z.string().trim().max(1500),
  explanation_en: z.string().trim().max(1500),
  audio_url: z.union([z.literal(''), z.string().trim().url().max(500).refine((u) => /^https?:/i.test(u), 'Audio URL must be http(s).')]),
  difficulty: z.string().trim().min(1).max(40),
  time_seconds: z.number().int().min(5).max(3600),
  marks: z.number().int().min(1).max(100),
  status: z.enum(['draft', 'published']),
  category_id: uuid,
}).partial();

r.patch('/:id', wrap(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const b = editBody.parse(req.body);
  const cur = (await query('SELECT * FROM questions WHERE id = $1', [id])).rows[0];
  if (!cur) throw new HttpError(404, 'Question not found.');

  const next = { ...cur, ...b };
  if (b.options_fr && !b.options_en) next.options_en = cur.options_en;
  // Manual edits of AI placeholders turn them into normal drafts.
  if (!b.status && ['pending_ai', 'failed'].includes(cur.status)) next.status = 'draft';
  if (next.status === 'published') {
    const problem = publishProblem(next);
    if (problem) throw new HttpError(422, problem);
  }
  const { rows } = await query(
    `UPDATE questions SET category_id=$2, question_fr=$3, question_en=$4, options_fr=$5, options_en=$6, answer=$7,
            explanation_fr=$8, explanation_en=$9, audio_url=$10, difficulty=$11, time_seconds=$12, marks=$13,
            status=$14, ai_error=NULL, updated_at=now()
      WHERE id=$1 RETURNING id`,
    [id, next.category_id, next.question_fr, next.question_en, JSON.stringify(next.options_fr), JSON.stringify(next.options_en),
      next.answer, next.explanation_fr, next.explanation_en, next.audio_url, next.difficulty, next.time_seconds, next.marks, next.status],
  );
  res.json((await query(`${SELECT_Q} WHERE q.id = $1`, [rows[0].id])).rows[0]);
}));

r.delete('/:id', wrap(async (req, res) => {
  const { rowCount } = await query('DELETE FROM questions WHERE id = $1', [uuid.parse(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Question not found.');
  res.json({ ok: true });
}));

/* ---------- bulk delete (selected ids, or everything matching a filter) ---------- */
r.post('/bulk-delete', wrap(async (req, res) => {
  const b = z.object({
    ids: z.array(uuid).min(1).max(5000).optional(),
    all: z.boolean().optional(),
    category_id: uuid.optional(),
    status: z.enum(['pending_ai', 'draft', 'published', 'failed']).optional(),
    q: z.string().max(200).optional(),
  }).refine((x) => x.ids || x.all, 'Select at least one question.').parse(req.body);

  if (b.ids) {
    const { rowCount } = await query('DELETE FROM questions WHERE id = ANY($1)', [b.ids]);
    return res.json({ deleted: rowCount });
  }
  const where = []; const params = [];
  if (b.category_id) { params.push(b.category_id); where.push(`category_id = $${params.length}`); }
  if (b.status) { params.push(b.status); where.push(`status = $${params.length}`); }
  if (b.q) { params.push(`%${b.q.replace(/[\\%_]/g, '\\$&')}%`); where.push(`(question_fr ILIKE $${params.length} OR question_en ILIKE $${params.length})`); }
  const { rowCount } = await query(`DELETE FROM questions ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`, params);
  res.json({ deleted: rowCount });
}));

/* ---------- bulk publish drafts ---------- */
r.post('/publish', wrap(async (req, res) => {
  const b = z.object({ ids: z.array(uuid).max(1000).optional(), category_id: uuid.optional() }).parse(req.body);
  const scope = []; const params = [];
  if (b.ids?.length) { params.push(b.ids); scope.push(`id = ANY($${params.length})`); }
  if (b.category_id) { params.push(b.category_id); scope.push(`category_id = $${params.length}`); }
  const where = `status = 'draft'${scope.length ? ' AND ' + scope.join(' AND ') : ''}`;
  const ok = `answer IS NOT NULL
      AND (SELECT count(*) FROM jsonb_array_elements_text(options_fr) o WHERE btrim(o) <> '') >= 2
      AND btrim(COALESCE(options_fr ->> answer::int, '')) <> ''`;
  const pub = await query(`UPDATE questions SET status='published', updated_at=now() WHERE ${where} AND ${ok}`, params);
  const left = await query(`SELECT count(*)::int AS n FROM questions WHERE ${where}`, params);
  res.json({ published: pub.rowCount, incomplete: left.rows[0].n });
}));

/* ---------- Excel template ---------- */
r.get('/template', wrap(async (_req, res) => {
  const columns = ['question_id', 'question_french', 'question_english', 'option_a_french', 'option_b_french', 'option_c_french', 'option_d_french',
    'option_a_english', 'option_b_english', 'option_c_english', 'option_d_english', 'correct_answer', 'explanation_french', 'explanation_english',
    'audio_url', 'difficulty', 'time', 'marks'];
  const buf = await workbookBuffer([{ name: 'Questions', columns, rows: [{
    question_id: 'Q001', question_french: 'Comment allez-vous ?', question_english: 'How are you?',
    option_a_french: 'Très bien', option_b_french: 'Au revoir', option_c_french: 'Merci', option_d_french: 'Pardon',
    correct_answer: 'A', explanation_french: 'Très bien signifie very well.', explanation_english: 'Très bien means very well.',
    difficulty: 'Beginner', time: 30, marks: 1,
  }] }]);
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="ASIF-question-template.xlsx"' });
  res.send(buf);
}));

/* ---------- Excel import ---------- */
r.post('/import', upload.single('file'), wrap(async (req, res) => {
  const categoryId = uuid.parse(req.body.category_id);
  if (!req.file) throw new HttpError(400, 'Choose an .xlsx file to upload.');
  const cat = (await query('SELECT id, name FROM categories WHERE id = $1', [categoryId])).rows[0];
  if (!cat) throw new HttpError(404, 'Category not found.');

  let rows;
  try { rows = await readSheet(req.file.buffer); } catch (e) { throw new HttpError(400, e.message || 'Could not read this Excel file.'); }
  if (!rows.length) throw new HttpError(400, 'The sheet has no data rows. Check that row 1 contains headers such as question_french.');
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Too many rows (${rows.length}). Upload at most ${MAX_ROWS} questions at a time.`);

  const settings = await loadSettings();
  const existing = (await query('SELECT source_id, lower(question_fr) AS t FROM questions WHERE category_id = $1', [categoryId])).rows;
  const seenIds = new Set(existing.map((e) => e.source_id).filter(Boolean));
  const seenText = new Set(existing.map((e) => e.t));

  const todo = []; const skipped = []; let duplicates = 0;
  for (const x of rows) {
    const question_fr = pick(x, 'question_french', 'question_fr', 'question_francais', 'question');
    if (!question_fr) { skipped.push({ row: x.__row, reason: 'No question text (column question_french).' }); continue; }
    const sid = pick(x, 'question_id', 'id', 'source_id') || null;
    if ((sid && seenIds.has(sid)) || seenText.has(question_fr.toLowerCase())) { duplicates++; continue; }
    if (sid) seenIds.add(sid); seenText.add(question_fr.toLowerCase());

    const options_fr = LETTERS.map((l) => pick(x, `option_${l}_french`, `option_${l}_fr`, `option_${l}_francais`, `option_${l}`, l));
    const options_en = LETTERS.map((l, i) => pick(x, `option_${l}_english`, `option_${l}_en`, `option_${l}_anglais`) || options_fr[i]);
    const answer = parseAnswer(pick(x, 'correct_answer', 'answer', 'correct', 'bonne_reponse', 'reponse'), options_fr);
    const complete = nonEmpty(options_fr) >= 2 && answer != null && options_fr[answer];
    const hasOptions = nonEmpty(options_fr) >= 2;

    todo.push({
      sid, question_fr, options_fr, options_en, answer,
      question_en: pick(x, 'question_english', 'question_en') || question_fr,
      explanation_fr: pick(x, 'explanation_french', 'explanation_fr', 'explication'),
      explanation_en: pick(x, 'explanation_english', 'explanation_en'),
      audio_url: /^https?:\/\//i.test(pick(x, 'audio_url')) ? pick(x, 'audio_url') : '',
      difficulty: pick(x, 'difficulty', 'niveau').slice(0, 40) || 'Beginner',
      time: clamp(pick(x, 'time', 'time_seconds'), 5, 3600, settings.defaultQuestionSeconds),
      marks: clamp(pick(x, 'marks'), 1, 100, 1),
      // complete rows go live; rows with options but no answer need a human; rows with no options go to the AI queue.
      status: complete ? 'published' : hasOptions ? 'draft' : aiEnabled() ? 'pending_ai' : 'draft',
    });
  }

  await tx(async (c) => {
    for (const t of todo) {
      await c.query(
        `INSERT INTO questions (category_id, source_id, question_fr, question_en, options_fr, options_en, answer, explanation_fr, explanation_en,
                                audio_url, difficulty, time_seconds, marks, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [categoryId, t.sid, t.question_fr, t.question_en, JSON.stringify(t.options_fr), JSON.stringify(t.options_en), t.answer,
          t.explanation_fr, t.explanation_en, t.audio_url, t.difficulty, t.time, t.marks, t.status],
      );
    }
  });

  const count = (s) => todo.filter((t) => t.status === s).length;
  const noOptionsNoAi = !aiEnabled() ? todo.filter((t) => nonEmpty(t.options_fr) < 2).length : 0;
  res.status(201).json({
    category: cat.name, imported: todo.length, published: count('published'), pending_ai: count('pending_ai'),
    drafts: count('draft'), duplicates, skipped: skipped.slice(0, 20), skipped_count: skipped.length,
    needs_manual_options: noOptionsNoAi, ai_available: aiEnabled(),
  });
}));

/* ---------- AI enrichment ----------
   The client runs a few of these calls in parallel, each claiming its own batch (FOR UPDATE SKIP LOCKED),
   until a call returns processed = 0. */
r.post('/enrich', wrap(async (req, res) => {
  if (!aiEnabled()) throw new HttpError(503, 'AI is not configured. Set GROQ_API_KEY on the server, or add the options and answers in the Excel sheet.');
  const b = z.object({
    category_id: uuid.optional(), retry_failed: z.boolean().optional(), limit: z.number().int().min(1).max(10).default(5),
  }).parse(req.body ?? {});
  const cat = b.category_id ? 'AND category_id = $1' : '';
  const p = b.category_id ? [b.category_id] : [];

  if (b.retry_failed) await query(`UPDATE questions SET status='pending_ai', ai_attempts=0, ai_claimed_at=NULL WHERE status='failed' ${cat}`, p);

  const { rows } = await query(
    `UPDATE questions SET ai_claimed_at = now() WHERE id IN (
       SELECT id FROM questions
        WHERE status='pending_ai' AND ai_attempts < 3 AND (ai_claimed_at IS NULL OR ai_claimed_at < now() - interval '90 seconds') ${cat}
        ORDER BY created_at, source_id NULLS LAST, id LIMIT ${b.limit} FOR UPDATE SKIP LOCKED)
     RETURNING id, question_fr`, p,
  );

  let succeeded = 0; let failed = 0; let gaveUp = 0;
  if (rows.length) {
    const map = await generateQuestionDetails(rows.map((q) => ({ id: q.id, question_fr: q.question_fr })));
    for (const [id, d] of map) {
      if (d instanceof Error) {
        failed++;
        const u = await query(
          `UPDATE questions SET ai_attempts = ai_attempts + 1, ai_error = $2, ai_claimed_at = NULL,
                  status = CASE WHEN ai_attempts + 1 >= 3 THEN 'failed' ELSE status END, updated_at = now()
            WHERE id = $1 RETURNING status`,
          [id, d.message.slice(0, 300)],
        );
        if (u.rows[0]?.status === 'failed') gaveUp++;
      } else {
        succeeded++;
        await query(
          `UPDATE questions SET options_fr=$2, options_en=$3, answer=$4, question_en=$5, explanation_fr=$6, explanation_en=$7,
                  status='draft', ai_generated=true, ai_error=NULL, ai_claimed_at=NULL, updated_at=now() WHERE id=$1`,
          [id, JSON.stringify(d.options_fr), JSON.stringify(d.options_en), d.answer, d.question_en.trim(), d.explanation_fr.trim(), d.explanation_en.trim()],
        );
      }
    }
  }
  const rem = await query(`SELECT count(*)::int AS n FROM questions WHERE status='pending_ai' AND ai_attempts < 3 ${cat}`, p);
  const fail = await query(`SELECT count(*)::int AS n FROM questions WHERE status='failed' ${cat}`, p);
  res.json({ processed: rows.length, succeeded, failed, gave_up: gaveUp, remaining: rem.rows[0].n, failed_total: fail.rows[0].n });
}));

export default r;
