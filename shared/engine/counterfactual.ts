import type {
  AvailabilitySlot,
  BottleneckWindow,
  Counterfactual,
  CounterfactualReport,
  EngineConfig,
  EngineTask,
  PriorityResult,
} from './types';
import type { DeadlineInfo } from './deadlines';
import { computeDeadlineInfo } from './deadlines';
import { bottleneckContribution } from './bottlenecks';
import { calculatePriority, rankTasks } from './priority';
import { HOUR_MS, hoursUntil, round } from './time';

/**
 * Counterfactual explanations.
 *
 * The factor bars say what contributed to a score. They do not answer the
 * question a student actually asks: "what would change this advice?". For the
 * top recommendation this module searches for the smallest change that would
 * flip the order:
 *
 *  - workload: how many hours less work the runner-up would need;
 *  - deadline: how much earlier the runner-up would need to be due;
 *  - dependency: what happens once the top task's prerequisite is done.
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
    return { topTaskId: -1, runnerUpTaskId: null, margin: 0, marginByFactor: [], flips: [] };
  }
  if (!runnerUp) {
    return { topTaskId: top.task.id, runnerUpTaskId: null, margin: round(top.priority.score, 2), marginByFactor: [], flips: [] };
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

  const baseOrder = rankOrder(input.tasks, input.deadlines);
  const topId = top.task.id;
  const secondId = runnerUp.task.id;
  const flips: Counterfactual[] = [];

  // ---- 1. Workload: how much less work would the runner-up need? ----------
  const secondRemaining = runnerUp.task.remainingHours;
  const workloadHi = Math.max(0.1, secondRemaining * maxWorkloadReduction);
  const workloadFlip = bisect(
    (reduction) => rankOrder(withTask(secondId, { remainingHours: Math.max(0.05, secondRemaining - reduction) }), input.deadlines)[0] !== topId,
    0,
    workloadHi,
    toleranceHours,
  );
  if (workloadFlip !== null) {
    flips.push({
      kind: 'workload',
      taskId: secondId,
      subjectTaskId: topId,
      deltaHours: round(workloadFlip, 1),
      statement: `If "${runnerUp.task.title}" had about ${round(workloadFlip, 1)}h less work left, it would be recommended before "${top.task.title}".`,
    });
  } else if ((top.priority.windowIndex ?? 0) !== (runnerUp.priority.windowIndex ?? 0)) {
    flips.push({
      kind: 'workload',
      taskId: secondId,
      subjectTaskId: topId,
      deltaHours: null,
      statement: `Even with ${Math.round(maxWorkloadReduction * 100)}% of its work removed, "${runnerUp.task.title}" would stay behind "${top.task.title}": "${top.task.title}" sits in an earlier deadline window, and that rule comes first.`,
    });
  }

  // ---- 2. Deadline: how much earlier would the runner-up need to be due? --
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
      flips.push({
        kind: 'deadline',
        taskId: secondId,
        subjectTaskId: topId,
        deltaHours: round(deadlineFlip, 1),
        statement: `If "${runnerUp.task.title}" were due about ${round(deadlineFlip, 1)}h earlier, it would be recommended first.`,
      });
    }
  }

  // ---- 3. Dependency: what if the top task's prerequisite were done? ------
  const blockedBy = top.task.dependencies.filter((dep) => !dep.completed);
  if (blockedBy.length > 0) {
    const depIds = new Set(blockedBy.map((dep) => dep.taskId));
    const tasks = input.tasks.map((task) => {
      if (depIds.has(task.id)) {
        return {
          ...task,
          status: 'completed' as const,
          remainingHours: 0,
          progress: 100,
          dependencies: task.dependencies.map((dep) => ({ ...dep, completed: true })),
        };
      }
      return task;
    });
    const deadlines = computeDeadlineInfo(tasks, input.now);
    const order = rankOrder(tasks, deadlines);
    const newTop = order[0];
    if (newTop !== topId) {
      const newTopTitle = input.tasks.find((task) => task.id === newTop)?.title ?? 'another task';
      flips.push({
        kind: 'dependency',
        taskId: newTop,
        subjectTaskId: topId,
        deltaHours: round(blockedBy.reduce((sum, dep) => sum + dep.remainingHours, 0), 1),
        statement: `"${top.task.title}" is first partly because it must finish before its dependants. Once "${blockedBy.map((dep) => dep.title).join('" and "')}" is done, "${newTopTitle}" becomes the recommendation.`,
      });
    }
  }

  // ---- Factor margin between #1 and #2 ------------------------------------
  const marginByFactor = top.priority.contributions.map((contribution) => {
    const other =
      runnerUp.priority.contributions.find((candidate) => candidate.key === contribution.key)?.points ?? 0;
    return {
      key: contribution.key,
      label: contribution.label,
      topPoints: contribution.points,
      runnerUpPoints: other,
      delta: round(contribution.points - other, 2),
    };
  });

  return {
    topTaskId: topId,
    runnerUpTaskId: secondId,
    margin: round(top.priority.score - runnerUp.priority.score, 2),
    marginByFactor,
    flips: flips.slice(0, maxFlips),
  };
}
