import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { CompletionMatrix } from '../../components/CompletionMatrix';
import { InfoHint } from '../../components/InfoHint';

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function fmtHours(h: number) {
  const n = Number(h || 0);
  if (n < 1) return `${Math.round(n * 60)}m`;
  const w = Math.floor(n); const m = Math.round((n - w) * 60);
  return `${w}h${m ? ` ${m}m` : ''}`;
}

export function TeacherOverview() {
  const qc = useQueryClient();
  const [selectedStudent, setSelectedStudent] = useState<number | null>(null);
  const [selectedClass, setSelectedClass] = useState<number | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const q = useQuery({ queryKey: ['teacher-bootstrap'], queryFn: api.teacherBootstrap });
  const jr = useQuery({ queryKey: ['school-join-requests'], queryFn: api.schoolJoinRequests });
  const resolveJoin = useMutation({ mutationFn: ({ id, action }: { id: number; action: 'approve' | 'reject' }) => api.resolveJoinRequest(id, { action }), onSuccess: ()=>{ qc.invalidateQueries({queryKey:['school-join-requests']}); qc.invalidateQueries({queryKey:['teacher-bootstrap']}); } });
  const studentQ = useQuery({ queryKey: ['teacher-student', selectedStudent], queryFn: () => api.studentAnalysis(selectedStudent!), enabled: !!selectedStudent });

  // Open the first student automatically so the plan panel is never an empty placeholder.
  useEffect(() => {
    if (selectedStudent === null && q.data?.studentRisks?.length) {
      setSelectedStudent(q.data.studentRisks[0].id);
    }
  }, [q.data, selectedStudent]);

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading reports…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load reports. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;
  const d = q.data;
  const report = d.report || {};
  const matrixCells = (d.submissions ?? []).map((s: any) => ({
    studentId: s.student_id,
    assignmentId: s.assignment_id,
    percent: Number(s.progress || 0),
    status: s.grade ? 'graded' : (s.submitted_at || s.submission_status === 'submitted') ? 'submitted' : (!s.submitted_at && new Date(s.due_at).getTime() < Date.now()) ? 'missing' : 'assigned',
  }));

  const activeClass = selectedClass ?? d.classes[0]?.id ?? null;
  const classStudents = (d.students ?? []).filter((s: any) => (d.enrollments ?? []).some((e: any) => e.class_id === activeClass && e.student_id === s.id));
  const classAssignments = (d.assignments ?? []).filter((a: any) => a.class_id === activeClass);
  const classStudentIds = new Set(classStudents.map((s: any) => s.id));
  const classAssignmentIds = new Set(classAssignments.map((a: any) => a.id));
  const classCells = matrixCells.filter((c) => classStudentIds.has(c.studentId) && classAssignmentIds.has(c.assignmentId));
  const visibleRisks = (d.studentRisks ?? []).filter((s: any) => s.name.toLowerCase().includes(studentSearch.toLowerCase()));

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-bar-chart-line" /> Reports & class overview</h1>
          <p className="muted">Simple, understandable summaries of class progress, missing work, and student workload.</p>
        </div>
      </section>


      {(jr.data?.requests || []).filter((r:any)=>r.status==='pending').length > 0 && (
        <section className="panel-card" style={{border:'1px solid rgba(5,191,219,.35)', background:'linear-gradient(135deg, rgba(5,191,219,.08), rgba(255,107,74,.06))'}}>
          <div className="panel-head"><h2><i className="bi bi-person-check" /> Join requests waiting</h2><span className="muted">Approve from the web app</span></div>
          <div className="list-after">
            {(jr.data?.requests || []).filter((r:any)=>r.status==='pending').map((r:any) => (
              <div key={r.id} className="list-row">
                <div><strong>{r.name}</strong><div className="muted small">{r.email} · wants to join as {r.role}</div></div>
                <div className="btn-row">
                  <button className="primary-btn small" onClick={()=>resolveJoin.mutate({id:r.id,action:'approve'})}>Approve</button>
                  <button className="ghost-btn small" onClick={()=>resolveJoin.mutate({id:r.id,action:'reject'})}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="stats-grid stagger">
        <div className="stat-card">
          <span className="stat-icon"><i className="bi bi-people" /></span>
          <div className="stat-label">Students<InfoHint tip="Distinct students enrolled in at least one of your classes." /></div>
          <div className="stat-value">{report.totalStudents ?? d.students.length}</div>
          <div className="stat-sub">Across your classes</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon teal"><i className="bi bi-check2-circle" /></span>
          <div className="stat-label">Submitted<InfoHint tip="Assignments turned in by students, whether or not they have been graded." /></div>
          <div className="stat-value">{report.totalSubmissions ?? 0}</div>
          <div className="stat-sub">Turned-in assignments</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon amber"><i className="bi bi-hourglass-split" /></span>
          <div className="stat-label">Needs review<InfoHint tip="Turned in but not graded yet. Open Submissions to give feedback." /></div>
          <div className="stat-value">{report.needsReview ?? 0}</div>
          <div className="stat-sub">Submitted, not graded</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon rose"><i className="bi bi-exclamation-octagon" /></span>
          <div className="stat-label">Missing work<InfoHint tip="Past the due time and not turned in. A conversation is usually better than a label." /></div>
          <div className="stat-value">{report.missing ?? 0}</div>
          <div className="stat-sub">Past due, not submitted</div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h2><i className="bi bi-grid-3x3-gap" /> Class completion matrix</h2>
          <label className="sort-field">
            <i className="bi bi-funnel" />
            <select value={activeClass ?? ''} onChange={e => setSelectedClass(Number(e.target.value))} aria-label="Filter matrix by class">
              {d.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <div className="muted small" style={{ marginBottom: '.7rem' }}>
          {classStudents.length} students · {classAssignments.length} assignments in this class
        </div>
        <CompletionMatrix
          students={classStudents}
          assignments={classAssignments}
          cells={classCells as any}
        />
        <div className="matrix-legend">
          <span><i className="swatch matrix-good" /> 75–100%</span>
          <span><i className="swatch matrix-mid" /> 40–74%</span>
          <span><i className="swatch matrix-low" /> 1–39%</span>
          <span><i className="swatch matrix-zero" /> Not started</span>
          <span><i className="swatch matrix-submitted" /> Submitted</span>
          <span><i className="swatch matrix-graded" /> Graded</span>
          <span><i className="swatch matrix-missing" /> Missing</span>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-flag" /> What needs attention</h2><span className="muted">Plain-language report</span></div>
        <div className="report-list">
          <div className="report-item"><strong><i className="bi bi-hourglass" /> {report.needsReview ?? 0} submission(s) need review.</strong><span className="muted">Go to Submissions to give feedback or a grade.</span></div>
          <div className="report-item"><strong><i className="bi bi-exclamation-octagon" /> {report.missing ?? 0} assignment(s) are missing.</strong><span className="muted">These are past due and not submitted. Consider checking in with the student.</span></div>
          <div className="report-item"><strong><i className="bi bi-people" /> {d.studentRisks.filter((s:any)=>Number(s.overdue_tasks)>0).length} student(s) have overdue workload.</strong><span className="muted">Use the student plan view below to understand why.</span></div>
        </div>
      </section>

      <section className="panel-grid">
        <div className="panel-card">
          <div className="panel-head">
            <h2><i className="bi bi-person-lines-fill" /> Student workload signals</h2>
            <span className="muted">Supportive indicators, not labels<InfoHint align="right" tip="These are workload numbers, not judgements about a student. A missed deadline can come from a crowded week or a blocked chain." /></span>
          </div>
          <div className="search-field" style={{ marginBottom: '.75rem' }}>
            <i className="bi bi-search" />
            <input value={studentSearch} onChange={e => setStudentSearch(e.target.value)} placeholder={`Search ${(d.studentRisks ?? []).length} students…`} aria-label="Search students" />
          </div>
          <div className="student-scroll task-list stagger">
            {visibleRisks.map((s: any) => (
              <button key={s.id} className={`task-row ${selectedStudent === s.id ? 'selected' : ''}`} onClick={() => setSelectedStudent(s.id)}>
                <div className="task-main">
                  <div className="task-title-line"><strong>{s.name}</strong>{Number(s.overdue_tasks) > 0 && <span className="risk risk-overdue"><i className="bi bi-exclamation-triangle" /> {s.overdue_tasks} overdue</span>}</div>
                  <div className="muted small">{s.active_tasks || 0} active · {fmtHours(Number(s.remaining_hours || 0))} remaining · avg progress {Math.round(Number(s.avg_progress || 0))}%{Number(s.focus_minutes_7d) > 0 && <> - focus {fmtHours(Number(s.focus_minutes_7d) / 60)} this week ({s.focus_sessions_7d} block{s.focus_sessions_7d === 1 ? '' : 's'})</>}</div>
                </div>
                <div className="muted small"><i className="bi bi-chevron-right" /> View plan</div>
              </button>
            ))}
            {visibleRisks.length === 0 && <div className="empty"><i className="bi bi-search" /> No student matches that search.</div>}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head"><h2><i className="bi bi-clipboard2-pulse" /> Selected student plan<InfoHint align="right" tip="The student's current ranked tasks. Each line under a task explains in plain words why it sits there." /></h2></div>
          {!selectedStudent && <div className="empty"><i className="bi bi-hand-index" /> Select a student to see their current plan and risks.</div>}
          {selectedStudent && studentQ.isLoading && <div className="empty"><i className="bi bi-hourglass-split" /> Loading analysis…</div>}
          {studentQ.data && (
            <div className="detail-stack">
              <div><strong>{studentQ.data.student.name}</strong><div className="muted small">{studentQ.data.student.email}</div></div>
              <div className="notice-box" style={{ display: 'block' }}><i className="bi bi-clipboard-check" /> {studentQ.data.analysis.summary}</div>
              <div className="task-list compact stagger">
                {studentQ.data.analysis.tasks.filter((t: any) => t.task.status !== 'completed').slice(0, 8).map((item: any) => (
                  <div key={item.task.id} className="list-row">
                    <div>
                      <strong>#{item.priority.rank} {item.task.title}</strong>
                      <div className="muted small">{item.task.courseName} · due {fmtDate(item.task.dueAt)}</div>
                      {item.explanation?.headline && <div className="muted small" style={{ marginTop: '.15rem' }}>{item.explanation.headline}</div>}
                    </div>
                    <span className={`risk risk-${item.risk.level}`}>{item.risk.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

    </>
  );
}