import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { downloadCalendarIcs } from '../../lib/ics';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { ScoreRing } from '../../components/ScoreRing';
import { InfoHint } from '../../components/InfoHint';
import { EmptyBottleneckIllustration, EmptyTasksIllustration } from '../../components/Illustrations';
import { fmtDate, fmtHours, fmtTime } from '../../lib/format';
import { FACTOR_UI, confidenceTone, feasibilityMeta, whatIfTitle } from '../../lib/plan';
import { useSettings } from '../../SettingsContext';
import { useAuth } from '../../AuthContext';
import { LearnovaMascot } from '../../components/LearnovaMascot';
import { FocusTimer } from '../../components/FocusTimer';
import type { AnalysisResult, ExplanationFactor, Strength } from '@shared/engine';

function fmtSqlDate(value: string) {
  if (!value) return '';
  const iso = value.includes('T') || value.endsWith('Z') ? value : value.replace(' ', 'T') + 'Z';
  return fmtDate(iso);
}

const TRIGGER_LABELS: Record<string, string> = {
  'manual-refresh': 'You refreshed the plan',
  'task-updated': 'Task progress or remaining time updated',
  'task-submitted': 'Work turned in',
  'task-unsubmitted': 'Submission reopened',
  'availability-updated': 'Study availability changed',
  'personal-task-created': 'Personal task added',
  'personal-task-deleted': 'Personal task deleted',
  'enrolled-in-class': 'Joined a class',
  'new-assignment': 'New class assignment added',
  'teacher-view': 'Teacher opened your plan',
  'bootstrap': 'Plan first built',
  'coach': 'Coach checked your plan',
  'seed': 'Initial plan built',
};

function triggerLabel(trigger: string) {
  return TRIGGER_LABELS[trigger] || trigger.replace(/[-_]/g, ' ');
}

function fallbackStrength(level: number): { strength: Strength; label: string } {
  if (level >= 0.65) return { strength: 'strong', label: 'Strong reason' };
  if (level >= 0.35) return { strength: 'moderate', label: 'Moderate reason' };
  if (level >= 0.08) return { strength: 'slight', label: 'Small reason' };
  return { strength: 'none', label: 'Not a factor' };
}

function fallbackText(key: string, level: number): string {
  switch (key) {
    case 'urgency':
      return level >= 0.65 ? 'The deadline is very close compared with the work left.' : 'There is still time before the deadline.';
    case 'workload':
      return level >= 0.65 ? 'The work left takes most of the free time before the deadline.' : 'The work left takes only part of the free time before the deadline.';
    case 'dependency':
      return level <= 0 ? 'No other task waits on this one.' : 'Later tasks are waiting on this one to be finished.';
    case 'bottleneck':
      return level <= 0 ? 'It is not part of a crowded stretch.' : 'It falls in a stretch where work due is more than the free study time.';
    default:
      return '';
  }
}

function factorRowFromContribution(contribution: { key: keyof typeof FACTOR_UI; label: string; factor: number }): ExplanationFactor {
  const meta = fallbackStrength(contribution.factor);
  return {
    key: contribution.key,
    label: contribution.label,
    level: contribution.factor,
    strength: meta.strength,
    strengthLabel: meta.label,
    text: fallbackText(contribution.key, contribution.factor),
  };
}

export function StudentOverview() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { technical } = useSettings();
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [coachQ, setCoachQ] = useState('');
  const [coachA, setCoachA] = useState<{answer:string;model:string;source:string;contextUsed?:{tasks:number;bottlenecks?:number}}|null>(null);
  const coach = useMutation({ mutationFn: () => api.coach(coachQ), onSuccess: (d:any)=>setCoachA(d) });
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
  const sortedContributions = useMemo(
    () => [...(selected?.priority.contributions ?? [])].sort((a, b) => b.points - a.points),
    [selected],
  );

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading overview…</div>;
  if (q.error || !analysis) return <div className="panel-card">Could not load your overview. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const planHistory = q.data?.history ?? [];
  const priorityCounts = {
    high: tasks.filter(t => t.priority.score >= 60).length,
    medium: tasks.filter(t => t.priority.score >= 35 && t.priority.score < 60).length,
    low: tasks.filter(t => t.priority.score < 35).length,
  };
  const w = analysis.workload;
  const planMeta = feasibilityMeta(analysis.schedule.feasibility);
  const planConfidence = analysis.uncertainty?.plan;
  const uncertaintySamples = analysis.uncertainty?.samples ?? 0;
  const confidenceFor = (taskId: number) =>
    analysis.uncertainty?.tasks.find(t => t.taskId === taskId)?.onTimeProbability;
  const selectedUncertainty = selected ? analysis.uncertainty?.tasks.find(t => t.taskId === selected.task.id) : undefined;
  const explanation = selected?.explanation;
  const topTask = tasks[0];
  const topWhy = topTask ? (topTask.explanation?.headline ?? `It has the highest priority right now (${topTask.priority.score.toFixed(0)} out of 100).`) : '';
  const needsAttention = tasks.filter(t => t.risk.level === 'overdue' || t.risk.level === 'critical' || t.risk.level === 'high');
  const overdueTasks = tasks.filter(t => t.risk.level === 'overdue' && t.priority.overdue);
  const nowMs = Date.now();
  const dueSoon = tasks.filter(t => {
    const due = new Date(t.task.dueAt).getTime();
    return Number.isFinite(due) && due >= nowMs && due <= nowMs + 7 * 24 * 60 * 60 * 1000;
  });
  const nextDue = [...dueSoon].sort((a, b) => new Date(a.task.dueAt).getTime() - new Date(b.task.dueAt).getTime())[0];
  const startOfToday = new Date(); startOfToday.setHours(0,0,0,0);
  const endOfToday = new Date(); endOfToday.setHours(23,59,59,999);
  const dueToday = tasks.filter(t => {
    const due = new Date(t.task.dueAt).getTime();
    return Number.isFinite(due) && due >= startOfToday.getTime() && due <= endOfToday.getTime();
  }).sort((a,b)=>new Date(a.task.dueAt).getTime()-new Date(b.task.dueAt).getTime());
  const nextSession = (analysis.schedule.sessions || []).find((s: any) => new Date(s.endAt).getTime() >= Date.now());

  const counterfactuals = analysis.counterfactuals;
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
      tieReason = `Both score ${counterfactualTop.priority.score.toFixed(1)}, but “${counterfactualTop.task.title}” falls in an earlier 24-hour deadline block, and earlier blocks are always handled first.`;
    } else if (topDue !== secondDue) {
      tieReason = `Both score ${counterfactualTop.priority.score.toFixed(1)}, but “${counterfactualTop.task.title}” is due earlier (${fmtDate(counterfactualTop.task.dueAt)} rather than ${fmtDate(counterfactualSecond.task.dueAt)}), which breaks the tie.`;
    } else {
      tieReason = `Both score ${counterfactualTop.priority.score.toFixed(1)} with the same deadline, so the alphabetical order of the titles decides.`;
    }
  }
  const maxMarginDelta = Math.max(
    1,
    ...(counterfactuals?.marginByFactor ?? []).map(f => Math.abs(f.delta)),
  );

  const factorRows: ExplanationFactor[] = explanation?.factors ?? sortedContributions.map(c => factorRowFromContribution(c));
  const confidence = explanation?.confidence
    ?? (selectedUncertainty
      ? {
          percent: Math.round(selectedUncertainty.onTimeProbability * 100),
          label: selectedUncertainty.onTimeProbability >= 0.75 ? 'Likely on time' : selectedUncertainty.onTimeProbability >= 0.4 ? 'Could go either way' : 'At risk of being late',
          tone: confidenceTone(selectedUncertainty.onTimeProbability),
          text: `It finished before its deadline in ${Math.round(selectedUncertainty.onTimeProbability * 100)}% of ${uncertaintySamples} what-if runs.`,
        }
      : null);
  const likelihoodLabel = (percent: number) =>
    percent >= 85 ? 'Very likely on time' : percent >= 65 ? 'Likely on time' : percent >= 40 ? 'Could go either way' : percent >= 15 ? 'Likely to be late' : 'Very likely late';

  return (
    <>
      <section className="page-intro">
        <div className="intro-with-mascot">
          <div className="intro-mascot" aria-hidden="true"><LearnovaMascot size={96} mood="think" /></div>
          <div>
            <h1><i className="bi bi-speedometer2" /> My overview</h1>
            <p className="muted">What to work on, why it matters, and how your week looks — explained in plain words.</p>
          </div>
        </div>
        <div className="btn-row">
          <Link to="/student/assignments" className="primary-btn" style={{ textDecoration: 'none' }}><i className="bi bi-journal-check" /> Open assignments</Link>
          <button className="ghost-btn" onClick={() => { const deadlines = (analysis.tasks || []).map((t: any) => ({ id: t.task.id, title: t.task.title, courseName: t.task.courseName, dueAt: t.task.dueAt, riskLevel: t.risk.level, riskLabel: t.risk.label })); downloadCalendarIcs(analysis.schedule.sessions, deadlines); }}><i className="bi bi-calendar-plus" /> Export .ics</button>
          <button className="ghost-btn" onClick={() => { const blob = new Blob([JSON.stringify(analysis, null, 2)], {type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='learnova-plan.json'; a.click(); URL.revokeObjectURL(a.href); }}><i className="bi bi-download" /> Export plan</button>
          <button className="ghost-btn" onClick={() => window.print()}><i className="bi bi-printer" /> Print plan</button>
          <button className="ghost-btn" onClick={() => refresh.mutate()} disabled={refresh.isPending}><i className="bi bi-arrow-repeat" /> {refresh.isPending ? 'Refreshing…' : 'Refresh plan'}</button>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-lightbulb" /> What you should know</h2><span className="muted">Three things worth knowing right now</span></div>
        <div className="report-list">
          <div className="report-item">
            <strong><i className="bi bi-lightning-charge" /> {topTask ? `Start with: ${topTask.task.title}` : 'You are all caught up!'}</strong>
            <span className="muted">{topTask ? topWhy : 'No active assignments need attention right now.'}</span>
          </div>
          <div className="report-item">
            <strong>
              <i className="bi bi-exclamation-triangle" />
              {w.overdueTasks > 0
                ? `${w.overdueTasks} task${w.overdueTasks === 1 ? ' is' : 's are'} past the deadline.`
                : needsAttention.length > 0
                  ? `${needsAttention.length} task${needsAttention.length === 1 ? '' : 's'} need attention soon.`
                  : 'Nothing is overdue and nothing looks tight.'}
            </strong>
            <span className="muted">
              {w.overdueTasks > 0
                ? `${overdueTasks.slice(0, 3).map(t => `“${t.task.title}”`).join(', ') || 'Open Assignments'} — turn them in or update your progress so Learnova can replan.`
                : needsAttention.length > 0
                  ? `Marked “At risk” or “Tight” in the list below. Starting them early is the easiest fix.`
                  : 'Keep following your planned sessions to stay on track.'}
            </span>
          </div>
          <div className="report-item">
            <strong><i className="bi bi-clipboard-check" /> Plan status: {planMeta.label}.</strong>
            <span className="muted">{analysis.schedule.summary}{planConfidence?.headline ? ` ${planConfidence.headline}` : ''}</span>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-sun" /> Today</h2><span className="muted">What matters most right now</span></div>
        <div className="report-list">
          <div className="report-item">
            <strong><i className="bi bi-calendar-day" /> {dueToday.length > 0 ? `${dueToday.length} task${dueToday.length === 1 ? '' : 's'} due today` : overdueTasks.length > 0 ? `${overdueTasks.length} overdue task${overdueTasks.length === 1 ? '' : 's'} need attention` : 'No deadlines due today'}</strong>
            <span className="muted">{dueToday.length > 0 ? dueToday.slice(0,2).map((t:any)=>`"${t.task.title}" (${fmtTime(t.task.dueAt)})`).join(', ') + (dueToday.length > 2 ? ` and ${dueToday.length-2} more.` : '.') : overdueTasks.length > 0 ? 'Open Assignments to turn them in or update progress.' : 'Use today to get ahead on the next task in your plan.'}</span>
          </div>
          <div className="report-item">
            <strong><i className="bi bi-clock" /> {nextSession ? `Next study session: ${nextSession.title}` : 'No upcoming study session scheduled'}</strong>
            <span className="muted">{nextSession ? `${fmtDate(nextSession.startAt)} (${fmtTime(nextSession.startAt)}-${fmtTime(nextSession.endAt)}, ${fmtHours(nextSession.minutes/60)}) · ${nextSession.courseName}` : 'Add availability or active tasks so Learnova can plan sessions for you.'}</span>
          </div>
        </div>
      </section>

      <FocusTimer tasks={tasks.map(t => ({ id: t.task.id, title: t.task.title, courseName: t.task.courseName, remainingHours: t.task.remainingHours }))} />

      <section className="stats-grid stagger">
        <div className="stat-card">
          <span className="stat-icon"><i className="bi bi-list-task" /></span>
          <div className="stat-label">Active tasks<InfoHint tip="Tasks that still need work. Finished tasks are left out of this count." /></div>
          <div className="stat-value">{w.activeTasks}</div>
          <div className="stat-sub">{w.completedTasks} finished</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon teal"><i className="bi bi-hourglass-split" /></span>
          <div className="stat-label">Work left<InfoHint tip="Hours still to do across all active tasks. Compare this with the free study time shown below it." /></div>
          <div className="stat-value">{fmtHours(w.totalRemainingHours)}</div>
          <div className="stat-sub">{fmtHours(w.availableHours7d)} of free study time in the next 7 days</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon rose"><i className="bi bi-exclamation-triangle" /></span>
          <div className="stat-label">Overdue<InfoHint tip="Tasks whose deadline has already passed. A crowded stretch is a period where the work due is more than the free study time you have." /></div>
          <div className="stat-value">{w.overdueTasks}</div>
          <div className="stat-sub">
            {w.overdueTasks > 0 ? 'Past their deadline' : 'All deadlines still ahead'} · {analysis.bottlenecks.length === 0 ? 'no crowded stretches' : `${analysis.bottlenecks.length} crowded stretch${analysis.bottlenecks.length === 1 ? '' : 'es'}`}
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon" style={{background:'rgba(255,107,74,.12)',color:'#D85A3A'}}><i className="bi bi-calendar2-week" /></span>
          <div className="stat-label">Due in 7 days<InfoHint tip="Active tasks with a deadline in the next 7 days. Finishing these early reduces last-minute pressure." /></div>
          <div className="stat-value">{dueSoon.length}</div>
          <div className="stat-sub">{nextDue ? `Next: ${nextDue.task.title}` : 'No deadlines in the next 7 days'}</div>
        </div>
        <div className="stat-card">
          <span className="stat-icon violet"><i className="bi bi-clipboard-check" /></span>
          <div className="stat-label">Plan status<InfoHint tip={planMeta.hint} /></div>
          <div className="stat-value plan-status-value">{planMeta.label}</div>
          <div className="stat-sub">
            {analysis.schedule.sessions.length} session{analysis.schedule.sessions.length === 1 ? '' : 's'} planned
            {planConfidence ? ` · ${Math.round(planConfidence.probabilityAllOnTime * 100)}% of what-if weeks all on time` : ''}
          </div>
        </div>
      </section>

      {analysis.overview && analysis.overview.steps.length > 0 && (
        <section className="panel-card plan-story">
          <div className="panel-head">
            <h2><i className="bi bi-diagram-3" /> How your plan is built</h2>
            <span className="muted">The whole engine, in four plain steps</span>
          </div>
          <div className="story-grid stagger">
            {analysis.overview.steps.map((step, index) => (
              <div className="story-card" key={step.title}>
                <div className="story-top">
                  <span className="story-num">{index + 1}</span>
                  <span className="story-icon"><i className={`bi ${step.icon}`} /></span>
                </div>
                <strong>{step.title}</strong>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel-grid">
        <div className="panel-card" data-tour="task-list">
          <div className="panel-head"><h2><i className="bi bi-list-ol" /> Prioritized tasks</h2><span className="muted">Click a task to see why</span></div>
          <div className="priority-mix">
            <span><i className="dot high" /> Needs attention soon: {priorityCounts.high}</span>
            <span><i className="dot medium" /> Can wait a bit: {priorityCounts.medium}</span>
            <span><i className="dot low" /> Not urgent: {priorityCounts.low}</span>
            <InfoHint tip={technical
              ? "High = score of 60 or more, Medium = 35 to 59, Low = under 35. The score is a 0-100 guide to how soon a task needs attention; click a task to see the plain reasons behind it."
              : "This is a quick guide to how soon each task needs attention. Click a task to see the plain reasons behind its place in the list."} />
          </div>
          <div className="task-list stagger">
            {tasks.length === 0 && <div className="empty empty-illustrated"><EmptyTasksIllustration width={150} /><div><div>{user?.accountMode === 'personal' ? 'No tasks yet. Add your first personal task and Nova will build your plan.' : "No active tasks. You're clear."}</div>{user?.accountMode === 'personal' && <a className="primary-btn small" href="/student/assignments" style={{display:'inline-flex',marginTop:'.75rem',textDecoration:'none'}}><i className="bi bi-plus-circle" /> Add my first task</a>}</div></div>}
            {tasks.map(item => {
              const probability = confidenceFor(item.task.id);
              const percent = Math.round((probability ?? 0) * 100);
              const tone = probability !== undefined ? confidenceTone(probability) : null;
              return (
                <button key={item.task.id} className={`task-row ${selected?.task.id === item.task.id ? 'selected' : ''}`} onClick={() => setSelectedTaskId(item.task.id)}>
                  <div className="task-rank">#{item.priority.rank}</div>
                  <div className="task-main">
                    <div className="task-title-line">
                      <strong>{item.task.title}</strong>
                      <span className={`risk risk-${item.risk.level}`}>{item.risk.label}</span>
                      {tone && (
                        <span
                          className={`confidence-pill ${tone}`}
                          title={whatIfTitle(percent, uncertaintySamples)}
                        >
                          <i className="bi bi-graph-up-arrow" /> {percent}% on time
                        </span>
                      )}
                    </div>
                    <div className="muted small">{item.task.courseName} · due {fmtDate(item.task.dueAt)} · {fmtHours(item.task.remainingHours)} left</div>
                    <div className="progress-bar" title={`${Math.round(item.task.progress)}% complete`}><div style={{ width: `${item.task.progress}%` }} /></div>
                  </div>
                  <ScoreRing score={item.priority.score} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel-card" data-tour="explain">
          <div className="panel-head"><h2><i className="bi bi-lightbulb" /> Why this priority?</h2><span className="muted">Plain-language reasons</span></div>
          {selected ? (
            <div className="detail-stack">
              <div className="detail-title">{selected.task.title}</div>
              <div className="why-chips">
                <span className="rank-chip"><i className="bi bi-list-ol" /> Rank #{selected.priority.rank}</span>
                <span className={`risk risk-${selected.risk.level}`}>{selected.risk.label}</span>
                {confidence && (
                  <span className={`confidence-pill ${confidence.tone}`}><i className="bi bi-graph-up-arrow" /> {confidence.percent}% on time</span>
                )}
              </div>

              <p className="why-headline">{explanation?.headline ?? selected.priority.summary}</p>
              {explanation && (
                <div className="why-next">
                  <i className="bi bi-arrow-right-circle" />
                  <span><b>Next step:</b> {explanation.nextStep}</span>
                </div>
              )}

              <div className="score-card">
                <div className="score-card-head">
                  <span className="score-card-label">{technical ? 'Priority score' : 'How soon to do this'}</span>
                  <span className="score-card-value">{selected.priority.score.toFixed(0)}<small>{technical ? ' / 100' : ''}</small></span>
                </div>
                <div className="score-stack" role="img" aria-label="The four reasons behind this task's place in the list">
                  {sortedContributions.map(c => (
                    <span
                      key={c.key}
                      style={{ width: `${c.points}%`, background: FACTOR_UI[c.key]?.color }}
                      title={technical ? `${c.label}: ${c.points.toFixed(0)} of the score` : `${c.label}: ${factorRows.find(f => f.key === c.key)?.strengthLabel ?? ''}`}
                    />
                  ))}
                </div>
                <div className="score-legend">
                  {sortedContributions.map(c => {
                    const strength = factorRows.find(f => f.key === c.key)?.strengthLabel;
                    return (
                      <span key={c.key}>
                        <i style={{ background: FACTOR_UI[c.key]?.color }} />
                        {FACTOR_UI[c.key]?.short ?? c.label}
                        {strength && <em className="legend-strength">· {strength.toLowerCase()}</em>}
                      </span>
                    );
                  })}
                </div>
                <div className="score-card-note">
                  {technical
                    ? 'Higher means work on it sooner. Each colour is one of the four checks below — the longer the band, the more that check pushed the score up (out of 100).'
                    : 'Higher means work on it sooner. Each colour is one reason below — a longer band means that reason matters more for this task.'}
                </div>
              </div>

              {explanation && (
                <div className="time-check">
                  <div className="time-check-title"><i className="bi bi-hourglass-split" /> Time check</div>
                  <p>{explanation.timeCheck.headline}</p>
                  <div className="balance-row">
                    <div className="balance-cell">
                      <span>Free before deadline</span>
                      <strong>{fmtHours(explanation.timeCheck.availableHours)}</strong>
                    </div>
                    <div className="balance-cell">
                      <span>Work needed</span>
                      <strong>{fmtHours(explanation.timeCheck.neededHours)}</strong>
                    </div>
                    <div className={`balance-cell ${explanation.timeCheck.spareHours < 0 ? 'bad' : 'good'}`}>
                      <span>{explanation.timeCheck.spareHours < 0 ? 'Short by' : 'Spare time'}</span>
                      <strong>{fmtHours(Math.abs(explanation.timeCheck.spareHours))}</strong>
                    </div>
                  </div>
                  {explanation.timeCheck.inheritedNote && (
                    <div className="time-check-inherited"><i className="bi bi-link-45deg" /> {explanation.timeCheck.inheritedNote}</div>
                  )}
                </div>
              )}

              <div className="factor-list">
                {factorRows.map(c => {
                  const meta = FACTOR_UI[c.key];
                  return (
                    <div key={c.key} className={`factor-row strength-${c.strength}`}>
                      <div className="factor-label">
                        <span className="factor-name"><i className={`bi ${meta.icon}`} style={{ color: meta.color }} /> {c.label}</span>
                        <span className={`strength-chip ${c.strength}`}>{c.strengthLabel}</span>
                      </div>
                      <div className="factor-track"><div style={{ width: `${c.level * 100}%`, background: meta.color }} /></div>
                      {c.text && <div className="factor-reason"><span>{c.text}</span></div>}
                    </div>
                  );
                })}
              </div>

              {explanation?.rankReason && (
                <div className="rank-note">
                  <i className="bi bi-list-ordered" />
                  <span>{explanation.rankReason}</span>
                </div>
              )}

              {(selected.task.dependencies.length > 0 || explanation?.dependency.text) && (
                <div className="dependency-box">
                  <strong><i className="bi bi-link-45deg" /> Depends on</strong>
                  {explanation?.dependency.text && <p className="dependency-explain">{explanation.dependency.text}</p>}
                  {selected.task.dependencies.map(dep => (
                    <div key={dep.taskId} className="dependency-row">
                      <span className={dep.completed ? 'dep-done' : 'dep-open'}>{dep.completed ? '✓' : '○'}</span>
                      <span>{dep.title}</span>
                      <span className="muted small">{dep.completed ? 'Completed' : `${fmtHours(dep.remainingHours)} left`}</span>
                    </div>
                  ))}
                </div>
              )}

              {selectedUncertainty && confidence && (
                <div className="uncertainty-box" data-tour="uncertainty">
                  <div className="uncertainty-head">
                    <strong><i className="bi bi-shuffle" /> If things don't go to plan</strong>
                    <span className={`confidence-pill ${confidence.tone}`}>{confidence.percent}% on time</span>
                  </div>
                  <div className="confidence-verdict">{confidence.label}</div>
                  <div className="uncertainty-note">
                    {technical ? confidence.text : confidence.text.replace(/\s+in \d+ realistic what-if runs\./, ' in practice.').replace(/\s+in \d+ what-if runs\./, ' in practice.')}
                  </div>
                  <div className="uncertainty-grid">
                    <div>
                      <span className="muted small">Half the runs done by</span>
                      <strong>{selectedUncertainty.medianCompletionHours !== null ? `${Math.round(selectedUncertainty.medianCompletionHours)}h` : '—'}</strong>
                      <em>from now</em>
                    </div>
                    <div>
                      <span className="muted small">9 in 10 runs done by</span>
                      <strong>{selectedUncertainty.p90CompletionHours !== null ? `${Math.round(selectedUncertainty.p90CompletionHours)}h` : '—'}</strong>
                      <em>from now</em>
                    </div>
                    <div>
                      <span className="muted small">Average late</span>
                      <strong>{selectedUncertainty.expectedTardinessHours.toFixed(1)}h</strong>
                      <em>{selectedUncertainty.expectedTardinessHours < 0.05 ? 'never late' : 'across the runs'}</em>
                    </div>
                  </div>
                  <div className="uncertainty-foot">
                    {technical
                      ? `Based on ${uncertaintySamples} what-if replays of your plan where work can take longer and some study slots can disappear.`
                      : 'This comes from trying your plan many times with small surprises, like work taking longer or a study slot disappearing.'}
                  </div>
                </div>
              )}

              <div className={`risk-box risk-tone-${selected.risk.level}`}>
                <strong><i className="bi bi-shield-exclamation" /> {selected.risk.label}</strong>
                {explanation?.risk.headline && <div className="risk-headline">{explanation.risk.headline}</div>}
                {explanation?.risk.advice && <div className="risk-advice">{explanation.risk.advice}</div>}
                <ul>{selected.risk.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                {selected.plannedCompletionAt && (
                  <div className="muted small">Planned finish: {fmtDate(selected.plannedCompletionAt)} — when the current plan expects you to be done.</div>
                )}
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
              {tied ? 'The top two are practically tied' : `Top task has ${counterfactuals.marginLabel ?? 'a lead'}`}
              <InfoHint align="right" tip="How firmly the top task is ahead of the runner-up. A narrow lead means a small change could swap the order; a strong lead means it would take a big change." />
            </span>
          </div>
          <p className="counterfactual-lead">
            Your top recommendation is <strong>“{counterfactualTop?.task.title ?? 'the first task'}”</strong>
            {counterfactualSecond ? <> ahead of <strong>“{counterfactualSecond.task.title}”</strong>.</> : '.'}
            {' '}Learnova re-ran the ranking to find the smallest changes that would put the other task first.
          </p>
          {counterfactuals.marginSummary && (
            <div className="margin-summary"><i className="bi bi-bar-chart-line" /> {counterfactuals.marginSummary}</div>
          )}
          {tied && tieReason && (
            <div className="tie-note"><i className="bi bi-info-circle" /> <span>{tieReason}</span></div>
          )}
          <div className="margin-bars">
            {counterfactuals.marginByFactor.map(factor => {
              const advantage = factor.advantage ?? (factor.delta > 0.25 ? 'top' : factor.delta < -0.25 ? 'runner-up' : 'level');
              const width = advantage === 'level' ? 0 : Math.max(6, (Math.abs(factor.delta) / maxMarginDelta) * 50);
              const label = advantage === 'top' ? 'Top task ahead' : advantage === 'runner-up' ? 'Runner-up ahead' : 'Level';
              return (
                <div key={factor.key} className={`margin-row adv-${advantage}`} title={factor.text}>
                  <span>{factor.label}</span>
                  <div className="margin-track" role="img" aria-label={`${factor.label}: ${label}`}>
                    {advantage !== 'level' && (
                      <i
                        className={advantage === 'top' ? 'positive' : 'negative'}
                        style={{ width: `${width}%` }}
                      />
                    )}
                  </div>
                  <b className={advantage === 'top' ? 'positive-text' : advantage === 'runner-up' ? 'negative-text' : ''}>{label}</b>
                </div>
              );
            })}
          </div>
          <div className="flip-list">
            {counterfactuals.flips.length === 0 && (
              <div className="empty">
                <i className="bi bi-shuffle" />
                {tied ? 'No small change to the reasons can break a tie; the deadline rules decide the order.' : 'The order is stubborn under small changes: none of the small changes Learnova tried would swap the top two.'}
              </div>
            )}
            {counterfactuals.flips.map((flip, index) => (
              <div key={index} className={`flip-row flip-${flip.kind}`}>
                <span className="flip-icon" aria-hidden="true">
                  <i className={`bi ${flip.kind === 'dependency' ? 'bi-link-45deg' : flip.kind === 'deadline' ? 'bi-clock-history' : flip.kind === 'sequence' ? 'bi-list-check' : 'bi-bar-chart'}`} />
                </span>
                <div className="flip-body">
                  <span className="flip-kind">{flip.kindLabel ?? 'What if'}</span>
                  <span>{flip.statement}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel-grid">
        <div className="panel-card" data-tour="sessions">
          <div className="panel-head">
            <h2><i className="bi bi-calendar-check" /> When to study next</h2>
            <span className="muted">Filled in task order <InfoHint align="right" tip="Learnova walks through your free study slots in order: nearer deadline blocks first, then higher score. Each session is up to one hour, so one big task cannot crowd out everything else." /></span>
          </div>
          <div className="schedule-list stagger">
            {analysis.schedule.sessions.length === 0 && <div className="empty">No sessions planned yet. Add availability or active tasks.</div>}
            {analysis.schedule.sessions.slice(0, 8).map((s, i) => (
              <div key={i} className="schedule-row">
                <div className="schedule-time"><strong>{fmtDate(s.startAt)}</strong><span className="muted small">{fmtTime(s.startAt)}–{fmtTime(s.endAt)} · {fmtHours(s.minutes / 60)}</span></div>
                <div><strong>{s.title}</strong><div className="muted small">{s.courseName}</div></div>
              </div>
            ))}
          </div>
          {analysis.schedule.sessions.length > 8 && (
            <Link to="/student/calendar" className="ghost-btn small" style={{ textDecoration: 'none', marginTop: '.75rem', display: 'inline-block' }}>
              <i className="bi bi-calendar3" /> See all {analysis.schedule.sessions.length} sessions
            </Link>
          )}
        </div>

        <div className="panel-card">
          <div className="panel-head">
            <h2><i className="bi bi-cone-striped" /> Crowded stretches</h2>
            <span className="muted">
              Where work outruns time
              <InfoHint align="right" tip="A crowded stretch is a period where the work due before a deadline is more than the free study time you have. 'Short' is the gap." />
            </span>
          </div>
          {analysis.bottlenecks.length === 0 ? <div className="empty empty-illustrated"><EmptyBottleneckIllustration width={150} /><span>Good news: for every deadline, the work due fits inside your free study time.</span></div> : (
            <div className="bottleneck-list stagger">
              {analysis.bottlenecks.map((b, i) => (
                <div key={i} className="bottleneck-row">
                  <div className="bottleneck-sev">{fmtHours(b.deficitHours)} short</div>
                  <div>
                    <strong>Before {fmtDate(b.endAt)}</strong>
                    <div className="muted small">{fmtHours(b.demandHours)} of work is due, but you have {fmtHours(b.availableHours)} of free study time — {fmtHours(b.deficitHours)} more than fits.</div>
                    <div className="muted small">Tasks adding to it: {b.taskTitles.slice(0, 4).join(', ')}{b.taskTitles.length > 4 ? '…' : ''}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>


      <section className="panel-card">
        <div className="panel-head">
          <div style={{display:'flex',alignItems:'center',gap:'.75rem'}}>
            <LearnovaMascot size={56} mood="think" />
            <div><h2 style={{margin:0}}><i className="bi bi-robot" /> Nova study coach</h2><span className="muted">Uses your real plan data. Runs on a local AI model when available, or a built-in local helper.</span></div>
          </div>
        </div>
        <div className="form-stack">
          <label>Ask a question<input value={coachQ} onChange={e=>setCoachQ(e.target.value)} placeholder="What should I do now? / Am I on track?" onKeyDown={(e)=>{ if(e.key==='Enter' && coachQ.trim() && !coach.isPending) { e.preventDefault(); coach.mutate(); } }} /></label>
          <div className="btn-row" style={{flexWrap:'wrap'}}>
            {['What should I do now?', 'Am I on track this week?', 'Which task is most at risk?', 'How can I free up time?'].map((prompt) => (
              <button key={prompt} type="button" className="ghost-btn small" onClick={() => setCoachQ(prompt)}>
                <i className="bi bi-lightning-charge" /> {prompt}
              </button>
            ))}
          </div>
          <div className="btn-row"><button className="primary-btn small" disabled={coach.isPending || !coachQ.trim()} onClick={()=>coach.mutate()}><i className="bi bi-send" /> {coach.isPending ? 'Thinking…' : 'Ask coach'}</button>{coachA && <span className="muted small">Source: {coachA.source} ({coachA.model})</span>}</div>
          {coachA && <div className="notice-box" style={{whiteSpace:'pre-wrap'}}>{coachA.answer}</div>}
          {coachA?.contextUsed && <div className="muted small"><i className="bi bi-database-check" /> Used your real plan data: {coachA.contextUsed.tasks} task(s){coachA.contextUsed.bottlenecks ? `, ${coachA.contextUsed.bottlenecks} busy period(s)` : ''}.</div>}
          {coach.isError && <div className="error-box">Could not get a coach answer.</div>}
        </div>
      </section>
      {planHistory.length > 0 && (
        <details className="panel-card plan-history">
          <summary>
            <span><i className="bi bi-clock-history" /> Recent plan changes</span>
            <span className="muted small">{planHistory.length} recent update{planHistory.length === 1 ? '' : 's'} - open for details <i className="bi bi-chevron-down" /></span>
          </summary>
          <div className="history-list">
            {planHistory.map((h: any) => {
              const meta = feasibilityMeta(h.feasibility);
              return (
                <div className="history-row" key={h.id}>
                  <span className={`history-dot tone-${meta.tone}`} />
                  <div className="history-main">
                    <strong>{triggerLabel(h.trigger)}</strong>
                    <div className="muted small">{h.summary || 'Plan recalculated.'}</div>
                  </div>
                  <div className="history-side">
                    <span className="muted small">{fmtSqlDate(h.generated_at)}</span>
                    <span className={`plan-pill ${meta.tone}`}>{meta.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      )}

      <details className="glossary">
        <summary><i className="bi bi-question-circle" /> What the numbers mean <i className="bi bi-chevron-down glossary-chevron" /></summary>
        <dl className="glossary-grid">
          <div><dt>{technical ? 'Priority score (0–100)' : 'How soon to do this'}</dt><dd>{technical ? 'A quick guide to how soon this task needs attention. Higher means sooner. Four checks build it: deadline pressure, amount of work, whether other tasks wait on it, and whether its study time is crowded.' : 'A quick guide to how soon this task needs attention. Higher means sooner. It comes from four plain checks: deadline pressure, amount of work, whether other tasks wait on it, and whether the time is crowded.'}</dd></div>
          <div><dt>{technical ? 'Deadline blocks (24 hours)' : 'Which deadlines come first'}</dt><dd>{technical ? 'Tasks are grouped by how soon they are due. Anything due in the next 24 hours always comes before work due later; within the same block, the higher score goes first.' : 'Work due sooner is handled before work due later. When two things are due around the same time, the one that needs attention more comes first.'}</dd></div>
          <div><dt>Strong / moderate / small reason</dt><dd>How much one of the four checks pushed this task up the list. “Not a factor” means that check did not push it up at all.</dd></div>
          <div><dt>Time check: free, needed, spare</dt><dd>Free time is the study time from your weekly availability before the deadline. Needed is the work still left on the task. Spare is free time minus needed — if it is negative, the task is short by that many hours.</dd></div>
          <div><dt>On-time chance</dt><dd>{technical ? `Learnova re-ran your plan ${uncertaintySamples || 48} times — sometimes making work take longer, sometimes removing a study slot. The percentage is how often this task still finished before its deadline in those what-if weeks.` : 'Learnova tried your plan many times with small surprises, like work taking longer or a study slot disappearing. The percentage is how often this task still finished before its deadline.'}</dd></div>
          <div><dt>Half the runs / 9 in 10 runs done by</dt><dd>{technical ? `Across the ${uncertaintySamples || 48} what-if weeks: half finished before the first time shown, and 9 out of 10 finished before the second. Both count hours from now.` : 'In the what-if tries: half finished before the first time shown, and 9 out of 10 finished before the second. Both count hours from now.'}</dd></div>
          <div><dt>Average late</dt><dd>How many hours past the deadline this task was on average in those what-if tries. “Never late” means it was on time in every one.</dd></div>
          <div><dt>Plan status</dt><dd>“Everything fits” means all work has a study slot before its deadline. “Fits, but barely” means it fits with warnings. “Doesn't fit yet” means some work has no room before its deadline.</dd></div>
          <div><dt>Crowded stretch</dt><dd>A deadline where the work due by then is more than your free study time before it. “Short” is the difference.</dd></div>
          <div><dt>What would change this plan?</dt><dd>Learnova tried one small change at a time — a deadline moved, some progress made, or a dependency removed — to show what would make another task come first.</dd></div>
        </dl>
      </details>
    </>
  );
}
