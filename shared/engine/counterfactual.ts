import type {
  AvailabilitySlot,
  BottleneckWindow,
  Counterfactual,
  CounterfactualMarginFactor,
  CounterfactualReport,
  EngineConfig,
  EngineTask,
  PriorityResult,
} from './types';
import type { DeadlineInfo } from './deadlines';
import { computeDeadlineInfo } from './deadlines';
import { bottleneckContribution } from './bottlenecks';
import { calculatePriority, rankTasks } from './priority';
import { HOUR_MS, formatDateTime, hoursUntil, round } from './time';

/**
 * Counterfactual explanations.
 *
 * The factor bars say what contributed to a score. They do not answer the
 * question a student actually asks: "what would change this advice?". For the
 * top recommendation this module searches for the smallest change that would
 * flip the order:
 *
 *  - progress: how much work on the top task until the runner-up leads;
 *  - deadline: how much earlier the runner-up (or later the top) would flip it;
 *  - dependency: what happens if nothing waited on the top task.
 *
 * Each search re-ranks the full task list, so the answer respects the same
 * deadline-window and dependency rules as the real recommendation. Changes are
 * applied one at a time (local sensitivity), holding the availability pattern
 * and other tasks fixed; the report says so.
 */

export interface CounterfactualInput {
  tasks: EngineTask[];
  availability: AvailabilitySlot[];
  now: Date;
  config: EngineConfig;
  ranked: Array<{ task: EngineTask; priority: PriorityResult }>;
  bottlenecks: BottleneckWindow[];
  deadlines: Map<number, DeadlineInfo>;
}

export interface CounterfactualOptions {
  /** Maximum hours reduction searched on the runner-up, as a share of its work. */
  maxWorkloadReduction?: number;
  /** Search tolerance in hours. */
  toleranceHours?: number;
  maxFlips?: number;
}

function bisect(predicate: (x: number) => boolean, lo: number, hi: number, tolerance: number): number | null {
  if (hi <= lo || !predicate(hi)) return null;
  let a = lo;
  let b = hi;
  while (b - a > tolerance) {
    const mid = (a + b) / 2;
    if (predicate(mid)) b = mid;
    else a = mid;
  }
  return b;
}

function joinLabels(labels: string[]): string {
  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

export function buildCounterfactuals(
  input: CounterfactualInput,
  options: CounterfactualOptions = {},
): CounterfactualReport {
  const maxWorkloadReduction = options.maxWorkloadReduction ?? 0.95;
  const toleranceHours = options.toleranceHours ?? 0.25;
  const maxFlips = options.maxFlips ?? 3;

  const active = input.ranked.filter((item) => item.task.status !== 'completed' && item.task.remainingHours > 0);
  const top = active[0];
  const runnerUp = active[1] ?? null;

  if (!top) {
    return { topTaskId: -1, runnerUpTaskId: null, margin: 0, marginLabel: 'no active tasks', marginSummary: '', marginByFactor: [], flips: [] };
  }
  if (!runnerUp) {
    return {
      topTaskId: top.task.id,
      runnerUpTaskId: null,
      margin: round(top.priority.score, 2),
      marginLabel: 'the only active task',
      marginSummary: 'There is no runner-up to compare it with.',
      marginByFactor: [],
      flips: [],
    };
  }

  // Each bisection step changes exactly one task, so cache scores by their
  // full input signature: a pass costs one priority computation plus a sort.
  const scoreCache = new Map<string, Omit<PriorityResult, 'rank'>>();
  const cacheKey = (task: EngineTask, deadline: DeadlineInfo | undefined, maxBlocks: number, maxCriticalPath: number, bottleneck: number): string =>
    [
      task.id, task.remainingHours, task.dueAt, task.progress, task.status,
      task.dependencies.map((dep) => `${dep.taskId}:${dep.completed ? 1 : 0}:${dep.remainingHours}`).join('+'),
      deadline?.effectiveDueAt ?? '', deadline?.downstreamCount ?? 0, deadline?.criticalPathHours ?? 0,
      maxBlocks, maxCriticalPath, bottleneck,
    ].join('|');

  /** Re-ranks a (possibly modified) task list with the project's real ranking rules. */
  const rankOrder = (tasks: EngineTask[], deadlines: Map<number, DeadlineInfo>): number[] => {
    const tasksById = new Map(tasks.map((task) => [task.id, task]));
    const planActive = tasks.filter((task) => task.status !== 'completed' && task.remainingHours > 0);
    const maxRemainingHours = Math.max(1, ...planActive.map((task) => task.remainingHours));
    const maxBlocks = Math.max(1, ...planActive.map((task) => deadlines.get(task.id)?.downstreamCount ?? 0));
    const maxCriticalPath = Math.max(1, ...planActive.map((task) => deadlines.get(task.id)?.criticalPathHours ?? 0));
    const items = planActive.map((task) => {
      const deadline = deadlines.get(task.id);
      const bottleneck = bottleneckContribution(task, input.bottlenecks);
      const key = cacheKey(task, deadline, maxBlocks, maxCriticalPath, bottleneck.contribution);
      let priority = scoreCache.get(key);
      if (!priority) {
        priority = calculatePriority(task, {
          config: input.config,
          now: input.now,
          availability: input.availability,
          maxRemainingHours,
          maxBlocks,
          maxCriticalPath,
          bottleneck,
          tasksById,
          deadlines,
        });
        scoreCache.set(key, priority);
      }
      return { task, priority };
    });
    return rankTasks(items, { dependencyAware: input.config.strategy !== 'edf' }).map((item) => item.task.id);
  };

  const withTask = (taskId: number, patch: Partial<EngineTask>): EngineTask[] =>
    input.tasks.map((task) => (task.id === taskId ? { ...task, ...patch } : task));

  const topId = top.task.id;
  const secondId = runnerUp.task.id;
  const flips: Counterfactual[] = [];

  // ---- 3 (first because it is the most surprising). Dependency: what if
  // nothing depended on the top task? --------------------------------------
  const downstreamIds = new Set<number>();
  {
    let changed = true;
    while (changed) {
      changed = false;
      for (const task of input.tasks) {
        if (task.id === topId || downstreamIds.has(task.id)) continue;
        if (task.dependencies.some((dep) => dep.taskId === topId || downstreamIds.has(dep.taskId))) {
          downstreamIds.add(task.id);
          changed = true;
        }
      }
    }
  }
  if (downstreamIds.size > 0) {
    const tasks = input.tasks.filter((task) => !downstreamIds.has(task.id));
    const deadlines = computeDeadlineInfo(tasks, input.now);
    const order = rankOrder(tasks, deadlines);
    const newTop = order[0];
    if (newTop !== undefined && newTop !== topId) {
      const newTopTitle = input.tasks.find((task) => task.id === newTop)?.title ?? 'another task';
      flips.push({
        kind: 'dependency',
        kindLabel: 'If nothing depended on it',
        taskId: newTop,
        subjectTaskId: topId,
        deltaHours: null,
        statement: `If the ${downstreamIds.size} later task${downstreamIds.size === 1 ? '' : 's'} that wait on "${top.task.title}" were already done, "${newTopTitle}" would rank first instead.`,
      });
    }
  }

  // ---- 2a. Deadline: how much earlier would the runner-up need to be due? --
  const hoursToSecondDue = hoursUntil(runnerUp.task.dueAt, input.now);
  if (hoursToSecondDue > 1) {
    const deadlineFlip = bisect(
      (shift) => {
        const earlier = new Date(new Date(runnerUp.task.dueAt).getTime() - shift * HOUR_MS).toISOString();
        const tasks = withTask(secondId, { dueAt: earlier });
        return rankOrder(tasks, computeDeadlineInfo(tasks, input.now))[0] !== topId;
      },
      0,
      hoursToSecondDue - 0.5,
      0.25,
    );
    if (deadlineFlip !== null) {
      const newDue = new Date(new Date(runnerUp.task.dueAt).getTime() - deadlineFlip * HOUR_MS).toISOString();
      flips.push({
        kind: 'deadline',
        kindLabel: 'If a deadline moved',
        taskId: secondId,
        subjectTaskId: topId,
        deltaHours: round(deadlineFlip, 1),
        statement: `If "${runnerUp.task.title}" were due by ${formatDateTime(newDue)} instead of ${formatDateTime(runnerUp.task.dueAt)} (about ${round(deadlineFlip, 1)}h earlier), it would rank first.`,
      });
    }
  }

  // ---- 2b. The other direction: how much later could the top task be due? --
  const hoursToTopDue = hoursUntil(top.task.dueAt, input.now);
  if (hoursToTopDue > 1) {
    const laterFlip = bisect(
      (shift) => {
        const later = new Date(new Date(top.task.dueAt).getTime() + shift * HOUR_MS).toISOString();
        const tasks = withTask(topId, { dueAt: later });
        return rankOrder(tasks, computeDeadlineInfo(tasks, input.now))[0] !== topId;
      },
      0,
      Math.min(72, hoursToTopDue + 48),
      0.25,
    );
    if (laterFlip !== null) {
      const newDue = new Date(new Date(top.task.dueAt).getTime() + laterFlip * HOUR_MS).toISOString();
      flips.push({
        kind: 'deadline',
        kindLabel: 'If a deadline moved',
        taskId: topId,
        subjectTaskId: topId,
        deltaHours: round(laterFlip, 1),
        statement: `If "${top.task.title}" were due by ${formatDateTime(newDue)} instead of ${formatDateTime(top.task.dueAt)} (about ${round(laterFlip, 1)}h later), "${runnerUp.task.title}" would rank first.`,
      });
    }
  }

  // ---- 1. Progress: how much more of the top task until the runner-up leads?
  // Doing work lowers the top task's urgency and workload, so this is the
  // amount of progress after which the plan would change its mind.
  const topRemaining = top.task.remainingHours;
  const workloadHi = Math.max(0.1, topRemaining * maxWorkloadReduction);
  const workloadFlip = bisect(
    (reduction) => rankOrder(withTask(topId, { remainingHours: Math.max(0.05, topRemaining - reduction) }), input.deadlines)[0] !== topId,
    0,
    workloadHi,
    toleranceHours,
  );
  if (workloadFlip !== null) {
    const left = Math.max(0, topRemaining - workloadFlip);
    flips.push({
      kind: 'workload',
      kindLabel: 'If you make progress',
      taskId: topId,
      subjectTaskId: secondId,
      deltaHours: round(workloadFlip, 1),
      statement: `If about ${round(workloadFlip, 1)}h of the work on "${top.task.title}" were already done (leaving about ${round(left, 1)}h), "${runnerUp.task.title}" would rank first instead.`,
    });
  }

  // ---- 4. What comes next once the top task is finished? -----------------
  const orderWithoutTop = rankOrder(input.tasks.filter((task) => task.id !== topId), input.deadlines);
  const nextId = orderWithoutTop[0];
  if (nextId !== undefined) {
    const nextTitle = input.tasks.find((task) => task.id === nextId)?.title ?? 'another task';
    flips.push({
      kind: 'sequence',
      kindLabel: 'After this task',
      taskId: nextId,
      subjectTaskId: topId,
      deltaHours: null,
      statement: `After you finish "${top.task.title}", "${nextTitle}" is next in line.`,
    });
  }

  // ---- Factor margin between #1 and #2 ------------------------------------
  const marginByFactor: CounterfactualMarginFactor[] = top.priority.contributions.map((contribution) => {
    const other =
      runnerUp.priority.contributions.find((candidate) => candidate.key === contribution.key)?.points ?? 0;
    const delta = round(contribution.points - other, 2);
    const advantage: CounterfactualMarginFactor['advantage'] = delta > 0.25 ? 'top' : delta < -0.25 ? 'runner-up' : 'level';
    const label = contribution.label;
    const text =
      advantage === 'top'
        ? `${label} pushes the top task ahead.`
        : advantage === 'runner-up'
          ? `${label} pushes the runner-up ahead.`
          : `${label} is level between them.`;
    return {
      key: contribution.key,
      label,
      topPoints: contribution.points,
      runnerUpPoints: other,
      delta,
      advantage,
      text,
    };
  });

  const margin = round(top.priority.score - runnerUp.priority.score, 2);
  const marginLabel =
    margin < 0.05
      ? 'practically tied'
      : margin < 2
        ? 'a very narrow lead'
        : margin < 5
          ? 'a narrow lead'
          : margin < 12
            ? 'a clear lead'
            : 'a strong lead';

  const ahead = marginByFactor.filter((factor) => factor.advantage === 'top').sort((a, b) => b.delta - a.delta);
  const behind = marginByFactor.filter((factor) => factor.advantage === 'runner-up').sort((a, b) => a.delta - b.delta);
  const marginParts: string[] = [];
  if (ahead.length > 0) marginParts.push(`the top task leads on ${joinLabels(ahead.map((factor) => factor.label))}`);
  if (behind.length > 0) marginParts.push(`the runner-up leads on ${joinLabels(behind.map((factor) => factor.label))}`);
  const joined = marginParts.join(', while ');
  const marginSummary =
    marginParts.length > 0
      ? `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`
      : 'The two tasks are level on all four checks, so the deadline rules decide the order.';

  const kindOrder: Record<Counterfactual['kind'], number> = {
    dependency: 0,
    workload: 1,
    deadline: 2,
    sequence: 3,
  };
  const orderedFlips = flips
    .map((flip, index) => ({ flip, index }))
    .sort((a, b) => kindOrder[a.flip.kind] - kindOrder[b.flip.kind] || a.index - b.index)
    .map((entry) => entry.flip);

  return {
    topTaskId: topId,
    runnerUpTaskId: secondId,
    margin,
    marginLabel,
    marginSummary,
    marginByFactor,
    flips: orderedFlips.slice(0, maxFlips),
  };
}
