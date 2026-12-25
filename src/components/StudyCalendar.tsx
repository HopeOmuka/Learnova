import { useMemo, useState, type KeyboardEvent } from 'react';
import { riskFallbackLabel } from '../lib/plan';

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
  riskLabel?: string;
}

interface Props {
  sessions: CalendarSession[];
  deadlines?: CalendarDeadline[];
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function durationLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function StudyCalendar({ sessions, deadlines = [] }: Props) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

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

  const selectedDate = selectedDay ? cells.find((d) => dayKey(d) === selectedDay) ?? null : null;
  const selectedSessions = selectedDay ? sessionsByDay.get(selectedDay) ?? [] : [];
  const selectedDeadlines = selectedDay ? deadlinesByDay.get(selectedDay) ?? [] : [];

  const toggleDay = (key: string) => setSelectedDay((current) => (current === key ? null : key));
  const onCellKey = (event: KeyboardEvent<HTMLDivElement>, key: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleDay(key);
    }
  };

  return (
    <div className="calendar-wrap">
      <div className="calendar-toolbar">
        <div>
          <strong>{monthLabel}</strong>
          <span className="muted small" style={{ marginLeft: '.6rem' }}>Study sessions & deadlines · click a day for details</span>
        </div>
        <div className="btn-row">
          <button className="ghost-btn small" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}><i className="bi bi-chevron-left" /> Prev</button>
          <button className="ghost-btn small" onClick={() => setCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}><i className="bi bi-calendar-event" /> Today</button>
          <button className="ghost-btn small" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>Next <i className="bi bi-chevron-right" /></button>
        </div>
      </div>

      <div className="calendar-grid" key={monthLabel}>
        {DAY_LABELS.map((label) => <div key={label} className="calendar-day-label">{label}</div>)}
        {cells.map((day) => {
          const key = dayKey(day);
          const inMonth = day.getMonth() === cursor.getMonth();
          const daySessions = sessionsByDay.get(key) ?? [];
          const dayDeadlines = deadlinesByDay.get(key) ?? [];
          const selected = selectedDay === key;
          return (
            <div
              key={key}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`${day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${daySessions.length} sessions, ${dayDeadlines.length} deadlines`}
              className={`calendar-cell ${inMonth ? '' : 'outside'} ${key === todayKey ? 'today' : ''} ${selected ? 'selected' : ''}`}
              onClick={() => toggleDay(key)}
              onKeyDown={(event) => onCellKey(event, key)}
            >
              <div className="calendar-date">{day.getDate()}{key === todayKey && <span className="today-dot" title="Today" />}</div>
              <div className="calendar-items">
                {dayDeadlines.slice(0, 2).map((d) => (
                  <div key={`d-${d.id}`} className={`calendar-chip deadline ${d.riskLevel ? `risk-${d.riskLevel}` : ''}`} title={`${d.title} due ${timeOf(d.dueAt)}`}>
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
        <span><i className="bi bi-hand-index" /> Click or press Enter on a day</span>
      </div>

      <div className="calendar-agenda">
        <div className="panel-head" style={{marginTop:'.5rem'}}><h3 style={{margin:0,fontSize:'1rem'}}><i className="bi bi-list-ul" /> Upcoming agenda</h3><span className="muted small">Easy phone view</span></div>
        <div className="agenda-list">
          {(() => {
            const items = [
              ...deadlines.map(d => ({ kind:'deadline' as const, at:d.dueAt, title:d.title, sub:d.courseName, risk:d.riskLabel || (d.riskLevel ? riskFallbackLabel(d.riskLevel) : ''), riskLevel:d.riskLevel })),
              ...sessions.map(s => ({ kind:'session' as const, at:s.startAt, title:s.title, sub:`${s.courseName || ''} · ${timeOf(s.startAt)}-${timeOf(s.endAt)} · ${durationLabel(s.minutes)}`.trim(), risk:'', riskLevel:'' }))
            ].filter(i => new Date(i.at).getTime() >= Date.now() - 24*3600*1000).sort((a,b)=>new Date(a.at).getTime()-new Date(b.at).getTime()).slice(0,8);
            if (items.length === 0) return <div className="empty"><i className="bi bi-calendar-check" /> No upcoming sessions or deadlines.</div>;
            return items.map((it, idx) => (
              <div key={idx} className={`agenda-item ${it.kind}`}>
                <div className="agenda-kind"><i className={`bi ${it.kind==='deadline' ? 'bi-flag' : 'bi-book'}`} /> {it.kind === 'deadline' ? 'Deadline' : 'Study'}</div>
                <div className="agenda-main">
                  <strong>{it.title}</strong>
                  <div className="muted small">{new Date(it.at).toLocaleDateString('en-GB',{weekday:'short', day:'numeric', month:'short'})} · {it.sub}</div>
                </div>
                {it.risk ? <span className={`risk risk-${it.riskLevel || 'medium'}`}>{it.risk}</span> : null}
              </div>
            ));
          })()}
        </div>
      </div>

      {selectedDay && (
        <div className="calendar-day-detail" key={selectedDay}>
          <div className="day-detail-head">
            <h3><i className="bi bi-calendar-day" /> {selectedDate?.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <button className="ghost-btn small" onClick={() => setSelectedDay(null)}><i className="bi bi-x-lg" /> Close</button>
          </div>

          {selectedDeadlines.length === 0 && selectedSessions.length === 0 && (
            <div className="empty"><i className="bi bi-calendar-x" /> Nothing planned on this day.</div>
          )}

          {selectedDeadlines.length > 0 && (
            <div className="day-section">
              <div className="day-label"><i className="bi bi-flag" /> Deadlines</div>
              {selectedDeadlines.map((d) => (
                <div key={d.id} className="day-item deadline">
                  <div>
                    <strong>{d.title}</strong>
                    <div className="muted small">{d.courseName} · due {timeOf(d.dueAt)}</div>
                  </div>
                  {d.riskLevel && (
                    <span className={`risk risk-${d.riskLevel}`} title={d.riskLabel ?? riskFallbackLabel(d.riskLevel)}>
                      {d.riskLabel ?? riskFallbackLabel(d.riskLevel)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {selectedSessions.length > 0 && (
            <div className="day-section">
              <div className="day-label"><i className="bi bi-book" /> Study sessions</div>
              {selectedSessions.map((s, i) => (
                <div key={i} className="day-item session">
                  <div>
                    <strong>{s.title}</strong>
                    <div className="muted small">{s.courseName} · {timeOf(s.startAt)}–{timeOf(s.endAt)} · {durationLabel(s.minutes)}</div>
                  </div>
                  <i className="bi bi-clock-history muted" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
