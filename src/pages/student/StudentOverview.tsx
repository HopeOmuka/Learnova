import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { ScoreRing } from '../../components/ScoreRing';
import { EmptyBottleneckIllustration, EmptyTasksIllustration } from '../../components/Illustrations';
import { fmtDate, fmtHours, fmtTime } from '../../lib/format';
import type { AnalysisResult } from '@shared/engine';

/** 0-1 probability -> a short, neutral label and a colour band. */
function confidenceBand(probability: number): { tone: string; label: string } {
  if (probability >= 0.8) return { tone: 'good', label: 'likely on time' };
  if (probability >= 0.5) return { tone: 'mid', label: 'could be tight' };
  return { tone: 'low', label: 'at risk' };
}

export function StudentOverview() {
  const qc = useQueryClient();
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const refresh = useMutation({
    mutationFn: () => api.refreshAnalysis('manual-refresh'),
    onSuccess: (data) => qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: data.analysis } : old),
  });

  const analysis: AnalysisResult | undefined = q.data?.analysis;
  const tasks = analysis?.tasks?.filter(t => t.task.status !== 'completed') ?? [];
  const selected = useMemo(
    () => analysis?.tasks.find(t => t.task.id === (selectedTaskId ?? tasks[0]?.task.id)) ?? tasks[0],
    [analysis, selectedTaskId, tasks],
  );
  const priorityCounts = {
    high: tasks.filter(t => t.priority.score >= 60).length,
    medium: tasks.filter(t => t.priority.score >= 35 && t.priority.score < 60).length,
    low: tasks.filter(t => t.priority.score < 35).length,
  };
  const confidenceFor = (taskId: number) =>
    analysis?.uncertainty?.tasks.find(t => t.taskId === taskId)?.onTimeProbability;
  const selectedUncertainty = selected ? analysis?.uncertainty?.tasks.find(t => t.taskId === selected.task.id) : undefined;
  const counterfactuals = analysis?.counterfactuals;

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading overview…</div>;
  if (q.error || !analysis) return <div className="panel-card">Could not load your overview. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const w = analysis.workload;
  const planConfidence = analysis.uncertainty?.plan;

  return (
    <>
      <section className="page-intro">
        <div>
          <h1>My overview</h1>
          <p className="muted">What to work on, why it matters, and how your week looks.</p>
        </div>
        <div className="btn-row">
          <Link to="/student/assignments" className="primary-btn" style={{ textDecoration: 'none' }}>Open assignments</Link>
          <button className="ghost-btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}>{refresh.isPending ? 'Refreshing…' : 'Refresh plan'}</button>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2>What you should know</h2><span className="muted">Plain-language summary</span></div>
        <div className="report-list">
          <div className="report-item">
            <strong>{tasks[0] ? `Start with: ${tasks[0].task.title}` : 'You are all caught up!'}</strong>
            <span className="muted">{tasks[0] ? 'It has the highest priority right now because of deadline, workload, dependency, and bottleneck pressure.' : 'No active assignments need attention.'}</span>
          </div>
          <div className="report-item">
            <strong>{w.overdueTasks > 0 ? `${w.overdueTasks} task(s) are overdue.` : 'No overdue tasks.'}</strong>
            <span className="muted">{w.overdueTasks > 0 ? 'Open Assignments to turn them in or update your progress.' : 'Keep following your schedule to stay on track.'}</span>
          </div>
          <div className="report-item">
            <strong>Plan status: {analysis.schedule.feasibility}.</strong>
            <span className="muted">{analysis.schedule.summary}</span>
          </div>
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card"><div className="stat-label">Active tasks</div><div className="stat-value">{w.activeTasks}</div><div className="stat-sub">{w.completedTasks} completed</div></div>
        <div className="stat-card"><div className="stat-label">Remaining work</div><div className="stat-value">{fmtHours(w.totalRemainingHours)}</div><div className="stat-sub">{fmtHours(w.availableHours7d)} available in 7 days</div></div>
        <div className="stat-card"><div className="stat-label">Overdue / risk</div><div className="stat-value">{w.overdueTasks}</div><div className="stat-sub">{analysis.bottlenecks.length} bottleneck window{analysis.bottlenecks.length === 1 ? '' : 's'}</div></div>
        <div className="stat-card">
          <div className="stat-label">Plan status</div>
          <div className="stat-value" style={{ fontSize: '1.4rem', textTransform: 'capitalize' }}>{analysis.schedule.feasibility}</div>
          <div className="stat-sub">
            {analysis.schedule.sessions.length} sessions planned
            {planConfidence ? ` · ${Math.round(planConfidence.probabilityAllOnTime * 100)}% all-on-time` : ''}
          </div>
        </div>
      </section>

      <section className="panel-grid">
        <div className="panel-card" data-tour="task-list">
          <div className="panel-head"><h2>Prioritized tasks</h2><span className="muted">Click a task for the explanation</span></div>
          <div className="priority-mix">
            <span><i className="dot high" /> High: {priorityCounts.high}</span>
            <span><i className="dot medium" /> Medium: {priorityCounts.medium}</span>
            <span><i className="dot low" /> Low: {priorityCounts.low}</span>
          </div>
          <div className="task-list">
            {tasks.length === 0 && <div className="empty empty-illustrated"><EmptyTasksIllustration width={150} /><span>No active tasks. You're clear.</span></div>}
            {tasks.map(item => {
              const probability = confidenceFor(item.task.id);
              const band = probability !== undefined ? confidenceBand(probability) : null;
              return (
                <button key={item.task.id} className={`task-row ${selected?.task.id === item.task.id ? 'selected' : ''}`} onClick={() => setSelectedTaskId(item.task.id)}>
                  <div className="task-rank">#{item.priority.rank}</div>
                  <div className="task-main">
                    <div className="task-title-line">
                      <strong>{item.task.title}</strong>
                      <span className={`risk risk-${item.risk.level}`}>{item.risk.label}</span>
                      {band && <span className={`confidence-pill ${band.tone}`} title={`On-time probability: ${Math.round((probability ?? 0) * 100)}%`}>{Math.round((probability ?? 0) * 100)}% on time</span>}
                    </div>
                    <div className="muted small">{item.task.courseName} · due {fmtDate(item.task.dueAt)} · {fmtHours(item.task.remainingHours)} left</div>
                    <div className="progress-bar"><div style={{ width: `${item.task.progress}%` }} /></div>
                  </div>
                  <ScoreRing score={item.priority.score} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel-card" data-tour="explain">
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
              {selectedUncertainty && (
                <div className="uncertainty-box" data-tour="uncertainty">
                  <div className="uncertainty-head">
                    <strong>How confident is this?</strong>
                    <span className={`confidence-pill ${confidenceBand(selectedUncertainty.onTimeProbability).tone}`}>
                      {Math.round(selectedUncertainty.onTimeProbability * 100)}% on time
                    </span>
                  </div>
                  <div className="uncertainty-note">
                    From 48 re-plans of your week with effort overruns and lost evenings.
                  </div>
                  <div className="uncertainty-grid">
                    <div><span className="muted small">Usually done by</span><strong>{selectedUncertainty.medianCompletionHours !== null ? `${Math.round(selectedUncertainty.medianCompletionHours)}h` : '—'}</strong></div>
                    <div><span className="muted small">90% done by</span><strong>{selectedUncertainty.p90CompletionHours !== null ? `${Math.round(selectedUncertainty.p90CompletionHours)}h` : '—'}</strong></div>
                    <div><span className="muted small">Expected late</span><strong>{selectedUncertainty.expectedTardinessHours.toFixed(1)}h</strong></div>
                  </div>
                </div>
              )}
              <div className="risk-box">
                <strong>Risk: {selected.risk.label}</strong>
                <ul>{selected.risk.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                {selected.plannedCompletionAt && <div className="muted small">Planned completion: {fmtDate(selected.plannedCompletionAt)}</div>}
              </div>
              <Link to="/student/assignments" className="primary-btn small" style={{ textDecoration: 'none', textAlign: 'center' }}>Update progress or turn in</Link>
            </div>
          ) : <div className="empty">Select a task.</div>}
        </div>
      </section>

      {counterfactuals && counterfactuals.runnerUpTaskId !== null && (
        <section className="panel-card counterfactual-card" data-tour="counterfactuals">
          <div className="panel-head">
            <h2>What would change this plan?</h2>
            <span className="muted">The margin is {counterfactuals.margin.toFixed(1)} points</span>
          </div>
          <p className="counterfactual-lead">
            Your top recommendation is <strong>“{tasks.find(t => t.task.id === counterfactuals.topTaskId)?.task.title ?? 'the first task'}”</strong>.
            These are the smallest changes that would put another task first, found by re-running the ranking.
          </p>
          <div className="margin-bars">
            {counterfactuals.marginByFactor.map(factor => (
              <div key={factor.key} className="margin-row">
                <span>{factor.label}</span>
                <div className="margin-track" title={`#1: ${factor.topPoints} pts, #2: ${factor.runnerUpPoints} pts`}>
                  <i className={factor.delta >= 0 ? 'positive' : 'negative'} style={{ width: `${Math.min(100, Math.abs(factor.delta) * 2.5)}%` }} />
                </div>
                <b className={factor.delta >= 0 ? 'positive-text' : 'negative-text'}>{factor.delta >= 0 ? '+' : ''}{factor.delta.toFixed(1)}</b>
              </div>
            ))}
          </div>
          <div className="flip-list">
            {counterfactuals.flips.length === 0 && <div className="empty">The order is stable under small changes.</div>}
            {counterfactuals.flips.map((flip, index) => (
              <div key={index} className={`flip-row flip-${flip.kind}`}>
                <span className="flip-icon" aria-hidden="true">{flip.kind === 'dependency' ? '⛓' : flip.kind === 'deadline' ? '◷' : '◔'}</span>
                <span>{flip.statement}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel-grid">
        <div className="panel-card" data-tour="sessions">
          <div className="panel-head"><h2>Next study sessions</h2><Link to="/student/calendar" className="ghost-btn small" style={{ textDecoration: 'none' }}>Open calendar</Link></div>
          <div className="schedule-list">
            {analysis.schedule.sessions.length === 0 && <div className="empty">No sessions scheduled. Add availability or active tasks.</div>}
            {analysis.schedule.sessions.slice(0, 8).map((s, i) => (
              <div key={i} className="schedule-row">
                <div className="schedule-time"><strong>{fmtDate(s.startAt)}</strong><span className="muted small">{fmtTime(s.startAt)}–{fmtTime(s.endAt)} · {fmtHours(s.minutes / 60)}</span></div>
                <div><strong>{s.title}</strong><div className="muted small">{s.courseName}</div></div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card">
          <div className="panel-head"><h2>Bottlenecks</h2><span className="muted">Where work piles up</span></div>
          {analysis.bottlenecks.length === 0 ? <div className="empty empty-illustrated"><EmptyBottleneckIllustration width={150} /><span>No bottleneck windows detected under current assumptions.</span></div> : (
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
        </div>
      </section>
    </>
  );
}
