import { Crown, Flame, GraduationCap, Rocket, Star } from 'lucide-react';
import { computeStreak } from './LearningStreak.jsx';

/**
 * The five achievements shown on the results page, worked out from real results only.
 * A result is { id, category, date, percent, passed, earned } — the shape of GET /api/exams/mine.
 *
 * Every definition has a pure `value(results)`; it is unlocked once value >= goal.
 */
export const RESULT_ACHIEVEMENTS = [
  {
    id: 'first', icon: Rocket, tier: 'bronze', title: 'First Exam Completed', description: 'Finish your very first exam',
    goal: 1, unit: 'exam', value: (rs) => rs.length,
  },
  {
    id: 'perfect', icon: Star, tier: 'gold', title: 'Perfect Score', description: 'Score 100% in an exam',
    goal: 100, unit: '%', value: (rs) => rs.reduce((m, r) => Math.max(m, Number(r.percent) || 0), 0),
  },
  {
    id: 'champion', icon: Crown, tier: 'gold', title: 'Learning Champion', description: 'Score 80% or more in 5 exams',
    goal: 5, unit: 'exams', value: (rs) => rs.filter((r) => Number(r.percent) >= 80).length,
  },
  {
    id: 'consistency', icon: Flame, tier: 'silver', title: 'Consistency Award', description: 'Practise 3 days in a row',
    goal: 3, unit: 'days', value: (rs) => computeStreak(rs).longest,
  },
  {
    id: 'master', icon: GraduationCap, tier: 'special', title: 'Subject Master', description: 'Score 80% or more 3 times in one subject',
    goal: 3, unit: 'times', value: (rs) => {
      const by = new Map();
      rs.forEach((r) => { if (Number(r.percent) >= 80) by.set(r.category, (by.get(r.category) || 0) + 1); });
      return Math.max(0, ...by.values());
    },
  },
];

const time = (r) => new Date(r.date).getTime();

/**
 * Compare achievements before and after `current`.
 *   history  – all the student's results (may or may not already include `current`)
 *   current  – the result being viewed
 * Returns one entry per achievement:
 *   { …definition, value (capped), unlocked, progress (0-100), isNew, unlockedAt }
 * `isNew` = unlocked by this very exam (not before it).
 */
export function achievementsForResult(history = [], current) {
  const valid = (r) => !Number.isNaN(time(r));
  const others = history.filter((h) => h.id !== current.id && valid(h));
  const before = others.filter((h) => time(h) < time(current)).sort((a, b) => time(a) - time(b));
  const upTo = [...before, current];

  return RESULT_ACHIEVEMENTS.map((def) => {
    const raw = def.value(upTo);
    const unlocked = raw >= def.goal;
    const wasUnlocked = def.value(before) >= def.goal;
    // Date it was first earned: the first prefix of results that meets the goal.
    let unlockedAt = null;
    if (unlocked) {
      for (let i = 1; i <= upTo.length; i += 1) {
        if (def.value(upTo.slice(0, i)) >= def.goal) { unlockedAt = upTo[i - 1].date; break; }
      }
    }
    return {
      ...def, value: Math.min(raw, def.goal), unlocked, isNew: unlocked && !wasUnlocked, unlockedAt,
      progress: Math.min(100, (raw / def.goal) * 100),
    };
  });
}
