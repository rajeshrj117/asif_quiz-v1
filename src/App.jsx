import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AuthScreen from './AuthScreen.jsx';
import StudentsPage from './StudentsPage.jsx';
import QuestionBank from './QuestionBank.jsx';
import UploadPage from './UploadPage.jsx';
import { AdminDashboard, CategoriesPage, SettingsPage } from './AdminPages.jsx';
import WelcomeSection from './WelcomeSection.jsx';
import StatisticsCards from './StatisticsCards.jsx';
import LearningStreak from './LearningStreak.jsx';
import AchievementsSection from './AchievementsSection.jsx';
import Result from './ResultPage.jsx';
import { getSubmitToast } from './encouragement.js';
import { sound } from './sound.js';
import Navigation, { STUDENT_NAV, ADMIN_NAV, useNavMode } from './Navigation.jsx';
import { CategoryGrid, ExaminationsPage, ProfilePage, StudentSettingsPage } from './StudentPages.jsx';
import AudioBar, { stopSpeech } from './AudioBar.jsx';
import { api } from './api.js';
import { PageTitle, EmptyState, SectionHeader, AnimatedButton, AnimatedProgressBar, GradientCard, Mascot, ToastViewport, SoundToggle, useToasts, stagger } from './ui.jsx';
import { BookOpen, FolderOpen, Clock3, Headphones, Languages, Trophy, CheckCircle2, Play, ArrowRight, ChevronLeft, ChevronRight, Rocket } from 'lucide-react';

const DEFAULT_SETTINGS = { examMinutes: 15, defaultQuestionSeconds: 30, passMark: 50, autoAdvance: true };
const fmt = (s) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [features, setFeatures] = useState({ ai: false });
  const [page, setPage] = useState('dashboard');
  const navMode = useNavMode();
  const { toasts, toast, dismiss } = useToasts();
  const [categories, setCategories] = useState([]);
  const [catsReady, setCatsReady] = useState(false);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [stats, setStats] = useState(null);
  const [myResults, setMyResults] = useState([]);
  const [resultsReady, setResultsReady] = useState(false);
  const [resultsOk, setResultsOk] = useState(true);
  const [qbFilter, setQbFilter] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [examLang, setExamLangState] = useState(() => { try { return localStorage.getItem('asif.examLang') === 'fr' ? 'fr' : 'en'; } catch { return 'en'; } });
  const setExamLang = useCallback((l) => { setExamLangState(l); try { localStorage.setItem('asif.examLang', l); } catch { /* storage unavailable */ } }, []);
  const [exam, setExam] = useState(null); // { id, questions, category, ... }
  const [answers, setAnswers] = useState({});
  const [current, setCurrent] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [qRemaining, setQRemaining] = useState(0);
  const [activeResult, setActiveResult] = useState(null);
  const [resultJustSubmitted, setResultJustSubmitted] = useState(false); // true only for the result the server just confirmed after "Submit"
  const [busy, setBusy] = useState(false);
  const answersRef = useRef({});
  const submitting = useRef(false);

  const isAdmin = user?.role === 'admin';
  const examQs = exam?.questions || [];

  /* ---------- data loading ---------- */
  const reload = useCallback(async () => {
    try {
      const [cats, st] = await Promise.all([api.get('/categories'), api.get('/settings')]);
      setCategories(cats); setSettings(st);
    } catch (e) { if (e.status !== 401) toast.error(e.message); } finally { setCatsReady(true); }
  }, [toast]);

  const loadRole = useCallback(async (u) => {
    if (u.role === 'admin') api.get('/stats').then(setStats).catch(() => {});
    else api.get('/exams/mine').then((r) => { setMyResults(r); setResultsOk(true); }).catch(() => setResultsOk(false)).finally(() => setResultsReady(true));
  }, []);

  const afterLogin = useCallback((u, f, msg) => {
    setUser(u); setFeatures(f || { ai: false }); setPage('dashboard');
    if (msg) toast(msg);
  }, [toast]);

  useEffect(() => {
    api.get('/auth/me').then((r) => afterLogin(r.user, r.features)).catch(() => {}).finally(() => setBooting(false));
  }, [afterLogin]);

  useEffect(() => { if (user) { reload(); loadRole(user); } }, [user, reload, loadRole]);
  useEffect(() => { if (user && page === 'dashboard') loadRole(user); }, [page, user, loadRole]);

  useEffect(() => {
    const out = () => { setUser(null); setExam(null); toast.warning('Your session has expired. Please sign in again.'); };
    window.addEventListener('asif:unauthorized', out);
    return () => window.removeEventListener('asif:unauthorized', out);
  }, [toast]);

  /* ---------- exam timers ---------- */
  useEffect(() => {
    if (page !== 'exam') return;
    const t = setInterval(() => { setRemaining((v) => Math.max(v - 1, 0)); setQRemaining((v) => Math.max(v - 1, 0)); }, 1000);
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => { clearInterval(t); window.removeEventListener('beforeunload', warn); };
  }, [page]);

  useEffect(() => { if (page === 'exam' && exam && remaining === 0) finishExam(); /* eslint-disable-next-line */ }, [remaining, page]);

  useEffect(() => {
    if (page === 'exam' && qRemaining === 0 && settings.autoAdvance && current < examQs.length - 1) {
      const n = current + 1;
      setCurrent(n);
      setQRemaining(examQs[n].time || settings.defaultQuestionSeconds);
    }
    // eslint-disable-next-line
  }, [qRemaining, page]);

  /* ---------- actions ---------- */
  async function logout() {
    stopSpeech();
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    setUser(null); setPage('dashboard'); setExam(null); setStats(null); setMyResults([]); setResultsReady(false);
  }

  async function startExam() {
    const cat = categories.find((c) => c.id === selectedCategory);
    if (!cat || !cat.questions) return toast.info('No questions available in this category yet');
    setBusy(true);
    try {
      const ex = await api.post('/exams/start', { category_id: cat.id, language: examLang });
      answersRef.current = {}; submitting.current = false;
      setExam(ex); setAnswers({}); setCurrent(0);
      setRemaining(ex.examSeconds);
      setQRemaining(ex.questions[0]?.time || ex.defaultQuestionSeconds);
      setPage('exam');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }

  async function finishExam() {
    if (submitting.current || !exam) return;
    submitting.current = true;
    stopSpeech();
    setBusy(true);
    try {
      const result = await api.post(`/exams/${exam.id}/submit`, { answers: answersRef.current });
      setActiveResult(result); setResultJustSubmitted(true); setExam(null); setPage('result');
      sound.play('complete'); // only reached once the server has confirmed and returned the result
      toast.success(getSubmitToast(result.percent).message, { title: getSubmitToast(result.percent).title, silent: true }); // the fanfare already covers this
    } catch (e) { submitting.current = false; toast.error(e.message); } finally { setBusy(false); }
  }

  const choose = (i) => { sound.play('select'); answersRef.current = { ...answersRef.current, [current]: i }; setAnswers(answersRef.current); };
  const goTo = (n) => { setCurrent(n); setQRemaining(examQs[n].time || exam.defaultQuestionSeconds); };

  async function openResult(id) {
    try { const res = await api.get(`/exams/${id}`); setActiveResult(res); setResultJustSubmitted(false); setPage('result'); } catch (e) { toast.error(e.message); }
  }
  const goQuestions = (f) => { setQbFilter(f); setPage('questions'); };

  const navItems = isAdmin ? ADMIN_NAV : STUDENT_NAV;
  // Pages that belong to a nav section keep that section highlighted.
  const activeNav = ({ start: 'exams', exam: 'exams', result: isAdmin ? 'students' : 'history' })[page] || page;
  const navigate = (id) => { setPage(id); window.scrollTo?.({ top: 0 }); };

  const myAvg = useMemo(() => (myResults.length ? Math.round(myResults.reduce((n, r) => n + r.percent, 0) / myResults.length) : 0), [myResults]);
  const totalAvailable = categories.reduce((n, c) => n + c.questions, 0);
  const nextCategory = categories.find((c) => c.questions);
  const toastEl = <ToastViewport toasts={toasts} onDismiss={dismiss} />;

  if (booting) return <div className="splash"><img src="/asif-logo.webp" alt="ASIF" /></div>;
  if (!user) return <><AuthScreen onAuth={afterLogin} />{toastEl}</>;

  const selCat = categories.find((c) => c.id === selectedCategory);
  const titles = { exam: 'Examination', result: 'Exam result', start: 'Start practice' };

  return (
    <div className="app-shell" data-nav={navMode.mode} data-locked={page === 'exam'}>
      <Navigation
        {...navMode}
        items={navItems}
        activeId={activeNav}
        locked={page === 'exam'}
        user={user}
        isAdmin={isAdmin}
        onNavigate={navigate}
        onSignOut={logout}
      />
      <main className="main">
        <header className="topbar">
          <div className="topbar-title">
            <img className="topbar-logo" src="/asif-logo.webp" alt="" />
            <div><span className="crumb">ASIF /</span> <b>{navItems.find((n) => n.id === activeNav)?.label || titles[page]}</b></div>
          </div>
          <div className="top-right"><SoundToggle /><span className="online-dot" /> {isAdmin ? 'Administrator' : 'Student'} <div className="avatar top-avatar">{user.name?.[0]}</div></div>
        </header>
        <div className="content">
          {page === 'dashboard' && isAdmin && <AdminDashboard stats={stats} categories={categories} setPage={setPage} onReview={goQuestions} />}
          {page === 'categories' && isAdmin && <CategoriesPage categories={categories} reload={() => { reload(); loadRole(user); }} setNotice={toast} />}
          {page === 'questions' && isAdmin && <QuestionBank key={JSON.stringify(qbFilter)} categories={categories} initial={qbFilter} setNotice={toast} reload={() => { reload(); loadRole(user); }} />}
          {page === 'upload' && isAdmin && <UploadPage categories={categories} features={features} setNotice={toast} onReview={goQuestions} reload={reload} />}
          {page === 'students' && isAdmin && <StudentsPage passMark={settings.passMark} setNotice={toast} onReview={openResult} />}
          {page === 'settings' && isAdmin && <SettingsPage settings={settings} setSettings={setSettings} setNotice={toast} />}

          {page === 'dashboard' && !isAdmin && (
            <div className="dash-flow">
              <WelcomeSection
                user={user}
                categories={categories}
                loading={!catsReady}
                completed={myResults.length}
                onStart={(id) => { setSelectedCategory(id); setPage('start'); }}
                onBrowse={() => document.getElementById('exam-categories')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              />
              <GradientCard
                className="gcard-block"
                tone="primary"
                icon={Rocket}
                eyebrow="YOUR PROGRESS"
                title={myResults.length ? 'Keep the momentum going' : 'Ready for your first exam?'}
                action={nextCategory && (
                  <AnimatedButton variant="light" iconRight={ArrowRight} onClick={() => { setSelectedCategory(nextCategory.id); setPage('start'); }}>
                    {myResults.length ? 'Keep practising' : 'Start practising'}
                  </AnimatedButton>
                )}
              >
                <AnimatedProgressBar value={myAvg} size="lg" showValue label={`Average score · pass mark ${settings.passMark}%`} />
              </GradientCard>
              <StatisticsCards
                categories={categories}
                results={myResults}
                passMark={settings.passMark}
                loading={!catsReady || !resultsReady}
                resultsFailed={!resultsOk}
              />
              <LearningStreak results={myResults} loading={!resultsReady} failed={!resultsOk} />
              <div id="exam-categories" className="scroll-anchor"><SectionHeader icon={FolderOpen} title="Explore categories" description="Select a category to begin your examination." /></div>
              <CategoryGrid categories={categories} settings={settings} onStart={(id) => { setSelectedCategory(id); setPage('start'); }} />
              <div className="card mb-4 recent-panel">
                <div className="card-head"><div><h3>Recent results</h3><p>Your latest examination performance</p></div><button className="btn btn-text" onClick={() => setPage('history')}>View history <ArrowRight size={15} /></button></div>
                {myResults.length ? myResults.slice(0, 3).map((r, i) => (
                  <div className="activity anim-fade-up" style={stagger(i)} key={r.id}><div className="activity-icon"><Trophy size={17} /></div><div className="grow"><b>{r.category}</b><small>{new Date(r.date).toLocaleString()}</small></div><strong>{r.percent}%</strong></div>
                )) : <EmptyState compact mascot="hello" tone="orange" icon={Trophy} title="No results yet" description="Your completed exams will appear here." />}
              </div>
            </div>
          )}

          {page === 'exams' && !isAdmin && <ExaminationsPage categories={categories} settings={settings} onStart={(id) => { setSelectedCategory(id); setPage('start'); }} />}

          {page === 'achievements' && !isAdmin && (
            <>
              <PageTitle eyebrow="YOUR BADGES" title="Achievements" desc="Earn badges as you practise and keep your streak alive." />
              <AchievementsSection showHeader={false} userId={user.id} results={myResults} categories={categories} loading={!resultsReady || !catsReady} failed={!resultsOk} />
            </>
          )}

          {page === 'profile' && !isAdmin && <ProfilePage user={user} results={myResults} passMark={settings.passMark} onResults={() => navigate('history')} />}

          {page === 'settings' && !isAdmin && <StudentSettingsPage examLang={examLang} setExamLang={setExamLang} onSignOut={logout} />}

          {page === 'start' && !isAdmin && selCat && (
            <>
              <PageTitle eyebrow="EXAM PREPARATION" title="Set up your examination" desc={`You are about to practise ${selCat.name}.`} />
              <section className="card mb-4 start-card">
                <Mascot className="start-mascot" size={104} mood="idea" />
                <h2>{selCat.name}</h2>
                <p>{selCat.questions} questions · {settings.examMinutes} minutes</p>
                <div className="language-choice">
                  <b><Languages size={18} /> Choose your language</b>
                  <div className="language-options">
                    <button className={`option ${examLang === 'en' ? 'is-selected' : ''}`} onClick={() => setExamLang('en')}>🇬🇧 English</button>
                    <button className={`option ${examLang === 'fr' ? 'is-selected' : ''}`} onClick={() => setExamLang('fr')}>🇫🇷 Français</button>
                  </div>
                </div>
                <div className="alert alert-info mt-4"><Clock3 size={17} /> Each question has its own countdown. Your answers are submitted when you finish or time runs out.</div>
                <AnimatedButton block icon={Play} loading={busy} loadingText="Preparing…" onClick={startExam}>Begin examination</AnimatedButton>
                <button className="btn btn-text centered" onClick={() => setPage('dashboard')}><ChevronLeft size={16} /> Back to dashboard</button>
              </section>
            </>
          )}

          {page === 'exam' && exam && (
            <>
              <div className="exam-top">
                <div><span className="eyebrow">{examLang === 'fr' ? 'EXAMEN EN COURS' : 'EXAM IN PROGRESS'}</span><h1>{exam.category}</h1></div>
                <div className="timer-box"><Clock3 size={18} /><div><small>TIME REMAINING</small><b>{fmt(remaining)}</b></div></div>
              </div>
              <div className="exam-progress"><span>Question {current + 1} of {examQs.length}</span><AnimatedProgressBar className="grow" size="sm" value={current + 1} max={examQs.length} aria-label={`Question ${current + 1} of ${examQs.length}`} /><span>{Math.round(((current + 1) / examQs.length) * 100)}%</span></div>
              <div className="exam-layout">
                <section className="card mb-4 exam-question">
                  <div className="question-head"><span className="question-label">QUESTION {current + 1}</span><span className="small-timer"><Clock3 size={15} /> {fmt(qRemaining)}</span></div>
                  <h2>{examLang === 'fr' ? examQs[current].question_fr : examQs[current].question_en}</h2>
                  <AudioBar question={examQs[current]} examLang={examLang} onNotice={toast} />
                  {examQs[current].audio_url && <audio controls src={examQs[current].audio_url} className="audio-player" />}
                  <div className="answer-options">
                    {(examLang === 'fr' ? examQs[current].options_fr : examQs[current].options_en).map((op, i) => op ? (
                      <button key={i} className={`option answer-option ${answers[current] === i ? 'is-selected' : ''}`} onClick={() => choose(i)}>
                        <span>{String.fromCharCode(65 + i)}</span>{op}{answers[current] === i && <CheckCircle2 size={18} />}
                      </button>
                    ) : null)}
                  </div>
                  <div className="exam-actions">
                    <AnimatedButton variant="secondary" icon={ChevronLeft} disabled={current === 0} onClick={() => goTo(current - 1)}>Previous</AnimatedButton>
                    {current < examQs.length - 1
                      ? <AnimatedButton iconRight={ChevronRight} onClick={() => goTo(current + 1)}>Next question</AnimatedButton>
                      : <AnimatedButton iconRight={CheckCircle2} loading={busy} loadingText="Submitting…" onClick={() => { if (Object.keys(answers).length < examQs.length && !window.confirm(`You have answered ${Object.keys(answers).length} of ${examQs.length} questions. Submit anyway?`)) return; finishExam(); }}>Submit examination</AnimatedButton>}
                  </div>
                </section>
                <aside className="card mb-4 question-nav">
                  <h3>Question palette</h3><p>Choose a question to navigate.</p>
                  <div className="number-grid">{examQs.map((q, i) => <button key={q.id} className={`${current === i ? 'current' : ''} ${answers[i] !== undefined ? 'answered' : ''}`} onClick={() => goTo(i)}>{i + 1}</button>)}</div>
                  <div className="legend"><span><i className="answered-dot" /> Answered</span><span><i /> Not answered</span></div>
                  <div className="alert alert-info mt-4"><Headphones size={16} /> Read each question carefully. You can change answers until you submit.</div>
                </aside>
              </div>
            </>
          )}

          {page === 'result' && activeResult && (
            <Result result={activeResult} history={!isAdmin && resultsReady && resultsOk ? myResults : null} features={features} isAdmin={isAdmin} justSubmitted={resultJustSubmitted} userId={user.id} setNotice={toast} onBack={() => setPage(isAdmin ? 'students' : 'dashboard')} backLabel={isAdmin ? 'Back to students' : 'Back to dashboard'} />
          )}

          {page === 'history' && !isAdmin && (
            <>
              <PageTitle eyebrow="YOUR PROGRESS" title="Exam history" desc="Review your previous results and track your progress." />
              <div className="card mb-4">
                {myResults.length ? myResults.map((r, i) => (
                  <div className="activity anim-fade-up" style={stagger(i, 40)} key={r.id}>
                    <div className="activity-icon"><Trophy size={17} /></div>
                    <div className="grow"><b>{r.category}</b><small>{new Date(r.date).toLocaleString()} · {r.correct} correct · {r.wrong} incorrect</small></div>
                    <strong>{r.percent}%</strong>
                    <span className={`badge ${r.passed ? 'badge-success' : 'badge-warning'}`}>{r.passed ? 'Passed' : 'Keep practising'}</span>
                    <button className="btn btn-text" onClick={() => openResult(r.id)}>Review</button>
                  </div>
                )) : <EmptyState mascot="idea" tone="orange" icon={Trophy} title="No exams yet" description="You have not completed an examination yet. Pick a category and give it a go!" action={<AnimatedButton icon={Play} onClick={() => setPage('exams')}>Find an exam</AnimatedButton>} />}
              </div>
            </>
          )}
        </div>
      </main>
      {toastEl}
    </div>
  );
}
