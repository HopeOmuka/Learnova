import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { StudyCalendar } from '../../components/StudyCalendar';
import { fmtDate, fmtHours, fmtTime } from '../../lib/format';
import { downloadCalendarIcs } from '../../lib/ics';

export function StudentCalendar() {
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const [msg, setMsg] = useState('');

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading calendar…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load calendar. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const analysis = q.data.analysis;
  const tasks = analysis.tasks.filter((t: any) => t.task.status !== 'completed');
  const deadlines = tasks.map((t: any) => ({ id: t.task.id, title: t.task.title, courseName: t.task.courseName, dueAt: t.task.dueAt, riskLevel: t.risk.level, riskLabel: t.risk.label }));
  const nowMs = Date.now();
  const dueSoon = tasks
    .filter((t: any) => { const d = new Date(t.task.dueAt).getTime(); return Number.isFinite(d) && d >= nowMs && d <= nowMs + 7 * 24 * 60 * 60 * 1000; })
    .sort((a: any, b: any) => new Date(a.task.dueAt).getTime() - new Date(b.task.dueAt).getTime());

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-calendar3" /> Calendar</h1>
          <p className="muted">Your month at a glance: when work is due and when Learnova suggests you study for it.</p>
        </div>
        <div className="btn-row">
          <button className="ghost-btn" onClick={() => { downloadCalendarIcs(analysis.schedule.sessions, deadlines); setMsg('Calendar exported as learnova-study-plan.ics. Open it in your calendar app.'); }}><i className="bi bi-calendar-plus" /> Export .ics</button>
        </div>
      </section>
      {msg && <div className="notice-box"><span><i className="bi bi-check2-circle" /> {msg}</span> <button className="ghost-btn small" onClick={() => setMsg('')}><i className="bi bi-x-lg" /> Dismiss</button></div>}

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-calendar-week" /> Study calendar</h2><span className="muted">Sessions follow your task order and the times you marked as free.</span></div>
        <StudyCalendar
          sessions={analysis.schedule.sessions}
          deadlines={deadlines}
        />
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-alarm" /> Due in the next 7 days</h2><span className="muted">{dueSoon.length === 0 ? 'Nothing due soon' : `${dueSoon.length} task${dueSoon.length === 1 ? '' : 's'}`}</span></div>
        {dueSoon.length === 0 ? (
          <div className="empty"><i className="bi bi-check-circle" /> No active deadlines in the next 7 days.</div>
        ) : (
          <div className="schedule-list stagger">
            {dueSoon.map((t: any) => (
              <div key={t.task.id} className="schedule-row">
                <div className="schedule-time">
                  <strong>{fmtDate(t.task.dueAt)}</strong>
                  <span className="muted small">{t.task.courseName}</span>
                </div>
                <div>
                  <strong>{t.task.title}</strong>
                  <div className="muted small">{t.risk.label} · {fmtHours(t.task.remainingHours)} left</div>
                </div>
              </div>
            ))}
          </div>
        )}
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
          {analysis.schedule.conflicts.length === 0 ? <div className="empty"><i className="bi bi-check-circle" /> No warnings — every task has enough free study time before its deadline.</div> : (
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
