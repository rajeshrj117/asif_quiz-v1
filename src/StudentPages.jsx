import React from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ClipboardList, Clock3, LogOut, Target, Trophy, Languages } from 'lucide-react';
import { AnimatedButton, EmptyState, PageTitle, SoundSettingsCard, Stat, stagger } from './ui.jsx';

/** Category cards — shared by the dashboard and "My Examinations". */
export function CategoryGrid({ categories, settings, onStart }) {
  return (
    <div className="student-category-grid">
      {categories.map((c, i) => (
        <div className="card card-hover student-category anim-fade-up" style={stagger(i)} key={c.id}>
          <div className={`cat-icon cat-${i % 6}`}><BookOpen size={21} /></div>
          <h3>{c.name}</h3>
          <p>{c.description || 'Practice and improve your skills.'}</p>
          <div className="card-meta"><span>{c.questions} questions</span><span><Clock3 size={14} /> {settings.examMinutes} min</span></div>
          <AnimatedButton block disabled={!c.questions} iconRight={c.questions ? ArrowRight : undefined} onClick={() => onStart(c.id)}>{c.questions ? 'Start practice' : 'Coming soon'}</AnimatedButton>
        </div>
      ))}
    </div>
  );
}

export function ExaminationsPage({ categories, settings, onStart }) {
  const available = categories.filter((c) => c.questions).length;
  return (
    <>
      <PageTitle eyebrow="PRACTICE" title="My Examinations" desc={categories.length ? `${available} of ${categories.length} categories are ready. Pick one to begin your examination.` : 'Choose a category to begin your examination.'} />
      {categories.length
        ? <CategoryGrid categories={categories} settings={settings} onStart={onStart} />
        : <div className="card"><EmptyState mascot="search" tone="orange" icon={ClipboardList} title="No examinations yet" description="New examinations will appear here as soon as they are published." /></div>}
    </>
  );
}

export function ProfilePage({ user, results, passMark, onResults }) {
  const taken = results.length;
  const avg = taken ? Math.round(results.reduce((n, r) => n + r.percent, 0) / taken) : 0;
  const best = taken ? Math.max(...results.map((r) => r.percent)) : 0;
  const passed = results.filter((r) => r.passed).length;
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

  return (
    <>
      <PageTitle eyebrow="ACCOUNT" title="My Profile" desc="Your account details and learning summary." />
      <section className="card profile-hero anim-fade-up">
        <span className="nav-avatar" aria-hidden="true">{initials}</span>
        <div>
          <h2>{user.name}</h2>
          <p>Student · @{user.username}</p>
        </div>
      </section>
      <div className="stat-grid">
        <Stat icon={ClipboardList} label="Exams taken" value={taken} tone="blue" index={0} />
        <Stat icon={Target} label="Average score" value={`${avg}%`} tone="purple" index={1} />
        <Stat icon={Trophy} label="Best score" value={`${best}%`} tone="orange" index={2} />
        <Stat icon={CheckCircle2} label={`Passed (${passMark}%+)`} value={passed} tone="green" index={3} />
      </div>
      <div className="profile-grid">
        <section className="card">
          <div className="card-head"><div><h3>Account details</h3><p>How you appear in ASIF</p></div></div>
          <dl className="info-list">
            <div className="info-row"><dt>Full name</dt><dd>{user.name}</dd></div>
            <div className="info-row"><dt>Username</dt><dd>@{user.username}</dd></div>
            <div className="info-row"><dt>Email</dt><dd>{user.email || 'Not provided'}</dd></div>
            <div className="info-row"><dt>Account type</dt><dd>Student</dd></div>
          </dl>
        </section>
        <section className="card">
          <div className="card-head"><div><h3>Your progress</h3><p>Based on your completed examinations</p></div></div>
          {taken
            ? <p className="muted">You have completed {taken} {taken === 1 ? 'examination' : 'examinations'} with an average of {avg}%. Keep it up!</p>
            : <p className="muted">You have not completed an examination yet. Your progress will appear here after your first one.</p>}
          <AnimatedButton variant="secondary" iconRight={ArrowRight} onClick={onResults}>View my results</AnimatedButton>
        </section>
      </div>
    </>
  );
}

export function StudentSettingsPage({ examLang, setExamLang, onSignOut }) {
  return (
    <>
      <PageTitle eyebrow="PREFERENCES" title="Settings" desc="Personalise how ASIF works for you." />
      <section className="card mb-4">
        <div className="card-head"><div><h3><Languages size={17} aria-hidden="true" style={{ verticalAlign: '-3px' }} /> Examinations</h3><p>Defaults used when you start a practice exam</p></div></div>
        <div className="settings-row">
          <div><label htmlFor="pref-lang">Examination language</label><small>You can still change it before each exam.</small></div>
          <select id="pref-lang" value={examLang} onChange={(e) => setExamLang(e.target.value)}>
            <option value="en">English</option>
            <option value="fr">Français</option>
          </select>
        </div>
      </section>
      <SoundSettingsCard />
      <section className="card">
        <div className="card-head"><div><h3>Account</h3><p>Finish your session on this device</p></div></div>
        <div className="settings-row">
          <div><b>Sign out</b><small>You will need to sign in again to continue.</small></div>
          <AnimatedButton variant="secondary" icon={LogOut} onClick={onSignOut}>Sign Out</AnimatedButton>
        </div>
      </section>
    </>
  );
}
