import React, { useEffect, useState } from 'react';
import { Users, BookOpen, FolderOpen, Trophy, Upload, ArrowRight, Sparkles, Plus, Pencil, Save, X, Trash2, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api } from './api.js';
import { Stat, PageTitle, Empty, AnimatedButton, LoadingSkeleton } from './ui.jsx';

export function AdminDashboard({ stats, categories, setPage, onReview }) {
  if (!stats) return (
    <>
      <div className="welcome-row"><div><span className="eyebrow">ADMINISTRATION</span><h1>Dashboard overview</h1><p>Loading your latest numbers…</p></div></div>
      <LoadingSkeleton variant="stat" count={4} label="Loading dashboard…" />
      <LoadingSkeleton variant="card" count={2} />
    </>
  );
  return (
    <>
      <div className="welcome-row">
        <div><span className="eyebrow">ADMINISTRATION</span><h1>Dashboard overview</h1><p>Welcome back. Here’s what’s happening at ASIF today.</p></div>
        <AnimatedButton icon={Upload} onClick={() => setPage('upload')}>Upload questions</AnimatedButton>
      </div>
      <div className="stat-grid">
        <Stat icon={Users} label="Registered students" value={stats.students} tone="blue" index={0} />
        <Stat icon={BookOpen} label="Published questions" value={stats.questions} tone="orange" index={1} />
        <Stat icon={FolderOpen} label="Categories" value={stats.categories} tone="green" index={2} />
        <Stat icon={Trophy} label="Completed exams" value={stats.exams} tone="purple" index={3} />
      </div>
      {stats.to_review > 0 && (
        <div className="card alert-warning review-banner">
          <AlertTriangle size={20} />
          <div className="grow"><b>{stats.to_review} question{stats.to_review === 1 ? '' : 's'} not yet published</b><p>Drafts and AI-generated questions need your review before students can see them.</p></div>
          <button className="btn btn-secondary" onClick={() => onReview({ status: 'draft' })}>Review now <ArrowRight size={15} /></button>
        </div>
      )}
      <div className="dashboard-grid">
        <section className="card mb-4">
          <div className="card-head"><div><h3>Question categories</h3><p>Manage your learning subjects</p></div><button className="btn btn-text" onClick={() => setPage('categories')}>View all <ArrowRight size={15} /></button></div>
          <div className="category-list">
            {categories.slice(0, 5).map((c, i) => (
              <div className="category-item" key={c.id}>
                <div className={`cat-icon cat-${i % 6}`}><BookOpen size={19} /></div>
                <div className="grow"><b>{c.name}</b><small>{c.published} published · {c.total} total</small></div>
                <span className="badge badge-success">{c.enabled ? 'Active' : 'Disabled'}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card mb-4">
          <div className="card-head"><div><h3>Recent exam activity</h3><p>Latest student submissions</p></div></div>
          {stats.recent.length ? stats.recent.map((r) => (
            <div className="activity" key={r.id}>
              <div className="activity-icon"><Trophy size={17} /></div>
              <div className="grow"><b>{r.studentName}</b><small>{r.category} · {new Date(r.date).toLocaleDateString()}</small></div>
              <strong>{r.percent}%</strong>
            </div>
          )) : <Empty text="No exams completed yet" />}
        </section>
      </div>
      <div className="card mb-4 tips-panel"><Sparkles size={20} /><div><b>ASIF learning portal is live</b><p>Upload your French question spreadsheet, review the imported questions, and invite students to begin practising.</p></div><button className="btn btn-secondary" onClick={() => setPage('upload')}>Get started</button></div>
    </>
  );
}

export function CategoriesPage({ categories, reload, setNotice }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [editingId, setEditingId] = useState(null);
  const run = async (fn, ok) => { try { await fn(); setNotice(ok); reload(); } catch (e) { setNotice.error(e.message); } };
  const editing = editingId != null;
  const startEdit = (c) => { setEditingId(c.id); setName(c.name); setDesc(c.description || ''); };
  const cancelEdit = () => { setEditingId(null); setName(''); setDesc(''); };
  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) run(async () => { await api.patch(`/categories/${editingId}`, { name, description: desc }); cancelEdit(); }, 'Category updated successfully');
    else run(async () => { await api.post('/categories', { name, description: desc }); setName(''); setDesc(''); }, 'Category added successfully');
  };
  // if the category being edited disappears (e.g. deleted), leave edit mode
  useEffect(() => { if (editingId != null && !categories.some((c) => c.id === editingId)) cancelEdit(); }, [categories]); // eslint-disable-line

  return (
    <>
      <PageTitle eyebrow="CONTENT MANAGEMENT" title="Categories" desc="Organise questions into subjects for your students." />
      <div className="two-col">
        <section className="card mb-4">
          <div className="card-head"><div><h3>{editing ? 'Edit category' : 'Add a category'}</h3><p>{editing ? 'Update the name or description' : 'Create a new examination subject'}</p></div></div>
          <form className="form" onSubmit={submit}>
            <label>Category name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. French Pronunciation" required minLength={2} maxLength={80} />
            <label>Description</label>
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Briefly describe this category" rows="3" maxLength={300} />
            <div className="form-actions">
              <button className="btn btn-primary">{editing ? <><Save size={17} /> Save changes</> : <><Plus size={17} /> Add category</>}</button>
              {editing && <button type="button" className="btn btn-text" onClick={cancelEdit}><X size={16} /> Cancel</button>}
            </div>
          </form>
        </section>
        <section className="card mb-4">
          <div className="card-head"><div><h3>All categories</h3><p>{categories.length} categories created</p></div></div>
          {categories.map((c) => (
            <div className={`category-item${editingId === c.id ? ' is-editing' : ''}`} key={c.id}>
              <div className="cat-icon cat-0"><BookOpen size={18} /></div>
              <div className="grow"><b>{c.name}</b><small>{c.published} published · {c.total} total{c.description ? ` · ${c.description}` : ''}</small></div>
              <button className="btn-icon" aria-label={`Edit ${c.name}`} title="Edit" onClick={() => startEdit(c)}><Pencil size={16} /></button>
              <button className="btn btn-text" onClick={() => run(() => api.patch(`/categories/${c.id}`, { enabled: !c.enabled }), c.enabled ? 'Category hidden from students' : 'Category visible to students')}>{c.enabled ? 'Disable' : 'Enable'}</button>
              <button className="btn-icon danger" aria-label={`Delete ${c.name}`} onClick={() => { if (window.confirm(`Delete "${c.name}" and all ${c.total} of its questions? Past exam results are kept.`)) run(() => api.del(`/categories/${c.id}`), 'Category deleted'); }}><Trash2 size={16} /></button>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export function SettingsPage({ settings, setSettings, setNotice }) {
  const [f, setF] = useState(settings);
  const [saving, setSaving] = useState(false);
  useEffect(() => setF(settings), [settings]);
  const num = (k) => (e) => setF({ ...f, [k]: Number(e.target.value) });
  const dirty = JSON.stringify(f) !== JSON.stringify(settings);

  async function save() {
    setSaving(true);
    try { setSettings(await api.put('/settings', f)); setNotice('Settings saved'); } catch (e) { setNotice.error(e.message); } finally { setSaving(false); }
  }
  return (
    <>
      <PageTitle eyebrow="EXAM CONFIGURATION" title="Exam settings" desc="Set the default timing and passing criteria for practice exams." />
      <section className="card mb-4 settings-panel">
        <div className="setting-row"><div><b>Overall exam duration</b><p>Total time allowed for one examination, in minutes.</p></div><input type="number" min="1" max="600" value={f.examMinutes} onChange={num('examMinutes')} /></div>
        <div className="setting-row"><div><b>Default question timer</b><p>Time allowed per question, in seconds (used when a question has none).</p></div><input type="number" min="5" max="3600" value={f.defaultQuestionSeconds} onChange={num('defaultQuestionSeconds')} /></div>
        <div className="setting-row"><div><b>Passing percentage</b><p>Minimum percentage required to pass.</p></div><input type="number" min="1" max="100" value={f.passMark} onChange={num('passMark')} /></div>
        <div className="setting-row"><div><b>Automatically advance questions</b><p>Move to the next question when its timer expires.</p></div><input type="checkbox" checked={f.autoAdvance} onChange={(e) => setF({ ...f, autoAdvance: e.target.checked })} /></div>
        <div className="alert alert-info mt-4"><ShieldCheck size={17} /> Changes apply to exams started after you save.</div>
        <button className="btn btn-primary" disabled={!dirty || saving} onClick={save}>{saving ? 'Saving…' : 'Save settings'}</button>
      </section>
    </>
  );
}