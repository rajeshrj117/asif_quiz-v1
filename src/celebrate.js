/**
 * Remembers which results have already been celebrated, so confetti and the
 * "badge unlocked" popup play when a result is first seen, not every time the
 * student re-opens it from their history.
 */
const KEY = 'asif.celebrated.v1';

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export const wasCelebrated = (userKey, resultId) => !!read()[`${userKey}:${resultId}`];

export function markCelebrated(userKey, resultId) {
  try {
    const all = read();
    all[`${userKey}:${resultId}`] = 1;
    const keys = Object.keys(all);
    if (keys.length > 200) keys.slice(0, keys.length - 200).forEach((k) => delete all[k]); // keep it small
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* private mode / storage full: celebrate again next time, harmless */ }
}
