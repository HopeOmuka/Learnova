import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../AuthContext';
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
  if (hours < 0) return { text: `overdue by ${span}`, tone: 'late' as const };
  if (hours < 48) return { text: `due in ${span}`, tone: 'soon' as const };
  return { text: `due in ${span}`, tone: 'ok' as const };
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const RING_RADIUS = 52;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const STATUS_TEXT: Record<string, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
};

function statusLabel(status: string | undefined): string {
  if (!status) return 'Not started';
  return STATUS_TEXT[status] ?? status.replace(/_/g, ' ');
}

export function StudentAssignments() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [pTitle,setPTitle]=useState(''); const [pDesc,setPDesc]=useState(''); const [pDue,setPDue]=useState(''); const [pHours,setPHours]=useState(1); const [showPersonal,setShowPersonal]=useState(false);
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const createPersonal = useMutation({
    mutationFn: () => api.createPersonalTask({ title: pTitle, description: pDesc, dueAt: new Date(pDue).toISOString(), estimatedHours: Number(pHours) }),
    onSuccess: () => { setMsg('Personal task added.'); setPTitle(''); setPDesc(''); setPDue(''); setPHours(1); setShowPersonal(false); qc.invalidateQueries({ queryKey: ['student-bootstrap'] }); },
    onError: (e:any) => setMsg(e.message),
  });
  const deletePersonal = useMutation({
    mutationFn: (taskId: number) => api.deletePersonalTask(taskId),
    onSuccess: () => { setMsg('Personal task deleted.'); qc.invalidateQueries({ queryKey: ['student-bootstrap'] }); },
    onError: (e:any) => setMsg(e.message),
  });
  const [editPersonalId, setEditPersonalId] = useState<number | null>(null);
  const [epTitle, setEpTitle] = useState(''); const [epDesc, setEpDesc] = useState(''); const [epDue, setEpDue] = useState(''); const [epHours, setEpHours] = useState(1);
  const editPersonal = useMutation({
    mutationFn: (taskId: number) => api.updatePersonalTask(taskId, { title: epTitle, description: epDesc, dueAt: new Date(epDue).toISOString(), estimatedHours: Number(epHours) }),
    onSuccess: () => { setMsg('Personal task updated and plan refreshed.'); setEditPersonalId(null); qc.invalidateQueries({ queryKey: ['student-bootstrap'] }); },
    onError: (e:any) => setMsg(e.message),
  });
  const openEditPersonal = (t: any) => {
    setEditPersonalId(t.task_id);
    setEpTitle(t.title || '');
    setEpDesc(t.description || '');
    setEpDue(toLocalInput(t.due_at));
    setEpHours(Number(t.estimated_hours || 1));
  };
  const [submitDrafts, setSubmitDrafts] = useState<Record<number, { text: string; link: string }>>({});
  const [progressDrafts, setProgressDrafts] = useState<Record<number, Draft>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  useEffect(() => { const qp = searchParams.get('q'); if (qp !== null) setSearch(qp); }, [searchParams]);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('due');
  const [openId, setOpenId] = useState<number | null>(null);

  const updateTask = useMutation({
    mutationFn: ({ taskId, body }: { taskId: number; body: any }) => api.updateTask(taskId, body),
    onSuccess: (_data, variables) => {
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
  const engineById = new Map<number, any>(analysis.tasks.map((item: any) => [item.task.id, item]));
  const turnedIn = taskDetails.filter(isTurnedIn).length;
  const overdue = taskDetails.filter((t) => !isTurnedIn(t) && new Date(t.due_at).getTime() < Date.now()).length;
  const graded = taskDetails.filter((t) => !!t.grade).length;
  const turnedShare = taskDetails.length ? turnedIn / taskDetails.length : 0;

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
  const closeEditor = (task: any) => {
    setProgressDrafts(({ [task.id]: _removed, ...rest }) => rest);
    setEditingId(null);
  };

  const groups = [
    { key: 'attention', title: 'Needs attention', icon: 'bi-exclamation-triangle', tone: 'attention', items: visible.filter((t) => !isTurnedIn(t) && dueLabel(t.due_at).tone !== 'ok') },
    { key: 'upcoming', title: 'Upcoming', icon: 'bi-calendar-week', tone: 'upcoming', items: visible.filter((t) => !isTurnedIn(t) && dueLabel(t.due_at).tone === 'ok') },
    { key: 'turned', title: 'Turned in', icon: 'bi-check2-circle', tone: 'turned', items: visible.filter(isTurnedIn) },
  ];

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-journal-check" /> Assignments</h1>
          <p className="muted">Read instructions, update progress and turn in work. Nothing changes until you press Save.</p>
        </div>
      </section>

      {user?.accountMode === 'personal' && (
        <section className="panel-card">
          <div className="panel-head"><h2><i className="bi bi-plus-circle" /> Add a personal task</h2><button className="ghost-btn small" onClick={()=>setShowPersonal(v=>!v)}>{showPersonal?'Close':'Add task'}</button></div>
          {showPersonal && <div className="form-stack reveal">
            <label>Title<input value={pTitle} onChange={e=>setPTitle(e.target.value)} placeholder="e.g. Revise Biology chapter 5" /></label>
            <label>Description (optional)<input value={pDesc} onChange={e=>setPDesc(e.target.value)} /></label>
            <label>Due date and time<input type="datetime-local" value={pDue} onChange={e=>setPDue(e.target.value)} /></label>
            <label>Estimated hours<input type="number" min={0.25} step={0.25} value={pHours} onChange={e=>setPHours(Number(e.target.value))} /></label>
            <button className="primary-btn" disabled={createPersonal.isPending || !pTitle.trim() || !pDue} onClick={()=>createPersonal.mutate()}>{createPersonal.isPending?'Adding…':'Add task'}</button>
          </div>}
          <p className="muted small">Personal mode: your tasks stay on this device and are not connected to a school.</p>
        </section>
      )}
      {msg && (
        <div className="notice-box">
          <span><i className="bi bi-info-circle" /> {msg}</span>
          <button className="ghost-btn small" onClick={() => setMsg('')}><i className="bi bi-x-lg" /> Dismiss</button>
        </div>
      )}

      <section className="assignment-hero">
        <div className="hero-progress">
          <svg viewBox="0 0 120 120" className="hero-ring" role="img" aria-label={`${Math.round(turnedShare * 100)}% of assignments turned in`}>
            <defs>
              <linearGradient id="heroRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#05BFDB" />
                <stop offset="70%" stopColor="#0A4D68" />
                <stop offset="100%" stopColor="#FF6B4A" />
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r={RING_RADIUS} className="hero-ring-track" />
            <circle
              cx="60" cy="60" r={RING_RADIUS} className="hero-ring-value"
              stroke="url(#heroRing)"
              strokeDasharray={RING_LENGTH}
              strokeDashoffset={RING_LENGTH * (1 - turnedShare)}
            />
          </svg>
          <div className="hero-progress-label">
            <strong>{Math.round(turnedShare * 100)}%</strong>
            <span>turned in</span>
          </div>
        </div>
        <div className="hero-facts">
          <div className="hero-fact"><i className="bi bi-collection" /><strong>{taskDetails.length}</strong><span>assignments</span></div>
          <div className="hero-fact"><i className="bi bi-check2-circle" /><strong>{turnedIn}</strong><span>turned in</span></div>
          <div className={`hero-fact ${overdue > 0 ? 'warn' : ''}`}><i className="bi bi-exclamation-octagon" /><strong>{overdue}</strong><span>overdue</span></div>
          <div className="hero-fact"><i className="bi bi-award" /><strong>{graded}</strong><span>graded</span></div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-inbox" /> My assignments</h2>
          <span className="muted">Update, turn in, or check feedback.</span>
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

        {taskDetails.length === 0 && <div className="empty"><i className="bi bi-inbox" /> {user?.accountMode === 'personal' ? 'No tasks yet. Add your first personal task above.' : 'No assignments yet. When your teacher posts work, it will appear here.'}</div>}
        {taskDetails.length > 0 && visible.length === 0 && <div className="empty"><i className="bi bi-search" /> Nothing matches that search or filter.</div>}

        {groups.map((group) => group.items.length > 0 && (
          <div key={group.key} className="assignment-group">
            <div className={`group-head ${group.tone}`}>
              <i className={`bi ${group.icon}`} />
              <h3>{group.title}</h3>
              <span className="group-count">{group.items.length}</span>
            </div>
            <div className="assignment-cards stagger">
              {group.items.map((t: any) => {
                const draft = submitDrafts[t.task_id] || { text: t.submission_text || '', link: t.submission_link || '' };
                const submitted = isTurnedIn(t);
                const when = dueLabel(t.due_at);
                const open = openId === t.task_id;
                const editing = editingId === t.task_id;
                const progressDraft = draftFor(t);
                const dirty = isDirty(t);
                const engine = engineById.get(t.task_id);
                const active = !!engine && engine.task.status !== 'completed';
                const tone = submitted ? 'done' : when.tone;
                const statusIcon = submitted ? 'bi-check-circle' : when.tone === 'late' ? 'bi-exclamation-octagon' : when.tone === 'soon' ? 'bi-alarm' : 'bi-clock-history';
                const statusText = submitted ? 'Turned in' : when.tone === 'late' ? 'Missing' : when.tone === 'soon' ? 'Due soon' : 'Assigned';
                return (
                  <article key={t.task_id} className={`assignment-card tone-${tone} ${open ? 'is-open' : ''}`}>
                    <div className="assignment-head">
                      <div className="assignment-title">
                        <div className="assignment-title-row">
                          <span className="assignment-icon"><i className={`bi ${submitted ? 'bi-check2-circle' : when.tone === 'late' ? 'bi-exclamation-octagon' : 'bi-journal-text'}`} /></span>
                          <div>
                            <strong>{t.title}</strong>
                            <div className="assignment-meta">
                              <span className="course-chip"><i className="bi bi-book" /> {t.class_name}</span>
                              <span className="meta-chip"><i className="bi bi-clock" /> {fmtDate(t.due_at)}</span>
                              <span className={`countdown ${when.tone}`}><i className="bi bi-alarm" /> {when.text}</span>
                              <span className="meta-chip"><i className="bi bi-hourglass" /> {fmtHours(Number(t.estimated_hours))} estimated<InfoHint tip="The total time this assignment is expected to take from start to finish. It is an estimate, not a timer." /></span>
                            </div>
                          </div>
                        </div>
                        {t.description && <div className="muted small assignment-desc">{t.description}</div>}
                      </div>
                      <div className="submission-badges">
                        <span className={`status-badge ${submitted ? 'done' : when.tone === 'late' ? 'missing' : when.tone === 'soon' ? 'assigned' : 'assigned'}`}>
                          <i className={`bi ${statusIcon}`} /> {statusText}
                        </span>
                        {t.grade && <span className="status-badge graded"><i className="bi bi-award" /> Grade: {t.grade}</span>}
                      </div>
                    </div>

                    <div className="assignment-progress">
                      <div className="progress-bar"><div style={{ width: `${Math.round(t.progress)}%` }} /></div>
                      <div className="progress-caption">
                        <span><i className="bi bi-graph-up" /> {Math.round(t.progress)}% done<InfoHint tip="How much of the assignment you have finished so far. 100% means the work is done." /></span>
                        <span><i className="bi bi-hourglass" /> {fmtHours(Number(t.remaining_hours))} left<InfoHint tip="The study time still left on this assignment. Saving a lower number frees time in your plan." /></span>
                        <span><i className="bi bi-list-check" /> {statusLabel(t.status)}<InfoHint tip="Not started = no progress yet; In progress = started but still working; Completed = turned in or marked done." /></span>
                      </div>
                    </div>

                    {t.teacher_feedback && (
                      <div className="notice-box assignment-feedback">
                        <span><strong><i className="bi bi-chat-left-text" /> Teacher feedback:</strong> {t.teacher_feedback}</span>
                      </div>
                    )}

                    <div className="assignment-tools">
                      {active && (
                        <button className={`ghost-btn small ${editing ? 'active' : ''}`} onClick={() => { setEditingId(editing ? null : t.task_id); if (!editing) setProgressDrafts((current) => ({ ...current, [t.task_id]: { progress: Math.round(t.progress), remainingHours: t.remaining_hours } })); }}>
                          <i className="bi bi-sliders" /> {editing ? 'Close progress' : 'Update progress'}
                        </button>
                      )}
                      <button className={`ghost-btn small ${open ? 'active' : ''}`} onClick={() => setOpenId(open ? null : t.task_id)} aria-expanded={open}>
                        <i className={`bi ${open ? 'bi-chevron-up' : 'bi-send'}`} /> {submitted ? (open ? 'Hide submission' : 'View submission') : (open ? 'Hide turn-in' : 'Turn in work')}
                      </button>
                      {t.class_name === 'Personal tasks' && (
                        <>
                          <button className={`ghost-btn small ${editPersonalId === t.task_id ? 'active' : ''}`} onClick={() => editPersonalId === t.task_id ? setEditPersonalId(null) : openEditPersonal(t)} aria-expanded={editPersonalId === t.task_id}>
                            <i className="bi bi-pencil" /> {editPersonalId === t.task_id ? 'Close edit' : 'Edit'}
                          </button>
                          <button className="ghost-btn small" onClick={() => { if (confirm('Delete this personal task?')) deletePersonal.mutate(t.task_id); }} disabled={deletePersonal.isPending}>
                            <i className="bi bi-trash3" /> Delete
                          </button>
                        </>
                      )}
                      {submitted && <span className="muted small"><i className="bi bi-check2" /> {fmtDate(t.submitted_at)}</span>}
                    </div>

                    {editPersonalId === t.task_id && t.class_name === 'Personal tasks' && (
                      <div className="assignment-editor personal-edit reveal">
                        <div className="editor-grid personal-edit-grid">
                          <label>Title<input value={epTitle} onChange={e => setEpTitle(e.target.value)} placeholder="e.g. Revise Biology chapter 5" /></label>
                          <label>Estimated hours<input type="number" min={0.25} step={0.25} value={epHours} onChange={e => setEpHours(Number(e.target.value))} /></label>
                          <label>Due date and time<input type="datetime-local" value={epDue} onChange={e => setEpDue(e.target.value)} /></label>
                          <label>Description (optional)<input value={epDesc} onChange={e => setEpDesc(e.target.value)} /></label>
                        </div>
                        <div className="btn-row">
                          <button className="primary-btn small" disabled={editPersonal.isPending || !epTitle.trim() || !epDue} onClick={() => editPersonal.mutate(t.task_id)}>
                            <i className="bi bi-check2" /> {editPersonal.isPending ? 'Saving…' : 'Save changes'}
                          </button>
                          <button className="ghost-btn small" onClick={() => setEditPersonalId(null)}>Cancel</button>
                          <span className="muted small">Changing hours recalculates remaining work from your progress.</span>
                        </div>
                      </div>
                    )}

                    {editing && (
                      <div className="assignment-editor">
                        <div className="editor-grid">
                          <label>
                            <span>Progress <b className="tracker-progress-value">{progressDraft.progress}%</b><InfoHint tip="Drag to show how much of the assignment you have finished so far." /></span>
                            <input
                              type="range" min={0} max={100} value={progressDraft.progress}
                              className="progress-slider"
                              style={{ ['--val' as any]: `${progressDraft.progress}%` }}
                              onChange={e => setDraft(t, { progress: Number(e.target.value) })}
                            />
                            <div className="slider-scale" aria-hidden="true"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
                          </label>
                          <label>
                            <span>Remaining hours<InfoHint tip="How much study time is still left. Lower it as you finish parts of the work, then press Save so the plan updates." /></span>
                            <div className="stepper">
                              <button type="button" onClick={() => setDraft(t, { remainingHours: Math.max(0, progressDraft.remainingHours - 0.5) })} aria-label="Half an hour less"><i className="bi bi-dash-lg" /></button>
                              <input
                                type="number" min={0} step={0.5} value={progressDraft.remainingHours}
                                onChange={e => setDraft(t, { remainingHours: Math.max(0, Number(e.target.value)) })}
                              />
                              <button type="button" onClick={() => setDraft(t, { remainingHours: progressDraft.remainingHours + 0.5 })} aria-label="Half an hour more"><i className="bi bi-plus-lg" /></button>
                            </div>
                          </label>
                        </div>
                        <div className="btn-row">
                          <button className="primary-btn small" disabled={!dirty || updateTask.isPending} onClick={() => saveDraft(t)}>
                            <i className="bi bi-check2" /> {updateTask.isPending ? 'Saving…' : 'Save'}
                          </button>
                          <button className="ghost-btn small" onClick={() => closeEditor(t)}>Cancel</button>
                          <button className="ghost-btn small" onClick={() => setDraft(t, { progress: 100, remainingHours: 0 })}><i className="bi bi-check2-all" /> Mark done</button>
                          {dirty && <span className="dirty-note"><i className="bi bi-circle-fill" /> Unsaved changes</span>}
                        </div>
                      </div>
                    )}

                    {open && (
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
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
