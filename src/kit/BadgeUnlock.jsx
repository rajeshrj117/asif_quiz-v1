import React, { useEffect, useRef, useState } from 'react';
import { Award, X } from 'lucide-react';
import { sound } from '../sound.js';

/**
 * "Badge unlocked!" popup. Shows each newly earned achievement one at a time.
 *
 *   <BadgeUnlock badges={[{ id, icon, tier, title, description }]} onClose={…} onReveal={(badge) => …} />
 *
 * - Medal spins/pops in over rotating light rays, with a sparkle burst.
 * - role="dialog" aria-modal; focus moves to the button, Esc closes, focus returns on close.
 * - onReveal fires as each badge appears (use it to fire confetti).
 * Motion is removed under prefers-reduced-motion (CSS); the text is always shown.
 */
export function BadgeUnlock({ badges, onClose, onReveal }) {
  const [i, setI] = useState(0);
  const btn = useRef(null);
  const opener = useRef(typeof document !== 'undefined' ? document.activeElement : null);
  const badge = badges[i];
  const last = i >= badges.length - 1;

  useEffect(() => { sound.play('achievement'); onReveal?.(badge); btn.current?.focus(); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { onClose?.(); opener.current?.focus?.(); };
  const next = () => (last ? close() : setI(i + 1));

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { e.preventDefault(); btn.current?.focus(); } // two controls only; keep focus inside
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  if (!badge) return null;
  const Icon = badge.icon || Award;
  return (
    <div className="unlock-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`unlock ach--${badge.tier || 'gold'}`} role="dialog" aria-modal="true" aria-labelledby="unlock-title" aria-describedby="unlock-desc">
        <button type="button" className="unlock-x" aria-label="Close" onClick={close}><X size={18} aria-hidden="true" /></button>
        <div key={badge.id} className="unlock-stage">
          <div className="unlock-art" aria-hidden="true">
            <span className="unlock-rays" />
            <span className="unlock-medal"><Icon size={46} /></span>
            <span className="unlock-burst">{Array.from({ length: 14 }, (_, k) => <i key={k} style={{ '--a': `${k * (360 / 14)}deg` }} />)}</span>
          </div>
          <span className="unlock-eyebrow">{badges.length > 1 ? `BADGE UNLOCKED · ${i + 1} OF ${badges.length}` : 'BADGE UNLOCKED'}</span>
          <h3 id="unlock-title">{badge.title}</h3>
          <p id="unlock-desc">{badge.message || badge.description}</p>
        </div>
        <button type="button" ref={btn} className="btn btn-primary unlock-btn" onClick={next}>{last ? 'Awesome!' : 'Next badge'}</button>
      </div>
    </div>
  );
}
