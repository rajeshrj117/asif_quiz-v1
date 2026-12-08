import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, ChevronRight, Trophy, Zap } from 'lucide-react';
import { AnimatedButton, Mascot, Skeleton, stagger } from './ui.jsx';

/* Time-of-day wording, kept simple and friendly. */
const partOfDay = (d) => {
  const h = d.getHours();
  if (h < 5) return 'Still up?';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

/**
 * Student dashboard welcome section.
 *
 *   <WelcomeSection user={user} categories={categories} loading={!catsReady}
 *                   completed={myResults.length} onStart={(id) => …} onBrowse={() => …} />
 *
 * Shows: personalised greeting (the signed-in student's real name), a friendly message,
 * today's date, a mascot and quick access to examinations.
 */
export default function WelcomeSection({ user, categories = [], loading = false, completed = 0, onStart, onBrowse }) {
  const [now, setNow] = useState(() => new Date());

  // Keep the date (and greeting) correct if the tab stays open past midnight.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const firstName = (user?.name || '').trim().split(/\s+/)[0] || '';
  const dateLabel = useMemo(
    () => now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    [now],
  );
  const isoDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const available = categories.filter((c) => c.questions > 0);
  const quick = available.slice(0, 4);
  const first = available[0];

  const message = completed
    ? 'Great to see you again! Pick up where you left off and keep your French moving forward.'
    : 'Welcome to your learning space! Choose an exam below whenever you feel ready. Every practice makes you stronger.';

  return (
    <section className="welcome-hero anim-fade-up" aria-labelledby="welcome-title">
      <div className="welcome-main">
        <div className="welcome-meta">
          <span className="welcome-eyebrow">{partOfDay(now).toUpperCase()} · STUDENT SPACE</span>
          <time className="welcome-date" dateTime={isoDate}><CalendarDays size={15} aria-hidden="true" /> {dateLabel}</time>
        </div>

        <h1 id="welcome-title">Bonjour{firstName ? `, ${firstName}` : ''}! <span aria-hidden="true">👋</span></h1>
        <p className="welcome-message">{message}</p>

        <div className="welcome-actions">
          {first && (
            <AnimatedButton variant="light" size="lg" iconRight={ArrowRight} onClick={() => onStart?.(first.id)}>
              {completed ? 'Continue practising' : 'Start an exam'}
            </AnimatedButton>
          )}
          <button type="button" className="welcome-completed" onClick={onBrowse} aria-label="Browse all examinations">
            <Trophy size={16} aria-hidden="true" />
            <span>{completed} {completed === 1 ? 'exam' : 'exams'} completed</span>
          </button>
        </div>

        <div className="welcome-quick" role="group" aria-labelledby="welcome-quick-title">
          <div className="welcome-quick-head">
            <b id="welcome-quick-title"><Zap size={15} aria-hidden="true" /> Quick access to examinations</b>
            {categories.length > quick.length && (
              <button type="button" className="welcome-link" onClick={onBrowse}>See all <ChevronRight size={14} aria-hidden="true" /></button>
            )}
          </div>

          {loading ? (
            <div className="welcome-chips" role="status" aria-label="Loading examinations">
              <Skeleton height={58} className="skeleton--md" style={{ width: '100%' }} />
              <Skeleton height={58} className="skeleton--md" style={{ width: '100%' }} />
            </div>
          ) : quick.length ? (
            <div className="welcome-chips">
              {quick.map((c, i) => (
                <button
                  type="button"
                  key={c.id}
                  className="welcome-chip anim-fade-up"
                  style={stagger(i + 2)}
                  onClick={() => onStart?.(c.id)}
                >
                  <span className={`welcome-chip-icon cat-${i % 6}`}><BookOpen size={18} aria-hidden="true" /></span>
                  <span className="welcome-chip-text">
                    <b>{c.name}</b>
                    <small>{c.questions} questions</small>
                  </span>
                  <ChevronRight className="welcome-chip-go" size={18} aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : (
            <p className="welcome-empty">New examinations are on their way. Check back soon!</p>
          )}
        </div>
      </div>

      <div className="welcome-art">
        <Mascot mood="hello" className="welcome-mascot" label="Friendly owl wearing a graduation cap and holding a book" />
      </div>
    </section>
  );
}
