import { useState } from 'react';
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
  const review = useMutation({
    mutationFn: ({ taskId, feedback, grade }: any) => api.reviewSubmission(taskId, { feedback, grade }),
    onSuccess: () => { setMsg('Review saved.'); qc.invalidateQueries({ queryKey: ['teacher-bootstrap'] }); },
    onError: (e: any) => setMsg(e.message),
  });

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading submissions…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load submissions.</div>;
  const submissions = q.data.submissions || [];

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
        <div className="panel-head"><h2><i className="bi bi-inboxes" /> All student submissions</h2><span className="muted">{submissions.length} assignment records</span></div>
        <div className="submission-list stagger">
          {submissions.map((s: any) => {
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
                  <div><span className="muted small">Submitted:</span> {fmtDate(s.submitted_at)}</div>
                  {s.submission_text && <div className="submission-text"><span className="muted small">Student note:</span><p>{s.submission_text}</p></div>}
                  {s.submission_link && <div><span className="muted small">Link: </span><a href={s.submission_link} target="_blank" rel="noreferrer"><i className="bi bi-box-arrow-up-right" /> {s.submission_link}</a></div>}
                </div>
                <div className="review-grid">
                  <label>Feedback<textarea value={draft.feedback} onChange={e => setDrafts({ ...drafts, [s.task_id]: { ...draft, feedback: e.target.value } })} placeholder="Write helpful feedback..." /></label>
                  <label><span>Grade<InfoHint tip="Free text, so use whatever the school requires: a percentage, a letter or a short comment." /></span><input value={draft.grade} onChange={e => setDrafts({ ...drafts, [s.task_id]: { ...draft, grade: e.target.value } })} placeholder="e.g. 85%, A, Excellent" /></label>
                </div>
                <div className="btn-row">
                  <button className="primary-btn small" disabled={review.isPending} onClick={() => review.mutate({ taskId: s.task_id, feedback: draft.feedback, grade: draft.grade })}><i className="bi bi-check2" /> {review.isPending ? 'Saving…' : 'Save review'}</button>
                </div>
              </div>
            );
          })}
          {submissions.length === 0 && <div className="empty"><i className="bi bi-inbox" /> No submissions yet. Post assignments and enroll students first.</div>}
        </div>
      </section>
    </>
  );
}