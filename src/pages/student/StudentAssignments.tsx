import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { fmtDate, fmtHours } from '../../lib/format';

export function StudentAssignments() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const [submitDrafts, setSubmitDrafts] = useState<Record<number, { text: string; link: string }>>({});
  const [msg, setMsg] = useState('');

  const updateTask = useMutation({
    mutationFn: ({ taskId, body }: { taskId: number; body: any }) => api.updateTask(taskId, body),
    onSuccess: (data) => {
      qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: data.analysis } : old);
      setMsg('Progress updated and plan refreshed.');
    },
    onError: (e: any) => setMsg(e.message),
  });
  const submitTask = useMutation({
    mutationFn: ({ taskId, text, link }: { taskId: number; text: string; link: string }) => api.submitTask(taskId, { submissionText: text, submissionLink: link }),
    onSuccess: () => { setMsg('Assignment turned in.'); qc.invalidateQueries({ queryKey: ['student-bootstrap'] }); },
    onError: (e: any) => setMsg(e.message),
  });
  const unsubmitTask = useMutation({
    mutationFn: (taskId: number) => api.unsubmitTask(taskId),
    onSuccess: () => { setMsg('Assignment unsubmitted.'); qc.invalidateQueries({ queryKey: ['student-bootstrap'] }); },
    onError: (e: any) => setMsg(e.message),
  });

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading assignments…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load assignments. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const taskDetails = q.data.taskDetails ?? [];
  const analysis = q.data.analysis;
  const activeTasks = analysis.tasks.filter((t: any) => t.task.status !== 'completed');
  const submittedCount = taskDetails.filter((t: any) => t.submitted_at || t.submission_status === 'submitted').length;

  return (
    <>
      <section className="page-intro">
        <div>
          <h1>Assignments</h1>
          <p className="muted">Read instructions, update progress, and turn in work like Google Classroom.</p>
        </div>
        <div className="user-chip">{submittedCount} turned in · {taskDetails.length} total</div>
      </section>
      {msg && <div className="notice-box">{msg} <button className="ghost-btn small" onClick={() => setMsg('')}>Dismiss</button></div>}

      <section className="panel-card">
        <div className="panel-head"><h2>Track your progress</h2><span className="muted">Update progress so Learnova can replan.</span></div>
        <div className="progress-tracker">
          {activeTasks.map((item: any) => (
            <div key={item.task.id} className="tracker-row">
              <div className="tracker-title">
                <strong>{item.task.title}</strong>
                <span className="muted small">{item.task.courseName} · {fmtHours(item.task.remainingHours)} remaining</span>
              </div>
              <label className="tracker-slider">
                <span className="muted small">Progress {Math.round(item.task.progress)}%</span>
                <input
                  type="range" min={0} max={100} value={Math.round(item.task.progress)}
                  onChange={e => updateTask.mutate({ taskId: item.task.id, body: { progress: Number(e.target.value) } })}
                />
              </label>
              <label className="tracker-hours">
                <span className="muted small">Remaining hours</span>
                <input
                  type="number" min={0} step={0.5} value={item.task.remainingHours}
                  onChange={e => updateTask.mutate({ taskId: item.task.id, body: { remainingHours: Number(e.target.value) } })}
                />
              </label>
            </div>
          ))}
          {activeTasks.length === 0 && <div className="empty">No active tasks. You're all caught up.</div>}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2>My assignments & turn in work</h2><span className="muted">Add a note or link, then turn it in.</span></div>
        <div className="submission-list">
          {taskDetails.map((t: any) => {
            const draft = submitDrafts[t.task_id] || { text: t.submission_text || '', link: t.submission_link || '' };
            const submitted = !!t.submitted_at || t.submission_status === 'submitted';
            const overdue = !submitted && new Date(t.due_at).getTime() < Date.now();
            return (
              <div key={t.task_id} className="submission-card">
                <div className="submission-head">
                  <div>
                    <strong>{t.title}</strong>
                    <div className="muted small">{t.class_name} · Due {fmtDate(t.due_at)} · Estimated {fmtHours(Number(t.estimated_hours))}</div>
                    {t.description && <div className="muted small" style={{ marginTop: '.35rem' }}>{t.description}</div>}
                  </div>
                  <div className="submission-badges">
                    {submitted ? <span className="risk risk-low">Turned in</span> : overdue ? <span className="risk risk-overdue">Missing</span> : <span className="risk risk-medium">Assigned</span>}
                    {t.grade && <span className="risk risk-safe">Grade: {t.grade}</span>}
                  </div>
                </div>
                {t.teacher_feedback && <div className="notice-box" style={{ display: 'block' }}><strong>Teacher feedback:</strong> {t.teacher_feedback}</div>}
                <div className="review-grid">
                  <label>Your answer / note
                    <textarea
                      value={draft.text} disabled={submitted}
                      onChange={e => setSubmitDrafts({ ...submitDrafts, [t.task_id]: { ...draft, text: e.target.value } })}
                      placeholder="Type your answer or a note for your teacher..."
                    />
                  </label>
                  <label>Link to your work (Google Doc, file link, etc.)
                    <input
                      value={draft.link} disabled={submitted}
                      onChange={e => setSubmitDrafts({ ...submitDrafts, [t.task_id]: { ...draft, link: e.target.value } })}
                      placeholder="https://..."
                    />
                  </label>
                </div>
                <div className="btn-row">
                  {!submitted ? (
                    <button className="primary-btn small" disabled={submitTask.isPending} onClick={() => submitTask.mutate({ taskId: t.task_id, text: draft.text, link: draft.link })}>
                      {submitTask.isPending ? 'Turning in…' : 'Turn in'}
                    </button>
                  ) : (
                    <button className="ghost-btn small" disabled={unsubmitTask.isPending} onClick={() => unsubmitTask.mutate(t.task_id)}>Unsubmit</button>
                  )}
                  {submitted && <span className="muted small">Turned in {fmtDate(t.submitted_at)}</span>}
                </div>
              </div>
            );
          })}
          {taskDetails.length === 0 && <div className="empty">No assignments yet.</div>}
        </div>
      </section>
    </>
  );
}
