import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { CompletionMatrix } from '../../components/CompletionMatrix';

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
  const q = useQuery({ queryKey: ['teacher-bootstrap'], queryFn: api.teacherBootstrap });
  const studentQ = useQuery({ queryKey: ['teacher-student', selectedStudent], queryFn: () => api.studentAnalysis(selectedStudent!), enabled: !!selectedStudent });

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

  return (
    <>
      <section className="page-intro">
        <div>
          <h1>Reports & class overview</h1>
          <p className="muted">Simple, understandable summaries of class progress, missing work, and student workload.</p>
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card"><div className="stat-label">Students</div><div className="stat-value">{report.totalStudents ?? d.students.length}</div><div className="stat-sub">Across your classes</div></div>
        <div className="stat-card"><div className="stat-label">Submitted</div><div className="stat-value">{report.totalSubmissions ?? 0}</div><div className="stat-sub">Turned-in assignments</div></div>
        <div className="stat-card"><div className="stat-label">Needs review</div><div className="stat-value">{report.needsReview ?? 0}</div><div className="stat-sub">Submitted, not graded</div></div>
        <div className="stat-card"><div className="stat-label">Missing work</div><div className="stat-value">{report.missing ?? 0}</div><div className="stat-sub">Past due, not submitted</div></div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2>Class completion matrix</h2><span className="muted">Colour-coded progress, submissions and missing work</span></div>
        <CompletionMatrix
          students={d.students}
          assignments={d.assignments}
          cells={matrixCells as any}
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
        <div className="panel-head"><h2>What needs attention</h2><span className="muted">Plain-language report</span></div>
        <div className="report-list">
          <div className="report-item"><strong>{report.needsReview ?? 0} submission(s) need review.</strong><span className="muted">Go to Submissions to give feedback or a grade.</span></div>
          <div className="report-item"><strong>{report.missing ?? 0} assignment(s) are missing.</strong><span className="muted">These are past due and not submitted. Consider checking in with the student.</span></div>
          <div className="report-item"><strong>{d.studentRisks.filter((s:any)=>Number(s.overdue_tasks)>0).length} student(s) have overdue workload.</strong><span className="muted">Use the student plan view below to understand why.</span></div>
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
            {d.studentRisks.length === 0 && <div className="empty">No students enrolled yet. Add classes and enroll students in “Classes & Assignments”.</div>}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head"><h2>Selected student plan</h2></div>
          {!selectedStudent && <div className="empty">Select a student to see their current plan and risks.</div>}
          {selectedStudent && studentQ.isLoading && <div className="empty">Loading analysis…</div>}
          {studentQ.data && (
            <div className="detail-stack">
              <div><strong>{studentQ.data.student.name}</strong><div className="muted small">{studentQ.data.student.email}</div></div>
              <div className="notice-box" style={{ display: 'block' }}>{studentQ.data.analysis.summary}</div>
              <div className="task-list compact">
                {studentQ.data.analysis.tasks.filter((t: any) => t.task.status !== 'completed').slice(0, 8).map((item: any) => (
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

    </>
  );
}