/**
 * Encouraging, child-friendly feedback driven by the real result.
 * Never negative: low scores get warmth and a next step, not a verdict.
 *
 *   getEncouragement({ percent, unanswered, count, previous, isFirst, seed })
 *     percent    0–100 score for this attempt
 *     unanswered how many questions were left blank
 *     count      total number of questions
 *     previous   percent of the student's most recent earlier attempt in the same category (or null)
 *     isFirst    true only when we KNOW this is the student's first ever exam
 *     seed       any number/string (e.g. the result id): picks one of several wordings, and the same
 *                seed always gives the same wording, so the text never changes on re-render
 *
 * → { tier, headline, message, improvement, confetti }
 *     improvement = { delta, from } | null
 *     confetti    = 'big' | 'medium' | null   how much to celebrate (null for scores below 50%)
 */
const hash = (v) => { const s = String(v ?? ''); let h = 0; for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

const WORDS = {
  perfect: [
    ['Perfect score!', 'Every single answer was right. Fantastic work!'],
    ['100%! Amazing!', 'Not one mistake — you should be so proud of yourself!'],
    ['Flawless!', 'A perfect result. All that practice really shows!'],
  ],
  great: [
    ['Excellent work!', 'You really know this topic. Keep practising to stay at the top.'],
    ['Brilliant job!', 'Your hard work is paying off. You are a star!'],
    ['Superb result!', 'You clearly understand this topic well. Well done!'],
  ],
  good: [
    ['Great effort!', 'You are doing well. A little more practice and you will get even higher.'],
    ['Nice work!', 'You are on the right track. Check the questions below and you will go even further.'],
    ['Well done!', 'Good progress! Each practice test makes you stronger.'],
  ],
  low: [
    ['Keep learning!', 'Every attempt makes you stronger. Read the explanations below and try again — you can do it!'],
    ['You are on your way!', 'Mistakes are how we learn. Have a look at the explanations below, then try again.'],
    ['Good try!', 'Learning takes time, and you showed up. Read the explanations below and give it another go!'],
  ],
};

export function getEncouragement({ percent = 0, unanswered = 0, count = 0, previous = null, isFirst = false, seed = 0 } = {}) {
  const p = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const hasPrev = previous != null && Number.isFinite(Number(previous));
  const delta = hasPrev ? p - Math.round(Number(previous)) : 0;
  const improvement = hasPrev && delta > 0 ? { delta, from: Math.round(Number(previous)) } : null;
  const manyBlank = count > 0 && unanswered / count >= 0.4;
  const pick = (list) => list[hash(seed) % list.length];

  let tier; let headline; let message; let confetti = null;
  if (p === 100) { tier = 'great'; [headline, message] = pick(WORDS.perfect); confetti = 'big'; }
  else if (p >= 80) { tier = 'great'; [headline, message] = pick(WORDS.great); confetti = 'big'; }
  else if (p >= 50) { tier = 'good'; [headline, message] = pick(WORDS.good); confetti = 'medium'; }
  else {
    tier = 'low'; [headline, message] = pick(WORDS.low);
    if (manyBlank) message = 'Next time, try answering every question — a good guess is a great way to learn.';
  }

  // A real step forward is always worth celebrating, so it can lead the message.
  if (improvement && tier !== 'great') {
    headline = 'You are improving!';
    message = `Your score went up from ${improvement.from}% to ${p}%. Your practice is paying off!`;
    confetti = confetti || 'medium';
  } else if (isFirst && tier === 'low') {
    headline = 'Great start!';
    message = 'Your first exam is done. Every expert began exactly here — let us keep going!';
  }

  return { tier, headline, message, improvement, confetti };
}

/** Warm one-line message for each badge, shown in the "badge unlocked" popup. */
const BADGE_MESSAGES = {
  first: 'You finished your very first exam. Every journey starts with one step!',
  perfect: 'A perfect 100%! You got every answer right. Incredible!',
  champion: 'Five exams at 80% or more. You are a true Learning Champion!',
  consistency: 'Three days in a row! Practising a little every day really works.',
  master: 'Three great scores in one subject. You have mastered it!',
};
export const badgeMessage = (id, fallback) => BADGE_MESSAGES[id] || fallback;

/** Friendly toast shown right after an exam is handed in (title + message). */
export function getSubmitToast(percent) {
  const p = Number(percent) || 0;
  if (p >= 80) return { title: 'Exam submitted', message: 'Fantastic work! See how well you did.' };
  if (p >= 50) return { title: 'Exam submitted', message: 'Nice effort! Let us look at your result.' };
  return { title: 'Exam submitted', message: 'Well done for finishing! Every try helps you learn.' };
}
