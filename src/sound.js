/**
 * Optional sound effects — synthesised with the Web Audio API, so there are no audio files to load.
 *
 *   import { sound, useSound } from './sound.js';
 *   sound.play('select');                         // does nothing unless the student turned sound on
 *   const { enabled, volume, setEnabled } = useSound();
 *
 * Rules:
 *  · OFF by default. The choice (on/off + volume) is remembered in localStorage.
 *  · Nothing is created or played until sound is on — no AudioContext, no network, no cost.
 *  · Browsers only allow audio after a user gesture; the context is created/resumed on the first
 *    click/key press, which is always before any sound is wanted.
 *  · Effects are short, soft and child-friendly; "incorrect" is a gentle two-note, never a buzzer.
 *  · Sounds never carry information that is not also in the UI (text/colour/icons), so muted users lose nothing.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'asif.sound.v1';

/** Every effect, with a label for the settings page. */
export const SOUND_LIST = [
  { id: 'click', label: 'Button click' },
  { id: 'select', label: 'Answer selection' },
  { id: 'correct', label: 'Correct answer' },
  { id: 'incorrect', label: 'Incorrect answer' },
  { id: 'complete', label: 'Examination completed' },
  { id: 'achievement', label: 'Achievement unlocked' },
  { id: 'notify', label: 'Notification' },
  { id: 'alert', label: 'Warning or error notification' },
];

/* ---------- persisted preferences + subscription (for React) ---------- */
const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && typeof v === 'object') return { enabled: v.enabled === true, volume: Math.min(1, Math.max(0, Number.isFinite(v.volume) ? v.volume : 0.6)) };
  } catch { /* unavailable or corrupt: fall back to defaults */ }
  return { enabled: false, volume: 0.6 };
};
let prefs = load();
let snapshot = { ...prefs };
const listeners = new Set();
const save = () => {
  snapshot = { ...prefs };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* private mode: setting lasts for this visit only */ }
  listeners.forEach((l) => l());
};

/* ---------- audio engine (lazy) ---------- */
let ctx = null;
let master = null;
const lastPlayed = {};

function audio() {
  if (!ctx) {
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try { ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination); } catch { ctx = null; return null; }
  }
  if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
  master.gain.value = prefs.volume;
  return ctx;
}

/** One enveloped oscillator note. `at` is seconds from now. */
function tone(c, { f, to, at = 0, dur = 0.12, type = 'sine', gain = 0.25, attack = 0.008 }) {
  const t0 = c.currentTime + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.03);
}

const N = { E4: 329.63, G4: 392, C4: 261.63, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568, A6: 1760, A4: 440, C7: 2093 };

const EFFECTS = {
  click: (c) => tone(c, { f: 900, to: 560, dur: 0.05, type: 'triangle', gain: 0.18 }),
  select: (c) => { tone(c, { f: 520, to: 780, dur: 0.08, gain: 0.22 }); tone(c, { f: 1040, at: 0.04, dur: 0.06, gain: 0.08 }); },
  correct: (c) => {
    [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(c, { f, at: i * 0.075, dur: 0.16, type: 'triangle', gain: 0.24 }));
    tone(c, { f: N.C7, at: 0.3, dur: 0.35, gain: 0.07 });
  },
  incorrect: (c) => { // soft, low, falling "oh well" — deliberately gentle
    tone(c, { f: N.E4, to: N.E4 * 0.96, dur: 0.16, type: 'triangle', gain: 0.2 });
    tone(c, { f: N.C4, to: N.C4 * 0.95, at: 0.15, dur: 0.24, type: 'triangle', gain: 0.18 });
  },
  complete: (c) => { // short fanfare
    [N.G4, N.C5, N.E5].forEach((f, i) => tone(c, { f, at: i * 0.11, dur: 0.14, type: 'triangle', gain: 0.22 }));
    [N.G5, N.C6].forEach((f) => tone(c, { f, at: 0.36, dur: 0.55, type: 'triangle', gain: 0.2 }));
    tone(c, { f: N.E5, at: 0.36, dur: 0.55, gain: 0.12 });
  },
  achievement: (c) => { // rising sparkle + shimmer
    [N.C5, N.D5, N.E5, N.G5, N.A5, N.C6].forEach((f, i) => tone(c, { f, at: i * 0.06, dur: 0.18, type: 'triangle', gain: 0.2 }));
    [N.E6, N.G6, N.A6, N.C7].forEach((f, i) => tone(c, { f, at: 0.4 + i * 0.07, dur: 0.5, gain: 0.09 }));
    [N.C5, N.E5, N.G5].forEach((f) => tone(c, { f, at: 0.4, dur: 0.8, gain: 0.1 }));
  },
  notify: (c) => { tone(c, { f: N.E6, dur: 0.1, gain: 0.15 }); tone(c, { f: N.A6, at: 0.09, dur: 0.16, gain: 0.13 }); },
  alert: (c) => { tone(c, { f: N.A4, dur: 0.12, type: 'triangle', gain: 0.17 }); tone(c, { f: N.A4, at: 0.16, dur: 0.16, type: 'triangle', gain: 0.17 }); },
};

/** Minimum gap before the same effect can repeat (stops stutter from double renders and rapid toasts). */
const GAP = { click: 40, select: 40, correct: 0, incorrect: 0, complete: 400, achievement: 400, notify: 300, alert: 300 };
const FEEDBACK = ['correct', 'incorrect'];

export const sound = {
  get enabled() { return prefs.enabled; },
  get volume() { return prefs.volume; },

  /** Play an effect — a silent no-op unless sound is on. `force` is only for the settings-page preview. */
  play(name, { force = false } = {}) {
    if (!EFFECTS[name] || (!prefs.enabled && !force)) return;
    const now = performance.now();
    if (now - (lastPlayed[name] ?? -1e9) < (GAP[name] ?? 0)) return;
    // Answer-review feedback: one at a time, so a screenful of cards does not become a wall of noise.
    if (FEEDBACK.includes(name) && FEEDBACK.some((n) => now - (lastPlayed[n] ?? -1e9) < 450)) return;
    const c = audio();
    if (!c) return;
    lastPlayed[name] = now;
    try { EFFECTS[name](c); } catch { /* audio failure must never break the UI */ }
  },

  setEnabled(on) {
    prefs = { ...prefs, enabled: !!on };
    save();
    if (on) { audio(); this.play('notify'); } // a gesture is in progress: unlock audio and confirm with a chirp
  },
  setVolume(v) {
    prefs = { ...prefs, volume: Math.min(1, Math.max(0, Number(v) || 0)) };
    if (master) master.gain.value = prefs.volume;
    save();
  },
  subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
  getSnapshot() { return snapshot; },
};

/** React hook: { enabled, volume } plus setters; re-renders when the preference changes (even from another component). */
export function useSound() {
  const s = useSyncExternalStore(sound.subscribe, sound.getSnapshot, sound.getSnapshot);
  return { ...s, setEnabled: sound.setEnabled.bind(sound), setVolume: sound.setVolume.bind(sound) };
}

/**
 * One delegated listener gives every button the click sound without editing each one.
 * Skipped for: disabled buttons, answer options (they have their own "select" sound),
 * and anything marked data-no-sound. Call once at start-up.
 */
let installed = false;
export function installClickSound() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('button, [role="button"], a.btn, [role="switch"]') : null;
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-no-sound]') || el.classList.contains('answer-option')) return;
    sound.play('click');
  }, true);
  // Unlock audio on the first gesture if sound was left on from a previous visit.
  const unlock = () => { if (prefs.enabled) audio(); };
  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, unlock, { once: true, capture: true }));
}
