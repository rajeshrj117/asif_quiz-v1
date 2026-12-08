import React from 'react';
import { stagger } from './motion.js';

/**
 * Premium gradient card.
 *
 *   <GradientCard tone="primary" icon={Trophy} eyebrow="YOUR PROGRESS" title="82% average"
 *                 action={<AnimatedButton variant="light">Keep going</AnimatedButton>}>
 *     <AnimatedProgressBar value={82} />
 *   </GradientCard>
 *
 * tone: primary | sunset | ocean | mint   (all keep white text readable)
 *
 * Passing `onClick` makes the whole card a button (role, Tab focus, Enter/Space).
 * Passing `href` renders a link. Don't put another button in `action` on a clickable card.
 */
export function GradientCard({
  tone = 'primary', icon: Icon, eyebrow, title, headingLevel = 3, children, action,
  onClick, href, index = 0, className = '', style, ...rest
}) {
  const interactive = !!(onClick || href);
  const Tag = href ? 'a' : 'div';
  const Heading = `h${headingLevel}`;

  const keyProps = onClick && !href ? {
    role: 'button',
    tabIndex: 0,
    onKeyDown: (e) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); }
    },
  } : {};

  return (
    <Tag
      className={`gcard gcard--${tone} anim-fade-up ${interactive ? 'gcard--interactive' : ''} ${className}`}
      style={{ ...stagger(index), ...style }}
      href={href}
      onClick={onClick}
      {...keyProps}
      {...rest}
    >
      <span className="gcard-sheen" aria-hidden="true" />
      {(Icon || eyebrow) && (
        <div className="gcard-head">
          {Icon && <span className="gcard-icon" aria-hidden="true"><Icon size={22} /></span>}
          {eyebrow && <span className="gcard-eyebrow">{eyebrow}</span>}
        </div>
      )}
      {title && <Heading className="gcard-title">{title}</Heading>}
      {children && <div className="gcard-body">{children}</div>}
      {action && <div className="gcard-action">{action}</div>}
    </Tag>
  );
}
