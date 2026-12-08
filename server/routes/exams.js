import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { requireAuth, requireStudent } from '../auth.js';
import { wrap, HttpError } from '../http.js';
import { loadSettings } from './catalog.js';
import { aiEnabled, coachFeedback } from '../groq.js';

const r = Router();
r.use(requireAuth);

const GRACE_SECONDS = 60;
const uuid = z.string().uuid();

/** Question as the student sees it during the exam: never includes the answer or explanation. */
const examQuestion = (q, category) => ({
  id: q.id, category, question_fr: q.question_fr, question_en: q.question_en || q.question_fr,
  options_fr: q.options_fr, options_en: q.options_en, time: q.time_seconds, marks: q.marks, audio_url: q.audio_url,
});

const formatResult = (row, { full = true } = {}) => ({
  id: row.id, studentId: row.user_id, studentName: row.student_name, category: row.category, date: row.submitted_at || row.started_at,
  correct: row.correct, wrong: row.wrong, unanswered: row.unanswered, total: row.total, earned: row.earned, percent: row.percent,
  passed: row.passed, language: row.language, aiFeedback: row.ai_feedback || null,
  // Additive: seconds between starting and submitting (null while in progress).
  timeTaken: row.submitted_at && row.started_at ? Math.max(0, Math.round((new Date(row.submitted_at) - new Date(row.started_at)) / 1000)) : null,
  ...(full ? { questions: row.questions, answers: row.answers } : {}),
});

r.post('/start', requireStudent, wrap(async (req, res) => {
  const b = z.object({ category_id: uuid, language: z.enum(['en', 'fr']).default('en') }).parse(req.body);
  const cat = (await query('SELECT id, name FROM categories WHERE id = $1 AND enabled', [b.category_id])).rows[0];
  if (!cat) throw new HttpError(404, 'This category is not available.');
  const { rows } = await query(`SELECT * FROM questions WHERE category_id = $1 AND status = 'published' ORDER BY random()`, [cat.id]);
  if (!rows.length) throw new HttpError(404, 'No questions are available in this category yet.');

  const s = await loadSettings();
  const deadline = new Date(Date.now() + s.examMinutes * 60_000 + GRACE_SECONDS * 1000);
  const ins = await query(
    `INSERT INTO results (user_id, student_name, category_id, category, language, question_ids, deadline)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [req.user.id, req.user.name, cat.id, cat.name, b.language, JSON.stringify(rows.map((q) => q.id)), deadline],
  );
  res.status(201).json({
    id: ins.rows[0].id, language: b.language, category: cat.name,
    examSeconds: s.examMinutes * 60, defaultQuestionSeconds: s.defaultQuestionSeconds, autoAdvance: s.autoAdvance,
    questions: rows.map((q) => examQuestion(q, cat.name)),
  });
}));

r.post('/:id/submit', requireStudent, wrap(async (req, res) => {
  const id = uuid.parse(req.params.id);
  const b = z.object({ answers: z.record(z.string().regex(/^\d+$/), z.number().int().min(0).max(3)) }).parse(req.body);

  const out = await tx(async (c) => {
    const row = (await c.query('SELECT * FROM results WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, req.user.id])).rows[0];
    if (!row) throw new HttpError(404, 'Exam not found.');
    if (row.status === 'submitted') return row; // idempotent

    const ids = row.question_ids;
    const qs = (await c.query('SELECT * FROM questions WHERE id = ANY($1)', [ids])).rows;
    const byId = new Map(qs.map((q) => [q.id, q]));
    const ordered = ids.map((qid) => byId.get(qid)).filter(Boolean);
    const late = Date.now() > new Date(row.deadline).getTime() + GRACE_SECONDS * 1000;
    const answers = {};
    if (!late) ordered.forEach((_q, i) => { if (b.answers[i] !== undefined) answers[i] = b.answers[i]; });

    const s = await loadSettings();
    let correct = 0; let wrong = 0; let earned = 0; let total = 0;
    ordered.forEach((q, i) => {
      total += q.marks;
      if (answers[i] === undefined) return;
      if (answers[i] === q.answer) { correct++; earned += q.marks; } else wrong++;
    });
    const percent = total ? Math.round((earned / total) * 100) : 0;
    const snapshot = ordered.map((q) => ({
      id: q.id, question_fr: q.question_fr, question_en: q.question_en || q.question_fr, options_fr: q.options_fr, options_en: q.options_en,
      answer: q.answer, explanation_fr: q.explanation_fr, explanation_en: q.explanation_en, marks: q.marks,
    }));
    return (await c.query(
      `UPDATE results SET status='submitted', submitted_at=now(), correct=$2, wrong=$3, unanswered=$4, total=$5, earned=$6, percent=$7,
              passed=$8, pass_mark=$9, questions=$10, answers=$11 WHERE id=$1 RETURNING *`,
      [id, correct, wrong, ordered.length - correct - wrong, total, earned, percent, percent >= s.passMark, s.passMark,
        JSON.stringify(snapshot), JSON.stringify(answers)],
    )).rows[0];
  });
  res.json(formatResult(out));
}));

r.get('/mine', requireStudent, wrap(async (req, res) => {
  const { rows } = await query(`SELECT * FROM results WHERE user_id = $1 AND status = 'submitted' ORDER BY submitted_at DESC`, [req.user.id]);
  res.json(rows.map((x) => formatResult(x, { full: false })));
}));

async function loadAllowed(req) {
  const row = (await query(`SELECT * FROM results WHERE id = $1 AND status = 'submitted'`, [uuid.parse(req.params.id)])).rows[0];
  if (!row || (req.user.role !== 'admin' && row.user_id !== req.user.id)) throw new HttpError(404, 'Result not found.');
  return row;
}

r.get('/:id', wrap(async (req, res) => res.json(formatResult(await loadAllowed(req)))));

r.post('/:id/coach', requireStudent, wrap(async (req, res) => {
  const row = await loadAllowed(req);
  if (row.ai_feedback) return res.json({ feedback: row.ai_feedback });
  if (!aiEnabled()) throw new HttpError(503, 'AI coaching is not configured on this server.');
  const wrong = row.questions
    .map((q, i) => ({ q, i }))
    .filter(({ q, i }) => row.answers[i] !== q.answer)
    .slice(0, 15)
    .map(({ q }) => (row.language === 'fr' ? q.question_fr : q.question_en));
  let feedback;
  try {
    feedback = await coachFeedback({ category: row.category, percent: row.percent, language: row.language, wrong });
  } catch {
    throw new HttpError(502, 'The AI coach is unavailable right now. Please try again in a moment.');
  }
  await query('UPDATE results SET ai_feedback = $2 WHERE id = $1', [row.id, feedback]);
  res.json({ feedback });
}));

export default r;
