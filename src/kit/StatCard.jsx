import React, { useMemo } from 'react';
import { splitNumeric, stagger, useCountUp, useInView } from './motion.js';
import { StatSkeleton } from './LoadingSkeleton.jsx';
import { AnimatedProgressBar } from './AnimatedProgressBar.jsx';

/**
 * Dynamic statistic. Same props as the original `Stat`, plus a few optional extras.
 *
 *   <StatCard icon={Trophy} label="Exams completed" value={12} tone="orange" index={1} />
 *   <StatCard icon={CheckCircle2} label="Average score" value="82%" tone="green" />   // counts up to 82, keeps the "%"
 *   <StatCard loading />                                                              // skeleton, same footprint
 *   <StatCard label="Learning progress" value="60%" progress={{ value: 60, tone: 'success' }} />  // adds a progress bar
 *
 * tone: blue | orange | green | purple | turquoise | yellow
 * Numeric values (and numeric prefixes like "3/5" or "82%") count up when
 * they scroll into view; "—" and other text render as-is. Screen readers get
 * the final value immediately, never the in-between numbers.
 */
export function StatCard({ icon: Icon, label, value, tone = 'blue', hint, progress, loading = false, index = 0, className = '' }) {
  const parsed = useMemo(() => splitNumeric(value), [value]);
  const [ref, seen] = useInView({ threshold: 0.3 });
  const n = useCountUp(parsed ? parsed.num : 0, { enabled: seen && !!parsed });

  if (loading) return <StatSkeleton />;

  const shown = parsed ? `${n.toFixed(parsed.decimals)}${parsed.suffix}` : String(value ?? '—');
  return (
    <div ref={ref} className={`card stat-card stat-card--anim anim-fade-up ${progress ? 'stat-card--progress' : ''} ${className}`} style={stagger(index)}>
      <div className={`stat-icon ${tone}`}>{Icon && <Icon size={20} aria-hidden="true" />}</div>
      <div>
        <span>{label}</span>
        <b>
          <span className="stat-num" aria-hidden="true">{shown}</span>
          <span className="sr-only">{String(value ?? '—')}</span>
        </b>
        {progress && <AnimatedProgressBar size="sm" value={progress.value} tone={progress.tone} aria-label={progress.label || label} />}
        {hint && <small className="stat-hint">{hint}</small>}
      </div>
    </div>
  );
}
