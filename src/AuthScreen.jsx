import { Mascot } from './kit/index.js';
import React, { useState } from 'react';
import { api } from './api.js';
import { ArrowRight, GraduationCap, ShieldCheck, Headphones, Languages, Trophy, Eye, EyeOff, UserPlus, Lock, User, Mail } from 'lucide-react';

const CHIPS = [



];

export default function AuthScreen({ onAuth }) {
  const [role, setRole] = useState('student');
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reg, setReg] = useState({ name: '', username: '', email: '', password: '', confirm: '' });

  function pickRole(r) {
    setRole(r);
    setMode('signin');
    setError('');
    setShow(false);
  }

  async function signIn(e) {
    e.preventDefault();
    setError('');
    if (!name.trim() || !pass) return setError('Please enter your username and password.');
    setBusy(true);
    try {
      const r = await api.post('/auth/login', { username: name.trim(), password: pass, role });
      onAuth(r.user, r.features);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function register(e) {
    e.preventDefault();
    setError('');
    const fullName = reg.name.trim();
    const username = reg.username.trim();
    const email = reg.email.trim();
    if (fullName.length < 2) return setError('Please enter your full name.');
    if (!/^[A-Za-z0-9._-]{3,}$/.test(username))
      return setError('Username needs at least 3 characters (letters, numbers, . _ - only).');
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return setError('Please enter a valid email address.');
    if (reg.password.length < 8) return setError('Password must be at least 8 characters.');
    if (reg.password !== reg.confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      const r = await api.post('/auth/register', { name: fullName, username, email, password: reg.password });
      onAuth(r.user, r.features, `Welcome to ASIF, ${fullName.split(' ')[0]}! Your account is ready.`);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  const registering = mode === 'register' && role === 'student';

  return (
    <div className="auth-screen">
      <div className="auth-art" aria-hidden="true">
        <svg className="auth-rings" viewBox="0 0 600 600" fill="none">
          <circle cx="300" cy="300" r="120" />
          <circle cx="300" cy="300" r="190" />
          <circle cx="300" cy="300" r="260" />
          <circle cx="300" cy="300" r="330" />
        </svg>
        {CHIPS.map(([fr, en], i) => (
          <div key={fr} className={`auth-chip chip-${i}`}>
            <b>{fr}</b>
            <span>{en}</span>
          </div>
        ))}
      </div>

      <section className="auth-hero">
        <div className="auth-brand">
          <img src="/asif-logo.webp" alt="ASIF logo" />
          <div>
            <b>ASIF</b>
            <span>Association Sociale Internationale de France</span>
          </div>
        </div>
        <h1>Practise French.<br />Pass with confidence.</h1>
        <p>
          Timed practice exams in English or Français, every question read aloud, and instant feedback on your answers.
        </p>
        <ul className="auth-points">
          <li><span><Headphones size={20} /></span>Listen to every question</li>
          <li><span><Languages size={20} /></span>Study in English or Français</li>
          <li><span><Trophy size={20} /></span>Track your progress and results</li>
        </ul>
        <Mascot className="auth-mascot" mood="hello" />
      </section>

      <section className="auth-panel">
        <div className="login-card">
          <div className="auth-card-brand">
            <img src="/asif-logo.webp" alt="" />
            <b>ASIF</b>
          </div>

          <div className="login-heading">
            <span className="eyebrow">LEARNING &amp; EXAMINATION PORTAL</span>
            <h1>{registering ? 'Create your account' : 'Welcome back'}</h1>
            <p>
              {registering
                ? 'Register as a student to start practising for your French exams.'
                : role === 'admin'
                ? 'Administrator access: manage students, questions and results.'
                : 'Sign in to continue your learning journey.'}
            </p>
          </div>

          <div className="segmented segmented-fill role-switch" role="tablist">
            <button type="button" className={role === 'student' ? 'is-on' : ''} onClick={() => pickRole('student')}>
              <GraduationCap size={18} /> Student
            </button>
            <button type="button" className={role === 'admin' ? 'is-on' : ''} onClick={() => pickRole('admin')}>
              <ShieldCheck size={18} /> Admin
            </button>
          </div>

          {!registering && (
            <form onSubmit={signIn} className="form">
              <label htmlFor="lg-user">Username or email</label>
              <div className="field">
                <User size={18} />
                <input id="lg-user" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter your username" autoComplete="username" />
              </div>
              <label htmlFor="lg-pass">Password</label>
              <div className="field">
                <Lock size={18} />
                <input id="lg-pass" type={show ? 'text' : 'password'} value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Enter password" autoComplete="current-password" />
                <button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {error && <div className="alert alert-danger" role="alert">{error}</div>}
              <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Signing in…' : <>Sign in <ArrowRight size={18} /></>}</button>
            </form>
          )}

          {registering && (
            <form onSubmit={register} className="form">
              <label htmlFor="rg-name">Full name</label>
              <div className="field"><User size={18} /><input id="rg-name" value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} placeholder="e.g. Priya Raman" autoComplete="name" /></div>
              <div className="form-row">
                <div>
                  <label htmlFor="rg-user">Username</label>
                  <div className="field"><User size={18} /><input id="rg-user" value={reg.username} onChange={(e) => setReg({ ...reg, username: e.target.value })} placeholder="Choose a username" autoComplete="username" /></div>
                </div>
                <div>
                  <label htmlFor="rg-mail">Email (optional)</label>
                  <div className="field"><Mail size={18} /><input id="rg-mail" type="email" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} placeholder="you@email.com" autoComplete="email" /></div>
                </div>
              </div>
              <div className="form-row">
                <div>
                  <label htmlFor="rg-pass">Password</label>
                  <div className="field"><Lock size={18} /><input id="rg-pass" type={show ? 'text' : 'password'} value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} placeholder="Min. 8 characters" autoComplete="new-password" /></div>
                </div>
                <div>
                  <label htmlFor="rg-conf">Confirm password</label>
                  <div className="field">
                    <Lock size={18} /><input id="rg-conf" type={show ? 'text' : 'password'} value={reg.confirm} onChange={(e) => setReg({ ...reg, confirm: e.target.value })} placeholder="Repeat password" autoComplete="new-password" />
                    <button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide passwords' : 'Show passwords'}>
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              </div>
              {error && <div className="alert alert-danger" role="alert">{error}</div>}
              <button className="btn btn-primary btn-block btn-lg" disabled={busy}><UserPlus size={18} /> {busy ? 'Creating…' : 'Create my account'}</button>
            </form>
          )}

          {role === 'student' && (
            <p className="auth-switch">
              {registering ? 'Already registered?' : 'New student?'}{' '}
              <button type="button" onClick={() => { setMode(registering ? 'signin' : 'register'); setError(''); }}>
                {registering ? 'Sign in' : 'Create an account'}
              </button>
            </p>
          )}

    
          <p className="login-foot">© {new Date().getFullYear()} ASIF · Association Sociale Internationale de France</p>
        </div>
      </section>
    </div>
  );
}
