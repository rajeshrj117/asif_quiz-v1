import React, { useRef, useState } from 'react';

/**
 * Friendly owl mascot — pure SVG, coloured only with design tokens.
 *
 *   <Mascot mood="hello" size={160} />
 *   <Mascot mood="cheer" size={96} label="Owl cheering for you" />   // label → announced; omit → decorative
 *
 * mood      hello  waves, holding a book          (welcome, sign-in)
 *           cheer  happy eyes, both wings up, star (great results, first badge)
 *           smile  happy eyes, small wave          (good results)
 *           cozy   gentle, with a heart            (encouragement after a tough result)
 *           search magnifying glass and "?"        (nothing found)
 *           idea   light bulb                      (getting ready, tips)
 * Any single part can be overridden: eyes (open|happy|look), left/right (rest|wave|up),
 * prop (book|lens|none), bubble (none|question|heart|star|bulb), sparkles (bool).
 *
 * Motion is deliberately short-lived (see mascot.css): it settles in, floats gently for a few
 * slow cycles, waves, blinks a few times, then rests. Hovering or tapping it replays a wave + blink.
 * Everything stops under prefers-reduced-motion.
 */
const MOODS = {
  hello:  { eyes: 'open',  left: 'wave', right: 'rest', prop: 'book', bubble: 'none',     sparkles: true },
  cheer:  { eyes: 'happy', left: 'up',   right: 'up',   prop: 'book', bubble: 'star',     sparkles: true },
  smile:  { eyes: 'happy', left: 'wave', right: 'rest', prop: 'book', bubble: 'none',     sparkles: false },
  cozy:   { eyes: 'open',  left: 'rest', right: 'rest', prop: 'book', bubble: 'heart',    sparkles: false },
  search: { eyes: 'look',  left: 'rest', right: 'rest', prop: 'lens', bubble: 'question', sparkles: false },
  idea:   { eyes: 'look',  left: 'rest', right: 'rest', prop: 'book', bubble: 'bulb',     sparkles: false },
};

const WING_L = 'M60 124 Q34 150 50 192 Q68 182 72 150 Z';
const WING_R = 'M180 124 Q206 150 190 192 Q172 182 168 150 Z';
const wingStyle = { fill: 'var(--c-purple-soft)', stroke: 'var(--c-line)', strokeWidth: 2, strokeLinejoin: 'round' };

function Bubble({ kind }) {
  if (kind === 'none') return null;
  return (
    <g className="mc-bubble">
      <circle cx="194" cy="53" r="4" fill="#fff" stroke="var(--c-line)" strokeWidth="1.5" />
      <circle cx="188" cy="63" r="2.5" fill="#fff" stroke="var(--c-line)" strokeWidth="1.5" />
      <circle cx="212" cy="30" r="19" fill="#fff" stroke="var(--c-line)" strokeWidth="2" />
      {kind === 'question' && <><path d="M205 26 q0 -8 7 -8 q8 0 8 7 q0 5 -6 8 q-2 1.5 -2 5" fill="none" stroke="var(--c-primary)" strokeWidth="4" strokeLinecap="round" /><circle cx="212" cy="43" r="2.6" fill="var(--c-primary)" /></>}
      {kind === 'heart' && <path d="M212 42 C200 34 200 24 207 22 C210 21 212 23 212 25 C212 23 214 21 217 22 C224 24 224 34 212 42 Z" fill="var(--c-danger)" />}
      {kind === 'star' && <path d="M212 15 l4.4 9 9.8 1.4 -7.1 6.9 1.7 9.8 -8.8 -4.6 -8.8 4.6 1.7 -9.8 -7.1 -6.9 9.8 -1.4 Z" fill="var(--c-yellow)" stroke="var(--c-orange)" strokeWidth="1.5" strokeLinejoin="round" />}
      {kind === 'bulb' && <><circle cx="212" cy="27" r="9" fill="var(--c-yellow)" stroke="var(--c-orange)" strokeWidth="2" /><rect x="207.5" y="36" width="9" height="6" rx="2" fill="var(--c-subtle)" /></>}
    </g>
  );
}

export function Mascot({ mood = 'hello', size, label, className = '', ...override }) {
  const m = { ...(MOODS[mood] || MOODS.hello), ...override };
  const [tick, setTick] = useState(0);
  const last = useRef(0);
  const replay = () => { const n = Date.now(); if (n - last.current < 2000) return; last.current = n; setTick((t) => t + 1); };
  const again = tick > 0 ? 'is-replay' : '';

  const leftVariant = m.left === 'up' ? 'up' : 'wave';          // a resting wing still waves when you hover it
  const playLeft = m.left !== 'rest' || tick > 0;
  const rightUp = m.right === 'up';
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' };

  return (
    <div className={`mascot mascot--${mood} ${className}`} style={size ? { '--mascot-size': `${size}px` } : undefined}
      onPointerEnter={replay} onPointerDown={replay} {...a11y}>
      <svg viewBox="0 0 240 240" focusable="false">
        <ellipse cx="120" cy="226" rx="62" ry="9" fill="var(--c-navy)" opacity=".22" />
        {/* feet, body, belly */}
        <ellipse cx="102" cy="218" rx="14" ry="7" fill="var(--c-orange)" />
        <ellipse cx="138" cy="218" rx="14" ry="7" fill="var(--c-orange)" />
        <ellipse cx="120" cy="150" rx="66" ry="72" fill="#fff" />
        <ellipse cx="120" cy="166" rx="42" ry="46" fill="var(--c-primary-soft)" />
        <path d="M100 150q6 8 12 0M116 150q6 8 12 0M132 150q6 8 12 0M108 166q6 8 12 0M124 166q6 8 12 0" fill="none" stroke="var(--c-line)" strokeWidth="3" strokeLinecap="round" />
        {/* head + ear tufts */}
        <path d="M64 70 L58 36 L94 56 Z" fill="#fff" />
        <path d="M176 70 L182 36 L146 56 Z" fill="#fff" />
        <ellipse cx="120" cy="98" rx="64" ry="54" fill="#fff" />
        <circle cx="94" cy="102" r="26" fill="var(--c-turquoise-soft)" />
        <circle cx="146" cy="102" r="26" fill="var(--c-turquoise-soft)" />
        <circle cx="94" cy="102" r="17" fill="#fff" />
        <circle cx="146" cy="102" r="17" fill="#fff" />
        {/* eyes */}
        {m.eyes === 'happy' ? (
          <g>
            <path d="M82 106 q12 -15 24 0" fill="none" stroke="var(--c-navy)" strokeWidth="5" strokeLinecap="round" />
            <path d="M134 106 q12 -15 24 0" fill="none" stroke="var(--c-navy)" strokeWidth="5" strokeLinecap="round" />
            <circle cx="70" cy="124" r="7" fill="var(--c-orange-soft)" />
            <circle cx="170" cy="124" r="7" fill="var(--c-orange-soft)" />
          </g>
        ) : (
          <g key={`e${tick}`} className={`mc-eyes ${again}`}>
            <g transform={m.eyes === 'look' ? 'translate(4 -5)' : undefined}>
              <circle cx="96" cy="104" r="9" fill="var(--c-navy)" />
              <circle cx="144" cy="104" r="9" fill="var(--c-navy)" />
              <circle cx="99" cy="100" r="3.2" fill="#fff" />
              <circle cx="147" cy="100" r="3.2" fill="#fff" />
            </g>
          </g>
        )}
        <path d="M120 108 L109 122 Q120 136 131 122 Z" fill="var(--c-orange)" />
        {/* graduation cap */}
        <path d="M90 62 v16 q30 16 60 0 v-16 Z" fill="var(--c-navy)" />
        <path d="M120 34 L184 56 L120 78 L56 56 Z" fill="var(--c-navy)" />
        <path d="M120 34 L184 56 L120 78 L56 56 Z" fill="none" stroke="var(--c-primary)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="120" cy="56" r="4" fill="var(--c-yellow)" />
        <path d="M120 56 L176 58 L176 88" fill="none" stroke="var(--c-yellow)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="176" cy="92" r="6" fill="var(--c-yellow)" />
        {/* wings */}
        <g className={`mc-wing mc-wing-r ${rightUp ? 'mc-wing-r--up is-play' : ''} ${rightUp ? again : ''}`} key={`r${tick}`}><path d={WING_R} {...wingStyle} /></g>
        <g className={`mc-wing mc-wing-l mc-wing-l--${leftVariant} ${playLeft ? 'is-play' : ''} ${again}`} key={`l${tick}`}><path d={WING_L} {...wingStyle} /></g>
        {/* what it is holding */}
        {m.prop === 'book' && (
          <g>
            <rect x="88" y="178" width="64" height="36" rx="5" fill="var(--c-orange)" />
            <rect x="93" y="183" width="26" height="26" rx="3" fill="#fff" />
            <rect x="121" y="183" width="26" height="26" rx="3" fill="#fff" />
            <path d="M98 191h16M98 197h16M98 203h10M126 191h16M126 197h16M126 203h10" stroke="var(--c-line)" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}
        {m.prop === 'lens' && (
          <g>
            <path d="M158 208 L176 188" stroke="var(--c-orange)" strokeWidth="8" strokeLinecap="round" />
            <circle cx="188" cy="172" r="22" fill="#fff" fillOpacity=".6" stroke="var(--c-navy)" strokeWidth="6" />
            <path d="M177 164 q4 -8 12 -8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}
        <Bubble kind={m.bubble} />
        {m.sparkles && (
          <g>
            <path className="mc-spark" d="M30 60l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="var(--c-yellow)" />
            <path className="mc-spark s2" d="M214 120l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="var(--c-turquoise)" />
            <path className="mc-spark s3" d="M22 150l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="var(--c-orange)" />
          </g>
        )}
      </svg>
    </div>
  );
}
