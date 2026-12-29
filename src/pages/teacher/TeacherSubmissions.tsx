import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { InfoHint } from '../../components/InfoHint';

function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function TeacherSubmissions() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['teacher-bootstrap'], queryFn: api.teacherBootstrap });
  const [drafts, setDrafts] = useState<Record<number, { feedback: string; grade: string }>>({});
  const [msg, setMsg] = useState('');
  const [reviewId, setReviewId] = useState<number | null>(null);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  useEffect(() => { const qp = searchParams.get('q'); if (qp !== null) { setSearch(qp); setLimit(20); } }, [searchParams]);
  const [filter, setFilter] = useState<'all' | 'review' | 'missing' | 'graded'>('all');
  const [limit, setLimit] = useState(20);
  const review = useMutation({
    mutationFn: ({ taskId, feedback, grade }: any) => api.reviewSubmission(taskId, { feedback, grade }),
    onSuccess: () => { setMsg('Review saved.'); setReviewId(null); qc.invalidateQueries({ queryKey: ['teacher-bootstrap'] }); },
    onError: (e: any) => setMsg(e.message),
  });

  const suggest = useMutation({
    mutationFn: (taskId: number) => api.suggestFeedback(taskId),
    onSuccess: (d: any, taskId: number) => {
      setDrafts(prev => ({ ...prev, [taskId]: { feedback: d.note, grade: prev[taskId]?.grade || '' } }));
      setMsg('Suggested note added (' + (d.source === 'ollama' ? 'local AI model' : 'local rule-based helper') + '). You can edit it before saving.');
    },
    onError: (e: any) => setMsg(e.message),
  });

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading submissions…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load submissions.</div>;
  const submissions = q.data.submissions || [];
  const needle = search.trim().toLowerCase();
  const filtered = submissions.filter((s: any) => {
    const submitted = !!s.submitted_at || s.submission_status === 'submitted';
    const missing = !submitted && new Date(s.due_at).getTime() < Date.now();
    const matchesFilter =
      filter === 'all' ||
      (filter === 'review' && submitted && !s.grade) ||
      (filter === 'missing' && missing) ||
      (filter === 'graded' && !!s.grade);
    const matchesSearch = !needle || `${s.assignment_title} ${s.student_name} ${s.class_name}`.toLowerCase().includes(needle);
    return matchesFilter && matchesSearch;
  });
  const shown = filtered.slice(0, limit);

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-inbox" /> Submissions</h1>
          <p className="muted">Review student work like Google Classroom: see what was turned in, open links, leave feedback, and grade.</p>
        </div>
      </section>
      {msg && <div className="notice-box"><span><i className="bi bi-info-circle" /> {msg}</span> <button className="ghost-btn small" onClick={() => setMsg('')}><i className="bi bi-x-lg" /> Dismiss</button></div>}

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-inboxes" /> All student submissions</h2><div className="btn-row"><span className="muted">{submissions.length} assignment records</span><button className="ghost-btn small" onClick={() => {
          const rows = [['Student','Email','Class','Assignment','Due','Status','Submitted','Progress','RemainingHours','Grade','Feedback','PlanRisk','PlanNote']];
          for (const s of filtered) rows.push([s.student_name,s.student_email,s.class_name,s.assignment_title,s.due_at,s.submission_status || (s.submitted_at?'submitted':'assigned'),s.submitted_at||'',String(s.progress??''),String(s.remaining_hours??''),s.grade||'',(s.teacher_feedback||'').replace(/\n/g,' '),(s.plan_risk||''),(s.plan_note||'').replace(/\n/g,' ')]);
          const csv = rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\n');
          const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='learnova-submissions.csv'; a.click();
        }}><i className="bi bi-download" /> Export CSV</button></div></div>
        <div className="toolbar">
          <div className="search-field">
            <i className="bi bi-search" />
            <input value={search} onChange={e => { setSearch(e.target.value); setLimit(20); }} placeholder="Search by student, class or assignment…" aria-label="Search submissions" />
          </div>
          <div className="segmented" role="tablist" aria-label="Filter submissions">
            {([['all', 'All'], ['review', 'Needs review'], ['missing', 'Missing'], ['graded', 'Graded']] as Array<['all' | 'review' | 'missing' | 'graded', string]>).map(([key, label]) => (
              <button key={key} className={filter === key ? 'active' : ''} onClick={() => { setFilter(key); setLimit(20); }}>{label}</button>
            ))}
          </div>
        </div>
        <div className="muted small" style={{ marginBottom: '.7rem' }}>Showing {shown.length} of {filtered.length} matching records</div>
        <div className="submission-list stagger">
          {shown.map((s: any) => {
            const draft = drafts[s.task_id] || { feedback: s.teacher_feedback || '', grade: s.grade || '' };
            const submitted = !!s.submitted_at || s.submission_status === 'submitted';
            const missing = !submitted && new Date(s.due_at).getTime() < Date.now();
            return (
              <div key={s.task_id} className="submission-card">
                <div className="submission-head">
                  <div>
                    <strong>{s.assignment_title}</strong>
                    <div className="muted small">{s.student_name} · {s.class_name} · Due {fmtDate(s.due_at)}</div>
                  </div>
                  <div className="submission-badges">
                    {submitted ? <span className="status-badge done"><i className="bi bi-check-circle" /> Submitted</span> : missing ? <span className="status-badge missing"><i className="bi bi-exclamation-octagon" /> Missing</span> : <span className="status-badge assigned"><i className="bi bi-clock-history" /> Assigned</span>}
                    {s.grade ? <span className="status-badge graded"><i className="bi bi-award" /> Graded: {s.grade}</span> : submitted ? <span className="status-badge assigned"><i className="bi bi-hourglass" /> Needs review</span> : null}
                  </div>
                </div>
                <div className="submission-body">
                  <div className="submission-meta-row"><span><span className="muted small">Submitted:</span> {fmtDate(s.submitted_at)}</span><span><span className="muted small">Progress:</span> {Math.round(Number(s.progress||0))}%</span><span><span className="muted small">Remaining:</span> {Number(s.remaining_hours||0)}h</span></div>
                  {s.plan_note && <div className="notice-box" style={{display:'block', background:'rgba(5,191,219,.06)'}}><strong><i className="bi bi-robot" /> Plan note:</strong> {s.plan_note}{s.plan_risk ? <span className="muted"> (Risk: {s.plan_risk})</span> : ''}{s.plan_next_step ? <div className="muted small" style={{marginTop:'.25rem'}}>Suggested next step: {s.plan_next_step}</div> : ''}</div>}
                  {s.submission_text && <div className="submission-text"><span className="muted small">Student note:</span><p>{s.submission_text}</p></div>}
                  {s.submission_link && <div><span className="muted small">Link: </span><a href={s.submission_link} target="_blank" rel="noreferrer"><i className="bi bi-box-arrow-up-right" /> {s.submission_link}</a></div>}
                  {s.teacher_feedback && <div className="notice-box" style={{ display: 'block' }}><strong><i className="bi bi-chat-left-text" /> Feedback:</strong> {s.teacher_feedback}</div>}
                </div>
                <div className="assignment-tools">
                  <button className="ghost-btn small" onClick={() => setReviewId(reviewId === s.task_id ? null : s.task_id)} aria-expanded={reviewId === s.task_id}>
                    <i className={`bi ${reviewId === s.task_id ? 'bi-x-lg' : 'bi-pencil-square'}`} /> {reviewId === s.task_id ? 'Close review' : (s.teacher_feedback || s.grade) ? 'Edit review' : 'Review'}
                  </button>
                  {(s.teacher_feedback || s.grade) && <span className="muted small"><i className="bi bi-check2" /> {s.grade ? `Graded ${s.grade}` : 'Feedback given'}</span>}
                </div>
                {reviewId === s.task_id && (
                  <div className="submission-details">
                    <div className="review-grid">
                      <label>Feedback<textarea value={draft.feedback} onChange={e => setDrafts({ ...drafts, [s.task_id]: { ...draft, feedback: e.target.value } })} placeholder="Write helpful feedback..." /></label>
                      <label><span>Grade<InfoHint tip="Free text, so use whatever the school requires: a percentage, a letter or a short comment." /></span><input value={draft.grade} onChange={e => setDrafts({ ...drafts, [s.task_id]: { ...draft, grade: e.target.value } })} placeholder="e.g. 85%, A, Excellent" /></label>
                    </div>
                    <div className="btn-row">
                      <button className="ghost-btn small" type="button" disabled={suggest.isPending} onClick={() => suggest.mutate(s.task_id)}><i className="bi bi-magic" /> {suggest.isPending ? 'Drafting note…' : 'Suggest feedback note'}</button>
                      <button className="primary-btn small" disabled={review.isPending} onClick={() => review.mutate({ taskId: s.task_id, feedback: draft.feedback, grade: draft.grade })}><i className="bi bi-check2" /> {review.isPending ? 'Saving.' : 'Save review'}</button>
                      <button className="ghost-btn small" onClick={() => setReviewId(null)}>Cancel</button>
                    </div>
                    <div className="muted small" style={{marginTop:'.5rem'}}><i className="bi bi-robot" /> Suggestion uses the student's real submission, progress and plan data. Edit before saving.</div>
                  </div>
                )}
              </div>
            );
          })}
          {submissions.length === 0 && <div className="empty"><i className="bi bi-inbox" /> No submissions yet. Post assignments and enroll students first.</div>}
          {submissions.length > 0 && filtered.length === 0 && <div className="empty"><i className="bi bi-search" /> Nothing matches that search or filter.</div>}
        </div>
        {filtered.length > limit && (
          <div className="btn-row" style={{ marginTop: '1rem', justifyContent: 'center' }}>
            <button className="ghost-btn" onClick={() => setLimit(value => value + 20)}>
              <i className="bi bi-chevron-down" /> Load 20 more ({filtered.length - limit} left)
            </button>
          </div>
        )}
      </section>
    </>
  );
}
