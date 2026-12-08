import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Flame, Target, Trophy } from 'lucide-react';
import { AnimatedProgressBar, SectionHeader, Skeleton, stagger, useCountUp } from './ui.jsx';

/** Daily goal: questions answered today. Change this one number to retune the goal. */
export const DAILY_GOAL_QUESTIONS = 10;

/* ---------- pure calculations (real data only: GET /api/exams/mine) ---------- */

// Days are compared in the student's local time zone. dayNum is DST-safe.
export const dayNum = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
const WEEKDAY = (d) => d.toLocaleDateString(undefined, { weekday: 'long' });

/**
 * results: submitted exams ({ date, correct, wrong }) — the same list the dashboard already loads.
 * A "learning day" is any local calendar day with at least one submitted exam.
 */
export function computeStreak(results = [], now = new Date()) {
  const perDay = new Map(); // dayNum -> { exams, questions }
  for (const r of results) {
    const d = new Date(r.date);
    if (Number.isNaN(d.getTime())) continue;
    const k = dayNum(d);
    const cur = perDay.get(k) || { exams: 0, questions: 0 };
    cur.exams += 1;
    cur.questions += (Number(r.correct) || 0) + (Number(r.wrong) || 0); // answered questions
    perDay.set(k, cur);
  }

  const today = dayNum(now);
  const doneToday = perDay.has(today);

  // Current streak: consecutive learning days ending today — or yesterday, so it stays
  // alive until the day is over.
  let cursor = doneToday ? today : today - 1;
  let current = 0;
  while (perDay.has(cursor)) { current++; cursor--; }

  // Longest streak ever.
  const days = [...perDay.keys()].sort((a, b) => a - b);
  let longest = 0; let run = 0;
  days.forEach((k, i) => { run = i && k === days[i - 1] + 1 ? run + 1 : 1; longest = Math.max(longest, run); });

  // This week, Monday → Sunday.
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const k = dayNum(date);
    const info = perDay.get(k);
    return { date, short: date.toLocaleDateString(undefined, { weekday: 'short' }), exams: info?.exams || 0, done: !!info, isToday: k === today, isFuture: k > today };
  });

  return {
    current, longest, doneToday,
    atRisk: current > 0 && !doneToday,
    questionsToday: perDay.get(today)?.questions || 0,
    examsToday: perDay.get(today)?.exams || 0,
    week,
    weekDone: week.filter((d) => d.done).length,
  };
}

/**
 * Daily learning streak: current streak, animated flame, weekly calendar and daily goal.
 *
 *   <LearningStreak results={myResults} loading={!resultsReady} failed={!resultsOk} />
 */
export default function LearningStreak({ results = [], loading = false, failed = false }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60 * 1000); return () => clearInterval(t); }, []); // roll over at midnight

  const s = useMemo(() => computeStreak(results, now), [results, now]);
  const shown = Math.round(useCountUp(s.current, { enabled: !loading && !failed }));
  const goalPct = Math.min(100, Math.round((s.questionsToday / DAILY_GOAL_QUESTIONS) * 100));
  const goalMet = s.questionsToday >= DAILY_GOAL_QUESTIONS;
  const lit = s.current > 0;

  const message = failed ? 'We could not load your activity right now.'
    : !lit ? 'Complete an exam today to start your streak.'
      : s.atRisk ? 'Practise today to keep your streak alive!'
        : "You're on a roll! Come back tomorrow to keep it going.";

  return (
    <section aria-label="Daily learning streak">
      <SectionHeader icon={Flame} title="Daily learning streak" description="Learn a little every day and watch your streak grow." />
      {loading ? (
        <div className="card streak-card" role="status" aria-label="Loading your streak">
          <Skeleton height={110} className="skeleton--md" style={{ width: '100%' }} />
        </div>
      ) : (
        <div className="card streak-card anim-fade-up">
          {/* 1 · current streak + animated flame */}
          <div className="streak-hero">
            <div className={`streak-flame ${lit ? 'is-lit' : ''} ${s.atRisk ? 'is-risk' : ''}`} aria-hidden="true">
              <span className="streak-glow" />
              <Flame size={40} />
            </div>
            <div>
              <span className="streak-label">Current streak</span>
              <b className="streak-count">
                <span aria-hidden="true">{failed ? '—' : shown}</span>
                <span className="sr-only">{failed ? 'unavailable' : s.current}</span>
                {!failed && <small>{s.current === 1 ? 'day' : 'days'}</small>}
              </b>
              <p className="streak-message">{message}</p>
              {!failed && s.longest > 0 && <span className="streak-best"><Trophy size={13} aria-hidden="true" /> Longest streak: {s.longest} {s.longest === 1 ? 'day' : 'days'}</span>}
            </div>
          </div>

          {/* 2 · weekly calendar */}
          <div className="streak-week">
            <div className="streak-block-head"><b>This week</b>{!failed && <span>{s.weekDone} of 7 days</span>}</div>
            <ol className="week-days">
              {s.week.map((d, i) => {
                const label = `${WEEKDAY(d.date)} ${d.date.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}: ${d.done ? `${d.exams} ${d.exams === 1 ? 'exam' : 'exams'} completed` : d.isFuture ? 'upcoming' : d.isToday ? 'no exam yet' : 'no exam'}`;
                return (
                  <li key={i} className={`week-day anim-pop ${d.done ? 'is-done' : ''} ${d.isToday ? 'is-today' : ''} ${d.isFuture ? 'is-future' : ''}`} style={stagger(i, 50)} aria-label={label} aria-current={d.isToday ? 'date' : undefined} title={label}>
                    <span className="week-name">{d.short}</span>
                    <span className="week-dot" aria-hidden="true">{d.done ? <Check size={16} strokeWidth={3} /> : d.date.getDate()}</span>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* 3 · daily goal */}
          <div className="streak-goal">
            <div className="streak-block-head"><b><Target size={15} aria-hidden="true" /> Daily goal</b>{goalMet && !failed && <span className="goal-met"><CheckCircle2 size={14} aria-hidden="true" /> Goal reached</span>}</div>
            {failed ? <p className="streak-message">Progress unavailable.</p> : (
              <>
                <AnimatedProgressBar
                  size="lg" value={goalPct} tone={goalMet ? 'success' : 'brand'}
                  aria-label="Daily learning goal"
                  valueText={`${s.questionsToday} of ${DAILY_GOAL_QUESTIONS} questions today`}
                />
                <p className="streak-message"><b>{Math.min(s.questionsToday, DAILY_GOAL_QUESTIONS)}</b> / {DAILY_GOAL_QUESTIONS} questions answered today{goalMet && s.questionsToday > DAILY_GOAL_QUESTIONS ? ` (+${s.questionsToday - DAILY_GOAL_QUESTIONS} extra)` : ''}</p>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
