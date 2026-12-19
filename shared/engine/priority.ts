import type {
  BottleneckWindow,
  EngineConfig,
  EngineTask,
  PriorityContribution,
  PriorityResult,
  RiskLevel,
  RiskResult,
} from './types';
import type { DeadlineInfo } from './deadlines';
import { availableMinutes, clamp, expandAvailability, hoursUntil, round } from './time';
import type { AvailabilitySlot } from './types';

export interface PriorityContext {
  config: EngineConfig;
  now: Date;
  availability: AvailabilitySlot[];
  maxRemainingHours: number;
  maxBlocks: number;
  maxCriticalPath: number;
  bottleneck: { contribution: number; window: BottleneckWindow | null };
  tasksById: Map<number, EngineTask>;
  deadlines: Map<number, DeadlineInfo>;
}

function normalizeWeights(weights: EngineConfig['weights']) {
  const total = weights.urgency + weights.workload + weights.dependency + weights.bottleneck;
  if (total <= 0) {
    return { urgency: 0.35, workload: 0.3, dependency: 0.2, bottleneck: 0.15 };
  }
  return {
    urgency: weights.urgency / total,
    workload: weights.workload / total,
    dependency: weights.dependency / total,
    bottleneck: weights.bottleneck / total,
  };
}

function urgencyFactor(dueAt: string, now: Date, scaleHours: number): number {
  const hours = hoursUntil(dueAt, now);
  if (hours <= 0) return 1;
  return clamp(1 / (1 + hours / Math.max(1, scaleHours)), 0, 1);
}

/**
 * Slack-aware urgency and workload pressure.
 *
 * A task with 20 hours of capacity but 18 hours of work is urgent even if the
 * deadline is a week away. The workload factor measures how much of the time
 * available before the deadline the task would consume, not how large the task
 * is compared with other tasks. The EDF baseline deliberately keeps the
 * simpler time-to-deadline rule.
 */
function pressureInputs(
  task: EngineTask,
  dueAt: string,
  context: Pick<PriorityContext, 'now' | 'availability' | 'config'>,
): { urgency: number; workload: number } {
  const dueMs = new Date(dueAt).getTime();
  if (dueMs <= context.now.getTime()) return { urgency: 1, workload: 1 };
  const intervals = expandAvailability(context.availability, context.now, new Date(dueAt));
  const availableHours = availableMinutes(intervals, context.now, new Date(dueAt)) / 60;
  const slack = availableHours - task.remainingHours;
  const urgency = clamp(
    1 / (1 + Math.max(0, slack) / Math.max(1, context.config.urgencyScaleHours)),
    0,
    1,
  );
  const workload = clamp(task.remainingHours / Math.max(0.25, availableHours), 0, 1);
  return { urgency, workload };
}

/**
 * Dependency importance combines breadth (how many tasks wait on this one,
 * directly or transitively) with depth (how much downstream work sits on the
 * longest chain). A leaf task has no dependency importance, even if it is
 * large: size is already captured by workload pressure.
 */
function dependencyFactor(
  info: DeadlineInfo | undefined,
  ownRemainingHours: number,
  maxBlocks: number,
  maxCriticalPath: number,
): number {
  if (!info || info.downstreamCount === 0) return 0;
  const breadth = maxBlocks > 0 ? clamp(info.downstreamCount / maxBlocks, 0, 1) : 0;
  const downstreamWork = Math.max(0, info.criticalPathHours - ownRemainingHours);
  const depth = maxCriticalPath > 0 ? clamp(downstreamWork / maxCriticalPath, 0, 1) : 0;
  return clamp(0.55 * breadth + 0.45 * depth, 0, 1);
}

export function buildPriorityContext(
  tasks: EngineTask[],
  availability: AvailabilitySlot[],
  bottlenecks: BottleneckWindow[],
  config: EngineConfig,
  now: Date,
  deadlines: Map<number, DeadlineInfo> = new Map(),
): PriorityContext {
  const active = tasks.filter((task) => task.status !== 'completed' && task.remainingHours > 0);
  const maxRemainingHours = Math.max(1, ...active.map((task) => task.remainingHours));
  const maxBlocks = Math.max(1, ...active.map((task) => deadlines.get(task.id)?.downstreamCount ?? 0));
  const maxCriticalPath = Math.max(1, ...active.map((task) => deadlines.get(task.id)?.criticalPathHours ?? 0));
  return {
    config,
    now,
    availability,
    maxRemainingHours,
    maxBlocks,
    maxCriticalPath,
    bottleneck: { contribution: 0, window: null },
    tasksById: new Map(tasks.map((task) => [task.id, task])),
    deadlines,
  };
}

export function calculatePriority(
  task: EngineTask,
  context: Omit<PriorityContext, 'bottleneck'> & { bottleneck: { contribution: number; window: BottleneckWindow | null } },
): Omit<PriorityResult, 'rank'> {
  const weights = normalizeWeights(context.config.weights);
  const deadline = context.deadlines.get(task.id);
  const blocks = Array.from(context.tasksById.values()).filter((candidate) =>
    candidate.dependencies.some((dep) => dep.taskId === task.id && !dep.completed && candidate.status !== 'completed'),
  ).length;

  const effectiveDueAt = deadline?.effectiveDueAt ?? task.dueAt;
  const pressure = pressureInputs(task, context.config.strategy === 'edf' ? task.dueAt : effectiveDueAt, context);
  const urgency =
    context.config.strategy === 'edf'
      ? urgencyFactor(task.dueAt, context.now, context.config.urgencyScaleHours)
      : pressure.urgency;

  const factors = {
    urgency: round(urgency, 4),
    workload: round(context.config.strategy === 'edf' ? 0 : pressure.workload, 4),
    dependency: round(
      context.config.strategy === 'edf'
        ? 0
        : dependencyFactor(deadline, task.remainingHours, context.maxBlocks, context.maxCriticalPath),
      4,
    ),
    bottleneck: round(context.config.strategy === 'edf' ? 0 : context.bottleneck.contribution, 4),
  };

  const contributions: PriorityContribution[] = [
    { key: 'urgency', label: 'Deadline urgency', weight: weights.urgency, factor: factors.urgency, points: round(100 * weights.urgency * factors.urgency, 2) },
    { key: 'workload', label: 'Remaining workload', weight: weights.workload, factor: factors.workload, points: round(100 * weights.workload * factors.workload, 2) },
    { key: 'dependency', label: 'Dependency impact', weight: weights.dependency, factor: factors.dependency, points: round(100 * weights.dependency * factors.dependency, 2) },
    { key: 'bottleneck', label: 'Bottleneck pressure', weight: weights.bottleneck, factor: factors.bottleneck, points: round(100 * weights.bottleneck * factors.bottleneck, 2) },
  ];

  const score = round(contributions.reduce((sum, contribution) => sum + contribution.points, 0), 2);
  const overdue = hoursUntil(task.dueAt, context.now) < 0;
  const hoursToDeadline = hoursUntil(effectiveDueAt, context.now);
  const windowIndex =
    context.config.strategy === 'edf'
      ? 0
      : Math.floor(Math.max(0, hoursToDeadline) / Math.max(1, context.config.deadlineWindowHours));
  const top = [...contributions].sort((a, b) => b.points - a.points)[0];
  const summaryParts = [
    overdue ? 'overdue' : `due in ${Math.max(0, Math.round(hoursUntil(task.dueAt, context.now)))}h`,
    `${round(task.remainingHours, 1)}h remaining`,
  ];
  if (blocks > 0) summaryParts.push(`blocks ${blocks} task${blocks === 1 ? '' : 's'}`);
  if (deadline?.inherited) summaryParts.push(`needed ${round(deadline.pulledForwardHours, 1)}h earlier to unblock dependants`);
  if (context.bottleneck.window) summaryParts.push('in a bottleneck window');

  return {
    score,
    factors,
    contributions,
    overdue,
    blocksCount: blocks,
    summary: `${task.title}: ${summaryParts.join(', ')}. Main driver: ${top.label.toLowerCase()}.`,
    effectiveDueAt,
    deadlineInherited: deadline?.inherited ?? false,
    downstreamCount: deadline?.downstreamCount ?? 0,
    criticalPathHours: deadline?.criticalPathHours ?? task.remainingHours,
    windowIndex,
  };
}

export function rankTasks<T extends { priority: Omit<PriorityResult, 'rank'>; task: EngineTask }>(
  items: T[],
  options: { dependencyAware?: boolean } = {},
): Array<T & { priority: PriorityResult }> {
  const sorted = [...items].sort((a, b) => {
    const windowDiff = (a.priority.windowIndex ?? 0) - (b.priority.windowIndex ?? 0);
    if (windowDiff !== 0) return windowDiff;
    if (b.priority.score !== a.priority.score) return b.priority.score - a.priority.score;
    const dueDiff = new Date(a.task.dueAt).getTime() - new Date(b.task.dueAt).getTime();
    if (dueDiff !== 0) return dueDiff;
    return a.task.title.localeCompare(b.task.title);
  });

  let ordered = sorted;
  if (options.dependencyAware) {
    // Emit prerequisites before the tasks they block, preserving the priority
    // order wherever the dependency graph allows it.
    const byId = new Map(sorted.map((item) => [item.task.id, item]));
    const visited = new Set<number>();
    const out: T[] = [];
    const visit = (item: T) => {
      if (visited.has(item.task.id)) return;
      visited.add(item.task.id);
      for (const dep of item.task.dependencies) {
        if (dep.completed) continue;
        const depItem = byId.get(dep.taskId);
        if (depItem) visit(depItem);
      }
      out.push(item);
    };
    for (const item of sorted) visit(item);
    ordered = out;
  }

  return ordered.map((item, index) => ({
    ...item,
    priority: { ...item.priority, rank: index + 1 },
  }));
}

export function assessRisk(
  task: EngineTask,
  now: Date,
  availability: AvailabilitySlot[],
  config: EngineConfig,
  bottleneckContribution: number,
  deadline?: DeadlineInfo,
): RiskResult {
  const ownHoursLeft = hoursUntil(task.dueAt, now);
  const overdue = ownHoursLeft < 0;
  const neededBy = deadline?.effectiveDueAt ?? task.dueAt;
  const neededHoursLeft = hoursUntil(neededBy, now);
  const constraint = neededHoursLeft < ownHoursLeft ? neededBy : task.dueAt;
  const constraintHours = Math.min(ownHoursLeft, neededHoursLeft);
  const intervals = expandAvailability(availability, now, new Date(constraint));
  const availableHours = overdue ? 0 : round(availableMinutes(intervals, now, new Date(constraint)) / 60, 2);
  const slackHours = round(availableHours - task.remainingHours, 2);
  const reasons: string[] = [];

  if (overdue) reasons.push('Deadline has passed.');
  if (deadline?.inherited) {
    reasons.push(
      `Needs to finish ${round(deadline.pulledForwardHours, 1)}h earlier than its own deadline to keep dependent work on time.`,
    );
  }
  if (slackHours < 0) reasons.push(`Only ${availableHours}h available before the required finish time but ${round(task.remainingHours, 1)}h remain.`);
  if (task.dependencies.some((dep) => !dep.completed)) reasons.push('Waiting on unfinished prerequisite work.');
  if (bottleneckContribution >= 0.5) reasons.push('Falls inside a detected workload bottleneck.');
  if (constraintHours >= 0 && constraintHours <= config.urgencyScaleHours) reasons.push(`Needed within ${Math.ceil(constraintHours)}h.`);

  let level: RiskLevel = 'safe';
  let label = 'Safe';
  const bufferRatio = task.remainingHours > 0 ? slackHours / task.remainingHours : 1;

  if (overdue || slackHours < 0) {
    level = 'overdue';
    label = overdue ? 'Overdue' : 'Infeasible';
  } else if (bufferRatio < config.risk.highBufferRatio || bottleneckContribution >= 0.75) {
    level = 'critical';
    label = 'Critical';
  } else if (bufferRatio < config.risk.mediumBufferRatio || bottleneckContribution >= 0.4) {
    level = 'high';
    label = 'High risk';
  } else if (constraintHours <= config.urgencyScaleHours * 2 || bottleneckContribution > 0) {
    level = 'medium';
    label = 'Medium risk';
  } else {
    level = 'low';
    label = 'Low risk';
  }

  if (reasons.length === 0) {
    reasons.push('Enough available time remains under current assumptions.');
  }

  return { level, label, reasons, slackHours: overdue ? round(ownHoursLeft, 2) : slackHours };
}

export function riskColor(level: RiskLevel): string {
  switch (level) {
    case 'overdue':
      return '#b42318';
    case 'critical':
      return '#d92d20';
    case 'high':
      return '#f04438';
    case 'medium':
      return '#f79009';
    case 'low':
      return '#12b76a';
    case 'safe':
      return '#027a48';
  }
}
