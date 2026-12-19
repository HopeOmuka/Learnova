import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../AuthContext';

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function fmtHours(h: number) {
  const n = Number(h || 0);
  if (n < 1) return `${Math.round(n * 60)}m`;
  const w = Math.floor(n); const m = Math.round((n - w) * 60);
  return `${w}h${m ? ` ${m}m` : ''}`;
}

export function TeacherDashboard() {
  const { user, logout } = useAuth();
  const qc = useQueryClient();
  const [className, setClassName] = useState('');
  const [classDesc, setClassDesc] = useState('');
  const [enrollEmail, setEnrollEmail] = useState<Record<number, string>>({});
  const [selectedStudent, setSelectedStudent] = useState<number | null>(null);
  const [evalData, setEvalData] = useState<any>(null);
  const [assignForm, setAssignForm] = useState({ classId: 0, title: '', description: '', dueAt: '', estimatedHours: 2, dependencyAssignmentIds: '' });
  const [msg, setMsg] = useState('');

  const q = useQuery({ queryKey: ['teacher-bootstrap'], queryFn: api.teacherBootstrap });
  const studentQ = useQuery({
    queryKey: ['teacher-student', selectedStudent],
    queryFn: () => api.studentAnalysis(selectedStudent!),
    enabled: !!selectedStudent,
  });
  const refreshAll = () => { qc.invalidateQueries({ queryKey: ['teacher-bootstrap'] }); if (selectedStudent) qc.invalidateQueries({ queryKey: ['teacher-student', selectedStudent] }); };

  const createClass = useMutation({
    mutationFn: () => api.createClass({ name: className, description: classDesc }),
    onSuccess: () => { setClassName(''); setClassDesc(''); setMsg('Class created.'); refreshAll(); },
    onError: (e: any) => setMsg(e.message),
  });
  const enroll = useMutation({
    mutationFn: ({ classId, email }: { classId: number; email: string }) => api.enroll(classId, email),
    onSuccess: () => { setMsg('Student enrolled.'); refreshAll(); },
    onError: (e: any) => setMsg(e.message),
  });
  const createAssignment = useMutation({
    mutationFn: () => api.createAssignment({
      classId: Number(assignForm.classId),
      title: assignForm.title,
      description: assignForm.description,
      dueAt: new Date(assignForm.dueAt).toISOString(),
      estimatedHours: Number(assignForm.estimatedHours),
      dependencyAssignmentIds: assignForm.dependencyAssignmentIds.split(',').map(s => Number(s.trim())).filter(Boolean),
    }),
    onSuccess: () => { setMsg('Assignment created and student plans refreshed.'); setAssignForm({ ...assignForm, title: '', description: '', dueAt: '', estimatedHours: 2, dependencyAssignmentIds: '' }); refreshAll(); },
    onError: (e: any) => setMsg(e.message),
  });
  const evalMut = useMutation({ mutationFn: api.evaluation, onSuccess: setEvalData, onError: (e: any) => setMsg(e.message) });

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading teacher dashboard…</div>;
  if (q.error || !q.data) return <div className="loading-screen">Error: {(q.error as any)?.message} <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const d = q.data;
  const classOptions = d.classes;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <div className="brand-inline"><span className="brand-mark small">L</span><span>Learnova</span></div>
          <div className="muted">Teacher analytics and workload oversight</div>
        </div>
        <div className="topbar-actions">
          <span className="user-chip">{user?.name}</span>
          <button className="ghost-btn" onClick={() => evalMut.mutate()} disabled={evalMut.isPending}>{evalMut.isPending ? 'Running…' : 'Run evaluation'}</button>
          <button className="ghost-btn" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main className="dashboard">
        {msg && <div className="notice-box">{msg} <button className="ghost-btn small" onClick={() => setMsg('')}>dismiss</button></div>}

        <section className="stats-grid">
          <div className="stat-card"><div className="stat-label">Classes</div><div className="stat-value">{d.classes.length}</div></div>
          <div className="stat-card"><div className="stat-label">Assignments</div><div className="stat-value">{d.assignments.length}</div></div>
          <div className="stat-card"><div className="stat-label">Students</div><div className="stat-value">{d.students.length}</div></div>
          <div className="stat-card"><div className="stat-label">At-risk flags</div><div className="stat-value">{d.studentRisks.filter((s: any) => Number(s.overdue_tasks) > 0 || Number(s.remaining_hours) > 12).length}</div><div className="stat-sub">Overdue or heavy workload</div></div>
        </section>

        <section className="panel-grid">
          <div className="panel-card">
            <div className="panel-head"><h2>Create class</h2></div>
            <div className="form-stack">
              <label>Class name<input value={className} onChange={e => setClassName(e.target.value)} placeholder="e.g. Computer Science" /></label>
              <label>Description<input value={classDesc} onChange={e => setClassDesc(e.target.value)} placeholder="Optional" /></label>
              <button className="primary-btn" disabled={createClass.isPending || !className.trim()} onClick={() => createClass.mutate()}>Create class</button>
            </div>
            <div className="list-after">
              {d.classes.map((c: any) => (
                <div key={c.id} className="list-row">
                  <div><strong>{c.name}</strong><div className="muted small">{c.description}</div></div>
                  <div className="inline-form">
                    <input placeholder="student@email" value={enrollEmail[c.id] || ''} onChange={e => setEnrollEmail({ ...enrollEmail, [c.id]: e.target.value })} />
                    <button className="ghost-btn small" onClick={() => enroll.mutate({ classId: c.id, email: enrollEmail[c.id] || '' })}>Enroll</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-head"><h2>Create assignment</h2></div>
            <div className="form-stack">
              <label>Class
                <select value={assignForm.classId} onChange={e => setAssignForm({ ...assignForm, classId: Number(e.target.value) })}>
                  <option value={0}>Select class…</option>
                  {classOptions.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label>Title<input value={assignForm.title} onChange={e => setAssignForm({ ...assignForm, title: e.target.value })} /></label>
              <label>Description<textarea value={assignForm.description} onChange={e => setAssignForm({ ...assignForm, description: e.target.value })} /></label>
              <div className="two-col">
                <label>Due date/time<input type="datetime-local" value={assignForm.dueAt} onChange={e => setAssignForm({ ...assignForm, dueAt: e.target.value })} /></label>
                <label>Estimated hours<input type="number" min={0.5} step={0.5} value={assignForm.estimatedHours} onChange={e => setAssignForm({ ...assignForm, estimatedHours: Number(e.target.value) })} /></label>
              </div>
              <label>Prerequisite assignment IDs (comma-separated, optional)<input value={assignForm.dependencyAssignmentIds} onChange={e => setAssignForm({ ...assignForm, dependencyAssignmentIds: e.target.value })} placeholder="e.g. 12, 15" /></label>
              <button className="primary-btn" disabled={createAssignment.isPending || !assignForm.classId || !assignForm.title || !assignForm.dueAt} onClick={() => createAssignment.mutate()}>Create assignment</button>
            </div>
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-head"><h2>Assignment overview</h2><span className="muted">Class-level completion and late-submission patterns</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Assignment</th><th>Class</th><th>Due</th><th>Assigned</th><th>Completed</th><th>Overdue</th><th>Avg progress</th></tr></thead>
              <tbody>
                {d.assignments.map((a: any) => (
                  <tr key={a.id}>
                    <td><strong>{a.title}</strong><div className="muted small">ID {a.id}</div></td>
                    <td>{a.class_name}</td>
                    <td>{fmtDate(a.due_at)}</td>
                    <td>{a.assigned_count}</td>
                    <td>{a.completed_count}</td>
                    <td>{Number(a.overdue_count) > 0 ? <span className="risk risk-overdue">{a.overdue_count}</span> : '0'}</td>
                    <td>{Math.round(Number(a.avg_progress || 0))}%</td>
                  </tr>
                ))}
                {d.assignments.length === 0 && <tr><td colSpan={7} className="muted">No assignments yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel-grid">
          <div className="panel-card">
            <div className="panel-head"><h2>Student workload signals</h2><span className="muted">Supportive indicators, not labels</span></div>
            <div className="task-list">
              {d.studentRisks.map((s: any) => (
                <button key={s.id} className={`task-row ${selectedStudent === s.id ? 'selected' : ''}`} onClick={() => setSelectedStudent(s.id)}>
                  <div className="task-main">
                    <div className="task-title-line"><strong>{s.name}</strong>{Number(s.overdue_tasks) > 0 && <span className="risk risk-overdue">{s.overdue_tasks} overdue</span>}</div>
                    <div className="muted small">{s.active_tasks || 0} active · {fmtHours(Number(s.remaining_hours || 0))} remaining · avg progress {Math.round(Number(s.avg_progress || 0))}%</div>
                  </div>
                  <div className="muted small">View plan</div>
                </button>
              ))}
              {d.studentRisks.length === 0 && <div className="empty">No students enrolled yet.</div>}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-head"><h2>Selected student plan</h2></div>
            {!selectedStudent && <div className="empty">Select a student to inspect their current analysis.</div>}
            {selectedStudent && studentQ.isLoading && <div className="empty">Loading analysis…</div>}
            {studentQ.data && (
              <div className="detail-stack">
                <div><strong>{studentQ.data.student.name}</strong><div className="muted small">{studentQ.data.student.email}</div></div>
                <div className="muted small">{studentQ.data.analysis.summary}</div>
                <div className="task-list compact">
                  {studentQ.data.analysis.tasks.filter(t => t.task.status !== 'completed').slice(0, 6).map(item => (
                    <div key={item.task.id} className="list-row">
                      <div><strong>#{item.priority.rank} {item.task.title}</strong><div className="muted small">{item.task.courseName} · due {fmtDate(item.task.dueAt)}</div></div>
                      <span className={`risk risk-${item.risk.level}`}>{item.risk.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {evalData && (
          <section className="panel-card">
            <div className="panel-head"><h2>Evaluation: Learnova vs EDF</h2><span className="muted">Synthetic benchmark, not real-world performance claims</span></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Scenario</th><th>Learnova on-time</th><th>EDF on-time</th><th>Learnova dep. violations</th><th>EDF dep. violations</th><th>Learnova latency</th></tr></thead>
                <tbody>
                  {evalData.results.map((r: any) => (
                    <tr key={r.scenario.id}>
                      <td><strong>{r.scenario.name}</strong><div className="muted small">{r.scenario.description}</div></td>
                      <td>{Math.round(r.learnova.onTimeRate * 100)}%</td>
                      <td>{Math.round(r.edf.onTimeRate * 100)}%</td>
                      <td>{r.learnova.dependencyViolations}</td>
                      <td>{r.edf.dependencyViolations}</td>
                      <td>{r.learnova.latencyMs}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="muted small" style={{ marginTop: '.75rem' }}>{evalData.notes?.join(' ')}</div>
          </section>
        )}
      </main>
    </div>
  );
}
