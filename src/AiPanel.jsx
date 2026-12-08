import React, { useState } from 'react';
import { Sparkles, RotateCcw } from 'lucide-react';
import AiModal from './AiModal.jsx';

/** Banner in the Question bank for questions still waiting for AI (or that failed). Opens the progress modal. */
export default function AiPanel({ categoryId, pending, failed, onClose, onReview }) {
  const [run, setRun] = useState(null); // { total, retry }
  if (!pending && !failed && !run) return null;
  return (
    <>
      {(pending > 0 || failed > 0) && (
        <div className="card mb-4 ai-panel">
          <div className="ai-panel-head">
            <div className="ai-icon"><Sparkles size={20} /></div>
            <div className="grow">
              <b>AI answer generation</b>
              <small>
                {pending > 0 && `${pending} question${pending === 1 ? ' has' : 's have'} no options yet.`}
                {failed > 0 && ` ${failed} failed after 3 attempts.`}
              </small>
            </div>
            {pending > 0 && <button className="btn btn-primary" onClick={() => setRun({ total: pending, retry: false })}><Sparkles size={16} /> Generate answers</button>}
            {failed > 0 && <button className="btn btn-secondary" onClick={() => setRun({ total: failed + pending, retry: true })}><RotateCcw size={16} /> Retry failed</button>}
          </div>
        </div>
      )}
      {run && (
        <AiModal
          categoryId={categoryId} total={run.total} retryFailed={run.retry}
          onClose={(r) => { setRun(null); onClose?.(r); }}
          onReview={onReview}
        />
      )}
    </>
  );
}
