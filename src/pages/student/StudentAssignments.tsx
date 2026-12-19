import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { InfoHint } from '../../components/InfoHint';
import { fmtDate, fmtHours } from '../../lib/format';

type Filter = 'all' | 'todo' | 'turned' | 'graded';
type Sort = 'due' | 'title' | 'status';

interface Draft { progress: number; remainingHours: number }

/** "due in 2d" / "overdue by 5h", with a tone for the badge. */
function dueLabel(iso: string) {
  const hours = (new Date(iso).getTime() - Date.now()) / 3600000;
  const span = Math.abs(hours) < 24 ? `${Math.max(1, Math.round(Math.abs(hours)))}h` : `${Math.round(Math.abs(hours) / 24)}d`;
  if (hours < 0) return { text: `overdue by ${span}`, tone: 'late' };
  if (hours < 48) return { text: `due in ${span}`, tone: 'soon' };
  return { text: `due in ${span}`, tone: 'ok' };
}

export function StudentAssignments() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const [submitDrafts, setSubmitDrafts] = useState<Record<number, { text: string; link: string }>>({});
  const [progressDrafts, setProgressDrafts] = useState<Record<number, Draft>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('due');
  const [openId, setOpenId] = useState<number | null>(null);

  const updateTask = useMutation({
    mutationFn: ({ taskId, body }: { taskId: number; body: any }) => api.updateTask(taskId, body),
    onSuccess: (_data, variables) => {
      // Refetch the bootstrap so both the analysis and the task details agree.
      qc.invalidateQueries({ queryKey: ['student-bootstrap'] });
      setProgressDrafts(({ [variables.taskId]: _removed, ...rest }) => rest);
      setEditingId(null);
      setMsg('Progress saved and plan refreshed.');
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
    const rows = taskDetails.filter((t) => {
      const matchesSearch = !needle || `${t.title} ${t.class_name}`.toLowerCase().includes(needle);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'todo' && !isTurnedIn(t)) ||
        (filter === 'turned' && isTurnedIn(t)) ||
        (filter === 'graded' && !!t.grade);
      return matchesSearch && matchesFilter;
    });
    const statusRank = (t: any) => (isTurnedIn(t) ? 2 : new Date(t.due_at).getTime() < Date.now() ? 0 : 1);
    return [...rows].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      if (sort === 'status') return statusRank(a) - statusRank(b) || new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
      return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
    });
  }, [taskDetails, search, filter, sort]);

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading assignments…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load assignments. <button className="ghost-btn" onClick={() => q.refetch()}><i className="bi bi-arrow-repeat" /> Retry</button></div>;

  const analysis = q.data.analysis;
  const activeTasks = analysis.tasks.filter((t: any) => t.task.status !== 'completed');
  const turnedIn = taskDetails.filter(isTurnedIn).length;
  const overdue = taskDetails.filter((t) => !isTurnedIn(t) && new Date(t.due_at).getTime() < Date.now()).length;
  const graded = taskDetails.filter((t) => !!t.grade).length;

  const draftFor = (task: any): Draft => progressDrafts[task.id] ?? { progress: Math.round(task.progress), remainingHours: task.remainingHours };
  const isDirty = (task: any) => {
    const draft = progressDrafts[task.id];
    return !!draft && (draft.progress !== Math.round(task.progress) || draft.remainingHours !== task.remainingHours);
  };
  const setDraft = (task: any, patch: Partial<Draft>) => {
    setProgressDrafts((current) => ({ ...current, [task.id]: { ...draftFor(task), ...patch } }));
  };
  const saveDraft = (task: any) => {
    const draft = draftFor(task);
    updateTask.mutate({ taskId: task.id, body: { progress: draft.progress, remainingHours: draft.remainingHours } });
  };

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-journal-check" /> Assignments</h1>
          <p className="muted">Read instructions, update progress and turn in work. Nothing changes until you press Save.</p>
        </div>
        <div className="btn-row">
          <button className="ghost-btn" onClick={() => q.refetch()}><i className="bi bi-arrow-repeat" /> Refresh</button>
        </div>
      </section>

      {msg && (
        <div className="notice-box">
          <span><i className="bi bi-info-circle" /> {msg}</span>
          <button className="ghost-btn small" onClick={() => setMsg('')}><i className="bi bi-x-lg" /> Dismiss</button>
        </div>
      )}

      <section className="summary-strip stagger">
        <div><i className="bi bi-collection" /><strong>{taskDetails.length}</strong><span>assignments</span></div>
        <div><i className="bi bi-check2-circle" /><strong>{turnedIn}</strong><span>turned in</span></div>
        <div className={overdue > 0 ? 'warn' : ''}><i className="bi bi-exclamation-octagon" /><strong>{overdue}</strong><span>overdue</span></div>
        <div><i className="bi bi-award" /><strong>{graded}</strong><span>graded</span></div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-sliders" /> Update progress</h2>
          <span className="muted">Edit a task, then save. Your plan is only recalculated on save.</span>
        </div>
        <div className="progress-grid stagger">
          {activeTasks.map((item: any) => {
            const task = item.task;
            const draft = draftFor(task);
            const dirty = isDirty(task);
            const editing = editingId === task.id;
            return (
              <div key={task.id} className={`progress-card ${dirty ? 'dirty' : ''} ${editing ? 'editing' : ''}`}>
                <div className="progress-head">
                  <div className="progress-title">
                    <strong>{task.title}</strong>
                    <div className="assignment-meta">
                      <span className="course-chip"><i className="bi bi-book" /> {task.courseName}</span>
                      <span className="meta-chip"><i className="bi bi-clock" /> due {fmtDate(task.dueAt)}</span>
                    </div>
                  </div>
                  <span className="progress-pill">{Math.round(task.progress)}%</span>
                </div>

                {editing ? (
                  <div className="progress-editor">
                    <label>
                      <span>Progress <b className="tracker-progress-value">{draft.progress}%</b></span>
                      <input
                        type="range" min={0} max={100} value={draft.progress}
                        className="progress-slider"
                        style={{ ['--val' as any]: `${draft.progress}%` }}
                        onChange={e => setDraft(task, { progress: Number(e.target.value) })}
                      />
                      <div className="slider-scale" aria-hidden="true"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
                    </label>
                    <label>
                      <span>Remaining hours</span>
                      <div className="stepper">
                        <button type="button" onClick={() => setDraft(task, { remainingHours: Math.max(0, draft.remainingHours - 0.5) })} aria-label="Half an hour less"><i className="bi bi-dash-lg" /></button>
                        <input
                          type="number" min={0} step={0.5} value={draft.remainingHours}
                          onChange={e => setDraft(task, { remainingHours: Math.max(0, Number(e.target.value)) })}
                        />
                        <button type="button" onClick={() => setDraft(task, { remainingHours: draft.remainingHours + 0.5 })} aria-label="Half an hour more"><i className="bi bi-plus-lg" /></button>
                      </div>
                    </label>
                    <div className="btn-row">
                      <button className="primary-btn small" disabled={!dirty || updateTask.isPending} onClick={() => saveDraft(task)}>
                        <i className="bi bi-check2" /> {updateTask.isPending ? 'Saving…' : 'Save'}
                      </button>
                      <button className="ghost-btn small" onClick={() => { setProgressDrafts(({ [task.id]: _removed, ...rest }) => rest); setEditingId(null); }}>
                        Cancel
                      </button>
                      <button className="ghost-btn small" onClick={() => setDraft(task, { progress: 100, remainingHours: 0 })}>
                        <i className="bi bi-check2-all" /> Mark done
                      </button>
                      {dirty && <span className="dirty-note"><i className="bi bi-circle-fill" /> Unsaved changes</span>}
                    </div>
                  </div>
                ) : (
                  <div className="progress-view">
                    <div className="progress-bar"><div style={{ width: `${task.progress}%` }} /></div>
                    <div className="progress-meta">
                      <span><i className="bi bi-hourglass" /> {fmtHours(task.remainingHours)} left</span>
                      <span><i className="bi bi-list-check" /> {task.status?.replace('_', ' ') ?? 'active'}</span>
                      <button className="ghost-btn small" onClick={() => setEditingId(task.id)}><i className="bi bi-pencil" /> Update</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {activeTasks.length === 0 && <div className="empty"><i className="bi bi-check2-all" /> No active tasks. You're all caught up.</div>}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-inbox" /> My assignments</h2>
          <span className="muted"><i className="bi bi-send" /> Turn in a note or a link.</span>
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
          <label className="sort-field">
            <i className="bi bi-sort-down" />
            <select value={sort} onChange={e => setSort(e.target.value as Sort)} aria-label="Sort assignments">
              <option value="due">Due date</option>
              <option value="title">Title</option>
              <option value="status">Status</option>
            </select>
          </label>
        </div>

        <div className="submission-list stagger">
          {visible.map((t: any) => {
            const draft = submitDrafts[t.task_id] || { text: t.submission_text || '', link: t.submission_link || '' };
            const submitted = isTurnedIn(t);
            const when = dueLabel(t.due_at);
            const open = openId === t.task_id;
            return (
              <article key={t.task_id} className={`assignment-card ${open ? 'is-open' : ''}`}>
                <div className="assignment-head">
                  <div className="assignment-title">
                    <strong>{t.title}</strong>
                    <div className="assignment-meta">
                      <span className="course-chip"><i className="bi bi-book" /> {t.class_name}</span>
                      <span className="meta-chip"><i className="bi bi-clock" /> {fmtDate(t.due_at)}</span>
                      <span className={`countdown ${when.tone}`}><i className="bi bi-alarm" /> {when.text}</span>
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
                      : when.tone === 'late'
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
