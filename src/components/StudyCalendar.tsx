import { useMemo, useState } from 'react';

export interface CalendarSession {
  title: string;
  courseName?: string;
  startAt: string;
  endAt: string;
  minutes: number;
}

export interface CalendarDeadline {
  id: number;
  title: string;
  courseName: string;
  dueAt: string;
  riskLevel?: string;
}

interface Props {
  sessions: CalendarSession[];
  deadlines?: CalendarDeadline[];
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function StudyCalendar({ sessions, deadlines = [] }: Props) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, CalendarSession[]>();
    for (const s of sessions) {
      const key = dayKey(new Date(s.startAt));
      const list = map.get(key) ?? [];
      list.push(s);
      map.set(key, list);
    }
    return map;
  }, [sessions]);

  const deadlinesByDay = useMemo(() => {
    const map = new Map<string, CalendarDeadline[]>();
    for (const d of deadlines) {
      const key = dayKey(new Date(d.dueAt));
      const list = map.get(key) ?? [];
      list.push(d);
      map.set(key, list);
    }
    return map;
  }, [deadlines]);

  const monthLabel = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const todayKey = dayKey(new Date());

  return (
    <div className="calendar-wrap">
      <div className="calendar-toolbar">
        <div>
          <strong>{monthLabel}</strong>
          <span className="muted small" style={{ marginLeft: '.6rem' }}>Study sessions & deadlines</span>
        </div>
        <div className="btn-row">
          <button className="ghost-btn small" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>← Prev</button>
          <button className="ghost-btn small" onClick={() => setCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</button>
          <button className="ghost-btn small" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>Next →</button>
        </div>
      </div>
      <div className="calendar-grid">
        {DAY_LABELS.map((label) => <div key={label} className="calendar-day-label">{label}</div>)}
        {cells.map((day) => {
          const key = dayKey(day);
          const inMonth = day.getMonth() === cursor.getMonth();
          const daySessions = sessionsByDay.get(key) ?? [];
          const dayDeadlines = deadlinesByDay.get(key) ?? [];
          return (
            <div key={key} className={`calendar-cell ${inMonth ? '' : 'outside'} ${key === todayKey ? 'today' : ''}`}>
              <div className="calendar-date">{day.getDate()}</div>
              <div className="calendar-items">
                {dayDeadlines.slice(0, 2).map((d) => (
                  <div key={`d-${d.id}`} className={`calendar-chip deadline ${d.riskLevel ? `risk-${d.riskLevel}` : ''}`} title={`${d.title} due`}>
                    <span className="dot" /> {d.title}
                  </div>
                ))}
                {daySessions.slice(0, 3).map((s, i) => (
                  <div key={`s-${i}`} className="calendar-chip session" title={`${s.title} · ${s.minutes} min`}>
                    <span className="dot" /> {s.title}
                  </div>
                ))}
                {(daySessions.length + dayDeadlines.length) > 5 && <div className="calendar-more">+{daySessions.length + dayDeadlines.length - 5} more</div>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="calendar-legend">
        <span><i className="swatch deadline" /> Deadline</span>
        <span><i className="swatch session" /> Study session</span>
      </div>
    </div>
  );
}
