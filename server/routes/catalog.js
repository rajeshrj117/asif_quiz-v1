import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth, requireAdmin } from '../auth.js';
import { wrap, HttpError } from '../http.js';

const r = Router();

/* ---------- categories ---------- */
r.get('/categories', requireAuth, wrap(async (req, res) => {
  const admin = req.user.role === 'admin';
  const { rows } = await query(
    `SELECT c.id, c.name, c.description, c.enabled,
            count(q.id) FILTER (WHERE q.status = 'published')::int AS published,
            count(q.id)::int AS total,
            count(q.id) FILTER (WHERE q.status = 'draft')::int AS drafts,
            count(q.id) FILTER (WHERE q.status IN ('pending_ai','failed'))::int AS pending
       FROM categories c LEFT JOIN questions q ON q.category_id = c.id
      ${admin ? '' : 'WHERE c.enabled'}
      GROUP BY c.id ORDER BY c.created_at, c.name`,
  );
  res.json(rows.map((c) => ({ ...c, questions: admin ? c.total : c.published })));
}));

const catBody = z.object({ name: z.string().trim().min(2).max(80), description: z.string().trim().max(300).default('') });

r.post('/categories', requireAdmin, wrap(async (req, res) => {
  const b = catBody.parse(req.body);
  const { rows } = await query('INSERT INTO categories (name, description) VALUES ($1,$2) RETURNING *', [b.name, b.description]);
  res.status(201).json(rows[0]);
}));

r.patch('/categories/:id', requireAdmin, wrap(async (req, res) => {
  const b = catBody.partial().extend({ enabled: z.boolean().optional() }).parse(req.body);
  const { rows } = await query(
    `UPDATE categories SET name = COALESCE($2, name), description = COALESCE($3, description), enabled = COALESCE($4, enabled)
      WHERE id = $1 RETURNING *`,
    [req.params.id, b.name ?? null, b.description ?? null, b.enabled ?? null],
  );
  if (!rows[0]) throw new HttpError(404, 'Category not found.');
  res.json(rows[0]);
}));

r.delete('/categories/:id', requireAdmin, wrap(async (req, res) => {
  const { rowCount } = await query('DELETE FROM categories WHERE id = $1', [req.params.id]);
  if (!rowCount) throw new HttpError(404, 'Category not found.');
  res.json({ ok: true });
}));

/* ---------- settings ---------- */
const mapSettings = (s) => ({
  examMinutes: s.exam_minutes, defaultQuestionSeconds: s.default_question_seconds, passMark: s.pass_mark, autoAdvance: s.auto_advance,
});
export const loadSettings = async () => mapSettings((await query('SELECT * FROM settings WHERE id = 1')).rows[0]);

r.get('/settings', requireAuth, wrap(async (_req, res) => res.json(await loadSettings())));

r.put('/settings', requireAdmin, wrap(async (req, res) => {
  const b = z.object({
    examMinutes: z.number().int().min(1).max(600),
    defaultQuestionSeconds: z.number().int().min(5).max(3600),
    passMark: z.number().int().min(1).max(100),
    autoAdvance: z.boolean(),
  }).parse(req.body);
  await query(
    `UPDATE settings SET exam_minutes=$1, default_question_seconds=$2, pass_mark=$3, auto_advance=$4 WHERE id = 1`,
    [b.examMinutes, b.defaultQuestionSeconds, b.passMark, b.autoAdvance],
  );
  res.json(await loadSettings());
}));

/* ---------- admin dashboard ---------- */
r.get('/stats', requireAdmin, wrap(async (_req, res) => {
  const [s, recent] = await Promise.all([
    query(`SELECT
        (SELECT count(*)::int FROM users WHERE role='student') AS students,
        (SELECT count(*)::int FROM questions WHERE status='published') AS questions,
        (SELECT count(*)::int FROM questions WHERE status IN ('draft','pending_ai','failed')) AS to_review,
        (SELECT count(*)::int FROM categories) AS categories,
        (SELECT count(*)::int FROM results WHERE status='submitted') AS exams,
        (SELECT COALESCE(round(avg(percent)),0)::int FROM results WHERE status='submitted') AS avg`),
    query(`SELECT id, student_name AS "studentName", category, submitted_at AS date, percent FROM results
            WHERE status='submitted' ORDER BY submitted_at DESC LIMIT 5`),
  ]);
  res.json({ ...s.rows[0], recent: recent.rows });
}));

export default r;
