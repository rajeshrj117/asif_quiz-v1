import React, { useCallback, useEffect, useState } from 'react';
import { Search, Trash2, Pencil, Sparkles, X, CheckCircle2, ChevronLeft, ChevronRight, SearchX } from 'lucide-react';
import { api } from './api.js';
import { PageTitle, EmptyState, LoadingSkeleton } from './ui.jsx';
import AiPanel from './AiPanel.jsx';

const TABS = [['', 'All'], ['published', 'Published'], ['draft', 'To review'], ['pending_ai', 'AI queue'], ['failed', 'Failed']];
const LABEL = { published: 'Published', draft: 'Draft', pending_ai: 'Waiting for AI', failed: 'AI failed' };
const PAGE = 25;

export default function QuestionBank({ categories, initial, setNotice, reload }) {
  const [categoryId, setCategoryId] = useState(initial?.category_id || '');
  const [status, setStatus] = useState(initial?.status || '');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, counts: {} });
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null);
  const [sel, setSel] = useState(() => new Set());
  const [allMatching, setAllMatching] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ page, limit: PAGE });
      if (categoryId) p.set('category_id', categoryId);
      if (status) p.set('status', status);
      if (q) p.set('q', q);
      setData(await api.get('/questions?' + p));
    } catch (e) { setNotice.error(e.message); } finally { setLoading(false); }
  }, [categoryId, status, q, page, setNotice]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => { setSel(new Set()); setAllMatching(false); }, [categoryId, status, q, page]);

  const refresh = () => { setSel(new Set()); setAllMatching(false); load(); reload(); };
  const pageIds = data.items.map((i) => i.id);
  const pageAll = pageIds.length > 0 && pageIds.every((id) => sel.has(id));
  const count = allMatching ? data.total : sel.size;
  const togglePage = () => { setAllMatching(false); setSel(pageAll ? new Set() : new Set(pageIds)); };
  const toggleOne = (id) => { setAllMatching(false); setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }); };

  async function deleteSelected() {
    if (!count) return;
    const scope = allMatching ? `all ${data.total} questions matching the current filters` : `${count} selected question${count === 1 ? '' : 's'}`;
    if (!window.confirm(`Delete ${scope}? This cannot be undone.`)) return;
    try {
      const body = allMatching ? { all: true, category_id: categoryId || undefined, status: status || undefined, q: q || undefined } : { ids: [...sel] };
      const r = await api.post('/questions/bulk-delete', body);
      setNotice.success(`${r.deleted} question${r.deleted === 1 ? '' : 's'} deleted`);
      setPage(1); refresh();
    } catch (e) { setNotice.error(e.message); }
  }
  const c = data.counts;
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(data.total / PAGE));

  async function remove(item) {
    if (!window.confirm('Delete this question? This cannot be undone.')) return;
    try { await api.del(`/questions/${item.id}`); setNotice('Question removed'); refresh(); } catch (e) { setNotice.error(e.message); }
  }
  async function publish(ids) {
    try {
      const r = await api.post('/questions/publish', { ids, category_id: ids ? undefined : categoryId || undefined });
      setNotice(`${r.published} published${r.incomplete ? ` · ${r.incomplete} still incomplete (missing options or answer)` : ''}`);
      if (!r.incomplete) setStatus('published');
      refresh();
    } catch (e) { setNotice.error(e.message); }
  }

  return (
    <>
      <PageTitle eyebrow="QUESTION BANK" title="All questions" desc="Search, review, edit and publish your examination questions." />
      <AiPanel categoryId={categoryId} pending={c.pending_ai || 0} failed={c.failed || 0} onClose={refresh} onReview={() => { setStatus('draft'); setPage(1); }} />
      <div className="card mb-4">
        <div className="chip-group mb-4" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" className={`chip ${status === k ? 'is-on' : ''}`} onClick={() => { setStatus(k); setPage(1); }}>
              {label}<span className="count">{k ? c[k] || 0 : total}</span>
            </button>
          ))}
        </div>
        <div className="toolbar">
          <div className="searchbox"><Search size={17} /><input placeholder="Search questions..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {(c.draft || 0) > 0 && <button className="btn btn-primary" onClick={() => publish()}><CheckCircle2 size={16} /> Publish all drafts{categoryId ? ' in category' : ''}</button>}
        </div>

        {data.items.length > 0 && (
          <div className="bulk-bar">
            <label className="check"><input type="checkbox" checked={pageAll} onChange={togglePage} /> Select all on this page</label>
            {pageAll && !allMatching && data.total > pageIds.length && (
              <button className="btn btn-text" onClick={() => setAllMatching(true)}>Select all {data.total} matching</button>
            )}
            {count > 0 && <span className="muted">{allMatching ? `All ${data.total} selected` : `${count} selected`}</span>}
            {count > 0 && <button className="btn btn-danger ml-auto" onClick={deleteSelected}><Trash2 size={15} /> Delete {allMatching ? `all ${data.total}` : `selected (${count})`}</button>}
          </div>
        )}
        <div className="question-list">
          {loading && !data.items.length && <LoadingSkeleton variant="row" count={5} label="Loading questions…" />}
          {data.items.map((it, i) => (
            <div className={`question-row ${sel.has(it.id) || allMatching ? 'is-selected' : ''}`} key={it.id}>
              <input type="checkbox" className="row-check" aria-label="Select question" checked={allMatching || sel.has(it.id)} onChange={() => toggleOne(it.id)} />
              <div className="q-number">{(page - 1) * PAGE + i + 1}</div>
              <div className="grow">
                <b>{it.question_fr}</b>
                <small>{it.question_en !== it.question_fr ? it.question_en : ''}</small>
                {it.status !== 'pending_ai' && it.options_fr?.some(Boolean) && (
                  <ol className="opt-preview" type="A">
                    {it.options_fr.map((o, k) => o && <li key={k} className={k === it.answer ? 'right' : ''}>{o}</li>)}
                  </ol>
                )}
                <div className="chip-group">
                  <span className={`badge badge-square badge-${{ published: 'success', draft: 'attention', pending_ai: 'info', failed: 'danger' }[it.status] || 'neutral'}`}>{LABEL[it.status]}</span>
                  {it.ai_generated && <span className="badge badge-square badge-purple"><Sparkles size={12} /> AI</span>}
                  <span className="badge badge-square badge-neutral">{it.category}</span><span className="badge badge-square badge-neutral">{it.difficulty}</span><span className="badge badge-square badge-neutral">{it.time_seconds}s</span>
                  {it.audio_url && <span className="badge badge-square badge-neutral">Audio</span>}
                  {it.ai_error && it.status === 'failed' && <span className="badge badge-square badge-danger" title={it.ai_error}>{it.ai_error.slice(0, 40)}</span>}
                </div>
              </div>
              <div className="row-actions">
                {it.status === 'draft' && <button className="btn-icon ok" title="Publish" onClick={() => publish([it.id])}><CheckCircle2 size={17} /></button>}
                <button className="btn-icon" title="Edit" onClick={() => setEdit(it)}><Pencil size={16} /></button>
                <button className="btn-icon danger" title="Delete" onClick={() => remove(it)}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
          {!loading && !data.items.length && <EmptyState mascot="search" icon={SearchX} tone="purple" title="No questions found" description="No questions match these filters. Try a different search or clear a filter." />}
        </div>

        {data.total > PAGE && (
          <div className="pager">
            <button className="btn-icon" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
            <span>Page {page} of {pages}</span>
            <button className="btn-icon" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
          </div>
        )}
      </div>
      {edit && <EditModal item={edit} categories={categories} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); setNotice('Question saved'); refresh(); }} />}
    </>
  );
}

function EditModal({ item, categories, onClose, onSaved }) {
  const [f, setF] = useState({
    ...item,
    options_fr: [0, 1, 2, 3].map((i) => item.options_fr?.[i] || ''),
    options_en: [0, 1, 2, 3].map((i) => item.options_en?.[i] || ''),
    published: item.status === 'published',
  });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const setOpt = (k, i, v) => setF((s) => ({ ...s, [k]: s[k].map((o, j) => (j === i ? v : o)) }));

  async function save(e) {
    e.preventDefault();
    setSaving(true); setErr('');
    try {
      await api.patch(`/questions/${item.id}`, {
        category_id: f.category_id, question_fr: f.question_fr, question_en: f.question_en || f.question_fr,
        options_fr: f.options_fr, options_en: f.options_en.map((o, i) => o || f.options_fr[i]), answer: f.answer,
        explanation_fr: f.explanation_fr, explanation_en: f.explanation_en, audio_url: f.audio_url || '',
        difficulty: f.difficulty, time_seconds: Number(f.time_seconds), marks: Number(f.marks),
        status: f.published ? 'published' : 'draft',
      });
      onSaved();
    } catch (e2) { setErr(e2.message); } finally { setSaving(false); }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={save}>
        <div className="modal-head"><h3>Edit question</h3><button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="modal-body">
          <label>Question (Français)</label>
          <textarea rows="2" required value={f.question_fr} onChange={(e) => set('question_fr', e.target.value)} />
          <label>Question (English)</label>
          <textarea rows="2" value={f.question_en} onChange={(e) => set('question_en', e.target.value)} />
          <label>Options — select the correct answer</label>
          {[0, 1, 2, 3].map((i) => (
            <div className="opt-edit" key={i}>
              <label className="radio"><input type="radio" name="correct" checked={f.answer === i} onChange={() => set('answer', i)} /><b>{String.fromCharCode(65 + i)}</b></label>
              <input placeholder="Français" value={f.options_fr[i]} onChange={(e) => setOpt('options_fr', i, e.target.value)} />
              <input placeholder="English" value={f.options_en[i]} onChange={(e) => setOpt('options_en', i, e.target.value)} />
            </div>
          ))}
          <div className="form-row">
            <div><label>Explanation (Français)</label><textarea rows="2" value={f.explanation_fr} onChange={(e) => set('explanation_fr', e.target.value)} /></div>
            <div><label>Explanation (English)</label><textarea rows="2" value={f.explanation_en} onChange={(e) => set('explanation_en', e.target.value)} /></div>
          </div>
          <div className="four-field">
            <div><label>Category</label><select value={f.category_id} onChange={(e) => set('category_id', e.target.value)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label>Difficulty</label><input value={f.difficulty} onChange={(e) => set('difficulty', e.target.value)} /></div>
            <div><label>Time (s)</label><input type="number" min="5" max="3600" value={f.time_seconds} onChange={(e) => set('time_seconds', e.target.value)} /></div>
            <div><label>Marks</label><input type="number" min="1" max="100" value={f.marks} onChange={(e) => set('marks', e.target.value)} /></div>
          </div>
          <label>Audio URL (optional)</label>
          <input type="url" placeholder="https://…" value={f.audio_url} onChange={(e) => set('audio_url', e.target.value)} />
          <label className="check"><input type="checkbox" checked={f.published} onChange={(e) => set('published', e.target.checked)} /> Published (visible to students)</label>
          {err && <div className="alert alert-danger" role="alert">{err}</div>}
        </div>
        <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save question'}</button></div>
      </form>
    </div>
  );
}
