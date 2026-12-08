import React, { useState } from 'react';
import { FileSpreadsheet, Upload, Sparkles, ArrowRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api, download } from './api.js';
import { PageTitle } from './ui.jsx';
import AiModal from './AiModal.jsx';

export default function UploadPage({ categories, features, setNotice, onReview, reload }) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // { imported, total, categoryId }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) { setError('Please choose an .xlsx file. (Older .xls files: open in Excel and use Save As → .xlsx.)'); return; }
    if (!categoryId) { setError('Create a category first.'); return; }
    setBusy(true); setError(''); setSummary(null);
    try {
      const form = new FormData();
      form.append('category_id', categoryId);
      form.append('file', file);
      const res = await api.upload('/questions/import', form);
      setSummary(res);
      setModal({ imported: res.imported, total: features.ai ? res.pending_ai : 0, categoryId });
      reload();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  const closeModal = (r) => {
    setModal(null);
    if (r?.ok) setSummary((x) => x && { ...x, pending_ai: Math.max(0, x.pending_ai - r.ok), drafts: x.drafts + r.ok });
    reload();
  };

  return (
    <>
      {modal && (
        <AiModal
          imported={modal.imported} total={modal.total} categoryId={modal.categoryId}
          onClose={closeModal} onReview={() => onReview({ category_id: modal.categoryId, status: 'draft' })}
        />
      )}
      <PageTitle eyebrow="QUESTION IMPORT" title="Upload questions" desc="Import French question papers from Excel. Rows without options can be completed automatically with AI." />
      <div className="upload-layout">
        <section className="card mb-4">
          <div className="card-head"><div><h3><FileSpreadsheet size={19} /> Excel import</h3><p>Supported format: .xlsx (max 5 MB, 1000 rows)</p></div></div>
          <div className="form">
            <label>Select category</label>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label>Choose Excel file</label>
            <label className="dropzone">
              <Upload size={27} />
              <b>{busy ? 'Uploading…' : 'Click to browse your spreadsheet'}</b>
              <span>Upload an .xlsx file</span>
              <input type="file" accept=".xlsx" onChange={onFile} disabled={busy} />
            </label>
            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            <div className="alert alert-info mt-4"><Sparkles size={17} /><span>
              Only <code>question_french</code> is required. If a row has no options/answer, {features.ai ? 'AI will generate them as drafts for you to review.' : 'it is saved as a draft you can complete by hand (AI is not configured on this server).'}
            </span></div>
          </div>
        </section>

        <section className="card mb-4">
          <h3>Recommended Excel columns</h3>
          <p className="muted">Header names are matched flexibly (accents and spaces are ignored). Re-uploading the same file will not create duplicates.</p>
          <div className="column-list">
            {['question_id', 'question_french', 'question_english', 'option_a_french', 'option_b_french', 'option_c_french', 'option_d_french', 'correct_answer', 'explanation_french', 'audio_url', 'difficulty', 'time'].map((x) => <code key={x}>{x}</code>)}
          </div>
          <button className="btn btn-secondary btn-block" onClick={() => download('/questions/template', 'ASIF-question-template.xlsx').catch((e) => setNotice.error(e.message))}>
            <FileSpreadsheet size={16} /> Download Excel template
          </button>
        </section>
      </div>

      {summary && (
        <>
          <section className="card mb-4 import-summary">
            <div className="card-head"><div><h3><CheckCircle2 size={19} /> Import finished — {summary.category}</h3><p>{summary.imported} new question{summary.imported === 1 ? '' : 's'} added</p></div></div>
            <div className="summary-grid">
              <div><b>{summary.published}</b><span>published (complete in sheet)</span></div>
              <div><b>{summary.pending_ai}</b><span>waiting for AI options</span></div>
              <div><b>{summary.drafts}</b><span>drafts to complete</span></div>
              <div><b>{summary.duplicates}</b><span>duplicates skipped</span></div>
            </div>
            {summary.skipped_count > 0 && (
              <div className="alert alert-warning mt-4"><AlertTriangle size={17} /><span>{summary.skipped_count} row(s) skipped: {summary.skipped.slice(0, 5).map((s) => `row ${s.row} (${s.reason})`).join('; ')}</span></div>
            )}
            {summary.needs_manual_options > 0 && (
              <div className="alert alert-warning mt-4"><AlertTriangle size={17} /><span>{summary.needs_manual_options} question(s) have no options and AI is not configured. Add <code>GROQ_API_KEY</code> on the server or complete them in the Question bank.</span></div>
            )}
          </section>
          <button className="btn btn-primary" onClick={() => onReview({ category_id: categoryId, status: 'draft' })}><ArrowRight size={17} /> Review &amp; publish drafts</button>
        </>
      )}
    </>
  );
}
