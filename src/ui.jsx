import React from 'react';
import { BookOpen, CheckCircle2, AlertTriangle } from 'lucide-react';
import { StatCard, EmptyState } from './kit/index.js';

/* The UI kit (src/kit) is re-exported here so screens keep a single import:
   import { AnimatedButton, StatCard, SectionHeader, … } from './ui.jsx'     */
export * from './kit/index.js';

/** Original name kept so existing screens upgrade automatically (count-up, hover, entrance). */
export const Stat = StatCard;

export function PageTitle({ eyebrow, title, desc }) {
  return <div className="page-title anim-fade-up"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>;
}

/** Original name kept; now a compact EmptyState. Pass icon/title/action for a richer one. */
export function Empty({ text, ...rest }) {
  return <EmptyState compact icon={BookOpen} description={text} {...rest} />;
}

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

/** Friendly result popup (success / partial success). Auto-closes when autoCloseMs is set. */
export function ResultModal({ tone = 'success', title, children, actions, onClose, autoCloseMs }) {
  React.useEffect(() => {
    if (!autoCloseMs) return undefined;
    const t = setTimeout(onClose, autoCloseMs);
    return () => clearTimeout(t);
  }, [autoCloseMs, onClose]);
  const Icon = tone === 'warn' ? AlertTriangle : CheckCircle2;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-sm" role="dialog" aria-live="polite">
        <div className="ai-stage">
          <div className={tone === 'warn' ? 'big-check warn' : 'big-check'}><Icon size={54} /></div>
          <h3>{title}</h3>
          {children}
          <div className="ai-actions">
            {actions}
            <button className="btn btn-secondary" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
