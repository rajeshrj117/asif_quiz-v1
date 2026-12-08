import React, { useId } from 'react';
import { clamp, useAfterMount, useInView } from './motion.js';

/**
 * Accessible progress bar that fills in smoothly when it appears and
 * whenever `value` changes. Built on the existing `.progress` styles.
 *
 *   <AnimatedProgressBar value={72} label="Course completion" showValue />
 *   <AnimatedProgressBar value={3} max={10} size="sm" aria-label="Question 3 of 10" />
 *   <AnimatedProgressBar />                         // no value → indeterminate
 *
 * size: sm | md | lg      tone: brand | success | warning | danger
 */
export function AnimatedProgressBar({
  value, max = 100, label, showValue = false, size = 'md', tone = 'brand',
  valueText, className = '', 'aria-label': ariaLabel,
}) {
  const id = useId();
  const indeterminate = value == null || Number.isNaN(value);
  const pct = indeterminate ? 0 : clamp((value / max) * 100, 0, 100);
  const [ref, inView] = useInView({ threshold: 0.1 });
  const mounted = useAfterMount();
  const width = mounted && inView ? pct : 0; // starts at 0 → the CSS width transition does the animating
  const done = pct >= 100;

  return (
    <div ref={ref} className={`pbar pbar--${size} pbar--${tone} ${className}`}>
      {(label || showValue) && (
        <div className="pbar-head">
          {label && <span id={id}>{label}</span>}
          {showValue && !indeterminate && <b>{Math.round(pct)}%</b>}
        </div>
      )}
      <div
        className="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={indeterminate ? undefined : value}
        aria-valuetext={indeterminate ? undefined : (valueText || `${Math.round(pct)}%`)}
        aria-labelledby={label ? id : undefined}
        aria-label={label ? undefined : (ariaLabel || 'Progress')}
      >
        <i
          className={`${indeterminate ? 'indeterminate' : ''} ${!indeterminate && !done ? 'is-active' : ''}`}
          style={indeterminate ? undefined : { width: `${width}%` }}
        />
      </div>
    </div>
  );
}
