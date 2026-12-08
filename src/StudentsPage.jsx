import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Users, Trophy, CheckCircle2, UserCheck, Search, Plus, Download, ChevronDown, ChevronRight, Trash2, X, Upload, Pencil, FileSpreadsheet, Eye, EyeOff, SearchX } from 'lucide-react';
import { api, download } from './api.js';
import { fmtDate, fmtDateTime, ResultModal, EmptyState, LoadingSkeleton } from './ui.jsx';

function PasswordInput({ value, onChange, defaultShow = false, ...rest }) {
  const [show, setShow] = useState(defaultShow);
  return (
    <div className="field">
      <input {...rest} type={show ? 'text' : 'password'} value={value} onChange={onChange} />
      <button type="button" className="eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export default function StudentsPage({ passMark: pass, setNotice, onReview }) {
  const [data, setData] = useState({ students: [], attempts: [], totals: { exams: 0, avg: 0 } });
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all'); // all | active | none
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState(null);
  const [popup, setPopup] = useState(null); // { title, body, tone, actions }
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    try { setData(await api.get('/students')); setLoaded(true); } catch (e) { setNotice.error(e.message); }
  }, [setNotice]);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    return data.students.map((s) => {
      const attempts = data.attempts.filter((r) => r.studentId === s.id);
      const byCat = {};
      attempts.forEach((r) => {
        const c = (byCat[r.category] ||= { name: r.category, best: 0, tries: 0, passed: false });
        c.tries++;
        c.best = Math.max(c.best, r.percent);
        if (r.passed) c.passed = true;
      });
      return {
        ...s,
        attempts,
        cats: Object.values(byCat),
        done: attempts.length,
        passedCount: attempts.filter((r) => r.passed).length,
        avg: attempts.length ? Math.round(attempts.reduce((n, r) => n + r.percent, 0) / attempts.length) : null,
        last: attempts[0]?.date || null,
      };
    });
  }, [data]);

  const totals = useMemo(() => ({
    students: rows.length,
    active: rows.filter((r) => r.done > 0).length,
    exams: data.totals.exams,
    avg: data.totals.avg,
  }), [rows, data.totals]);

  const shown = rows.filter((r) => {
    const text = `${r.name} ${r.username} ${r.email || ''}`.toLowerCase();
    return text.includes(q.toLowerCase()) && (filter === 'all' || (filter === 'active' ? r.done > 0 : r.done === 0));
  });

  async function addStudent(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const st = await api.post('/students', { ...form, name: form.name.trim(), username: form.username.trim(), email: form.email.trim() });
      setData((d) => ({ ...d, students: [st, ...d.students] })); // show it immediately, no reload wait
      setForm({ name: '', username: '', email: '', password: '' });
      setAdding(false);
      setPopup({ title: 'Student saved!', body: <p><b>{st.name}</b> can now sign in as <b>@{st.username}</b>.</p>, autoClose: 3000 });
    } catch (err) { setNotice.error(err.message); } finally { setSaving(false); }
  }

  async function openEdit(s) {
    setEdit({ id: s.id, name: s.name, username: s.username, email: s.email || '', password: '', original: null, loadingPw: true, error: '' });
    try {
      const { password } = await api.get(`/students/${s.id}/password`);
      setEdit((x) => (x && x.id === s.id ? { ...x, password: password || '', original: password ?? null, loadingPw: false } : x));
    } catch {
      setEdit((x) => (x && x.id === s.id ? { ...x, loadingPw: false } : x));
    }
  }

  async function saveEdit(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const body = { name: edit.name.trim(), username: edit.username.trim(), email: edit.email.trim() };
      const pwChanged = !!edit.password && edit.password !== edit.original;
      if (pwChanged) body.password = edit.password;
      const st = await api.patch(`/students/${edit.id}`, body);
      setData((d) => ({
        ...d,
        students: d.students.map((x) => (x.id === st.id ? st : x)),
        attempts: d.attempts.map((a) => (a.studentId === st.id ? { ...a, studentName: st.name } : a)),
      }));
      setEdit(null);
      setPopup({ title: 'Changes saved!', body: <p>{st.name}’s details were updated{pwChanged ? ' and the password was changed' : ''}.</p>, autoClose: 3000 });
    } catch (err) { setEdit((x) => ({ ...x, error: err.message })); } finally { setSaving(false); }
  }

  async function removeStudent(s) {
    if (!window.confirm(`Remove ${s.name}? Their past exam results will stay in the records.`)) return;
    try { await api.del(`/students/${s.id}`); setNotice('Student removed'); load(); } catch (err) { setNotice.error(err.message); }
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) { setNotice.warning('Please choose an .xlsx file.'); return; }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await api.upload('/students/import', form);
      await load();
      setPopup({
        tone: r.added ? 'success' : 'warn',
        title: r.added ? `${r.added} student${r.added === 1 ? '' : 's'} added!` : 'No students were added',
        body: (
          <>
            {r.skipped_count > 0 && <p className="text-warning">{r.skipped_count} row{r.skipped_count === 1 ? '' : 's'} skipped.</p>}
            {r.skipped.length > 0 && (
              <ul className="skip-list">{r.skipped.slice(0, 8).map((k, i) => <li key={i}>Row {k.row}{k.name ? ` (${k.name})` : ''}: {k.reason}</li>)}{r.skipped_count > 8 && <li>…and {r.skipped_count - 8} more</li>}</ul>
            )}
            {r.credentials.length > 0 && <small className="muted">{r.credentials.length} had no password, so one was generated. Download the list now — it cannot be shown again.</small>}
          </>
        ),
        actions: r.credentials.length > 0 && <button className="btn btn-primary" onClick={() => downloadCsv(r.credentials)}><Download size={16} /> Download logins</button>,
      });
    } catch (err) { setNotice.error(err.message); } finally { setUploading(false); }
  }

  const downloadCsv = (rows) => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\ufeffName,Username,Email,Password\n' + rows.map((c) => [c.name, c.username, c.email, c.password].map(esc).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: 'ASIF-student-logins.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const exportXlsx = () => download('/students/export', 'ASIF-student-progress.xlsx').catch((e) => setNotice.error(e.message));

  return (
    <>
      {uploading && (
        <div className="modal-backdrop"><div className="modal modal-sm"><div className="ai-stage">
          <div className="ai-spark"><Upload size={32} /></div><h3>Uploading students…</h3>
          <div className="progress progress-lg"><i className="indeterminate" /></div>
          <small className="muted">Creating accounts — this only takes a few seconds.</small>
        </div></div></div>
      )}
      {popup && (
        <ResultModal tone={popup.tone} title={popup.title} actions={popup.actions} autoCloseMs={popup.autoClose} onClose={() => setPopup(null)}>{popup.body}</ResultModal>
      )}
      {edit && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form className="modal modal-sm" onSubmit={saveEdit}>
            <div className="modal-head"><h3>Edit student</h3><button type="button" className="btn-icon" onClick={() => setEdit(null)} aria-label="Close"><X size={18} /></button></div>
            <div className="modal-body">
              <label>Full name</label><input required minLength={2} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
              <label>Username</label><input required value={edit.username} onChange={(e) => setEdit({ ...edit, username: e.target.value })} />
              <label>Email</label><input type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
              <label>Password {edit.original === null && !edit.loadingPw && <span className="muted">(current one wasn’t saved — leave blank to keep it, or type a new one)</span>}</label>
              <PasswordInput defaultShow minLength={8} placeholder={edit.loadingPw ? 'Loading…' : 'Min. 8 characters'} autoComplete="new-password" disabled={edit.loadingPw} value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} />
              {edit.error && <div className="alert alert-danger" role="alert">{edit.error}</div>}
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </div>
      )}
      <div className="welcome-row">
        <div>
          <span className="eyebrow">USER MANAGEMENT</span>
          <h1>Students</h1>
          <p>See who has registered, what each student has completed, and how they performed.</p>
        </div>
        <div className="row-actions">
          <button className="btn btn-secondary" onClick={exportXlsx}><Download size={17} /> Export Excel</button>
          <label className={`btn btn-secondary ${uploading ? 'is-busy' : ''}`}>
            <Upload size={17} /> {uploading ? 'Uploading…' : 'Upload students'}
            <input type="file" accept=".xlsx" onChange={onFile} disabled={uploading} hidden />
          </label>
          <button className="btn btn-primary" onClick={() => setAdding(!adding)}>{adding ? <X size={17} /> : <Plus size={17} />} {adding ? 'Close' : 'Add student'}</button>
        </div>
      </div>

      <div className="stat-grid">
        <Stat icon={Users} label="Registered students" value={totals.students} tone="blue" loading={!loaded} index={0} />
        <Stat icon={UserCheck} label="Students who took an exam" value={`${totals.active}/${totals.students}`} tone="green" loading={!loaded} index={1} />
        <Stat icon={Trophy} label="Exams completed" value={totals.exams} tone="orange" loading={!loaded} index={2} />
        <Stat icon={CheckCircle2} label="Average score" value={`${totals.avg}%`} tone="purple" loading={!loaded} index={3} />
      </div>

      {adding && (
        <section className="card mb-4">
          <div className="card-head"><div><h3>Create student account</h3><p>Students can also register themselves from the sign-in page, or you can upload an Excel list.</p></div><button type="button" className="btn btn-text" onClick={() => download('/students/template', 'ASIF-students-template.xlsx').catch((e) => setNotice.error(e.message))}><FileSpreadsheet size={15} /> Excel template</button></div>
          <form className="add-form" onSubmit={addStudent}>
            <div><label>Full name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label>Username</label><input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
            <div><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><label>Password</label><PasswordInput required minLength={8} placeholder="Min. 8 characters" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            <button className="btn btn-primary" disabled={saving}><Plus size={17} /> {saving ? 'Saving…' : 'Create'}</button>
          </form>
        </section>
      )}

      <section className="card mb-4">
        <div className="toolbar">
          <div className="searchbox"><Search size={18} /><input placeholder="Search by name, username or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter students">
            <option value="all">All students</option>
            <option value="active">Completed at least one exam</option>
            <option value="none">Not started yet</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="table student-table">
            <thead>
              <tr>
                <th>Student</th><th>Registered</th><th>Exams done</th><th>Avg score</th><th>Categories completed</th><th>Last exam</th><th />
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <React.Fragment key={s.id}>
                  <tr className={open === s.id ? 'is-open' : ''} onClick={() => s.done && setOpen(open === s.id ? null : s.id)}>
                    <td>
                      <div className="who">
                        <div className="avatar small-avatar">{s.name[0]}</div>
                        <div><b>{s.name}</b><small>@{s.username}{s.email ? ` · ${s.email}` : ''}</small></div>
                      </div>
                    </td>
                    <td>{fmtDate(s.createdAt)}</td>
                    <td><b>{s.done}</b>{s.done > 0 && <small className="sub"> {s.passedCount} passed</small>}</td>
                    <td>{s.avg === null ? '—' : <span className={`badge badge-lg ${s.avg >= pass ? 'badge-success' : 'badge-warning'}`}>{s.avg}%</span>}</td>
                    <td>
                      {s.cats.length ? (
                        <div className="chip-group">
                          {s.cats.map((c) => <span key={c.name} className={`badge badge-square ${c.passed ? 'badge-success' : 'badge-warning'}`}>{c.name} · {c.best}%</span>)}
                        </div>
                      ) : <span className="not-started">Not started</span>}
                    </td>
                    <td>{s.last ? fmtDateTime(s.last) : '—'}</td>
                    <td className="row-end" onClick={(e) => e.stopPropagation()}>
                      {s.done > 0 && <button className="btn-icon" aria-label="Show exams" onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</button>}
                      <button className="btn-icon" aria-label={`Edit ${s.name}`} onClick={() => openEdit(s)}><Pencil size={16} /></button>
                      <button className="btn-icon danger" aria-label={`Remove ${s.name}`} onClick={() => removeStudent(s)}><Trash2 size={17} /></button>
                    </td>
                  </tr>
                  {open === s.id && (
                    <tr className="detail-row">
                      <td colSpan={7}>
                        <div className="attempt-list">
                          <h4>Exams completed by {s.name}</h4>
                          {s.attempts.map((r) => (
                            <div className="attempt" key={r.id}>
                              <div className="grow"><b>{r.category}</b><small>{fmtDateTime(r.date)} · {r.correct} correct · {r.wrong} incorrect · {r.unanswered} unanswered</small></div>
                              <strong>{r.percent}%</strong>
                              <span className={`badge ${r.passed ? 'badge-success' : 'badge-warning'}`}>{r.passed ? 'Passed' : 'Needs practice'}</span>
                              <button className="btn btn-text" onClick={() => onReview(r.id)}>View answers</button>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
          {!loaded && <LoadingSkeleton variant="table" count={5} label="Loading students…" />}
          {loaded && !shown.length && <EmptyState compact mascot="search" icon={SearchX} tone="purple" title="No students found" description="No students match your search." />}
        </div>
        <p className="table-note">Green = passed (pass mark {pass}%). Orange = attempted, not yet passed. Chips show each student's best score per category. Click a row to see every attempt.</p>
      </section>
    </>
  );
}

function Stat({ icon: Icon, label, value, tone }) {
  return <div className="card stat-card"><div className={`stat-icon ${tone}`}><Icon size={22} /></div><div><span>{label}</span><b>{value}</b></div></div>;
}
