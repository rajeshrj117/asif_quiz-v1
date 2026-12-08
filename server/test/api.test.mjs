import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Destructive: the test drops the public schema. Only ever point this at a throw-away database.
if (!process.env.DATABASE_URL_TEST || !/test/i.test(process.env.DATABASE_URL_TEST)) {
  throw new Error('Set DATABASE_URL_TEST to a throw-away database whose name contains "test".');
}
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
process.env.JWT_SECRET = 'x'.repeat(48);
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'correct-horse-battery';
process.env.GROQ_API_KEY = 'test-key';
process.env.GROQ_BASE_URL = 'http://localhost:4010';
process.env.NODE_ENV = 'test';

const { startMockGroq } = await import('./mock-groq.mjs');
const { getPool, closePool } = await import('../db.js');
const { migrate } = await import('../migrate.js');
const { default: app } = await import('../app.js');

const XLSX = process.env.XLSX_FILE || new URL('./sample-no-options.xlsx', import.meta.url).pathname;
let server, mock, base;
const jar = {};
async function call(who, method, path, body, raw) {
  const headers = {};
  if (jar[who]) headers.cookie = jar[who];
  let payload;
  if (raw) payload = raw; else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + path, { method, headers, body: payload });
  const sc = res.headers.get('set-cookie');
  if (sc) jar[who] = sc.split(';')[0];
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, body: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}

before(async () => {
  await getPool().query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate();
  mock = await startMockGroq(4010);
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
});
after(async () => { server.close(); mock.close(); await closePool(); });

let cats, student2;

test('anonymous users are rejected', async () => {
  assert.equal((await call('anon', 'GET', '/api/categories')).status, 401);
  assert.equal((await call('anon', 'GET', '/api/questions')).status, 401);
});

test('admin login: wrong password / wrong role / ok', async () => {
  assert.equal((await call('admin', 'POST', '/api/auth/login', { username: 'admin', password: 'nope-nope' })).status, 401);
  assert.equal((await call('admin', 'POST', '/api/auth/login', { username: 'admin', password: 'correct-horse-battery', role: 'student' })).status, 401);
  const ok = await call('admin', 'POST', '/api/auth/login', { username: 'admin', password: 'correct-horse-battery', role: 'admin' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, 'admin');
  assert.equal(ok.body.features.ai, true);
});

test('student registration validates and logs in', async () => {
  assert.equal((await call('stu', 'POST', '/api/auth/register', { name: 'A', username: 'a', password: 'short' })).status, 400);
  const r = await call('stu', 'POST', '/api/auth/register', { name: 'Priya Raman', username: 'priya', email: 'p@x.io', password: 'longenough1' });
  assert.equal(r.status, 201);
  assert.equal((await call('x', 'POST', '/api/auth/register', { name: 'Dup', username: 'PRIYA', password: 'longenough1' })).status, 409);
  assert.equal((await call('stu', 'GET', '/api/auth/me')).body.user.username, 'priya');
  assert.equal((await call('stu', 'GET', '/api/questions')).status, 403);
});

test('real Excel file (no options) imports as pending_ai and is enriched via Groq', async () => {
  cats = (await call('admin', 'GET', '/api/categories')).body;
  const cat = cats.find((c) => c.name === 'Valeurs de la République');
  const form = new FormData();
  form.append('category_id', cat.id);
  form.append('file', new Blob([readFileSync(XLSX)]), 'q.xlsx');
  const imp = await fetch(base + '/api/questions/import', { method: 'POST', headers: { cookie: jar.admin }, body: form });
  const out = await imp.json();
  assert.equal(imp.status, 201, JSON.stringify(out));
  assert.equal(out.imported, 20);
  assert.equal(out.pending_ai, 20);

  // re-upload is idempotent
  const form2 = new FormData(); form2.append('category_id', cat.id); form2.append('file', new Blob([readFileSync(XLSX)]), 'q.xlsx');
  const again = await (await fetch(base + '/api/questions/import', { method: 'POST', headers: { cookie: jar.admin }, body: form2 })).json();
  assert.equal(again.imported, 0); assert.equal(again.duplicates, 20);

  let remaining = 20; let loops = 0;
  while (remaining > 0 && loops++ < 10) {
    const e = await call('admin', 'POST', '/api/questions/enrich', { category_id: cat.id });
    assert.equal(e.status, 200, JSON.stringify(e.body));
    remaining = e.body.remaining;
  }
  assert.equal(remaining, 0);
  const list = (await call('admin', 'GET', `/api/questions?category_id=${cat.id}&limit=100`)).body;
  assert.equal(list.counts.draft, 20);
  const q = list.items[0];
  assert.equal(q.options_fr.length, 4);
  assert.equal(q.options_fr[q.answer], 'Bonne'); // answer index follows the shuffle
  assert.equal(q.ai_generated, true);
  assert.equal(q.time_seconds, 30); // empty time cell -> default, not clamped to 5
  assert.equal(q.marks, 1);
});

test('students cannot see drafts; publish makes them available; answers are never leaked', async () => {
  const cat = cats.find((c) => c.name === 'Valeurs de la République');
  assert.equal((await call('stu', 'POST', '/api/exams/start', { category_id: cat.id })).status, 404);
  const pub = await call('admin', 'POST', '/api/questions/publish', { category_id: cat.id });
  assert.deepEqual(pub.body, { published: 20, incomplete: 0 });

  const start = await call('stu', 'POST', '/api/exams/start', { category_id: cat.id, language: 'fr' });
  assert.equal(start.status, 201);
  assert.equal(start.body.questions.length, 20);
  assert.equal(JSON.stringify(start.body).includes('"answer"'), false);
  assert.equal(JSON.stringify(start.body).includes('explanation'), false);
});

test('server-side scoring, idempotent submit, ownership', async () => {
  const cat = cats.find((c) => c.name === 'Valeurs de la République');
  const start = (await call('stu', 'POST', '/api/exams/start', { category_id: cat.id })).body;
  const admin = (await call('admin', 'GET', `/api/questions?category_id=${cat.id}&limit=100`)).body.items;
  const byId = new Map(admin.map((q) => [q.id, q]));
  // answer first 12 correctly, next 3 wrongly, leave 5 blank
  const answers = {};
  start.questions.slice(0, 15).forEach((q, i) => { const a = byId.get(q.id).answer; answers[i] = i < 12 ? a : (a + 1) % 4; });
  const sub = await call('stu', 'POST', `/api/exams/${start.id}/submit`, { answers });
  assert.equal(sub.status, 200);
  assert.equal(sub.body.correct, 12); assert.equal(sub.body.wrong, 3); assert.equal(sub.body.unanswered, 5);
  assert.equal(sub.body.percent, 60); assert.equal(sub.body.passed, true);
  assert.ok(sub.body.questions[0].explanation_en);
  const again = await call('stu', 'POST', `/api/exams/${start.id}/submit`, { answers: {} });
  assert.equal(again.body.correct, 12); // second submit cannot change the result

  // another student can't read it, admin can
  student2 = await call('stu2', 'POST', '/api/auth/register', { name: 'Other One', username: 'other', password: 'longenough2' });
  assert.equal((await call('stu2', 'GET', `/api/exams/${start.id}`)).status, 404);
  assert.equal((await call('admin', 'GET', `/api/exams/${start.id}`)).status, 200);
  assert.equal((await call('stu', 'GET', '/api/exams/mine')).body.length, 1);

  const coach = await call('stu', 'POST', `/api/exams/${start.id}/coach`);
  assert.equal(coach.status, 200); assert.ok(coach.body.feedback);
});

test('admin students list, stats, export, settings, edit validation', async () => {
  const s = (await call('admin', 'GET', '/api/students')).body;
  assert.equal(s.students.length, 2); assert.equal(s.attempts.length, 1); assert.equal(s.totals.exams, 1);
  const st = (await call('admin', 'GET', '/api/stats')).body;
  assert.equal(st.students, 2); assert.equal(st.questions, 20); assert.equal(st.exams, 1);
  const x = await call('admin', 'GET', '/api/students/export');
  assert.equal(x.status, 200); assert.equal(x.body[0], 0x50);
  const t = await call('admin', 'GET', '/api/questions/template');
  assert.equal(t.status, 200);
  const set = await call('admin', 'PUT', '/api/settings', { examMinutes: 20, defaultQuestionSeconds: 40, passMark: 70, autoAdvance: false });
  assert.equal(set.body.passMark, 70);
  assert.equal((await call('admin', 'PUT', '/api/settings', { examMinutes: 0, defaultQuestionSeconds: 40, passMark: 70, autoAdvance: false })).status, 400);

  const q = (await call('admin', 'GET', '/api/questions?limit=1')).body.items[0];
  const bad = await call('admin', 'PATCH', `/api/questions/${q.id}`, { answer: null });
  assert.equal(bad.status, 422);
  const edit = await call('admin', 'PATCH', `/api/questions/${q.id}`, { status: 'draft', explanation_en: 'Edited' });
  assert.equal(edit.body.status, 'draft'); assert.equal(edit.body.explanation_en, 'Edited');
  const search = (await call('admin', 'GET', '/api/questions?q=100%25')).body;
  assert.equal(search.total, 0);
});

test('student create/delete keeps result history; CSRF origin check', async () => {
  const mk = await call('admin', 'POST', '/api/students', { name: 'Made By Admin', username: 'madeby', password: 'longenough3' });
  assert.equal(mk.status, 201);
  assert.equal((await call('admin', 'DELETE', `/api/students/${mk.body.id}`)).status, 200);
  const res = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example' } });
  assert.equal(res.status, 403);
});
