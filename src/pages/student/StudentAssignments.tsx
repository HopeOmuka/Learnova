import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { InfoHint } from '../../components/InfoHint';
import { fmtDate, fmtHours } from '../../lib/format';

type Filter = 'all' | 'todo' | 'turned' | 'graded';

export function StudentAssignments() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const [submitDrafts, setSubmitDrafts] = useState<Record<number, { text: string; link: string }>>({});
  const [msg, setMsg] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<number | null>(null);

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

  const taskDetails: any[] = q.data?.taskDetails ?? [];
  const isTurnedIn = (t: any) => !!t.submitted_at || t.submission_status === 'submitted';
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return taskDetails.filter((t) => {
      const matchesSearch = !needle || `${t.title} ${t.class_name}`.toLowerCase().includes(needle);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'todo' && !isTurnedIn(t)) ||
        (filter === 'turned' && isTurnedIn(t)) ||
        (filter === 'graded' && !!t.grade);
      return matchesSearch && matchesFilter;
    });
  }, [taskDetails, search, filter]);

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading assignments…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load assignments. <button className="ghost-btn" onClick={() => q.refetch()}><i className="bi bi-arrow-repeat" /> Retry</button></div>;

  const analysis = q.data.analysis;
  const activeTasks = analysis.tasks.filter((t: any) => t.task.status !== 'completed');
  const turnedIn = taskDetails.filter(isTurnedIn).length;
  const overdue = taskDetails.filter((t) => !isTurnedIn(t) && new Date(t.due_at).getTime() < Date.now()).length;
  const graded = taskDetails.filter((t) => !!t.grade).length;

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-journal-check" /> Assignments</h1>
          <p className="muted">Read instructions, update progress and turn in work. Every change re-plans your study sessions.</p>
        </div>
        <div className="btn-row">
          <span className="user-chip"><i className="bi bi-check2-circle" /> {turnedIn} turned in</span>
          <span className="user-chip"><i className="bi bi-collection" /> {taskDetails.length} total</span>
          {overdue > 0 && <span className="user-chip" style={{ background: '#fee2e2', color: '#b91c1c' }}><i className="bi bi-exclamation-octagon" /> {overdue} overdue</span>}
        </div>
      </section>

      {msg && (
        <div className="notice-box">
          <span><i className="bi bi-info-circle" /> {msg}</span>
          <button className="ghost-btn small" onClick={() => setMsg('')}><i className="bi bi-x-lg" /> Dismiss</button>
        </div>
      )}

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-sliders" /> Track your progress</h2>
          <span className="muted">Update progress so Learnova can replan.</span>
        </div>
        <div className="progress-tracker stagger">
          {activeTasks.map((item: any) => (
            <div key={item.task.id} className="tracker-row">
              <div className="tracker-title">
                <strong>{item.task.title}</strong>
                <span className="muted small">
                  <span className="course-chip"><i className="bi bi-book" /> {item.task.courseName}</span>
                  {' '}· {fmtHours(item.task.remainingHours)} remaining
                </span>
              </div>
              <label className="tracker-slider">
                <span className="muted small">
                  Progress <b className="tracker-progress-value">{Math.round(item.task.progress)}%</b>
                  <InfoHint tip="How much of the task is done. Progress is separate from turning work in: it changes the hours the planner expects." />
                </span>
                <input
                  type="range" min={0} max={100} value={Math.round(item.task.progress)}
                  onChange={e => updateTask.mutate({ taskId: item.task.id, body: { progress: Number(e.target.value) } })}
                />
              </label>
              <label className="tracker-hours">
                <span className="muted small">
                  Remaining hours
                  <InfoHint tip="Your estimate of the hours still needed. It is what the scheduler plans with, so an honest number makes the plan useful." />
                </span>
                <input
                  type="number" min={0} step={0.5} value={item.task.remainingHours}
                  onChange={e => updateTask.mutate({ taskId: item.task.id, body: { remainingHours: Number(e.target.value) } })}
                />
              </label>
            </div>
          ))}
          {activeTasks.length === 0 && <div className="empty"><i className="bi bi-check2-all" /> No active tasks. You're all caught up.</div>}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-inbox" /> My assignments & turn in work</h2>
          <span className="muted">Add a note or link, then turn it in.</span>
        </div>

        <div className="toolbar">
          <div className="search-field">
            <i className="bi bi-search" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by title or class…" aria-label="Search assignments" />
          </div>
          <div className="segmented" role="tablist" aria-label="Filter assignments">
            {([['all', 'All'], ['todo', 'To do'], ['turned', 'Turned in'], ['graded', 'Graded']] as Array<[Filter, string]>).map(([key, label]) => (
              <button key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label}</button>
            ))}
          </div>
        </div>

        <div className="submission-list stagger">
          {visible.map((t: any) => {
            const draft = submitDrafts[t.task_id] || { text: t.submission_text || '', link: t.submission_link || '' };
            const submitted = isTurnedIn(t);
            const late = !submitted && new Date(t.due_at).getTime() < Date.now();
            const open = openId === t.task_id;
            return (
              <article key={t.task_id} className={`assignment-card ${open ? 'is-open' : ''}`}>
                <div className="assignment-head">
                  <div className="assignment-title">
                    <strong>{t.title}</strong>
                    <div className="assignment-meta">
                      <span className="course-chip"><i className="bi bi-book" /> {t.class_name}</span>
                      <span className="meta-chip"><i className="bi bi-clock" /> Due {fmtDate(t.due_at)}</span>
                      <span className="meta-chip">
                        <i className="bi bi-hourglass" /> {fmtHours(Number(t.estimated_hours))} estimated
                        <InfoHint tip="The teacher's estimate of the time a typical student needs for this assignment." />
                      </span>
                    </div>
                    {t.description && <div className="muted small" style={{ marginTop: '.35rem' }}>{t.description}</div>}
                  </div>
                  <div className="submission-badges">
                    {submitted
                      ? <span className="status-badge done"><i className="bi bi-check-circle" /> Turned in</span>
                      : late
                        ? <span className="status-badge missing"><i className="bi bi-exclamation-octagon" /> Missing</span>
                        : <span className="status-badge assigned"><i className="bi bi-clock-history" /> Assigned</span>}
                    {t.grade && <span className="status-badge graded"><i className="bi bi-award" /> Grade: {t.grade}</span>}
                  </div>
                </div>

                {t.teacher_feedback && (
                  <div className="assignment-body">
                    <div className="notice-box" style={{ display: 'block' }}>
                      <strong><i className="bi bi-chat-left-text" /> Teacher feedback:</strong> {t.teacher_feedback}
                    </div>
                  </div>
                )}

                <div className="assignment-tools">
                  <button className="ghost-btn small" onClick={() => setOpenId(open ? null : t.task_id)} aria-expanded={open}>
                    <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`} /> {open ? 'Hide submission' : 'Open submission'}
                  </button>
                  {submitted && <span className="muted small"><i className="bi bi-check2" /> Turned in {fmtDate(t.submitted_at)}</span>}
                </div>

                {open && (
                  <div className="assignment-body">
                    <div className="submission-details">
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
                            <i className="bi bi-send" /> {submitTask.isPending ? 'Turning in…' : 'Turn in'}
                          </button>
                        ) : (
                          <button className="ghost-btn small" disabled={unsubmitTask.isPending} onClick={() => unsubmitTask.mutate(t.task_id)}>
                            <i className="bi bi-arrow-counterclockwise" /> {unsubmitTask.isPending ? 'Unsubmitting…' : 'Unsubmit'}
                          </button>
                        )}
                        <span className="muted small"><i className="bi bi-info-circle" /> Turning in marks the task complete; unsubmit puts it back in progress.</span>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
          {taskDetails.length === 0 && <div className="empty"><i className="bi bi-inbox" /> No assignments yet.</div>}
          {taskDetails.length > 0 && visible.length === 0 && <div className="empty"><i className="bi bi-search" /> Nothing matches that search or filter.</div>}
        </div>
      </section>
    </>
  );
}
