import React from 'react';

const TIERS = {
  gold:   { a: '#FFE27A', b: '#FFB020', c: '#C77800', glow: '#FFC93C' },
  silver: { a: '#F4F6FD', b: '#BCC5E3', c: '#7683AD', glow: '#8FA2FF' },
  bronze: { a: '#F2B27A', b: '#D9822B', c: '#8F4A0C', glow: '#FF8A3D' },
};

/**
 * Friendly trophy illustration (inline SVG, no image files).
 *   <Trophy tier="gold" />     tier: gold (80%+) | silver (50-79%) | bronze (keep going)
 * Rises in and then rests quietly. It only celebrates when told to:
 *   <Trophy tier="gold" celebrate={n} />   // n > 0 plays the cheer; bump n to play it again
 * The celebration = a jump, a shine sweeping over the cup, a star burst, a glow pulse and
 * twinkling sparkles, after which the trophy floats gently. All motion stops under reduced motion.
 * Decorative: aria-hidden, the result is always stated in text.
 */
export function Trophy({ tier = 'gold', className = '', celebrate = 0 }) {
  const t = TIERS[tier] || TIERS.gold;
  const id = `tr-${tier}`;
  const on = celebrate > 0;
  return (
    <div className={`trophy trophy--${tier} ${on ? 'trophy--celebrate' : ''} ${className}`} aria-hidden="true">
      {/* key restarts the CSS animations each time `celebrate` changes */}
      <svg key={celebrate} viewBox="0 0 160 180" focusable="false">
        <defs>
          <linearGradient id={`${id}-cup`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={t.a} /><stop offset=".55" stopColor={t.b} /><stop offset="1" stopColor={t.c} />
          </linearGradient>
          <linearGradient id={`${id}-base`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3B4A8C" /><stop offset="1" stopColor="#222E63" />
          </linearGradient>
          <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".85" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${id}-clip`}><path d="M38 24 H122 V58 Q122 106 80 112 Q38 106 38 58 Z" /></clipPath>
          <radialGradient id={`${id}-glow`} cx=".5" cy=".5" r=".5">
            <stop offset="0" stopColor={t.glow} stopOpacity=".55" /><stop offset="1" stopColor={t.glow} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle className="trophy-glow" cx="80" cy="82" r="74" fill={`url(#${id}-glow)`} />
        <g className="trophy-body">
          {/* handles */}
          <path d="M40 40 H22 q-4 0 -4 5 q1 30 30 38" fill="none" stroke={t.b} strokeWidth="8" strokeLinecap="round" />
          <path d="M120 40 H138 q4 0 4 5 q-1 30 -30 38" fill="none" stroke={t.b} strokeWidth="8" strokeLinecap="round" />
          {/* cup */}
          <path d="M38 24 H122 V58 Q122 106 80 112 Q38 106 38 58 Z" fill={`url(#${id}-cup)`} />
          <path d="M48 30 H62 V60 Q62 90 54 98 Q46 84 46 58 Z" fill="#fff" opacity=".35" />
          <rect x="34" y="18" width="92" height="12" rx="6" fill={t.a} />
          {on && <g clipPath={`url(#${id}-clip)`}><rect className="trophy-shine" x="20" y="14" width="30" height="104" fill={`url(#${id}-shine)`} /></g>}
          {/* stem + base */}
          <rect x="70" y="110" width="20" height="22" fill={t.c} />
          <rect x="58" y="130" width="44" height="10" rx="4" fill={t.b} />
          <rect x="46" y="140" width="68" height="20" rx="6" fill={`url(#${id}-base)`} />
          <rect x="60" y="146" width="40" height="8" rx="3" fill={t.a} opacity=".9" />
          {/* star */}
          <path d="M80 42 l7.4 15 16.6 2.4 -12 11.7 2.8 16.5 -14.8 -7.8 -14.8 7.8 2.8 -16.5 -12 -11.7 16.6 -2.4 Z" fill="#fff" opacity=".95" />
        </g>
        {on && (
          <g className="trophy-burst" fill={t.a}>
            {Array.from({ length: 12 }, (_, k) => <circle key={k} cx="80" cy="62" r={k % 2 ? 3 : 4.5} style={{ '--a': `${k * 30}deg` }} />)}
          </g>
        )}
        <g className="trophy-spark" fill={t.a}>
          <path className="s1" d="M20 20 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" />
          <path className="s2" d="M140 14 l2.4 6 6 2.4 -6 2.4 -2.4 6 -2.4 -6 -6 -2.4 6 -2.4 Z" />
          <path className="s3" d="M146 96 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" />
        </g>
      </svg>
    </div>
  );
}
