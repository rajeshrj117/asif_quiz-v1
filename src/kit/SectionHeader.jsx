import React from 'react';
import { stagger } from './motion.js';

/**
 * Consistent heading for a section of a page. Replaces the hand-written
 * `<div className="section-title">…` blocks.
 *
 *   <SectionHeader title="Explore categories" description="Select a category to begin." />
 *   <SectionHeader icon={Trophy} eyebrow="PROGRESS" title="Achievements" action={<AnimatedButton variant="text">View all</AnimatedButton>} />
 *
 * `level` sets the heading element (2 → <h2>) so page outlines stay correct.
 */
export function SectionHeader({ title, description, eyebrow, icon: Icon, action, level = 2, index = 0, className = '' }) {
  const Heading = `h${level}`;
  return (
    <div className={`section-title section-header anim-fade-up ${className}`} style={stagger(index)}>
      <div className="section-header-main">
        {Icon && <span className="section-header-icon" aria-hidden="true"><Icon size={20} /></span>}
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <Heading>{title}</Heading>
          {description && <p>{description}</p>}
        </div>
      </div>
      {action && <div className="section-header-action">{action}</div>}
    </div>
  );
}
