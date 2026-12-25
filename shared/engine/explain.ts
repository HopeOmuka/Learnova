import type {
  BottleneckWindow,
  EngineConfig,
  EngineTask,
  ExplanationFactor,
  ExplanationStep,
  FactorKey,
  PlanOverview,
  PriorityFacts,
  PriorityResult,
  RiskResult,
  SchedulePlan,
  Strength,
  TaskExplanation,
  TaskUncertainty,
  WorkloadSummary,
} from './types';
import { FACTOR_NAME } from './types';
import { formatDateTime, formatHours, round } from './time';

/**
 * Plain-language explanation layer.
 *
 * The scoring rule stays in `priority.ts`; this module turns the numbers it
 * produced into sentences a student can act on. Every sentence quotes the
 * real hours, dates and counts behind the recommendation so nobody has to
 * reverse-engineer a formula to understand their plan.
 */

const FACTOR_ORDER: FactorKey[] = ['urgency', 'workload', 'dependency', 'bottleneck'];

function strengthOf(level: number): { strength: Strength; label: string } {
  if (level >= 0.65) return { strength: 'strong', label: 'Strong reason' };
  if (level >= 0.35) return { strength: 'moderate', label: 'Moderate reason' };
  if (level >= 0.08) return { strength: 'slight', label: 'Small reason' };
  return { strength: 'none', label: 'Not a factor' };
}

function hours(value: number): string {
  return formatHours(Math.abs(value));
}

function percent(value: number): number {
  return Math.round(value * 100);
}

function fmtScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function factorText(key: FactorKey, task: EngineTask, facts: PriorityFacts): string {
  const spare = facts.slackHours;
  switch (key) {
    case 'urgency':
      if (facts.overdue) return 'The deadline has already passed.';
      if (spare < 0) return `There is no spare study time before the deadline — the work is already ${hours(-spare)} short.`;
      if (spare <= 6) {
        return `Only ${hours(spare)} of free study time would be left after finishing it — very little room to slip.`;
      }
      if (spare <= 24) {
        return `About ${hours(spare)} of free study time would be left after finishing it — less than a day of breathing room.`;
      }
      return `About ${hours(spare)} of free study time would be left after finishing it, so the deadline is not pressing yet.`;
    case 'workload': {
      if (facts.availableHoursBeforeDeadline <= 0) {
        return `No free study time before the deadline for the ${hours(task.remainingHours)} of work left.`;
      }
      const share = percent(task.remainingHours / facts.availableHoursBeforeDeadline);
      if (task.remainingHours > facts.availableHoursBeforeDeadline) {
        return `The ${hours(task.remainingHours)} of work is about ${share}% of the ${hours(facts.availableHoursBeforeDeadline)} free before the deadline — more than fits.`;
      }
      return `The ${hours(task.remainingHours)} of work is about ${share}% of the ${hours(facts.availableHoursBeforeDeadline)} free before the deadline.`;
    }
    case 'dependency': {
      if (facts.downstreamCount <= 0) return 'No other task waits on this one.';
      const direct = facts.blocksCount;
      if (direct > 0 && direct < facts.downstreamCount) {
        return `${facts.downstreamCount} later tasks wait on this one (${direct} directly). Finishing it early keeps them on schedule.`;
      }
      if (facts.inherited) {
        return `${facts.downstreamCount} later task${facts.downstreamCount === 1 ? '' : 's'} wait${facts.downstreamCount === 1 ? 's' : ''} on this one, so it must finish ${hours(facts.pulledForwardHours)} before its own deadline.`;
      }
      return `${facts.downstreamCount} later task${facts.downstreamCount === 1 ? '' : 's'} wait${facts.downstreamCount === 1 ? 's' : ''} on this one. Finishing it early keeps ${facts.downstreamCount === 1 ? 'it' : 'them'} on schedule.`;
    }
    case 'bottleneck':
      if (facts.inBottleneck && facts.bottleneckEndAt) {
        return `Work due by ${formatDateTime(facts.bottleneckEndAt)} is ${hours(facts.bottleneckDeficitHours)} more than your free study time (${hours(facts.bottleneckDemandHours)} of work vs ${hours(facts.bottleneckAvailableHours)} free).`;
      }
      return 'The work due by this deadline fits into your free study time — it is not part of a crowded stretch.';
    default:
      return '';
  }
}

function deadlineHeadline(key: FactorKey, task: EngineTask, facts: PriorityFacts, priority: PriorityResult): string {
  const label = formatDateTime(priority.effectiveDueAt ?? task.dueAt);
  const needed = hours(task.remainingHours);
  const spare = facts.slackHours;
  switch (key) {
    case 'urgency':
      if (facts.overdue) {
        return `It was due ${formatDateTime(task.dueAt)} and still needs ${needed}.`;
      }
      if (spare < 0) {
        return `It needs ${needed} but only ${hours(facts.availableHoursBeforeDeadline)} of free study time is left before ${label} — ${hours(-spare)} short.`;
      }
      if (spare < 0.5) {
        return `It needs ${needed} and must be done by ${label} — there is almost no spare study time.`;
      }
      return `It needs ${needed} and there is about ${hours(spare)} of spare study time before ${label}.`;
    case 'workload':
      if (facts.availableHoursBeforeDeadline <= 0) {
        return `It still needs ${needed} and there is no free study time before ${label}.`;
      }
      if (spare < 0) {
        return `It needs ${needed} — ${hours(-spare)} more than the ${hours(facts.availableHoursBeforeDeadline)} of free study time before ${label}.`;
      }
      return `It needs ${needed}, which is ${percent(task.remainingHours / facts.availableHoursBeforeDeadline)}% of the free study time before ${label}.`;
    case 'dependency':
      if (facts.inherited) {
        return `${facts.downstreamCount} later task${facts.downstreamCount === 1 ? '' : 's'} wait${facts.downstreamCount === 1 ? 's' : ''} on this one, so it needs to finish ${hours(facts.pulledForwardHours)} earlier than its own deadline, by ${label}.`;
      }
      return `${facts.downstreamCount} later task${facts.downstreamCount === 1 ? '' : 's'} wait${facts.downstreamCount === 1 ? 's' : ''} on this one, so it needs finishing by ${label}.`;
    case 'bottleneck':
      return `It lands in a crowded stretch before ${label}: work due is ${hours(facts.bottleneckDeficitHours)} more than your free study time.`;
    default:
      return '';
  }
}

function riskCopy(
  risk: RiskResult,
  facts: PriorityFacts,
  task: EngineTask,
  priority: PriorityResult,
): { headline: string; advice: string } {
  const label = formatDateTime(priority.effectiveDueAt ?? task.dueAt);
  switch (risk.level) {
    case 'overdue':
      if (facts.overdue) {
        return {
          headline: 'This task is overdue.',
          advice: 'Turn it in if it is finished, or update your progress in Assignments so the plan matches where you really are.',
        };
      }
      return {
        headline: "The work won't fit before the deadline as things stand.",
        advice: `It needs more study time than is free before ${label}. Try adding a study block before then, or talk to your teacher about an extension.`,
      };
    case 'critical':
      return {
        headline: 'It is at risk of finishing late — there is almost no spare time.',
        advice: 'Start it in your next free study slot and protect the time planned for it.',
      };
    case 'high':
      return {
        headline: 'It is tight — there is little room for delays.',
        advice: 'Start it soon and keep to its planned sessions.',
      };
    case 'medium':
      return {
        headline: 'It should fit, but keep an eye on it.',
        advice: 'Stick to the planned sessions so it stays on track.',
      };
    case 'low':
      return {
        headline: 'There is comfortable time before the deadline.',
        advice: 'No special action needed — the planned sessions are enough.',
      };
    default:
      return {
        headline: 'There is plenty of time before the deadline.',
        advice: 'No action needed yet.',
      };
  }
}

function nextStepFor(risk: RiskResult, facts: PriorityFacts): string {
  if (risk.level === 'overdue') {
    return facts.overdue
      ? 'Turn it in if it is finished, or update your progress in Assignments.'
      : 'Add a study block before the deadline, or check the remaining hours in Assignments.';
  }
  if (risk.level === 'critical' || risk.level === 'high') {
    return 'Start it in your next free study slot and keep to its planned sessions.';
  }
  if (risk.level === 'medium') {
    return 'Keep to its planned sessions and check back if anything changes.';
  }
  return 'Follow its planned sessions in the calendar.';
}

export interface RankedItem {
  task: EngineTask;
  priority: PriorityResult;
}

function normalCompare(a: RankedItem, b: RankedItem): number {
  const windowDiff = (a.priority.windowIndex ?? 0) - (b.priority.windowIndex ?? 0);
  if (windowDiff !== 0) return windowDiff;
  if (b.priority.score !== a.priority.score) return b.priority.score - a.priority.score;
  const dueDiff = new Date(a.task.dueAt).getTime() - new Date(b.task.dueAt).getTime();
  if (dueDiff !== 0) return dueDiff;
  return a.task.title.localeCompare(b.task.title);
}

function hasPrerequisite(taskId: number, ancestorId: number, items: RankedItem[]): boolean {
  const byId = new Map(items.map((item) => [item.task.id, item.task]));
  const queue = (byId.get(taskId)?.dependencies ?? [])
    .filter((dep) => !dep.completed)
    .map((dep) => dep.taskId);
  const seen = new Set<number>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (id === ancestorId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    const task = byId.get(id);
    if (!task) continue;
    for (const dep of task.dependencies) {
      if (!dep.completed) queue.push(dep.taskId);
    }
  }
  return false;
}

function blockedBy(task: EngineTask, prerequisiteId: number, items: RankedItem[]): boolean {
  return hasPrerequisite(task.id, prerequisiteId, items);
}

/**
 * Why this task sits at its rank, relative to the task just above it (or the
 * runner-up when it is first). Mirrors the real ordering rules: deadline
 * window, then score, then due date, then title, plus prerequisite ordering.
 */
export function rankReasonFor(index: number, items: RankedItem[]): string {
  if (items.length <= 1) return 'It is the only active task right now.';
  const current = items[index];
  if (!current) return '';
  if (index === 0) {
    const next = items[1];
    if (normalCompare(current, next) <= 0) {
      const windowDiff = (current.priority.windowIndex ?? 0) - (next.priority.windowIndex ?? 0);
      if (windowDiff !== 0) {
        return `It is due sooner than "${next.task.title}", so it comes first.`;
      }
      if (current.priority.score !== next.priority.score) {
        return `It has the highest score in its deadline block (${fmtScore(current.priority.score)} vs ${fmtScore(next.priority.score)} for “${next.task.title}”).`;
      }
      if (new Date(current.task.dueAt).getTime() !== new Date(next.task.dueAt).getTime()) {
        return `It is level with “${next.task.title}” on score, but it is due earlier (${formatDateTime(current.task.dueAt)}), which breaks the tie.`;
      }
      return `It is level with “${next.task.title}” on score and deadline, so the alphabetical order of the titles puts it first.`;
    }
    return `It has to come first because later tasks depend on it and can only start once it is finished.`;
  }

  const previous = items[index - 1];
  if (blockedBy(current.task, previous.task.id, items)) {
    return `It comes after “${previous.task.title}” because “${previous.task.title}” must be finished first — this task depends on it.`;
  }
  if (normalCompare(previous, current) <= 0) {
    const prevWindow = previous.priority.windowIndex ?? 0;
    const curWindow = current.priority.windowIndex ?? 0;
    if (prevWindow < curWindow) {
      return `It is due later than "${previous.task.title}", so the earlier deadline comes first.`;
    }
    if (previous.priority.score > current.priority.score) {
      return `In the same deadline block, “${previous.task.title}” has a higher score (${fmtScore(previous.priority.score)} vs ${fmtScore(current.priority.score)}).`;
    }
    if (new Date(previous.task.dueAt).getTime() !== new Date(current.task.dueAt).getTime()) {
      return `It is level with “${previous.task.title}” on score, but “${previous.task.title}” is due earlier (${formatDateTime(previous.task.dueAt)}), which breaks the tie.`;
    }
    return `It is level with “${previous.task.title}” on score and deadline, so the alphabetical order of the titles puts it next.`;
  }
  return `It comes after “${previous.task.title}” because Learnova keeps prerequisites ahead of the tasks that wait on them.`;
}

export function buildTaskExplanation(input: {
  task: EngineTask;
  priority: PriorityResult;
  risk: RiskResult;
  now: Date;
  effectiveDueAt: string;
}): TaskExplanation {
  const { task, priority, risk, now } = input;
  const effectiveDueAt = input.effectiveDueAt;
  const facts: PriorityFacts = priority.facts ?? {
    availableHoursBeforeDeadline: 0,
    slackHours: -task.remainingHours,
    hoursUntilOwnDeadline: (new Date(task.dueAt).getTime() - now.getTime()) / 3_600_000,
    hoursUntilEffectiveDeadline: (new Date(effectiveDueAt).getTime() - now.getTime()) / 3_600_000,
    blocksCount: priority.blocksCount ?? 0,
    downstreamCount: priority.downstreamCount ?? 0,
    criticalPathHours: priority.criticalPathHours ?? task.remainingHours,
    pulledForwardHours: 0,
    inherited: priority.deadlineInherited ?? false,
    overdue: new Date(task.dueAt).getTime() < now.getTime(),
    inBottleneck: false,
    bottleneckEndAt: null,
    bottleneckDeficitHours: 0,
    bottleneckAvailableHours: 0,
    bottleneckDemandHours: 0,
    bottleneckTaskCount: 0,
  };

  const needed = task.remainingHours;
  const available = facts.availableHoursBeforeDeadline;
  const spare = round(available - needed, 2);
  const deadlineLabel = formatDateTime(effectiveDueAt);
  const ownDuePassed = facts.overdue;

  let timeHeadline: string;
  if (ownDuePassed) {
    timeHeadline = `It was due ${formatDateTime(task.dueAt)} and still needs ${hours(needed)}.`;
  } else if (available <= 0) {
    timeHeadline = `No free study time is left before ${deadlineLabel}, but it still needs ${hours(needed)}.`;
  } else if (spare >= 0) {
    timeHeadline =
      spare < 0.25
        ? `Between now and ${deadlineLabel} you have about ${hours(available)} of free study time. This needs ${hours(needed)} — almost no spare time.`
        : `Between now and ${deadlineLabel} you have about ${hours(available)} of free study time. This needs ${hours(needed)}, leaving about ${hours(spare)} spare.`;
  } else {
    timeHeadline = `Between now and ${deadlineLabel} you have about ${hours(available)} of free study time, but this needs ${hours(needed)} — ${hours(-spare)} more than fits.`;
  }

  const inheritedNote = facts.inherited
    ? `It must be finished by ${formatDateTime(effectiveDueAt)} — ${hours(facts.pulledForwardHours)} earlier than its own deadline — so the ${facts.downstreamCount} task${facts.downstreamCount === 1 ? '' : 's'} that ${facts.downstreamCount === 1 ? 'depends' : 'depend'} on it can stay on time.`
    : null;

  const factors: ExplanationFactor[] = FACTOR_ORDER.map((key) => {
    const level = priority.factors[key];
    const strength = strengthOf(level);
    return {
      key,
      label: FACTOR_NAME[key],
      level,
      strength: strength.strength,
      strengthLabel: strength.label,
      text: factorText(key, task, facts),
    };
  });

  const dependencyText =
    facts.downstreamCount <= 0
      ? 'Nothing else depends on this task.'
      : facts.inherited
        ? `${facts.downstreamCount} later task${facts.downstreamCount === 1 ? '' : 's'} can't finish until this is done. To keep them on time it must finish by ${formatDateTime(effectiveDueAt)} — ${hours(facts.pulledForwardHours)} before its own deadline.`
        : `${facts.downstreamCount} later task${facts.downstreamCount === 1 ? '' : 's'} can't finish until this is done. It needs to finish by ${formatDateTime(effectiveDueAt)}.`;

  const crowdingText = facts.inBottleneck && facts.bottleneckEndAt
    ? `Work due by ${formatDateTime(facts.bottleneckEndAt)} is ${hours(facts.bottleneckDeficitHours)} more than your free study time (${hours(facts.bottleneckDemandHours)} of work vs ${hours(facts.bottleneckAvailableHours)} free).`
    : 'The work due by this deadline fits into your free study time — it is not part of a crowded stretch.';

  const topContribution = [...priority.contributions].sort((a, b) => b.points - a.points)[0];
  const topKey = (topContribution?.key ?? 'urgency') as FactorKey;
  const headline =
    !topContribution || topContribution.points <= 0.01
      ? 'There is no strong pressure on this task yet: the deadline is far off and nothing waits on it.'
      : deadlineHeadline(topKey, task, facts, priority);

  const riskExplain = riskCopy(risk, facts, task, priority);

  return {
    headline,
    rankReason: '',
    nextStep: nextStepFor(risk, facts),
    timeCheck: {
      availableHours: available,
      neededHours: needed,
      spareHours: spare,
      headline: timeHeadline,
      inherited: facts.inherited,
      inheritedNote,
    },
    factors,
    dependency: {
      directCount: facts.blocksCount,
      downstreamCount: facts.downstreamCount,
      criticalPathHours: facts.criticalPathHours,
      doneByAt: effectiveDueAt,
      pulledForwardHours: facts.pulledForwardHours,
      inherited: facts.inherited,
      text: dependencyText,
    },
    crowding: {
      inBottleneck: facts.inBottleneck,
      text: crowdingText,
    },
    risk: {
      label: risk.label,
      tone: risk.level,
      headline: riskExplain.headline,
      advice: riskExplain.advice,
    },
    confidence: null,
  };
}

/** Turn a Monte Carlo on-time probability into a friendly band and sentence. */
export function explainConfidence(
  uncertainty: TaskUncertainty | undefined,
  samples: number,
): TaskExplanation['confidence'] {
  if (!uncertainty) return null;
  const pct = Math.round(uncertainty.onTimeProbability * 100);
  let label: string;
  let tone: 'good' | 'mid' | 'low';
  if (pct >= 85) {
    label = 'Very likely on time';
    tone = 'good';
  } else if (pct >= 65) {
    label = 'Likely on time';
    tone = 'good';
  } else if (pct >= 40) {
    label = 'Could go either way';
    tone = 'mid';
  } else if (pct >= 15) {
    label = 'Likely to be late';
    tone = 'low';
  } else {
    label = 'Very likely late';
    tone = 'low';
  }
  const runWord = samples === 1 ? 'what-if run' : 'what-if runs';
  let text: string;
  if (pct >= 100) {
    text = `It finished before its deadline in all ${samples} what-if tries${runWord} — weeks where work took longer and some study time disappeared.`;
  } else if (pct <= 0) {
    text = `It did not finish before its deadline in any of the ${samples} what-if tries${runWord} — weeks where work took longer and some study time disappeared.`;
  } else {
    text = `It finished before its deadline in ${pct}% of ${samples} what-if tries${runWord} — weeks where work took longer and some study time disappeared.`;
  }
  return { percent: pct, label, tone, text };
}

/** Four plain steps that explain how the whole plan was built. */
export function explainPlan(input: {
  workload: WorkloadSummary;
  bottlenecks: BottleneckWindow[];
  schedule: SchedulePlan;
  config: EngineConfig;
}): PlanOverview {
  const { workload, bottlenecks, schedule, config } = input;
  const windowHours = Math.max(1, Math.round(config.deadlineWindowHours));
  const totalSessions = schedule.sessions.length;
  const scheduledHours = round(
    schedule.sessions.reduce((sum, session) => sum + session.minutes, 0) / 60,
    1,
  );

  const steps: ExplanationStep[] = [];

  steps.push({
    icon: 'bi-list-task',
    title: "What's due",
    text:
      workload.activeTasks === 0
        ? 'No active tasks right now — nothing is waiting for a study slot.'
        : `${workload.activeTasks} active task${workload.activeTasks === 1 ? '' : 's'} need${workload.activeTasks === 1 ? 's' : ''} about ${formatHours(workload.totalRemainingHours)} of work${workload.overdueTasks > 0 ? `, and ${workload.overdueTasks} ${workload.overdueTasks === 1 ? 'is' : 'are'} already past the deadline` : ''}.`,
  });

  const nextDeadlineNote = workload.nextDeadline
    ? ` Before the next deadline (“${workload.nextDeadline.title}”) you have about ${formatHours(workload.availableHoursBeforeNextDeadline)} of free study time.`
    : '';
  steps.push({
    icon: 'bi-clock-history',
    title: 'Time you have',
    text: `Your weekly availability gives you about ${formatHours(workload.availableHours7d)} of free study time in the next 7 days and ${formatHours(workload.availableHours14d)} over 14 days.${nextDeadlineNote}`,
  });

  if (bottlenecks.length === 0) {
    steps.push({
      icon: 'bi-shield-check',
      title: 'Crowded stretches',
      text: 'None found: for every deadline, the work due by then fits inside the free study time before it.',
    });
  } else {
    const worst = [...bottlenecks].sort((a, b) => b.deficitHours - a.deficitHours)[0];
    const totalDeficit = round(bottlenecks.reduce((sum, item) => sum + item.deficitHours, 0), 1);
    steps.push({
      icon: 'bi-cone-striped',
      title: 'Crowded stretches',
      text: `${bottlenecks.length} crowded stretch${bottlenecks.length === 1 ? '' : 'es'} found: in total, work due is ${formatHours(totalDeficit)} more than the free study time before those deadlines. The biggest gap is before ${formatDateTime(worst.endAt)} (${formatHours(worst.deficitHours)} short).`,
    });
  }

  const outcome =
    schedule.feasibility === 'feasible'
      ? 'Everything fits.'
      : schedule.feasibility === 'tight'
        ? `It fits, but with ${schedule.conflicts.length} warning${schedule.conflicts.length === 1 ? '' : 's'} to check.`
        : 'Some work will not fit without a change.';
  steps.push({
    icon: 'bi-calendar-check',
    title: 'Order and study slots',
    text: `Work due sooner comes first. When two things are due around the same time, the one that needs attention more comes first. Work that must be finished before another task always comes before it. Then your study slots are filled in that order, in sessions of up to ${Math.max(1, Math.round(config.sessionMinutes / 60))}h so one big task cannot crowd out everything else - ${totalSessions} session${totalSessions === 1 ? '' : 's'}${totalSessions > 0 ? ` (${formatHours(scheduledHours)})` : ''} planned. ${outcome}`,
  });

  return { steps };
}
