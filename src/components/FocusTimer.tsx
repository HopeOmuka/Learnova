import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { InfoHint } from './InfoHint';
import { fmtHours } from '../lib/format';

type FocusTask = { id: number; title: string; courseName: string; remainingHours: number };

type PersistedFocus = {
  taskId: number | null;
  duration: number;
  remaining: number;
  running: boolean;
  endAt: number | null;
  startedAt: string | null;
};

const STORAGE_KEY = 'learnova.focus.v1';
const GOAL_KEY = 'learnova.focus.goal.v1';
const GOAL_MIN = 30;
const GOAL_MAX = 3000;
const DURATIONS = [15, 25, 45];
const RADIUS = 70;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function clock(totalSeconds: number) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function FocusTimer({ tasks }: { tasks: FocusTask[] }) {
  const qc = useQueryClient();
  const [hydrated, setHydrated] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(tasks[0]?.id ?? null);
  const [duration, setDuration] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [applyToPlan, setApplyToPlan] = useState(true);
  const [weekGoal, setWeekGoal] = useState(300);
  const [goalDraft, setGoalDraft] = useState('300');
  const [editingGoal, setEditingGoal] = useState(false);
  const completingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});

  const statsQ = useQuery({ queryKey: ['student-focus'], queryFn: api.studentFocus });
  const logFocus = useMutation({
    mutationFn: (body: { taskId: number; minutes: number; startedAt?: string }) => api.logFocus(body),
    onSuccess: (data) => qc.setQueryData(['student-focus'], data.focus),
  });

  // Restore a running or paused focus session after a reload.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as PersistedFocus;
        if (saved && Number.isFinite(saved.duration) && saved.duration > 0) {
          const total = saved.duration * 60;
          setDuration(saved.duration);
          setSelectedTaskId(saved.taskId);
          const savedStart = saved.startedAt || null;
          setStartedAt(savedStart);
          let rem = Number.isFinite(saved.remaining) ? saved.remaining : total;
          if (saved.running && saved.endAt) {
            rem = Math.max(0, Math.ceil((saved.endAt - Date.now()) / 1000));
          }
          if (saved.running && rem <= 0 && typeof saved.taskId === 'number') {
            localStorage.removeItem(STORAGE_KEY);
            setRemaining(0);
            setRunning(false);
            setEndAt(null);
            setStartedAt(null);
            if (!completingRef.current) {
              completingRef.current = true;
              logFocus.mutate(
                { taskId: saved.taskId, minutes: saved.duration, startedAt: savedStart || undefined },
                { onSettled: () => { completingRef.current = false; } },
              );
              setNotice(`Session finished while you were away and was logged (${saved.duration} min).`);
            }
          } else if (saved.running && saved.endAt) {
            setRemaining(rem);
            setRunning(true);
            setEndAt(saved.endAt);
          } else {
            setRemaining(Math.min(total, Math.max(0, rem)));
            setRunning(false);
            setEndAt(null);
          }
        }
      }
    } catch {
      // Ignore malformed local storage and start fresh.
    }
    try {
      const savedGoal = Number(localStorage.getItem(GOAL_KEY));
      if (Number.isFinite(savedGoal) && savedGoal >= GOAL_MIN && savedGoal <= GOAL_MAX) {
        setWeekGoal(Math.round(savedGoal));
        setGoalDraft(String(Math.round(savedGoal)));
      }
    } catch { /* keep default weekly goal */ }
    setHydrated(true);
    // Only run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the selected task valid when the plan changes.
  const taskKey = tasks.map((t) => t.id).join(',');
  useEffect(() => {
    if (!hydrated) return;
    if (selectedTaskId === null || !tasks.some((t) => t.id === selectedTaskId)) {
      setSelectedTaskId(tasks[0]?.id ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskKey, hydrated]);

  // Countdown driven by a real timestamp so it stays accurate when the tab is hidden.
  useEffect(() => {
    if (!running || !endAt) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setRemaining(rem);
      if (rem <= 0) {
        setRunning(false);
        setEndAt(null);
        finishRef.current();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running, endAt]);

  // Save in-progress sessions so a refresh does not lose the timer.
  useEffect(() => {
    if (!hydrated) return;
    try {
      const total = duration * 60;
      if (running && endAt && selectedTaskId !== null) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          taskId: selectedTaskId, duration, remaining, running: true, endAt, startedAt,
        } satisfies PersistedFocus));
      } else if (!running && remaining > 0 && remaining < total && startedAt) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          taskId: selectedTaskId, duration, remaining, running: false, endAt: null, startedAt,
        } satisfies PersistedFocus));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Local storage can be unavailable in locked-down browsers.
    }
  }, [hydrated, running, endAt, remaining, duration, selectedTaskId, startedAt]);

  function logAndReset(minutesToLog: number, message: string) {
    if (completingRef.current || selectedTaskId === null) return;
    completingRef.current = true;
    const started = startedAt || new Date(Date.now() - minutesToLog * 60000).toISOString();
    const taskNow = tasks.find((t) => t.id === selectedTaskId);
    const newRemaining = taskNow
      ? Math.max(0.1, Math.round((Math.max(0, taskNow.remainingHours) - minutesToLog / 60) * 100) / 100)
      : null;
    const shouldUpdatePlan = !!applyToPlan && !!taskNow && !!newRemaining
      && taskNow.remainingHours > 0.1 && newRemaining < taskNow.remainingHours - 0.001;
    logFocus.mutate(
      { taskId: selectedTaskId, minutes: minutesToLog, startedAt: started },
      {
        onSuccess: async () => {
          if (shouldUpdatePlan && newRemaining !== null) {
            try {
              const res = await api.updateTask(selectedTaskId, { remainingHours: newRemaining });
              qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: res.analysis } : old);
              setNotice(`${message} Remaining work updated to ${fmtHours(newRemaining)} and your plan was refreshed.`);
            } catch (e: any) {
              setNotice(`${message} Could not update remaining work: ${e?.message || 'unknown error'}`);
            }
          } else {
            setNotice(message);
          }
        },
        onError: (e: any) => setNotice(e?.message || 'Could not log the focus session.'),
        onSettled: () => { completingRef.current = false; },
      },
    );
    setRunning(false);
    setEndAt(null);
    setStartedAt(null);
    setRemaining(0);
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }

  const totalSeconds = duration * 60;
  finishRef.current = () => {
    logAndReset(duration, `Nice work. Logged ${duration} minutes of focus.`);
  };

  if (!hydrated) {
    return <section className="panel-card focus-panel"><div className="muted small">Loading focus timer.</div></section>;
  }

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) ?? null;
  const progress = totalSeconds > 0 ? Math.min(1, Math.max(0, (totalSeconds - remaining) / totalSeconds)) : 0;
  const offset = CIRCUMFERENCE * (1 - progress);
  const elapsedSeconds = totalSeconds - remaining;
  const stateLabel = running
    ? 'Focusing'
    : remaining === 0
      ? 'Done'
      : startedAt && remaining < totalSeconds
        ? 'Paused'
        : 'Ready';
  const stats = statsQ.data;
  const taskFocusMinutes = selectedTaskId !== null && stats ? (stats.byTask[String(selectedTaskId)] || 0) : 0;
  const canLogEarly = !!startedAt && remaining > 0 && remaining < totalSeconds && elapsedSeconds >= 30;

  const start = () => {
    if (selectedTaskId === null) {
      setNotice('Pick a task to focus on first.');
      return;
    }
    const secs = remaining > 0 && remaining <= totalSeconds ? remaining : totalSeconds;
    if (!startedAt || remaining <= 0 || remaining === totalSeconds) {
      setStartedAt(new Date().toISOString());
    }
    setRemaining(secs);
    setEndAt(Date.now() + secs * 1000);
    setRunning(true);
    setNotice('');
  };

  const pause = () => {
    const rem = Math.max(1, Math.ceil(((endAt ?? Date.now()) - Date.now()) / 1000));
    setRemaining(Math.min(totalSeconds, rem));
    setRunning(false);
    setEndAt(null);
  };

  const reset = () => {
    setRunning(false);
    setEndAt(null);
    setRemaining(totalSeconds);
    setStartedAt(null);
    setNotice('');
  };

  const chooseDuration = (minutes: number) => {
    if (running) return;
    setDuration(minutes);
    setRemaining(minutes * 60);
    setStartedAt(null);
    setNotice('');
  };

  const chooseTask = (value: string) => {
    setSelectedTaskId(value ? Number(value) : null);
    if (!running) {
      setRemaining(totalSeconds);
      setStartedAt(null);
      setNotice('');
    }
  };

  const saveGoal = () => {
    const raw = Number(goalDraft);
    const next = Number.isFinite(raw) ? Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(raw))) : 300;
    setWeekGoal(next);
    setGoalDraft(String(next));
    setEditingGoal(false);
    try { localStorage.setItem(GOAL_KEY, String(next)); } catch { /* storage may be unavailable */ }
  };

  return (
    <section className="panel-card focus-panel" data-tour="focus">
      <div className="panel-head">
        <h2><i className="bi bi-stopwatch" /> Focus timer</h2>
        <span className="muted">
          Pick one task and work in a timed block. Every finished block is logged.
          <InfoHint align="right" tip="Focus minutes are saved on this computer only. The timer keeps counting accurately if you switch tabs, and resumes after a refresh." />
        </span>
      </div>

      {!selectedTask && (
        <div className="empty"><i className="bi bi-list-task" /> Add or open an active task first, then come back to start a focus block.</div>
      )}

      <div className="focus-layout">
        <div className={`focus-dial ${running ? 'running' : ''} ${stateLabel === 'Done' ? 'done' : ''}`}>
          <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label={`Focus timer ${clock(remaining)} remaining, ${stateLabel}`}>
            <defs>
              <linearGradient id="focusGradient" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#05BFDB" />
                <stop offset="100%" stopColor="#0A4D68" />
              </linearGradient>
            </defs>
            <circle cx="90" cy="90" r={RADIUS} fill="none" stroke="var(--line)" strokeWidth="10" />
            <circle
              className="focus-dial-ring"
              cx="90" cy="90" r={RADIUS} fill="none" stroke="url(#focusGradient)" strokeWidth="10"
              strokeLinecap="round" strokeDasharray={CIRCUMFERENCE} strokeDashoffset={offset}
              transform="rotate(-90 90 90)"
            />
          </svg>
          <div className="focus-time">
            <strong>{clock(remaining)}</strong>
            <span>{stateLabel}</span>
          </div>
        </div>

        <div className="focus-controls">
          <div className="focus-row">
            <label className="focus-field">
              <span className="muted small">Task to focus on</span>
              <select
                value={selectedTaskId ?? ''}
                onChange={(e) => chooseTask(e.target.value)}
                disabled={running}
                aria-label="Task to focus on"
              >
                {tasks.length === 0 && <option value="">No active tasks</option>}
                {tasks.map((t) => <option key={t.id} value={t.id}>{t.title} - {t.courseName}</option>)}
              </select>
            </label>
            <div className="focus-field">
              <span className="muted small">Length</span>
              <div className="focus-chips" role="group" aria-label="Focus length">
                {DURATIONS.map((minutes) => (
                  <button
                    key={minutes}
                    className={`focus-chip ${duration === minutes ? 'active' : ''}`}
                    onClick={() => chooseDuration(minutes)}
                    disabled={running}
                    aria-pressed={duration === minutes}
                  >
                    {minutes}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="focus-actions">
            {running ? (
              <button className="primary-btn" onClick={pause}><i className="bi bi-pause-fill" /> Pause</button>
            ) : (
              <button className="primary-btn" onClick={start} disabled={!selectedTask}><i className="bi bi-play-fill" /> {remaining > 0 && remaining < totalSeconds ? 'Resume' : 'Start focusing'}</button>
            )}
            <button className="ghost-btn" onClick={reset} disabled={running || (remaining === totalSeconds && !startedAt)}><i className="bi bi-arrow-counterclockwise" /> Reset</button>
            {canLogEarly && (
              <button className="ghost-btn" onClick={() => logAndReset(Math.max(1, Math.round(elapsedSeconds / 60)), `Logged ${Math.max(1, Math.round(elapsedSeconds / 60))} min of focus.`)}>
                <i className="bi bi-check2-circle" /> Finish &amp; log {Math.max(1, Math.round(elapsedSeconds / 60))}m
              </button>
            )}
          </div>

          <label className="focus-apply">
            <input type="checkbox" checked={applyToPlan} onChange={(e) => setApplyToPlan(e.target.checked)} />
            <span>When a block finishes, subtract its time from this task's remaining work and refresh my plan.
              <InfoHint tip="The focus minutes are always logged. With this ticked, the task's remaining hours go down by the same amount (never below 6 minutes) so the study plan reflects the effort. Progress percentage is left for you to update." />
            </span>
          </label>

          {selectedTask && (
            <div className="focus-target">
              <i className="bi bi-bullseye" /> Focusing on <strong>{selectedTask.title}</strong> - {selectedTask.courseName}
              {taskFocusMinutes > 0 && <span className="muted"> - {fmtHours(taskFocusMinutes / 60)} logged on this task</span>}
            </div>
          )}
          {notice && (
            <div className={`notice-box focus-notice ${logFocus.isError ? 'error' : ''}`}>
              <span><i className={`bi ${logFocus.isError ? 'bi-exclamation-triangle' : 'bi-check2-circle'}`} /> {notice}</span>
            </div>
          )}
        </div>
      </div>

      <div className="focus-stats">
        <div className="focus-stat">
          <span className="muted small">Focused today<InfoHint tip="Minutes from focus blocks you finished since midnight on this computer." /></span>
          <strong>{stats ? fmtHours((stats.todayMinutes || 0) / 60) : '-'}</strong>
        </div>
        <div className="focus-stat">
          <span className="muted small">This week<InfoHint tip="Minutes from finished focus blocks since Monday." /></span>
          <strong>{stats ? fmtHours((stats.weekMinutes || 0) / 60) : '-'}</strong>
        </div>
        <div className="focus-stat">
          <span className="muted small">All sessions<InfoHint tip="Every finished focus block saved on this computer, with the total time." /></span>
          <strong>{stats ? stats.sessions : '-'}</strong>
          <em className="muted small">{stats ? `${fmtHours((stats.totalMinutes || 0) / 60)} total` : ''}</em>
        </div>
      </div>

      {stats && (() => {
        const weekMin = stats.weekMinutes || 0;
        const pct = Math.min(100, Math.round((weekMin / weekGoal) * 100));
        const left = Math.max(0, weekGoal - weekMin);
        return (
          <div className="focus-goal">
            <div className="focus-goal-head">
              <span className="focus-goal-title">
                <i className="bi bi-trophy" /> Weekly focus goal
                <InfoHint tip="A personal target for focus minutes from Monday to Sunday. It is only a gentle nudge; your study plan does not depend on it." />
              </span>
              {editingGoal ? (
                <span className="focus-goal-edit">
                  <input
                    type="number" min={GOAL_MIN} max={GOAL_MAX} step={15} value={goalDraft}
                    onChange={(e) => setGoalDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') saveGoal(); if (e.key === 'Escape') { setGoalDraft(String(weekGoal)); setEditingGoal(false); } }}
                    aria-label="Weekly goal in minutes"
                  />
                  <span className="muted small">min</span>
                  <button className="primary-btn small" onClick={saveGoal}>Save</button>
                  <button className="ghost-btn small" onClick={() => { setGoalDraft(String(weekGoal)); setEditingGoal(false); }}>Cancel</button>
                </span>
              ) : (
                <button className="ghost-btn small" onClick={() => { setGoalDraft(String(weekGoal)); setEditingGoal(true); }}>
                  <i className="bi bi-pencil" /> {fmtHours(weekGoal / 60)} per week
                </button>
              )}
            </div>
            <div className="focus-goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={weekGoal} aria-valuenow={Math.min(weekMin, weekGoal)} aria-label="Weekly focus goal progress">
              <div className={`focus-goal-fill ${left === 0 ? 'done' : ''}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="focus-goal-caption">
              <span><strong>{fmtHours(weekMin / 60)}</strong> focused of {fmtHours(weekGoal / 60)} this week ({pct}%)</span>
              <span className="muted small">{left === 0 ? 'Goal reached - anything more is a bonus.' : `${fmtHours(left / 60)} to go`}</span>
            </div>
            {stats.daily && stats.daily.length > 0 && (() => {
              const peak = Math.max(15, ...stats.daily.map((d) => d.minutes));
              return (
                <div className="focus-week" role="group" aria-label="Focus this week, day by day">
                  {stats.daily.map((d) => {
                    const height = d.minutes > 0 ? Math.max(10, Math.round((d.minutes / peak) * 100)) : 0;
                    return (
                      <div
                        key={d.date}
                        className={`focus-week-day ${d.isToday ? 'today' : ''} ${d.isFuture ? 'future' : ''}`}
                        title={`${d.label}: ${d.minutes > 0 ? fmtHours(d.minutes / 60) : 'no focus yet'}`}
                        aria-label={`${d.label}: ${d.minutes > 0 ? fmtHours(d.minutes / 60) : 'no focus yet'}`}
                      >
                        <div className="focus-week-track">
                          <div className="focus-week-fill" style={{ height: `${height}%` }} />
                        </div>
                        <span className="focus-week-label">{d.label.charAt(0)}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        );
      })()}

      {stats && stats.recent.length > 0 && (
        <div className="focus-recent">
          <span className="muted small"><i className="bi bi-clock-history" /> Recent focus</span>
          <ul>
            {stats.recent.slice(0, 3).map((r) => (
              <li key={r.id}>
                <span className="focus-recent-title">{r.title}</span>
                <span className="muted small">{r.minutes}m</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
