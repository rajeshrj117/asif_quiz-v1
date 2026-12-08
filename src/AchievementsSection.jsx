import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, BookOpen, Compass, Crown, Flame, Gem, Lock, Medal, PartyPopper, Rocket, Star, Target, Trophy, Zap } from 'lucide-react';
import { AchievementBadge, AchievementGrid, AnimatedButton, AnimatedProgressBar, EmptyState, SectionHeader, Skeleton, fmtDate } from './ui.jsx';
import { computeStreak, dayNum } from './LearningStreak.jsx';
import { sound } from './sound.js';

const POINTS_GOAL = 100;
const dayToIso = (n) => new Date(n * 86400000).toISOString();

/**
 * Achievements, worked out from real data only:
 *   results    → GET /api/exams/mine  (date, percent, passed, earned)
 *   categories → GET /api/categories  (exams that have published questions)
 * Each achievement also reports `unlockedAt` — the date of the exam that earned it.
 */
export function computeAchievements(results = [], categories = []) {
  const sorted = results.filter((r) => !Number.isNaN(new Date(r.date).getTime())).sort((a, b) => new Date(a.date) - new Date(b.date));
  const exams = categories.filter((c) => c.questions > 0);
  const n = sorted.length;
  const best = n ? Math.max(...sorted.map((r) => Number(r.percent) || 0)) : 0;
  const passed = sorted.filter((r) => r.passed).length;
  const points = sorted.reduce((t, r) => t + (Number(r.earned) || 0), 0);
  const longest = computeStreak(results).longest;

  const nth = (k) => sorted[k - 1]?.date ?? null;
  const firstWhere = (fn) => sorted.find(fn)?.date ?? null;

  let run = 0; let cum = 0; let pointsAt = null;
  sorted.forEach((r) => { cum += Number(r.earned) || 0; if (pointsAt == null && cum >= POINTS_GOAL) pointsAt = r.date; });

  const days = [...new Set(sorted.map((r) => dayNum(new Date(r.date))))].sort((a, b) => a - b);
  const streakAt = {};
  days.forEach((d, i) => { run = i && d === days[i - 1] + 1 ? run + 1 : 1; [3, 7].forEach((g) => { if (run >= g && !streakAt[g]) streakAt[g] = dayToIso(d); }); });

  const firstByCat = new Map();
  sorted.forEach((r) => { if (!firstByCat.has(r.category)) firstByCat.set(r.category, r.date); });
  const explored = exams.filter((c) => firstByCat.has(c.name));
  const exploreAt = exams.length && explored.length === exams.length ? explored.map((c) => firstByCat.get(c.name)).sort().pop() : null;

  const def = (id, icon, tier, title, description, value, goal, unit, unlockedAt) => ({
    id, icon, tier, title, description, value: Math.min(value, goal), goal, unit,
    unlocked: value >= goal, progress: Math.min(100, (value / goal) * 100), unlockedAt: value >= goal ? unlockedAt : null,
  });

  return [
    def('first', Rocket, 'bronze', 'First steps', 'Complete your first exam', n, 1, 'exam', nth(1)),
    def('pass', Target, 'special', 'Pass mark', 'Pass an exam', passed, 1, 'passed', firstWhere((r) => r.passed)),
    def('streak3', Flame, 'bronze', 'Streak starter', 'Learn 3 days in a row', longest, 3, 'days', streakAt[3]),
    def('five', Medal, 'silver', 'On a roll', 'Complete 5 exams', n, 5, 'exams', nth(5)),
    def('points', Gem, 'silver', 'Point collector', `Earn ${POINTS_GOAL} points in total`, points, POINTS_GOAL, 'points', pointsAt),
    def('explorer', Compass, 'special', 'Explorer', 'Try every examination', explored.length, Math.max(exams.length, 1), 'exams tried', exploreAt),
    def('high', Crown, 'gold', 'High achiever', 'Score 80% or more', best, 80, '%', firstWhere((r) => r.percent >= 80)),
    def('ten', BookOpen, 'gold', 'Dedicated learner', 'Complete 10 exams', n, 10, 'exams', nth(10)),
    def('streak7', Zap, 'gold', 'Week warrior', 'Learn 7 days in a row', longest, 7, 'days', streakAt[7]),
    def('perfect', Star, 'gold', 'Perfect score', 'Score 100%', best, 100, '%', firstWhere((r) => r.percent >= 100)),
  ];
}

/* Remember which badges the student has already seen, so the unlock animation plays once. */
const storeKey = (userId) => `asif:ach-seen:${userId}`;
const readSeen = (userId) => { try { const v = JSON.parse(localStorage.getItem(storeKey(userId))); return Array.isArray(v) ? v : null; } catch { return null; } };
const writeSeen = (userId, ids) => { try { localStorage.setItem(storeKey(userId), JSON.stringify(ids)); } catch { /* storage unavailable: animation may replay, nothing breaks */ } };
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 *   <AchievementsSection userId={user.id} results={myResults} categories={categories}
 *                        loading={!resultsReady || !catsReady} failed={!resultsOk} />
 */
export default function AchievementsSection({ userId, results = [], categories = [], loading = false, failed = false, showHeader = true }) {
  const list = useMemo(() => computeAchievements(results, categories), [results, categories]);
  const [fresh, setFresh] = useState([]);
  const [dismissed, setDismissed] = useState(false);
  const checked = useRef(false);

  // Work out which badges are newly unlocked since the student last looked (runs once per visit).
  useEffect(() => {
    if (loading || failed || checked.current) return;
    checked.current = true;
    const unlockedIds = list.filter((a) => a.unlocked).map((a) => a.id);
    const seen = readSeen(userId);
    const isNew = (a) => !(seen || []).includes(a.id) && (seen !== null || (a.unlockedAt && Date.now() - new Date(a.unlockedAt).getTime() < DAY_MS));
    const freshIds = list.filter((a) => a.unlocked && isNew(a)).map((a) => a.id);
    setFresh(freshIds);
    if (freshIds.length) sound.play('achievement'); // only for badges proven unlocked by loaded results
    writeSeen(userId, unlockedIds);
  }, [loading, failed, list, userId]);

  const earned = list.filter((a) => a.unlocked);
  const locked = list.filter((a) => !a.unlocked).sort((a, b) => b.progress - a.progress);
  const overall = Math.round((earned.length / list.length) * 100);
  const next = locked[0];
  const newOnes = list.filter((a) => fresh.includes(a.id));

  const metaFor = (a) => (a.unlocked
    ? (a.unlockedAt ? `Earned ${fmtDate(a.unlockedAt)}` : 'Unlocked')
    : (a.unit === '%' ? `Best score: ${a.value}% / ${a.goal}%` : `${a.value} / ${a.goal} ${a.unit}`));

  return (
    <section aria-label="Achievements" className="ach-section">
      {showHeader && <SectionHeader icon={Award} title="Achievements" description="Earn badges as you practise." />}

      {loading ? (
        <div className="card ach-summary" role="status" aria-label="Loading achievements"><Skeleton height={64} className="skeleton--md" style={{ width: '100%' }} /></div>
      ) : failed ? (
        <EmptyState compact tone="orange" icon={Lock} title="Achievements unavailable" description="We could not load your results right now. Please refresh in a moment." />
      ) : (
        <>
          {newOnes.length > 0 && !dismissed && (
            <div className="ach-banner anim-pop" role="status">
              <span className="ach-banner-icon" aria-hidden="true"><PartyPopper size={26} /></span>
              <div className="grow">
                <b>{newOnes.length === 1 ? 'New badge unlocked!' : `${newOnes.length} new badges unlocked!`}</b>
                <span>{newOnes.map((a) => a.title).join(' · ')}</span>
              </div>
              <AnimatedButton variant="light" onClick={() => setDismissed(true)}>Nice!</AnimatedButton>
            </div>
          )}

          <div className="card ach-summary anim-fade-up">
            <span className="ach-summary-icon" aria-hidden="true"><Trophy size={22} /></span>
            <div className="grow">
              <div className="ach-summary-head"><b>{earned.length} of {list.length} badges earned</b></div>
              <AnimatedProgressBar value={overall} showValue label="Overall progress" size="md" />
              <small>{next ? <>Next up: <b>{next.title}</b> · {next.description.toLowerCase()} ({Math.round(next.progress)}%)</> : 'You have unlocked every badge. Outstanding!'}</small>
            </div>
          </div>

          <h3 className="ach-group-title"><Award size={17} aria-hidden="true" /> Earned badges <span>{earned.length}</span></h3>
          {earned.length ? (
            <AchievementGrid>
              {earned.map((a, i) => <AchievementBadge key={a.id} role="listitem" index={i} icon={a.icon} tier={a.tier} title={a.title} description={a.description} unlocked progress={100} meta={metaFor(a)} isNew={fresh.includes(a.id)} />)}
            </AchievementGrid>
          ) : (
            <EmptyState compact mascot="cheer" tone="orange" icon={Award} title="No badges yet" description="Complete your first exam to earn your first badge." />
          )}

          {locked.length > 0 && (
            <>
              <h3 className="ach-group-title"><Lock size={17} aria-hidden="true" /> Locked achievements <span>{locked.length}</span></h3>
              <AchievementGrid>
                {locked.map((a, i) => <AchievementBadge key={a.id} role="listitem" index={i} icon={a.icon} tier={a.tier} title={a.title} description={a.description} progress={a.progress} meta={metaFor(a)} />)}
              </AchievementGrid>
            </>
          )}
        </>
      )}
    </section>
  );
}
