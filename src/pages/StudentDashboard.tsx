import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { StudyCalendar } from '../components/StudyCalendar';
import { riskFallbackLabel } from '../lib/plan';
import type { AnalysisResult, AvailabilitySlot } from '@shared/engine';

function fmtHours(h: number) {
  if (!Number.isFinite(h)) return '—';
  if (Math.abs(h) < 1) return `${Math.round(h * 60)}m`;
  const w = Math.floor(Math.abs(h));
  const m = Math.round((Math.abs(h) - w) * 60);
  return `${h < 0 ? '-' : ''}${w}h${m ? ` ${m}m` : ''}`;
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
function riskClass(level: string) {
  return `risk risk-${level}`;
}
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function ScoreRing({ score }: { score: number }) {
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100);
  return (
    <svg className="score-ring" width="52" height="52" viewBox="0 0 52 52" aria-label={`Priority ${Math.round(score)} out of 100`}>
      <circle cx="26" cy="26" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="5" />
      <circle cx="26" cy="26" r={radius} fill="none" stroke="url(#scoreGradient)" strokeWidth="5" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} transform="rotate(-90 26 26)" />
      <defs>
        <linearGradient id="scoreGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#0ea5a4" />
        </linearGradient>
      </defs>
      <text x="26" y="30" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0f172a">{Math.round(score)}</text>
    </svg>
  );
}

function minutesToTime(m: number) {
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}
function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function StudentDashboard() {
  const { user, logout } = useAuth();
  const qc = useQueryClient();
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [availDraft, setAvailDraft] = useState<AvailabilitySlot[] | null>(null);

  const [submitDrafts, setSubmitDrafts] = useState<Record<number, { text: string; link: string }>>({});
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const refresh = useMutation({
    mutationFn: () => api.refreshAnalysis('manual-refresh'),
    onSuccess: (data) => qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: data.analysis } : old),
  });
  const updateTask = useMutation({
    mutationFn: ({ taskId, body }: { taskId: number; body: any }) => api.updateTask(taskId, body),
    onSuccess: (data) => qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: data.analysis } : old),
  });
  const submitTask = useMutation({
    mutationFn: ({ taskId, text, link }: { taskId: number; text: string; link: string }) => api.submitTask(taskId, { submissionText: text, submissionLink: link }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['student-bootstrap'] }),
  });
  const unsubmitTask = useMutation({
    mutationFn: (taskId: number) => api.unsubmitTask(taskId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['student-bootstrap'] }),
  });
  const saveAvail = useMutation({
    mutationFn: (slots: AvailabilitySlot[]) => api.saveAvailability(slots),
    onSuccess: (data) => {
      qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: data.analysis, availability: data.availability } : old);
      setAvailDraft(null);
    },
  });

  const analysis: AnalysisResult | undefined = q.data?.analysis;
  const tasks = analysis?.tasks?.filter(t => t.task.status !== 'completed') ?? [];
  const completed = analysis?.tasks?.filter(t => t.task.status === 'completed') ?? [];
  const selected = useMemo(() => analysis?.tasks.find(t => t.task.id === (selectedTaskId ?? tasks[0]?.task.id)) ?? tasks[0], [analysis, selectedTaskId, tasks]);
  const availability = availDraft ?? q.data?.availability ?? [];
  const taskDetails = q.data?.taskDetails ?? [];
  const priorityCounts = {
    high: tasks.filter(t => t.priority.score >= 60).length,
    medium: tasks.filter(t => t.priority.score >= 35 && t.priority.score < 60).length,
    low: tasks.filter(t => t.priority.score < 35).length,
  };

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading dashboard…</div>;
  if (q.error || !analysis) return <div className="loading-screen">Error loading dashboard: {(q.error as any)?.message}<button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const w = analysis.workload;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <div className="brand-inline"><span className="brand-mark small">L</span><span>Learnova</span></div>
          <div className="muted">Student workload intelligence</div>
        </div>
        <div className="topbar-actions">
          <span className="user-chip">{user?.name}</span>
          <button className="ghost-btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}>{refresh.isPending ? 'Refreshing…' : 'Refresh plan'}</button>
          <button className="ghost-btn" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main className="dashboard">
        <section className="page-intro">
          <div>
            <h1>My dashboard</h1>
            <p className="muted">See what to work on, turn in assignments, and understand your plan in plain language.</p>
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-head"><h2>What you should know</h2><span className="muted">Simple summary</span></div>
          <div className="report-list">
            <div className="report-item"><strong>{tasks[0] ? `Start with: ${tasks[0].task.title}` : 'You are all caught up!'}</strong><span className="muted">{tasks[0] ? (tasks[0].explanation?.headline ?? 'It needs attention sooner than the other tasks right now.') : 'No active assignments need attention.'}</span></div>
            <div className="report-item"><strong>{w.overdueTasks > 0 ? `${w.overdueTasks} task${w.overdueTasks === 1 ? ' is' : 's are'} past the deadline.` : 'No overdue tasks.'}</strong><span className="muted">{w.overdueTasks > 0 ? 'Turn them in or update progress so Learnova can replan.' : 'Keep following your planned sessions to stay on track.'}</span></div>
            <div className="report-item"><strong>Plan status: {analysis.schedule.feasibility}.</strong><span className="muted">{analysis.schedule.summary}</span></div>
          </div>
        </section>

        <section className="stats-grid">
          <div className="stat-card"><div className="stat-label">Active tasks</div><div className="stat-value">{w.activeTasks}</div><div className="stat-sub">{w.completedTasks} completed</div></div>
          <div className="stat-card"><div className="stat-label">Remaining work</div><div className="stat-value">{fmtHours(w.totalRemainingHours)}</div><div className="stat-sub">{fmtHours(w.availableHours7d)} available in 7 days</div></div>
          <div className="stat-card"><div className="stat-label">Overdue</div><div className="stat-value">{w.overdueTasks}</div><div className="stat-sub">{analysis.bottlenecks.length === 0 ? 'No crowded stretches' : `${analysis.bottlenecks.length} crowded stretch${analysis.bottlenecks.length === 1 ? '' : 'es'}`}</div></div>
          <div className="stat-card"><div className="stat-label">Plan status</div><div className="stat-value" style={{ fontSize: '1.4rem', textTransform: 'capitalize' }}>{analysis.schedule.feasibility}</div><div className="stat-sub">{analysis.schedule.sessions.length} sessions planned</div></div>
        </section>

        <section className="panel-grid">
          <div className="panel-card">
            <div className="panel-head"><h2>Prioritized tasks</h2><span className="muted">Click a task for explanation</span></div>
            <div className="priority-mix">
              <span><i className="dot high" /> High priority: {priorityCounts.high}</span>
              <span><i className="dot medium" /> Medium: {priorityCounts.medium}</span>
              <span><i className="dot low" /> Low: {priorityCounts.low}</span>
            </div>
            <div className="task-list">
              {tasks.length === 0 && <div className="empty">No active tasks. You're clear.</div>}
              {tasks.map(item => (
                <button key={item.task.id} className={`task-row ${selected?.task.id === item.task.id ? 'selected' : ''}`} onClick={() => setSelectedTaskId(item.task.id)}>
                  <div className="task-rank">#{item.priority.rank}</div>
                  <div className="task-main">
                    <div className="task-title-line"><strong>{item.task.title}</strong><span className={riskClass(item.risk.level)}>{item.risk.label}</span></div>
                    <div className="muted small">{item.task.courseName} · due {fmtDate(item.task.dueAt)} · {fmtHours(item.task.remainingHours)} left</div>
                    <div className="progress-bar"><div style={{ width: `${item.task.progress}%` }} /></div>
                  </div>
                  <ScoreRing score={item.priority.score} />
                </button>
              ))}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-head"><h2>Why this priority?</h2></div>
            {selected ? (
              <div className="detail-stack">
                <div className="detail-title">{selected.task.title}</div>
                <div className="muted">{selected.priority.summary}</div>
                <div className="factor-list">
                  {selected.priority.contributions.map(c => (
                    <div key={c.key} className="factor-row">
                      <div className="factor-label"><span>{c.label}</span><span>{c.points.toFixed(1)} pts</span></div>
                      <div className="progress-bar"><div style={{ width: `${c.factor * 100}%` }} /></div>
                      <div className="muted small">weight {(c.weight * 100).toFixed(0)}% · factor {(c.factor * 100).toFixed(0)}%</div>
                    </div>
                  ))}
                </div>
                {selected.task.dependencies.length > 0 && (
                  <div className="dependency-box">
                    <strong>Depends on</strong>
                    {selected.task.dependencies.map(dep => (
                      <div key={dep.taskId} className="dependency-row">
                        <span className={dep.completed ? 'dep-done' : 'dep-open'}>{dep.completed ? '✓' : '○'}</span>
                        <span>{dep.title}</span>
                        <span className="muted small">{dep.completed ? 'Completed' : `${fmtHours(dep.remainingHours)} left`}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="risk-box">
                  <strong>Risk: {selected.risk.label}</strong>
                  <ul>{selected.risk.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  {selected.plannedCompletionAt && <div className="muted small">Planned completion: {fmtDate(selected.plannedCompletionAt)}</div>}
                </div>
                <div className="update-box">
                  <strong>Update progress</strong>
                  <label>Progress: {selected.task.progress}%
                    <input type="range" min={0} max={100} value={selected.task.progress}
                      onChange={e => updateTask.mutate({ taskId: selected.task.id, body: { progress: Number(e.target.value) } })} />
                  </label>
                  <label>Remaining hours
                    <input type="number" min={0} step={0.5} value={selected.task.remainingHours}
                      onChange={e => updateTask.mutate({ taskId: selected.task.id, body: { remainingHours: Number(e.target.value) } })} />
                  </label>
                  <div className="btn-row">
                    <button className="ghost-btn" onClick={() => updateTask.mutate({ taskId: selected.task.id, body: { status: 'in_progress' } })}>Mark in progress</button>
                    <button className="primary-btn small" onClick={() => updateTask.mutate({ taskId: selected.task.id, body: { status: 'completed' } })}>Mark complete</button>
                  </div>
                </div>
              </div>
            ) : <div className="empty">Select a task.</div>}
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-head"><h2>My assignments & turn in work</h2><span className="muted">Like Google Classroom: open an assignment, add your work, and turn it in.</span></div>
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
                    <label>Your answer / note<textarea value={draft.text} disabled={submitted} onChange={e => setSubmitDrafts({ ...submitDrafts, [t.task_id]: { ...draft, text: e.target.value } })} placeholder="Type your answer or a note for your teacher..." /></label>
                    <label>Link to your work (Google Doc, file link, etc.)<input value={draft.link} disabled={submitted} onChange={e => setSubmitDrafts({ ...submitDrafts, [t.task_id]: { ...draft, link: e.target.value } })} placeholder="https://..." /></label>
                  </div>
                  <div className="btn-row">
                    {!submitted ? (
                      <button className="primary-btn small" disabled={submitTask.isPending} onClick={() => submitTask.mutate({ taskId: t.task_id, text: draft.text, link: draft.link })}>{submitTask.isPending ? 'Turning in…' : 'Turn in'}</button>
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

        <section className="panel-grid">
          <div className="panel-card">
            <div className="panel-head"><h2>Recommended schedule</h2><span className="muted">{analysis.schedule.summary}</span></div>
            <div className="schedule-list">
              {analysis.schedule.sessions.length === 0 && <div className="empty">No sessions scheduled. Add availability or active tasks.</div>}
              {analysis.schedule.sessions.slice(0, 14).map((s, i) => (
                <div key={i} className="schedule-row">
                  <div className="schedule-time"><strong>{fmtDate(s.startAt)}</strong><span className="muted small">{fmtTime(s.startAt)}–{fmtTime(s.endAt)} · {fmtHours(s.minutes / 60)}</span></div>
                  <div><strong>{s.title}</strong><div className="muted small">{s.courseName}</div></div>
                </div>
              ))}
            </div>
            {analysis.schedule.conflicts.length > 0 && (
              <div className="conflict-box">
                <strong>Conflicts / warnings</strong>
                <ul>{analysis.schedule.conflicts.map((c, i) => <li key={i} className={`sev-${c.severity}`}>{c.message}</li>)}</ul>
              </div>
            )}
          </div>

          <div className="panel-card">
            <div className="panel-head"><h2>Bottlenecks & workload</h2></div>
            {analysis.bottlenecks.length === 0 ? <div className="empty">No bottleneck windows detected under current assumptions.</div> : (
              <div className="bottleneck-list">
                {analysis.bottlenecks.map((b, i) => (
                  <div key={i} className="bottleneck-row">
                    <div className="bottleneck-sev">{fmtHours(b.deficitHours)} short</div>
                    <div>
                      <strong>Window ending {fmtDate(b.endAt)}</strong>
                      <div className="muted small">Demand {fmtHours(b.demandHours)} / available {fmtHours(b.availableHours)}</div>
                      <div className="muted small">{b.taskTitles.slice(0, 4).join(', ')}{b.taskTitles.length > 4 ? '…' : ''}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="daily-load">
              {analysis.workload.daily.slice(0, 7).map(d => {
                const max = Math.max(d.capacityHours, d.scheduledHours, d.dueHours, 1);
                return (
                  <div key={d.date} className="daily-row">
                    <span className="daily-label">{d.label}</span>
                    <div className="daily-bars">
                      <div className="bar cap" style={{ width: `${(d.capacityHours / max) * 100}%` }} title={`Capacity ${d.capacityHours}h`} />
                      <div className="bar sched" style={{ width: `${(d.scheduledHours / max) * 100}%` }} title={`Scheduled ${d.scheduledHours}h`} />
                    </div>
                    <span className="muted small">{fmtHours(d.scheduledHours)}/{fmtHours(d.capacityHours)}</span>
                  </div>
                );
              })}
              <div className="muted small legend"><span><i className="swatch cap"/>capacity</span><span><i className="swatch sched"/>scheduled</span></div>
            </div>
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-head"><h2>Study calendar</h2><span className="muted">See your plan across the month.</span></div>
          <StudyCalendar
            sessions={analysis.schedule.sessions}
            deadlines={tasks.map(t => ({ id: t.task.id, title: t.task.title, courseName: t.task.courseName, dueAt: t.task.dueAt, riskLevel: t.risk.level, riskLabel: t.risk.label || riskFallbackLabel(t.risk.level) }))}
          />
        </section>

        <section className="panel-card">
          <div className="panel-head"><h2>Study availability</h2><span className="muted">Your plan only uses these hours.</span></div>
          <div className="avail-grid">
            {availability.map((slot, idx) => (
              <div key={idx} className="avail-row">
                <select value={slot.weekday} onChange={e => { const next = [...availability]; next[idx] = { ...slot, weekday: Number(e.target.value) }; setAvailDraft(next); }}>
                  {weekdays.map((d, i) => <option key={i} value={i}>{d}</option>)}
                </select>
                <input type="time" value={minutesToTime(slot.startMinute)} onChange={e => { const next = [...availability]; next[idx] = { ...slot, startMinute: timeToMinutes(e.target.value) }; setAvailDraft(next); }} />
                <span>to</span>
                <input type="time" value={minutesToTime(slot.endMinute)} onChange={e => { const next = [...availability]; next[idx] = { ...slot, endMinute: timeToMinutes(e.target.value) }; setAvailDraft(next); }} />
                <button className="ghost-btn small" onClick={() => { const next = availability.filter((_, i) => i !== idx); setAvailDraft(next); }}>Remove</button>
              </div>
            ))}
          </div>
          <div className="btn-row">
            <button className="ghost-btn" onClick={() => setAvailDraft([...availability, { weekday: 1, startMinute: 18 * 60, endMinute: 20 * 60 }])}>Add slot</button>
            <button className="primary-btn" disabled={saveAvail.isPending} onClick={() => saveAvail.mutate(availability)}>{saveAvail.isPending ? 'Saving…' : 'Save availability & replan'}</button>
            {availDraft && <button className="ghost-btn" onClick={() => setAvailDraft(null)}>Cancel</button>}
          </div>
        </section>

        {completed.length > 0 && (
          <section className="panel-card">
            <div className="panel-head"><h2>Completed</h2></div>
            <div className="completed-list">{completed.map(t => <div key={t.task.id} className="completed-row"><span>✓ {t.task.title}</span><span className="muted small">{t.task.courseName}</span></div>)}</div>
          </section>
        )}
      </main>
    </div>
  );
}
