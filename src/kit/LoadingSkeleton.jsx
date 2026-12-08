import React from 'react';
import { stagger } from './motion.js';

/** One shimmering block. Compose these for custom placeholders. */
export function Skeleton({ width, height, circle = false, className = '', style }) {
  return (
    <span
      className={`skeleton ${circle ? 'skeleton--circle' : ''} ${className}`}
      style={{ width, height, ...style }}
      aria-hidden="true"
    />
  );
}

const LINE_WIDTHS = ['100%', '94%', '82%', '90%'];

function Lines({ lines = 3 }) {
  return (
    <div className="skeleton-stack">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={12} width={i === lines - 1 && lines > 1 ? '58%' : LINE_WIDTHS[i % LINE_WIDTHS.length]} />
      ))}
    </div>
  );
}

/** Matches the layout of <StatCard> so nothing jumps when data arrives. */
export function StatSkeleton() {
  return (
    <div className="card stat-card" aria-hidden="true">
      <Skeleton width={42} height={42} className="skeleton--md" />
      <div><Skeleton width={90} height={11} /><Skeleton width={56} height={24} /></div>
    </div>
  );
}

const DEFAULT_WRAPPER = { stat: 'stat-grid', card: 'student-category-grid skeleton-grid', row: 'skeleton-list', table: 'skeleton-list', text: '', rect: '' };

/**
 * Consistent loading placeholder. Announces itself once to screen readers.
 *
 *   <LoadingSkeleton variant="stat" count={4} />     stat-card row (uses the existing .stat-grid)
 *   <LoadingSkeleton variant="card" count={3} />     category / content cards
 *   <LoadingSkeleton variant="row" count={5} />      list rows (avatar + two lines + pill)
 *   <LoadingSkeleton variant="table" count={6} />    table rows
 *   <LoadingSkeleton variant="text" lines={3} />     paragraph
 *   <LoadingSkeleton variant="rect" height={180} />  image / chart
 */
export function LoadingSkeleton({ variant = 'text', count, lines = 3, width = '100%', height = 120, label = 'Loading…', className = '' }) {
  const n = count ?? (variant === 'stat' ? 4 : variant === 'card' ? 3 : variant === 'row' ? 4 : 5);
  const items = Array.from({ length: n }, (_, i) => i);
  let body;

  if (variant === 'stat') {
    body = items.map((i) => <div key={i} className="anim-fade-in" style={stagger(i)}><StatSkeleton /></div>);
  } else if (variant === 'card') {
    body = items.map((i) => (
      <div key={i} className="card skeleton-card anim-fade-in" style={stagger(i)} aria-hidden="true">
        <Skeleton width={42} height={42} className="skeleton--md" />
        <Skeleton width="60%" height={18} />
        <Lines lines={2} />
        <Skeleton width="100%" height={40} className="skeleton--md" />
      </div>
    ));
  } else if (variant === 'row') {
    body = items.map((i) => (
      <div key={i} className="skeleton-row anim-fade-in" style={stagger(i, 40)} aria-hidden="true">
        <Skeleton width={34} height={34} circle />
        <div className="skeleton-stack grow"><Skeleton width="45%" height={13} /><Skeleton width="28%" height={10} /></div>
        <Skeleton width={56} height={22} className="skeleton--pill" />
      </div>
    ));
  } else if (variant === 'table') {
    body = items.map((i) => (
      <div key={i} className="skeleton-table-row anim-fade-in" style={stagger(i, 40)} aria-hidden="true">
        <Skeleton height={13} /><Skeleton height={13} width="70%" /><Skeleton height={13} width="50%" /><Skeleton height={22} width={64} className="skeleton--pill" />
      </div>
    ));
  } else if (variant === 'rect') {
    body = <Skeleton width={width} height={height} className="skeleton--md" />;
  } else {
    body = <Lines lines={lines} />;
  }

  return (
    <div className={`${DEFAULT_WRAPPER[variant] ?? ''} ${className}`.trim()} role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {body}
    </div>
  );
}
