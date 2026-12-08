import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard, ClipboardList, Trophy, Award, UserRound, Settings, LogOut,
  ChevronLeft, ChevronRight, Ellipsis, FolderOpen, BookOpen, Users, Upload, Clock3,
} from 'lucide-react';

/* ==========================================================
   ASIF navigation — one config, three presentations:
     desktop (> 1100px)   collapsible sidebar (expanded ⇄ compact)
     tablet  (761–1100)   compact icon rail
     mobile  (≤ 760px)    fixed bottom tab bar (+ "More" sheet)
   Styles live in navigation.css and key off  .app-shell[data-nav].
   ========================================================== */

/** `mobile: true` items get a tab in the bottom bar; the rest go into "More". */
export const STUDENT_NAV = [
  { id: 'dashboard', label: 'My Dashboard', short: 'Dashboard', icon: LayoutDashboard, mobile: true },
  { id: 'exams', label: 'My Examinations', short: 'Exams', icon: ClipboardList, mobile: true },
  { id: 'history', label: 'My Results', short: 'Results', icon: Trophy, mobile: true },
  { id: 'achievements', label: 'Achievements', short: 'Achievements', tiny: 'Badges', icon: Award, mobile: true },
  { id: 'profile', label: 'My Profile', short: 'Profile', icon: UserRound },
  { id: 'settings', label: 'Settings', short: 'Settings', icon: Settings },
];

export const ADMIN_NAV = [
  { id: 'dashboard', label: 'Overview', short: 'Overview', icon: LayoutDashboard, mobile: true },
  { id: 'categories', label: 'Categories', short: 'Categories', icon: FolderOpen, mobile: true },
  { id: 'questions', label: 'Question bank', short: 'Questions', icon: BookOpen, mobile: true },
  { id: 'students', label: 'Students', short: 'Students', icon: Users, mobile: true },
  { id: 'upload', label: 'Upload Excel', short: 'Upload', icon: Upload },
  { id: 'settings', label: 'Exam settings', short: 'Settings', icon: Clock3 },
];

/* ---------- viewport + persisted collapse preference ---------- */
const MQ_MOBILE = '(max-width: 760px)';
const MQ_TABLET = '(min-width: 761px) and (max-width: 1100px)';
const STORE_KEY = 'asif.nav.collapsed';

const readPref = () => { try { return localStorage.getItem(STORE_KEY) === '1'; } catch { return false; } };
const writePref = (v) => { try { localStorage.setItem(STORE_KEY, v ? '1' : '0'); } catch { /* storage unavailable */ } };

const viewport = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return 'desktop';
  if (window.matchMedia(MQ_MOBILE).matches) return 'mobile';
  if (window.matchMedia(MQ_TABLET).matches) return 'tablet';
  return 'desktop';
};

/**
 * Returns the nav presentation for the current viewport:
 *   mode: 'expanded' | 'compact' | 'bottom'
 * plus the collapse state/toggle (only meaningful on desktop).
 */
export function useNavMode() {
  const [vp, setVp] = useState(viewport);
  const [collapsed, setCollapsed] = useState(readPref);

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const lists = [window.matchMedia(MQ_MOBILE), window.matchMedia(MQ_TABLET)];
    const update = () => setVp(viewport());
    lists.forEach((l) => l.addEventListener('change', update));
    return () => lists.forEach((l) => l.removeEventListener('change', update));
  }, []);

  const toggle = useCallback(() => setCollapsed((c) => { writePref(!c); return !c; }), []);
  const mode = vp === 'mobile' ? 'bottom' : vp === 'tablet' || collapsed ? 'compact' : 'expanded';
  return { mode, canToggle: vp === 'desktop', collapsed, toggle };
}

/* ---------- small helpers ---------- */
const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || '?';

function Avatar({ name, className = '' }) {
  return <span className={`nav-avatar ${className}`} aria-hidden="true">{initials(name)}</span>;
}

/* ==========================================================
   Sidebar (desktop expanded/compact + tablet rail)
   ========================================================== */
function Sidebar({ items, activeId, locked, user, roleLabel, onNavigate, onSignOut, canToggle, collapsed, toggle, compact }) {
  const hasProfile = items.some((i) => i.id === 'profile');
  const Profile = hasProfile ? 'button' : 'div';
  const profileProps = hasProfile
    ? { type: 'button', onClick: () => onNavigate('profile'), disabled: locked, 'aria-current': activeId === 'profile' ? 'page' : undefined, 'aria-label': `${user.name}, ${roleLabel}. Open my profile` }
    : {};

  return (
    <aside className="side" aria-label="Sidebar">
      <div className="side-top">
        <div className="side-brand">
          <img src="/asif-logo.webp" alt="ASIF" />
          <div className="side-brand-text"><b>ASIF</b><small>EXAM PORTAL</small></div>
        </div>
        {canToggle && (
          <button type="button" className="side-toggle" onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      <div className="side-profile-wrap" data-tip={compact ? user.name : undefined}>
        <Profile className={`side-profile ${activeId === 'profile' ? 'is-active' : ''}`} {...profileProps}>
          <span className="side-profile-avatar"><Avatar name={user.name} /><i className="nav-presence" aria-hidden="true" /></span>
          <span className="side-profile-text">
            <b>{user.name}</b>
            <small>{roleLabel}{user.username ? ` · @${user.username}` : ''}</small>
          </span>
        </Profile>
      </div>

      <nav className="side-nav" aria-label="Main">
        <span className="side-section" aria-hidden="true">{compact ? '' : 'MENU'}</span>
        <ul>
          {items.map(({ id, label, icon: Icon }) => {
            const active = activeId === id;
            return (
              <li key={id} data-tip={compact ? label : undefined}>
                <button type="button" className={`nav-item ${active ? 'is-active' : ''}`} disabled={locked} aria-current={active ? 'page' : undefined} aria-label={compact ? label : undefined} onClick={() => onNavigate(id)}>
                  <span className="nav-icon"><Icon size={19} strokeWidth={2.1} aria-hidden="true" /></span>
                  <span className="nav-label">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="side-foot">
        <div data-tip={compact ? 'Sign Out' : undefined}>
          <button type="button" className="nav-item nav-signout" onClick={onSignOut} aria-label={compact ? 'Sign Out' : undefined}>
            <span className="nav-icon"><LogOut size={19} strokeWidth={2.1} aria-hidden="true" /></span>
            <span className="nav-label">Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

/* ==========================================================
   Bottom tab bar (mobile) + "More" sheet
   ========================================================== */
function BottomBar({ items, activeId, user, roleLabel, onNavigate, onSignOut }) {
  const tabs = items.filter((i) => i.mobile);
  const more = items.filter((i) => !i.mobile);
  const [open, setOpen] = useState(false);
  const moreBtn = useRef(null);
  const sheet = useRef(null);
  const moreActive = more.some((i) => i.id === activeId);

  const close = useCallback((restore = true) => { setOpen(false); if (restore) moreBtn.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return undefined;
    sheet.current?.querySelector('button')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { // keep focus inside the dialog
        const f = [...sheet.current.querySelectorAll('button:not(:disabled)')];
        if (!f.length) return;
        const first = f[0]; const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, close]);

  const go = (id) => { setOpen(false); onNavigate(id); };

  return (
    <>
      <nav className="bnav" aria-label="Main">
        <ul style={{ '--n': tabs.length + (more.length ? 1 : 0) }}>
          {tabs.map(({ id, label, short, tiny, icon: Icon }) => {
            const active = activeId === id;
            return (
              <li key={id}>
                <button type="button" className={`bnav-item ${active ? 'is-active' : ''}`} aria-label={label} aria-current={active ? 'page' : undefined} onClick={() => onNavigate(id)}>
                  <span className="bnav-icon"><Icon size={22} strokeWidth={active ? 2.4 : 2} aria-hidden="true" /></span>
                  <span className="bnav-label" aria-hidden="true">{tiny ? <><span className="bnav-full">{short}</span><span className="bnav-tiny">{tiny}</span></> : short}</span>
                </button>
              </li>
            );
          })}
          {more.length > 0 && (
            <li>
              <button ref={moreBtn} type="button" className={`bnav-item ${moreActive || open ? 'is-active' : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <span className="bnav-icon"><Ellipsis size={22} strokeWidth={moreActive ? 2.4 : 2} aria-hidden="true" /></span>
                <span className="bnav-label">More</span>
              </button>
            </li>
          )}
        </ul>
      </nav>

      {open && (
        <>
          <div className="msheet-backdrop" onClick={() => close()} />
          <div className="msheet" ref={sheet} role="dialog" aria-modal="true" aria-label="More options">
            <span className="msheet-grabber" aria-hidden="true" />
            <div className="msheet-user">
              <Avatar name={user.name} className="nav-avatar--lg" />
              <div><b>{user.name}</b><small>{roleLabel}{user.username ? ` · @${user.username}` : ''}</small></div>
            </div>
            <ul>
              {more.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <button type="button" className={`msheet-item ${activeId === id ? 'is-active' : ''}`} aria-current={activeId === id ? 'page' : undefined} onClick={() => go(id)}>
                    <span className="msheet-icon"><Icon size={20} aria-hidden="true" /></span>{label}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="msheet-item msheet-signout" onClick={() => { setOpen(false); onSignOut(); }}>
                  <span className="msheet-icon"><LogOut size={20} aria-hidden="true" /></span>Sign Out
                </button>
              </li>
            </ul>
          </div>
        </>
      )}
    </>
  );
}

/* ==========================================================
   Public component — renders the right presentation for `mode`
   ========================================================== */
export default function Navigation({ mode, items, activeId, locked, user, isAdmin, onNavigate, onSignOut, canToggle, collapsed, toggle }) {
  const roleLabel = isAdmin ? 'Administrator' : 'Student';
  if (mode === 'bottom') {
    return locked ? null : <BottomBar items={items} activeId={activeId} user={user} roleLabel={roleLabel} onNavigate={onNavigate} onSignOut={onSignOut} />;
  }
  return <Sidebar items={items} activeId={activeId} locked={locked} user={user} roleLabel={roleLabel} onNavigate={onNavigate} onSignOut={onSignOut} canToggle={canToggle} collapsed={collapsed} toggle={toggle} compact={mode === 'compact'} />;
}
