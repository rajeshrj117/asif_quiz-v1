import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { sound } from '../sound.js';

const ICONS = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info };
const DURATIONS = { success: 3600, info: 4500, warning: 6000, error: 7000 }; // errors stay longer
const EXIT_MS = 220; // keep in sync with kit-toast-out in kit.css

/**
 * One notification. Usually rendered for you by <ToastViewport>.
 *
 * - Auto-dismisses; the timer PAUSES while the pointer is over it or keyboard focus is inside.
 * - errors/warnings use role="alert" (announced immediately), others role="status" (polite).
 * - Has a real close button, and Esc closes the newest toast (handled by the viewport).
 */
export function NotificationToast({ type = 'info', title, message, duration, action, onDismiss }) {
  const Icon = ICONS[type] || Info;
  const ms = duration === undefined ? DURATIONS[type] : duration; // pass duration={0} to make it sticky
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const remaining = useRef(ms);
  const startedAt = useRef(0);

  const close = useCallback(() => setLeaving(true), []);

  useEffect(() => {
    if (!ms || paused || leaving) return undefined;
    startedAt.current = Date.now();
    const t = setTimeout(close, remaining.current);
    return () => {
      clearTimeout(t);
      remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
    };
  }, [ms, paused, leaving, close]);

  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => onDismiss?.(), EXIT_MS + 30);
    return () => clearTimeout(t);
  }, [leaving, onDismiss]);

  return (
    <div
      className={`toast-item toast-item--${type} ${leaving ? 'is-leaving' : ''}`}
      role={type === 'error' || type === 'warning' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="toast-icon" aria-hidden="true"><Icon size={18} /></span>
      <div className="toast-text">
        {title && <b>{title}</b>}
        <span>{message}</span>
        {action && (
          <button type="button" className="toast-action" onClick={() => { action.onClick?.(); close(); }}>{action.label}</button>
        )}
      </div>
      <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={close}><X size={16} aria-hidden="true" /></button>
      {!!ms && (
        <span
          className="toast-timer"
          aria-hidden="true"
          style={{ animationDuration: `${ms}ms`, animationPlayState: paused ? 'paused' : 'running' }}
        />
      )}
    </div>
  );
}

/** Fixed stack of toasts (bottom-right on desktop, full-width on phones). Mount once near the app root. */
export function ToastViewport({ toasts, onDismiss }) {
  useEffect(() => {
    if (!toasts.length) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      const newest = document.querySelector('.toast-viewport .toast-item:last-child .toast-close');
      newest?.click();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toasts.length]);

  if (!toasts.length) return null;
  return (
    <div className="toast-viewport" role="region" aria-label="Notifications">
      {toasts.map((t) => (
        <NotificationToast key={t.id} {...t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </div>
  );
}

/**
 * Toast queue for the app root:
 *
 *   const { toasts, toast, dismiss } = useToasts();
 *   <ToastViewport toasts={toasts} onDismiss={dismiss} />
 *
 *   toast('Saved')                       // plain string = success (matches the old behaviour)
 *   toast.error(err.message)
 *   toast.warning('Please choose an .xlsx file.')
 *   toast.info('No questions here yet', { title: 'Heads up' })
 *   toast('Saved', { silent: true })    // no notification sound (use when another sound already covers it)
 *
 * `toast` has a stable identity, so it is safe in effect dependency lists and
 * can be passed straight down as the existing `setNotice` prop.
 */
export function useToasts({ max = 4 } = {}) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback((input, options) => {
    const base = typeof input === 'string' ? { message: input } : (input || {});
    const next = { type: 'success', ...base, ...options, id: ++nextId.current };
    if (!next.message) return null;
    if (!next.silent) sound.play(next.type === 'error' || next.type === 'warning' ? 'alert' : 'notify'); // optional; no-op unless sound is on
    setToasts((list) => [...list.filter((t) => !(t.message === next.message && t.type === next.type)), next].slice(-max));
    return next.id;
  }, [max]);

  const toast = useMemo(() => {
    const fn = (input, options) => push(input, options);
    fn.success = (m, o) => push(m, { ...o, type: 'success' });
    fn.error = (m, o) => push(m, { ...o, type: 'error' });
    fn.warning = (m, o) => push(m, { ...o, type: 'warning' });
    fn.info = (m, o) => push(m, { ...o, type: 'info' });
    fn.dismiss = dismiss;
    return fn;
  }, [push, dismiss]);

  return { toasts, toast, dismiss };
}
