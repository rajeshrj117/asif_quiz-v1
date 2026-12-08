/* ==========================================================
   MOTION — reusable animation utilities for the UI kit.

   Framer Motion is NOT a dependency of this project, so animation is
   done with CSS transitions/keyframes (see ../motion.css). These helpers
   cover the few things CSS cannot do on its own:
     · useReducedMotion  — respect the OS "reduce motion" setting in JS
     · useInView         — start an animation when an element scrolls into view
     · useAfterMount     — flip a flag after first paint so transitions run from 0
     · useCountUp        — animate a number (stat cards)
     · stagger           — per-item entrance delay via a CSS variable
   ========================================================== */
import { useEffect, useRef, useState } from 'react';

const REDUCED = '(prefers-reduced-motion: reduce)';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(REDUCED).matches;

/** True while the user has asked the OS to reduce motion. Updates live. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(REDUCED);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

/**
 * Entrance-delay helper. Pair with an `.anim-*` class from motion.css:
 *   <li className="anim-fade-up" style={stagger(index)} />
 * Delay = index × --stagger (60ms by default, override with `stepMs`).
 */
export const stagger = (index = 0, stepMs) => ({
  '--i': index,
  ...(stepMs ? { '--stagger': `${stepMs}ms` } : null),
});

/**
 * Tells you when an element is on screen. Returns [callbackRef, inView].
 * A callback ref (not useRef) so it still works when the element mounts
 * later, e.g. after a loading skeleton is swapped out.
 */
export function useInView({ once = true, threshold = 0.2, rootMargin = '0px' } = {}) {
  const [el, setEl] = useState(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setInView(true); return undefined; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setInView(true); if (once) io.disconnect(); }
      else if (!once) setInView(false);
    }, { threshold, rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [el, once, threshold, rootMargin]);
  return [setEl, inView];
}

/** False on the first render, true after the first paint — lets a width/offset transition start from 0. */
export function useAfterMount() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let b;
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setReady(true)); });
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, []);
  return ready;
}

/** Eased count-up. Starts at 0, animates to `target` once `enabled`, and re-animates from the current value when `target` changes. */
export function useCountUp(target, { duration = 900, enabled = true } = {}) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced ? target : 0);
  const from = useRef(reduced ? target : 0);
  useEffect(() => {
    if (!enabled) return undefined;
    if (reduced || !Number.isFinite(target)) { from.current = target; setValue(target); return undefined; }
    const begin = from.current;
    const t0 = performance.now();
    let raf;
    const tick = (now) => {
      const t = Math.min((now - t0) / duration, 1);
      const v = begin + (target - begin) * (1 - (1 - t) ** 3); // easeOutCubic
      from.current = v;
      setValue(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, enabled, reduced, duration]);
  return value;
}

/** Splits 42 / "75%" / "3/5" into { num, decimals, suffix }. Returns null for non-numeric values like "—". */
export function splitNumeric(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? { num: value, decimals: decimalsOf(value), suffix: '' } : null;
  const m = /^(-?\d+(?:\.\d+)?)(.*)$/s.exec(String(value ?? '').trim());
  return m ? { num: parseFloat(m[1]), decimals: decimalsOf(m[1]), suffix: m[2] } : null;
}
const decimalsOf = (n) => (String(n).split('.')[1] || '').length;

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
