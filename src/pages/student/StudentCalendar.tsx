import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { StudyCalendar } from '../../components/StudyCalendar';
import { fmtDate, fmtHours, fmtTime } from '../../lib/format';

export function StudentCalendar() {
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading calendar…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load calendar. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const analysis = q.data.analysis;
  const tasks = analysis.tasks.filter((t: any) => t.task.status !== 'completed');

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-calendar3" /> Calendar</h1>
          <p className="muted">Your month at a glance: deadlines and recommended study sessions.</p>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-calendar-week" /> Study calendar</h2><span className="muted">Sessions are generated from your priorities and availability.</span></div>
        <StudyCalendar
          sessions={analysis.schedule.sessions}
          deadlines={tasks.map((t: any) => ({ id: t.task.id, title: t.task.title, courseName: t.task.courseName, dueAt: t.task.dueAt, riskLevel: t.risk.level }))}
        />
      </section>

      <section className="panel-grid">
        <div className="panel-card">
          <div className="panel-head"><h2><i className="bi bi-list-check" /> All planned sessions</h2><span className="muted">{analysis.schedule.sessions.length} sessions</span></div>
          <div className="schedule-list stagger">
            {analysis.schedule.sessions.map((s: any, i: number) => (
              <div key={i} className="schedule-row">
                <div className="schedule-time">
                  <strong>{fmtDate(s.startAt)}</strong>
                  <span className="muted small">{fmtTime(s.startAt)}–{fmtTime(s.endAt)} · {fmtHours(s.minutes / 60)}</span>
                </div>
                <div><strong>{s.title}</strong><div className="muted small">{s.courseName}</div></div>
              </div>
            ))}
            {analysis.schedule.sessions.length === 0 && <div className="empty"><i className="bi bi-calendar-x" /> No sessions scheduled. Add availability or active tasks.</div>}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head"><h2><i className="bi bi-exclamation-triangle" /> Conflicts & warnings</h2></div>
          {analysis.schedule.conflicts.length === 0 ? <div className="empty"><i className="bi bi-check-circle" /> No conflicts. Your plan is feasible under current assumptions.</div> : (
            <div className="conflict-box" style={{ marginTop: 0 }}>
              <ul>{analysis.schedule.conflicts.map((c: any, i: number) => <li key={i} className={`sev-${c.severity}`}>{c.message}</li>)}</ul>
            </div>
          )}
          <div className="notice-box" style={{ display: 'block', marginTop: '1rem' }}>{analysis.schedule.summary}</div>
        </div>
      </section>
    </>
  );
}
