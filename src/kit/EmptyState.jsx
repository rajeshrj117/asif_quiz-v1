import React from 'react';
import { Inbox } from 'lucide-react';
import { Mascot } from './Mascot.jsx';

/**
 * Friendly "nothing here yet" screen with a gently floating icon.
 *
 *   <EmptyState icon={SearchX} title="No matches" description="Try a different search." />
 *   <EmptyState icon={Trophy} tone="orange" title="No results yet"
 *               description="Complete an exam and it will appear here."
 *               action={<AnimatedButton icon={Play}>Start practice</AnimatedButton>} />
 *
 * tone: blue | orange | green | purple | turquoise
 * compact: tighter padding for use inside cards and tables.
 * mascot: a Mascot mood (hello | cheer | smile | cozy | search | idea). Shows the owl instead of the icon.
 *   <EmptyState mascot="search" title="No matches" description="Try a different search." />
 */
export function EmptyState({ icon: Icon = Inbox, title, description, action, tone = 'blue', compact = false, mascot, className = '' }) {
  return (
    <div className={`empty-state empty-state--${tone} ${compact ? 'empty-state--compact' : ''} ${mascot ? 'empty-state--mascot' : ''} anim-fade-up ${className}`}>
      {mascot
        ? <Mascot mood={mascot} size={compact ? 92 : 124} />
        : <div className="empty-state-art" aria-hidden="true"><Icon size={compact ? 22 : 30} /></div>}
      {title && <p className="empty-state-title">{title}</p>}
      {description && <p className="empty-state-desc">{description}</p>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}
