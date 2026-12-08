import React, { useMemo } from 'react';
import { splitNumeric, useCountUp } from './motion.js';

/**
 * A number that counts up from 0 when it first appears.
 *   <AnimatedNumber value={82} />            → 0 … 82
 *   <AnimatedNumber value="75%" />           → 0% … 75%
 *   <AnimatedNumber value="4m 35s" animate={false} />   → shown as-is
 * Non-numeric values ("—") render unchanged. Screen readers get the final value at once,
 * never the in-between numbers. Honors reduced motion (jumps straight to the value).
 */
export function AnimatedNumber({ value, duration = 1100, delay = 0, animate = true, className = '' }) {
  const parsed = useMemo(() => (animate ? splitNumeric(value) : null), [value, animate]);
  const [ready, setReady] = React.useState(!delay);
  React.useEffect(() => {
    if (!delay) return undefined;
    const t = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  const n = useCountUp(parsed ? parsed.num : 0, { duration, enabled: ready && !!parsed });
  if (!parsed) return <span className={className}>{String(value ?? '—')}</span>;
  return (
    <span className={className}>
      <span aria-hidden="true">{`${n.toFixed(parsed.decimals)}${parsed.suffix}`}</span>
      <span className="sr-only">{String(value)}</span>
    </span>
  );
}
