import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Award, CheckCircle2, PartyPopper, Clock3, HelpCircle, Percent, RotateCw, Sparkles, Target, TrendingUp, Trophy as TrophyIcon, XCircle } from 'lucide-react';
import { AchievementBadge, AchievementGrid, AnimatedButton, AnimatedNumber, BadgeUnlock, Confetti, Mascot, PageTitle, Trophy, fmtDate, stagger, useCountUp, useInView } from './ui.jsx';
import { achievementsForResult } from './resultAchievements.js';
import { api } from './api.js';
import { badgeMessage, getEncouragement } from './encouragement.js';
import { markCelebrated, wasCelebrated } from './celebrate.js';
import { sound } from './sound.js';

/** 275 s → "4m 35s", 3725 s → "1h 02m 05s". null (unknown) → "—". */
export function formatDuration(sec) {
  if (sec == null || Number.isNaN(Number(sec))) return '—';
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m ${String(r).padStart(2, '0')}s`;
  if (m) return `${m}m ${String(r).padStart(2, '0')}s`;
  return `${r}s`;
}

const tierOf = (p) => (p >= 80 ? 'great' : p >= 50 ? 'good' : 'low');

function ScoreRing({ percent }) {
  const R = 54; const C = 2 * Math.PI * R;
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  // The number counts up in step with the ring's 1.1 s draw animation (see results.css).
  const shown = Math.round(useCountUp(pct, { duration: 1100 }));
  return (
    <div className={`rs-ring rs-${tierOf(pct)}`} role="img" aria-label={`Score ${pct} percent`}>
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <circle className="rs-ring-track" cx="64" cy="64" r={R} />
        <circle className="rs-ring-bar" cx="64" cy="64" r={R} strokeDasharray={C} style={{ '--c': C, '--off': C * (1 - pct / 100) }} />
      </svg>
      <div className="rs-ring-label" aria-hidden="true"><b>{shown}<i>%</i></b><small>SCORE</small></div>
    </div>
  );
}

function Metric({ icon: Icon, label, value, hint, tone, size = 'sm', index = 0, count = true }) {
  return (
    <div className={`rs-metric rs-metric--${size} tone-${tone} anim-fade-up`} style={stagger(index)}>
      <span className="rs-metric-icon" aria-hidden="true"><Icon size={size === 'lg' ? 22 : 19} /></span>
      <div>
        <span className="rs-metric-label">{label}</span>
        <b className="rs-metric-value"><AnimatedNumber value={value} animate={count} delay={250 + index * 80} /></b>
        {hint && <small className="rs-metric-hint">{hint}</small>}
      </div>
    </div>
  );
}

/** The five result-page achievements, with a celebration for any this exam just unlocked. */
function ResultAchievements({ list, celebrate }) {
  const earned = list.filter((a) => a.unlocked).length;
  const fresh = list.filter((a) => a.isNew);
  const metaFor = (a) => {
    if (a.unlocked) return a.isNew ? (celebrate ? 'Unlocked just now' : 'Unlocked in this exam') : (a.unlockedAt ? `Earned ${fmtDate(a.unlockedAt)}` : 'Earned');
    const prog = a.unit === '%' ? `Best score: ${a.value}% of ${a.goal}%` : `${a.value} of ${a.goal} ${a.unit}`;
    return a.progress >= 60 ? `Almost there! ${prog}` : prog;
  };
  return (
    <section className="rs-ach" aria-labelledby="rs-ach-h">
      <div className="rs-ach-head">
        <h3 id="rs-ach-h" className="rs-h"><Award size={20} aria-hidden="true" /> Your achievements</h3>
        <span className="rs-ach-count">{earned} of {list.length} earned</span>
      </div>
      {fresh.length > 0 && celebrate && (
        <div className="ach-banner anim-pop" role="status">
          <span className="ach-banner-icon" aria-hidden="true"><PartyPopper size={26} /></span>
          <div className="grow">
            <b>{fresh.length === 1 ? 'New achievement unlocked!' : `${fresh.length} new achievements unlocked!`}</b>
            <span>{fresh.map((a) => a.title).join(' · ')}</span>
          </div>
        </div>
      )}
      <AchievementGrid>
        {list.map((a, i) => (
          <AchievementBadge key={a.id} role="listitem" index={i} icon={a.icon} tier={a.tier} title={a.title} description={a.description}
            unlocked={a.unlocked} progress={a.progress} isNew={a.isNew && celebrate} meta={metaFor(a)} />
        ))}
      </AchievementGrid>
    </section>
  );
}

/**
 * One card in the answer review. The correct answer is only known here, AFTER the exam is
 * submitted and confirmed, so this is where the optional correct / incorrect sounds live
 * (during the exam the answer is never sent to the browser). Plays once, when the card first
 * scrolls into view; never in the admin view.
 */
function ReviewQuestion({ q, i, selected, fr, isAdmin }) {
  const correct = selected === q.answer;
  const [ref, seen] = useInView({ threshold: 0.6 });
  useEffect(() => {
    if (seen && !isAdmin && selected !== undefined) sound.play(correct ? 'correct' : 'incorrect');
  }, [seen]); // eslint-disable-line react-hooks/exhaustive-deps
  const opts = fr ? q.options_fr : q.options_en;
  return (
    <div className="review-question" ref={ref}>
      <div className="review-q-head"><b>Question {i + 1}</b><span className={correct ? 'correct-label' : 'wrong-label'}>{correct ? 'Correct' : selected === undefined ? 'Not answered yet' : 'Let’s learn this one'}</span></div>
      <p>{fr ? q.question_fr : q.question_en}</p>
      <div className="review-answer"><span>{isAdmin ? 'Student answer: ' : 'Your answer: '}</span>{selected === undefined ? 'Not answered' : opts[selected]}</div>
      <div className="review-answer correct-answer"><span>Correct answer: </span>{opts[q.answer]}</div>
      {(fr ? q.explanation_fr : q.explanation_en) && <div className="explanation"><Sparkles size={15} />{fr ? q.explanation_fr : q.explanation_en}</div>}
    </div>
  );
}

export default function Result({ result: r, history = null, features, isAdmin, justSubmitted = false, userId = 'me', onBack, backLabel, setNotice }) {
  const [showAll, setShowAll] = useState(false);
  const [coach, setCoach] = useState(r.aiFeedback || '');
  const [loading, setLoading] = useState(false);
  const fr = r.language === 'fr';

  // Existing copy — unchanged.
  const advice = r.percent >= 80
    ? 'Excellent work! You have a strong understanding of this topic. Keep practising to maintain your progress.'
    : r.percent >= 50
      ? 'Good effort. Review the questions you missed and practise the weaker areas again.'
      : 'Keep going! Focus on the explanations below, revise the key concepts and try another practice test.';

  async function getCoach() {
    setLoading(true);
    try { setCoach((await api.post(`/exams/${r.id}/coach`)).feedback); } catch (e) { setNotice.error(e.message); } finally { setLoading(false); }
  }

  const answered = r.correct + r.wrong;
  const count = r.correct + r.wrong + r.unanswered;
  const seg = (n) => (count ? (n / count) * 100 : 0);
  const when = new Date(r.date);
  const tier = tierOf(r.percent);

  // Compare with the student's most recent earlier attempt in this category (history is null when unknown, e.g. admin view).
  const earlier = (history || []).filter((h) => h.id !== r.id && new Date(h.date) < when);
  const previous = earlier.filter((h) => h.category === r.category).sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const cheer = getEncouragement({
    percent: r.percent, unanswered: r.unanswered, count,
    previous: previous ? previous.percent : null,
    isFirst: history != null && earlier.length === 0,
    seed: r.id,
  });

  // ---------- Celebrations (confetti, trophy, badge-unlock popup) ----------
  // A celebration plays only when ALL of these hold:
  //   · the result is confirmed: it came back from the server with an id, a numeric score and a pass/fail verdict
  //   · the exam was handed in just now (`justSubmitted`), not re-opened from history or viewed by an admin
  //   · it has not been celebrated before (guards against a remount)
  // Confetti + the trophy cheer additionally need a PASS. Badges unlock only for achievements that
  // achievementsForResult() proves were earned by this very exam, from the student's confirmed history.
  const confirmed = r != null && r.id != null && Number.isFinite(Number(r.percent)) && typeof r.passed === 'boolean' && Array.isArray(r.questions);
  const [first] = useState(() => !isAdmin && confirmed && !!justSubmitted && !wasCelebrated(userId, r.id));
  const scoreCelebration = confirmed && r.passed ? (cheer.confetti || 'medium') : null;
  const achievements = useMemo(() => (history != null ? achievementsForResult(history, r) : []), [history, r]);
  const fresh = achievements.filter((a) => a.isNew);
  const [confetti, setConfetti] = useState({ key: 0, size: 'medium' });
  const [trophyKey, setTrophyKey] = useState(0);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockDone, setUnlockDone] = useState(false);
  const fire = (size, trophy = false) => { setConfetti((c) => ({ key: c.key + 1, size })); if (trophy) setTrophyKey((k) => k + 1); };

  // 1) Confetti + trophy cheer once the score ring has finished filling (passed exams only).
  useEffect(() => {
    if (!first || !scoreCelebration) return undefined;
    const t = setTimeout(() => fire(fresh.length ? 'big' : scoreCelebration, true), 1000);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 2) Badge-unlock popup for anything this exam just earned.
  useEffect(() => {
    if (!first || unlockDone || !fresh.length) return undefined;
    const t = setTimeout(() => setUnlockOpen(true), scoreCelebration ? 2200 : 1300);
    return () => clearTimeout(t);
  }, [first, unlockDone, fresh.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // 3) Remember it was celebrated (after the popup is closed, or straight away when there is no popup).
  useEffect(() => {
    if (first && history != null && !fresh.length) { const t = setTimeout(() => markCelebrated(userId, r.id), 1200); return () => clearTimeout(t); }
    return undefined;
  }, [first, history, fresh.length, r.id, userId]);

  const closeUnlock = () => { setUnlockOpen(false); setUnlockDone(true); markCelebrated(userId, r.id); };
  // The student may replay a celebration they have earned by pressing the button; nothing replays by itself.
  const canReplay = !isAdmin && confirmed && (!!scoreCelebration || fresh.length > 0);
  const replay = () => { fire(fresh.length ? 'big' : (scoreCelebration || 'medium'), !!scoreCelebration); if (fresh.length) setUnlockOpen(true); };
  const trophyTier = r.percent >= 80 ? 'gold' : r.percent >= 50 ? 'silver' : 'bronze';

  return (
    <div className="rs">
      <Confetti fireKey={confetti.key} intensity={confetti.size} />
      {unlockOpen && fresh.length > 0 && (
        <BadgeUnlock
          badges={fresh.map((a) => ({ id: a.id, icon: a.icon, tier: a.tier, title: a.title, message: badgeMessage(a.id, a.description) }))}
          onReveal={() => fire('medium')}
          onClose={closeUnlock}
        />
      )}
      <PageTitle eyebrow="EXAM COMPLETED" title={isAdmin ? `${r.studentName}'s result` : 'Your examination result'} desc="Review the score, answers and learning recommendations." />

      {/* ---------- Hero ---------- */}
      <section className={`rs-hero rs-${tier} anim-fade-up`} aria-label="Result summary">
        <ScoreRing percent={r.percent} />
        <div className="rs-hero-text">
          <span className={`rs-pill ${r.passed ? 'is-pass' : 'is-retry'}`}>{r.passed ? <><CheckCircle2 size={15} aria-hidden="true" /> Passed</> : <><Sparkles size={15} aria-hidden="true" /> Keep practising</>}</span>
          <h2>{cheer.headline}</h2>
          {cheer.improvement && <span className="rs-improve"><TrendingUp size={15} aria-hidden="true" /> Up from {cheer.improvement.from}% last time</span>}
          <p className="rs-hero-meta">{r.category} · {when.toLocaleDateString()} {when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
          <p className="rs-hero-advice">{cheer.message}</p>
          {canReplay && <button type="button" className="rs-replay" onClick={replay}><RotateCw size={14} aria-hidden="true" /> Celebrate again</button>}
        </div>
        <Trophy tier={trophyTier} className="rs-trophy" celebrate={trophyKey} />
      </section>

      {/* ---------- 1. Results overview ---------- */}
      <section className="rs-overview" aria-labelledby="rs-overview-h">
        <h3 id="rs-overview-h" className="rs-h">Results overview</h3>
        <div className="rs-metrics">
          <Metric size="lg" icon={Target} tone="blue" label="Total marks" value={r.total} hint={`${count} ${count === 1 ? 'question' : 'questions'}`} index={0} />
          <Metric size="lg" icon={TrophyIcon} tone="purple" label="Marks obtained" value={r.earned} hint={`out of ${r.total}`} index={1} />
          <Metric size="lg" icon={Percent} tone={tier === 'great' ? 'green' : tier === 'good' ? 'blue' : 'orange'} label="Percentage" value={`${r.percent}%`} hint={r.passed ? 'Pass mark reached' : 'You are getting closer'} index={2} />
          <Metric icon={CheckCircle2} tone="green" label="Correct answers" value={r.correct} hint={answered ? `${Math.round((r.correct / answered) * 100)}% of answered` : undefined} index={3} />
          <Metric icon={XCircle} tone="orange" label="Incorrect answers" value={r.wrong} index={4} />
          <Metric icon={HelpCircle} tone="yellow" label="Unanswered" value={r.unanswered} index={5} />
          <Metric icon={Clock3} tone="turquoise" label="Time taken" value={formatDuration(r.timeTaken)} index={6} count={false} />
        </div>

        <div className="rs-breakdown card anim-fade-up" style={stagger(7)}>
          <div className="rs-breakdown-head"><b>Answer breakdown</b><span>{count} questions</span></div>
          <div className="rs-bar" role="img" aria-label={`${r.correct} correct, ${r.wrong} incorrect, ${r.unanswered} unanswered`}>
            <i className="is-correct" style={{ width: `${seg(r.correct)}%` }} />
            <i className="is-wrong" style={{ width: `${seg(r.wrong)}%` }} />
            <i className="is-blank" style={{ width: `${seg(r.unanswered)}%` }} />
          </div>
          <ul className="rs-legend">
            <li><i className="is-correct" /> Correct <b>{r.correct}</b></li>
            <li><i className="is-wrong" /> Incorrect <b>{r.wrong}</b></li>
            <li><i className="is-blank" /> Unanswered <b>{r.unanswered}</b></li>
          </ul>
        </div>
      </section>

      {history != null && <ResultAchievements list={achievements} celebrate={first} />}

      {/* ---------- Answer review (unchanged logic) ---------- */}
      <section className="card mb-4 review-panel">
        <div className="card-head"><div><h3>Answer review</h3><p>Learn something new from every question.</p></div><button className="btn btn-text" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show questions to review' : 'Show all questions'}</button></div>
        {r.questions.map((q, i) => {
          const selected = r.answers[i];
          if (!showAll && selected === q.answer) return null;
          return <ReviewQuestion key={q.id || i} q={q} i={i} selected={selected} fr={fr} isAdmin={isAdmin} />;
        })}
      </section>

      {/* ---------- Coach (unchanged logic) ---------- */}
      <div className="card mb-4 ai-advice d-none">
        <Mascot className="ai-mascot" size={92} mood={tier === 'great' ? 'cheer' : tier === 'good' ? 'smile' : 'cozy'} />
        <div>
          <span className="eyebrow">ASIF LEARNING COACH</span>
          <h3>Preparation recommendations</h3>
          {coach ? <p>{coach}</p> : (
            <>
              <p>{advice}</p>
              <ul><li>Review the explanations for every incorrect answer.</li><li>Practise 10–15 questions from <b>{r.category}</b> each day.</li><li>Repeat this category test and compare your next score.</li></ul>
              {features.ai && !isAdmin && <AnimatedButton variant="secondary" icon={Sparkles} loading={loading} loadingText="Thinking…" onClick={getCoach}>Get personalised AI coaching</AnimatedButton>}
            </>
          )}
        </div>
      </div>
      <button className="btn btn-primary" onClick={onBack}><ArrowLeft size={17} /> {backLabel}</button>
    </div>
  );
}
