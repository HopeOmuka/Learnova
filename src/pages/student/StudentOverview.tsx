import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { ScoreRing } from '../../components/ScoreRing';
import { InfoHint } from '../../components/InfoHint';
import { EmptyBottleneckIllustration, EmptyTasksIllustration } from '../../components/Illustrations';
import { fmtDate, fmtHours, fmtTime } from '../../lib/format';
import type { AnalysisResult } from '@shared/engine';

/** 0-1 probability -> a short, neutral label and a colour band. */
function confidenceBand(probability: number): { tone: string; label: string } {
  if (probability >= 0.8) return { tone: 'good', label: 'likely on time' };
  if (probability >= 0.5) return { tone: 'mid', label: 'could be tight' };
  return { tone: 'low', label: 'at risk' };
}

/** One plain-language sentence per factor, used in the explanation panel. */
const FACTOR_HELP: Record<string, string> = {
  urgency: 'How little slack is left before the deadline. 100% means the deadline is now; lower means there is more free time than work.',
  workload: 'Hours of work left compared with the study hours available before the deadline.',
  dependency: 'How much later work waits on this task, directly or indirectly.',
  bottleneck: 'How crowded the time before this deadline is compared with the study time you have.',
};

/** Icon and colour per factor, used consistently in the score breakdown. */
const FACTOR_META: Record<string, { icon: string; color: string; short: string }> = {
  urgency: { icon: 'bi-clock', color: '#0ea5a4', short: 'Deadline' },
  workload: { icon: 'bi-hourglass-split', color: '#2563eb', short: 'Workload' },
  dependency: { icon: 'bi-link-45deg', color: '#d97706', short: 'Dependencies' },
  bottleneck: { icon: 'bi-cone-striped', color: '#7c3aed', short: 'Bottlenecks' },
};

/** One plain-language sentence per factor, depending on how strongly it applies. */
const FACTOR_REASON: Record<string, (factor: number) => string> = {
  urgency: f => f >= 0.75 ? 'Time is short before the deadline.' : f >= 0.4 ? 'The deadline is getting close.' : 'There is still comfortable time before the deadline.',
  workload: f => f >= 0.75 ? 'The hours left are large compared with your free time.' : f >= 0.4 ? 'The work left takes a fair share of your free time.' : 'The work left is small compared with your free time.',
  dependency: f => f === 0 ? 'No other task waits on this one.' : f >= 0.5 ? 'Several later tasks depend on this one.' : 'One later task depends on this one.',
  bottleneck: f => f === 0 ? 'It is not inside a crowded window.' : f >= 0.5 ? 'It sits in a very crowded period.' : 'It sits in a slightly crowded period.',
};

const PLAN_HELP =
  'feasible = all work fits before its deadline. tight = it fits but with warnings. infeasible = some work cannot fit, so Learnova says so instead of promising.';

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
  const counterfactualTop = counterfactuals ? tasks.find(t => t.task.id === counterfactuals.topTaskId) : undefined;
  const counterfactualSecond = counterfactuals ? tasks.find(t => t.task.id === counterfactuals.runnerUpTaskId) : undefined;
  const tied = !!counterfactuals && counterfactuals.margin < 0.05;
  let tieReason = '';
  if (tied && counterfactualTop && counterfactualSecond) {
    const topWindow = counterfactualTop.priority.windowIndex ?? 0;
    const secondWindow = counterfactualSecond.priority.windowIndex ?? 0;
    const topDue = new Date(counterfactualTop.task.dueAt).getTime();
    const secondDue = new Date(counterfactualSecond.task.dueAt).getTime();
    if (topWindow !== secondWindow) {
      tieReason = `Both score ${counterfactualTop.priority.score.toFixed(1)}, but “${counterfactualTop.task.title}” is in an earlier deadline window than “${counterfactualSecond.task.title}”, and Learnova ranks windows first.`;
    } else if (topDue !== secondDue) {
      tieReason = `Both score ${counterfactualTop.priority.score.toFixed(1)}, but “${counterfactualTop.task.title}” is due earlier (${fmtDate(counterfactualTop.task.dueAt)} against ${fmtDate(counterfactualSecond.task.dueAt)}), and the earlier deadline breaks the tie.`;
    } else {
      tieReason = `Both score ${counterfactualTop.priority.score.toFixed(1)} with the same deadline, so the alphabetical order of the titles decides.`;
    }
  }
  const sortedContributions = useMemo(
    () => [...(selected?.priority.contributions ?? [])].sort((a, b) => b.points - a.points),
    [selected],
  );

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading overview…</div>;
  if (q.error || !analysis) return <div className="panel-card">Could not load your overview. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const w = analysis.workload;
  const planConfidence = analysis.uncertainty?.plan;

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-speedometer2" /> My overview</h1>
          <p className="muted">What to work on, why it matters, and how your week looks.</p>
        </div>
        <div className="btn-row">
          <Link to="/student/assignments" className="primary-btn" style={{ textDecoration: 'none' }}><i className="bi bi-journal-check" /> Open assignments</Link>
          <button className="ghost-btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}><i className="bi bi-arrow-repeat" /> {refresh.isPending ? 'Refreshing…' : 'Refresh plan'}</button>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-lightbulb" /> What you should know</h2><span className="muted">Plain-language summary</span></div>
        <div className="report-list">
          <div className="report-item">
            <strong><i className="bi bi-lightning-charge" /> {tasks[0] ? `Start with: ${tasks[0].task.title}` : 'You are all caught up!'}</strong>
            <span className="muted">{tasks[0] ? 'It has the highest priority right now because of deadline, workload, dependency, and bottleneck pressure.' : 'No active assignments need attention.'}</span>
          </div>
          <div className="report-item">
            <strong><i className="bi bi-exclamation-triangle" /> {w.overdueTasks > 0 ? `${w.overdueTasks} task(s) are overdue.` : 'No overdue tasks.'}</strong>
            <span className="muted">{w.overdueTasks > 0 ? 'Open Assignments to turn them in or update your progress.' : 'Keep following your schedule to stay on track.'}</span>
          </div>
          <div className="report-item">
            <strong><i className="bi bi-clipboard-check" /> Plan status: {analysis.schedule.feasibility}.</strong>
            <span className="muted">{analysis.schedule.summary}</span>
          </div>
        </div>
      </section>

      <section className="stats-grid stagger">
        <div className="stat-card">
          <span className="stat-icon"><i className="bi bi-list-task" /></span>
          <div className="stat-label">Active tasks<InfoHint tip="Tasks that still have work left. Completed tasks are not counted here." /></div>
          <div className="stat-value">{w.activeTasks}</div>
          <div className="stat-sub">{w.completedTasks} completed</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon teal"><i className="bi bi-hourglass-split" /></span>
          <div className="stat-label">Remaining work<InfoHint tip="Total hours left across active tasks. The line below is how many study hours your availability gives you in the next 7 days." /></div>
          <div className="stat-value">{fmtHours(w.totalRemainingHours)}</div>
          <div className="stat-sub">{fmtHours(w.availableHours7d)} available in 7 days</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon rose"><i className="bi bi-exclamation-triangle" /></span>
          <div className="stat-label">Overdue / risk<InfoHint tip="Tasks whose deadline has already passed. The line below counts bottleneck windows: periods where the work due is more than the study time available." /></div>
          <div className="stat-value">{w.overdueTasks}</div>
          <div className="stat-sub">{analysis.bottlenecks.length} bottleneck window{analysis.bottlenecks.length === 1 ? '' : 's'}</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon violet"><i className="bi bi-clipboard-check" /></span>
          <div className="stat-label">Plan status<InfoHint tip={PLAN_HELP} /></div>
          <div className="stat-value" style={{ fontSize: '1.4rem', textTransform: 'capitalize' }}>{analysis.schedule.feasibility}</div>
          <div className="stat-sub">
            {analysis.schedule.sessions.length} sessions planned
            {planConfidence ? ` · ${Math.round(planConfidence.probabilityAllOnTime * 100)}% all-on-time` : ''}
            {planConfidence && <InfoHint tip="Share of 48 simulated futures, with effort overruns and lost evenings, in which every task still finishes on time." />}
          </div>
        </div>
      </section>

      <section className="panel-grid">
        <div className="panel-card" data-tour="task-list">
          <div className="panel-head"><h2><i className="bi bi-list-ol" /> Prioritized tasks</h2><span className="muted">Click a task for the explanation</span></div>
          <div className="priority-mix">
            <span><i className="dot high" /> High: {priorityCounts.high}</span>
            <span><i className="dot medium" /> Medium: {priorityCounts.medium}</span>
            <span><i className="dot low" /> Low: {priorityCounts.low}</span>
            <InfoHint tip="Score bands: High is 60 or more, Medium is 35-59, Low is below 35. The score runs from 0 to 100 and is explained on the right." />
          </div>
          <div className="task-list stagger">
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
                      {band && <span className={`confidence-pill ${band.tone}`} title={`On-time probability: ${Math.round((probability ?? 0) * 100)}%`}><i className="bi bi-graph-up-arrow" /> {Math.round((probability ?? 0) * 100)}% on time</span>}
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
          <div className="panel-head"><h2><i className="bi bi-lightbulb" /> Why this priority?</h2></div>
          {selected ? (
            <div className="detail-stack">
              <div className="detail-title">
                {selected.task.title}
                <span className="risk risk-medium">Rank #{selected.priority.rank}</span>
              </div>
              <div className="muted">{selected.priority.summary}</div>

              <div className="score-card">
                <div className="score-card-head">
                  <span className="score-card-label">Priority score</span>
                  <span className="score-card-value">{selected.priority.score.toFixed(0)}<small> / 100</small></span>
                </div>
                <div className="score-stack" role="img" aria-label="The score split into its four reasons">
                  {sortedContributions.map(c => (
                    <span
                      key={c.key}
                      style={{ width: `${c.points}%`, background: FACTOR_META[c.key]?.color }}
                      title={`${c.label}: ${c.points.toFixed(1)} points`}
                    />
                  ))}
                </div>
                <div className="score-legend">
                  {sortedContributions.map(c => (
                    <span key={c.key}><i style={{ background: FACTOR_META[c.key]?.color }} /> {FACTOR_META[c.key]?.short ?? c.label} <b>{c.points.toFixed(0)}</b></span>
                  ))}
                </div>
                <div className="score-card-note">The bar is the score, split into the four reasons. Each reason can add at most 35, 30, 20 or 15 points.</div>
              </div>

              <div className="factor-list">
                {sortedContributions.map((c, index) => (
                  <div key={c.key} className="factor-row">
                    <div className="factor-label">
                      <span className="factor-name"><i className={`bi ${FACTOR_META[c.key]?.icon}`} style={{ color: FACTOR_META[c.key]?.color }} /> {c.label}<InfoHint tip={FACTOR_HELP[c.key] ?? ''} /></span>
                      <span className="factor-points" style={{ color: FACTOR_META[c.key]?.color }}>{c.points.toFixed(1)} pts</span>
                    </div>
                    <div className="factor-track"><div style={{ width: `${c.factor * 100}%`, background: FACTOR_META[c.key]?.color }} /></div>
                    <div className="factor-reason">
                      <span>{FACTOR_REASON[c.key]?.(c.factor) ?? ''}</span>
                      {index === 0 && c.points > 0 && <span className="weight-chip">main reason</span>}
                    </div>
                  </div>
                ))}
              </div>

              {selected.task.dependencies.length > 0 && (
                <div className="dependency-box">
                  <strong><i className="bi bi-link-45deg" /> Depends on</strong>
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
                    <strong><i className="bi bi-shuffle" /> How confident is this?</strong>
                    <span className={`confidence-pill ${confidenceBand(selectedUncertainty.onTimeProbability).tone}`}>
                      {Math.round(selectedUncertainty.onTimeProbability * 100)}% on time
                    </span>
                  </div>
                  <div className="uncertainty-note">
                    From 48 re-plans of your week with effort overruns and lost evenings.
                    <InfoHint tip="Each re-plan assumes work may take longer than estimated and some study slots may disappear. The percentage is how often this task still finished before its deadline." />
                  </div>
                  <div className="uncertainty-grid">
                    <div>
                      <span className="muted small">Usually done by<InfoHint tip="The median: half of the 48 futures finish before this many hours." /></span>
                      <strong>{selectedUncertainty.medianCompletionHours !== null ? `${Math.round(selectedUncertainty.medianCompletionHours)}h` : '—'}</strong>
                    </div>
                    <div>
                      <span className="muted small">90% done by<InfoHint tip="The 90th percentile: 9 out of 10 futures finish before this many hours." /></span>
                      <strong>{selectedUncertainty.p90CompletionHours !== null ? `${Math.round(selectedUncertainty.p90CompletionHours)}h` : '—'}</strong>
                    </div>
                    <div>
                      <span className="muted small">Expected late<InfoHint tip="The average number of hours past the deadline across the 48 futures. Zero means it was always on time." /></span>
                      <strong>{selectedUncertainty.expectedTardinessHours.toFixed(1)}h</strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="risk-box">
                <strong><i className="bi bi-shield-exclamation" /> Risk: {selected.risk.label}</strong>
                <ul>{selected.risk.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                {selected.plannedCompletionAt && <div className="muted small">Planned completion: {fmtDate(selected.plannedCompletionAt)}</div>}
              </div>
              <Link to="/student/assignments" className="primary-btn small" style={{ textDecoration: 'none', textAlign: 'center' }}><i className="bi bi-pencil-square" /> Update progress or turn in</Link>
            </div>
          ) : <div className="empty"><i className="bi bi-hand-index" /> Select a task.</div>}
        </div>
      </section>

      {counterfactuals && counterfactuals.runnerUpTaskId !== null && (
        <section className="panel-card counterfactual-card" data-tour="counterfactuals">
          <div className="panel-head">
            <h2><i className="bi bi-signpost-split" /> What would change this plan?</h2>
            <span className="muted">
              {tied ? 'The top two are tied' : `The margin is ${counterfactuals.margin.toFixed(1)} points`}
              <InfoHint align="right" tip="The score gap between the top task and the runner-up. A small margin means a small change could reorder them." />
            </span>
          </div>
          <p className="counterfactual-lead">
            Your top recommendation is <strong>“{tasks.find(t => t.task.id === counterfactuals.topTaskId)?.task.title ?? 'the first task'}”</strong>.
            These are the smallest changes that would put another task first, found by re-running the ranking.
          </p>
          {tied && tieReason && (
            <div className="tie-note"><i className="bi bi-info-circle" /> <span>{tieReason}</span></div>
          )}
          <div className="margin-bars">
            {tied && <div className="muted small">Both tasks score the same on every reason, so the tie-break decides.</div>}
            {counterfactuals.marginByFactor.map(factor => (
              <div key={factor.key} className="margin-row">
                <span>{factor.label}<InfoHint tip="Positive means the top task has more of this factor than the runner-up; negative means less." /></span>
                <div className="margin-track" title={`#1: ${factor.topPoints} pts, #2: ${factor.runnerUpPoints} pts`}>
                  <i className={factor.delta >= 0 ? 'positive' : 'negative'} style={{ width: `${Math.min(100, Math.abs(factor.delta) * 2.5)}%` }} />
                </div>
                <b className={factor.delta >= 0 ? 'positive-text' : 'negative-text'}>{factor.delta >= 0 ? '+' : ''}{factor.delta.toFixed(1)}</b>
              </div>
            ))}
          </div>
          <div className="flip-list">
            {counterfactuals.flips.length === 0 && (
              <div className="empty">
                <i className="bi bi-shuffle" />
                {tied ? 'No small change to the reasons can flip a tie; the deadline window and due date decide the order.' : 'The order is stable under small changes.'}
              </div>
            )}
            {counterfactuals.flips.map((flip, index) => (
              <div key={index} className={`flip-row flip-${flip.kind}`}>
                <span className="flip-icon" aria-hidden="true">
                  <i className={`bi ${flip.kind === 'dependency' ? 'bi-link-45deg' : flip.kind === 'deadline' ? 'bi-clock-history' : flip.kind === 'sequence' ? 'bi-list-check' : 'bi-bar-chart'}`} />
                </span>
                <span>{flip.statement}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel-grid">
        <div className="panel-card" data-tour="sessions">
          <div className="panel-head"><h2><i className="bi bi-calendar-check" /> Next study sessions</h2><Link to="/student/calendar" className="ghost-btn small" style={{ textDecoration: 'none' }}><i className="bi bi-calendar3" /> Open calendar</Link></div>
          <div className="schedule-list stagger">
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
          <div className="panel-head">
            <h2><i className="bi bi-cone-striped" /> Bottlenecks</h2>
            <span className="muted">
              Where work piles up
              <InfoHint align="right" tip="A bottleneck window is a period where the hours due exceed the hours you can study. The 'short' label is the missing hours." />
            </span>
          </div>
          {analysis.bottlenecks.length === 0 ? <div className="empty empty-illustrated"><EmptyBottleneckIllustration width={150} /><span>No bottleneck windows detected under current assumptions.</span></div> : (
            <div className="bottleneck-list stagger">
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

      <details className="glossary">
        <summary><i className="bi bi-question-circle" /> What the numbers mean <i className="bi bi-chevron-down glossary-chevron" /></summary>
        <dl className="glossary-grid">
          <div><dt>Priority score (0-100)</dt><dd>100 times the weighted sum of the four factors. Higher means work on it sooner.</dd></div>
          <div><dt>Factor %</dt><dd>How strongly one factor applies to the task, from 0 to 100%.</dd></div>
          <div><dt>Points</dt><dd>What a factor adds to the score: weight x factor x 100.</dd></div>
          <div><dt>On-time %</dt><dd>Share of 48 simulated futures in which the task finishes before its deadline.</dd></div>
          <div><dt>Usually done by / 90% done by</dt><dd>The median and 90th-percentile completion time across those futures.</dd></div>
          <div><dt>Expected late</dt><dd>Average hours past the deadline across the futures; zero means always on time.</dd></div>
          <div><dt>Plan status</dt><dd>Feasible, tight or infeasible: whether all the work fits before its deadlines.</dd></div>
          <div><dt>Bottleneck "short"</dt><dd>Hours of work due in a window minus the study hours available in it.</dd></div>
        </dl>
      </details>
    </>
  );
}
