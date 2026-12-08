import React from 'react';
import { Award, Lock } from 'lucide-react';
import { stagger, useAfterMount } from './motion.js';

const R = 27;
const CIRC = 2 * Math.PI * R;

/**
 * Achievement medal. Unlocked = coloured medal with a one-off shine.
 * Locked = muted medal with a lock and (optionally) a progress ring.
 *
 *   <AchievementGrid>
 *     <AchievementBadge icon={Rocket} tier="bronze" title="First steps" description="Complete your first exam" unlocked />
 *     <AchievementBadge icon={Flame} tier="silver" title="On a roll" description="Complete 5 exams" progress={40} />
 *   </AchievementGrid>
 *
 * tier: bronze | silver | gold | special
 * isNew: plays the one-off "just unlocked" celebration (pop, glow ring, sparkle burst, NEW tag).
 * Pass `onClick` to make it a button (keyboard focusable, Enter/Space).
 * Status is conveyed in text ("Unlocked" / "Locked, 40% complete"), never by colour alone.
 */
export function AchievementBadge({
  icon: Icon = Award, title, description, tier = 'gold', unlocked = false,
  progress, meta, isNew = false, onClick, index = 0, className = '', ...rest
}) {
  const ready = useAfterMount();
  const p = progress == null ? null : Math.max(0, Math.min(100, progress));
  const showRing = !unlocked && p != null && p > 0;
  const Tag = onClick ? 'button' : 'div';
  const status = unlocked ? 'Unlocked' : showRing ? `Locked, ${Math.round(p)}% complete` : 'Locked';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`ach ach--${tier} ${unlocked ? 'is-unlocked' : 'is-locked'} ${onClick ? 'ach--interactive' : ''} ${unlocked && isNew ? 'ach--new' : ''} anim-pop ${className}`}
      style={stagger(index, 70)}
      {...rest}
    >
      <span className="ach-medal-wrap" aria-hidden="true">
        {showRing && (
          <svg className="ach-ring" viewBox="0 0 60 60">
            <circle className="ach-ring-track" cx="30" cy="30" r={R} />
            <circle className="ach-ring-fill" cx="30" cy="30" r={R} strokeDasharray={CIRC} strokeDashoffset={ready ? CIRC * (1 - p / 100) : CIRC} />
          </svg>
        )}
        <span className="ach-medal">
          {unlocked ? <Icon size={22} /> : <Lock size={20} />}
          {unlocked && isNew && <span className="ach-lock-ghost"><Lock size={20} /></span>}
          {unlocked && <span className="ach-shine" />}
        </span>
        {unlocked && isNew && <span className="ach-burst">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg` }} />)}</span>}
      </span>
      <span className="ach-text">
        <b>{title}</b>
        {description && <small>{description}</small>}
        <span className="ach-meta">{unlocked && isNew && <em className="ach-new-tag">NEW</em>}{meta || (unlocked ? 'Unlocked' : showRing ? `${Math.round(p)}%` : 'Locked')}</span>
        <span className="sr-only">{status}</span>
      </span>
    </Tag>
  );
}

/** Responsive grid wrapper. Give each badge role="listitem" if you want list semantics. */
export function AchievementGrid({ children, className = '' }) {
  return <div className={`ach-grid ${className}`} role="list">{children}</div>;
}
