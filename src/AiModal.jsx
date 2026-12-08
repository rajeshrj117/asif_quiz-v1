import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Sparkles, X, ArrowRight, AlertTriangle } from 'lucide-react';
import { api } from './api.js';

const CONCURRENCY = 3;
const STEPS = ['Reading each question…', 'Writing answer options…', 'Choosing the correct answers…', 'Translating to English…', 'Adding explanations…'];

/**
 * Full-flow modal: success ("N questions imported") -> live progress ("answers added x / N") -> done.
 * Starts generating immediately (no permission click) and runs several batches in parallel.
 *  imported: number of rows just imported (shows the success step first) or null when opened from the Question bank.
 */
export default function AiModal({ categoryId, total, imported = null, retryFailed = false, onClose, onReview }) {
  const [stage, setStage] = useState(imported != null ? 'success' : 'progress');
  const [ok, setOk] = useState(0);
  const [gaveUp, setGaveUp] = useState(0);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const alive = useRef(true);
  const started = useRef(false);
  const stopped = useRef(false);
  const tally = useRef({ ok: 0, gaveUp: 0 });

  async function worker(retry) {
    let first = retry;
    while (alive.current && !stopped.current) {
      const r = await api.post('/questions/enrich', { category_id: categoryId || undefined, retry_failed: first || undefined, limit: 5 });
      first = false;
      tally.current.ok += r.succeeded;
      tally.current.gaveUp += r.gave_up;
      if (alive.current) { setOk(tally.current.ok); setGaveUp(tally.current.gaveUp); }
      if (r.processed === 0) break;
    }
  }

  async function run() {
    setError('');
    stopped.current = false;
    try {
      if (total > 0) {
        // the first call may reset "failed" rows, so do it alone before fanning out
        if (retryFailed) {
          const r = await api.post('/questions/enrich', { category_id: categoryId || undefined, retry_failed: true, limit: 5 });
          tally.current.ok += r.succeeded; tally.current.gaveUp += r.gave_up;
          if (alive.current) { setOk(tally.current.ok); setGaveUp(tally.current.gaveUp); }
        }
        await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(false)));
      }
      if (alive.current) setStage('done');
    } catch (e) {
      stopped.current = true;
      if (alive.current) { setError(e.message); setStage('done'); }
    }
  }

  useEffect(() => {
    alive.current = true; // survives React StrictMode's mount → unmount → mount in development
    if (!started.current) { started.current = true; run(); }
    const t1 = imported != null ? setTimeout(() => setStage((s) => (s === 'success' ? 'progress' : s)), 1500) : null;
    const t2 = setInterval(() => setStep((n) => (n + 1) % STEPS.length), 1800);
    return () => { alive.current = false; clearTimeout(t1); clearInterval(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handled = ok + gaveUp;
  const pct = total ? Math.min(100, Math.round((handled / total) * 100)) : 100;
  const close = () => onClose?.({ ok, gaveUp });

  return (
    <div className="modal-backdrop">
      <div className="modal modal-sm" role="dialog" aria-live="polite">
        {stage === 'success' && (
          <div className="ai-stage">
            <div className="big-check"><CheckCircle2 size={54} /></div>
            <h3>Upload successful!</h3>
            <p><b>{imported}</b> question{imported === 1 ? '' : 's'} imported.</p>
            {total > 0 && <small className="muted">Now adding answers automatically…</small>}
          </div>
        )}

        {stage === 'progress' && (
          <div className="ai-stage">
            <div className="ai-spark"><Sparkles size={34} /></div>
            <h3>Adding answers…</h3>
            <div className="ai-count"><b>{ok}</b><span> / {total}</span></div>
            <small className="muted">answers added</small>
            <div className="progress progress-lg"><i style={{ width: `${Math.max(pct, 4)}%` }} /></div>
            <small className="step-line">{STEPS[step]}</small>
            <small className="muted">You can keep this window open — it takes only a few seconds.</small>
          </div>
        )}

        {stage === 'done' && (
          <div className="ai-stage">
            <div className={error || gaveUp ? 'big-check warn' : 'big-check'}>{error || gaveUp ? <AlertTriangle size={54} /> : <CheckCircle2 size={54} />}</div>
            <h3>{error ? 'Stopped early' : total ? `${ok} answer${ok === 1 ? '' : 's'} added` : 'All set!'}</h3>
            {total > 0 && !error && <p>{ok === total ? 'Every question now has options, a correct answer and an explanation.' : `${ok} of ${total} completed.`}</p>}
            {gaveUp > 0 && <p className="text-warning">{gaveUp} question{gaveUp === 1 ? '' : 's'} could not be generated. Use “Retry failed” in the Question bank.</p>}
            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            {ok > 0 && <small className="muted">They are saved as drafts — review them, then publish.</small>}
            <div className="ai-actions">
              {ok > 0 && onReview && <button className="btn btn-primary" onClick={() => { close(); onReview(); }}><ArrowRight size={16} /> Review &amp; publish</button>}
              <button className="btn btn-secondary" onClick={close}>Close</button>
            </div>
          </div>
        )}
        {stage !== 'done' && stage !== 'success' && <button className="btn-icon modal-x" aria-label="Hide" onClick={close}><X size={16} /></button>}
      </div>
    </div>
  );
}
