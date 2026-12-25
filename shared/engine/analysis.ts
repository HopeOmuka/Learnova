import { bottleneckContribution, detectBottlenecks } from './bottlenecks';
import { buildCounterfactuals } from './counterfactual';
import { computeDeadlineInfo } from './deadlines';
import { buildTaskExplanation, explainConfidence, explainPlan, rankReasonFor } from './explain';
import { assessRisk, calculatePriority, rankTasks } from './priority';
import { generateSchedule, type SchedulerOutput } from './scheduler';
import { samplePlan, type PlanOutcome } from './uncertainty';
import { buildWorkloadSummary, summarizeWorkload } from './workload';
import type {
  AnalysisResult,
  AvailabilitySlot,
  BottleneckWindow,
  DailyLoadPoint,
  EngineConfig,
  EngineTask,
  PlanChanges,
  TaskAnalysis,
} from './types';
import type { DeadlineInfo } from './deadlines';
import { clamp, dateKey, round } from './time';

export const DEFAULT_CONFIG: EngineConfig = {
  weights: {
    urgency: 0.35,
    workload: 0.3,
    dependency: 0.2,
    bottleneck: 0.15,
  },
  urgencyScaleHours: 24,
  deadlineWindowHours: 24,
  horizonDays: 14,
  sessionMinutes: 60,
  minSessionMinutes: 30,
  risk: {
    highBufferRatio: 0.1,
    mediumBufferRatio: 0.35,
  },
  uncertainty: {
    samples: 0,
    seed: 7,
    effortSigma: 0.35,
    dropoutProbability: 0.15,
  },
  counterfactuals: true,
};

export function normalizeConfig(input?: Partial<EngineConfig>): EngineConfig {
  const weights = {
    ...DEFAULT_CONFIG.weights,
    ...(input?.weights ?? {}),
  };
  const total = weights.urgency + weights.workload + weights.dependency + weights.bottleneck;
  const safeTotal = total > 0 ? total : 1;
  return {
    ...DEFAULT_CONFIG,
    ...input,
    strategy: input?.strategy ?? 'learnova',
    weights: {
      urgency: clamp(weights.urgency / safeTotal, 0, 1),
      workload: clamp(weights.workload / safeTotal, 0, 1),
      dependency: clamp(weights.dependency / safeTotal, 0, 1),
      bottleneck: clamp(weights.bottleneck / safeTotal, 0, 1),
    },
    risk: {
      ...DEFAULT_CONFIG.risk,
      ...(input?.risk ?? {}),
    },
    uncertainty: {
      ...DEFAULT_CONFIG.uncertainty!,
      ...(input?.uncertainty ?? {}),
    },
  };
}

function buildDailyScheduleLoad(
  baseDaily: DailyLoadPoint[],
  sessions: AnalysisResult['schedule']['sessions'],
): DailyLoadPoint[] {
  const byDate = new Map(baseDaily.map((day) => [day.date, { ...day }]));
  for (const session of sessions) {
    const key = dateKey(new Date(session.startAt));
    const existing = byDate.get(key);
    if (existing) {
      existing.scheduledHours = round(existing.scheduledHours + session.minutes / 60, 2);
    }
  }
  return baseDaily.map((day) => byDate.get(day.date) ?? day);
}

interface PlanCore {
  tasks: EngineTask[];
  bottlenecks: BottleneckWindow[];
  deadlines: Map<number, DeadlineInfo>;
  ranked: ReturnType<typeof rankTasks<{ task: EngineTask; priority: ReturnType<typeof calculatePriority> }>>;
  bottleneckById: Map<number, { contribution: number; window: BottleneckWindow | null }>;
  scheduleOutput: SchedulerOutput;
  maxRemainingHours: number;
  maxBlocks: number;
  maxCriticalPath: number;
}

/**
 * One full planning pass: bottlenecks, inherited deadlines, scores, ranking
 * and the schedule. Kept as a pure function so the uncertainty sampler can
 * replay exactly the same pipeline on perturbed inputs.
 */
function runPlan(
  tasks: EngineTask[],
  availability: AvailabilitySlot[],
  now: Date,
  config: EngineConfig,
): PlanCore {
  const active = tasks.filter((task) => task.status !== 'completed' && task.remainingHours > 0);
  const bottlenecks = detectBottlenecks(tasks, availability, now);
  const deadlines = computeDeadlineInfo(tasks, now);
  const maxRemainingHours = Math.max(1, ...active.map((task) => task.remainingHours));
  const maxBlocks = Math.max(1, ...active.map((task) => deadlines.get(task.id)?.downstreamCount ?? 0));
  const maxCriticalPath = Math.max(1, ...active.map((task) => deadlines.get(task.id)?.criticalPathHours ?? 0));
  const tasksById = new Map(tasks.map((task) => [task.id, task]));

  const provisional = active.map((task) => {
    const bottleneck = bottleneckContribution(task, bottlenecks);
    const priority = calculatePriority(task, {
      config,
      now,
      availability,
      maxRemainingHours,
      maxBlocks,
      maxCriticalPath,
      tasksById,
      deadlines,
      bottleneck,
    });
    return { task, priority, bottleneck };
  });

  const ranked = rankTasks(provisional, { dependencyAware: config.strategy !== 'edf' });
  // The scheduler follows the recommendation order (deadline window first,
  // then priority score), not the raw score in isolation.
  const priorityById = new Map(ranked.map((item) => [item.task.id, -item.priority.rank]));
  const scheduleOutput = generateSchedule(tasks, availability, priorityById, config, now, deadlines);
  const bottleneckById = new Map(provisional.map((item) => [item.task.id, item.bottleneck]));

  return { tasks, bottlenecks, deadlines, ranked, bottleneckById, scheduleOutput, maxRemainingHours, maxBlocks, maxCriticalPath };
}

function planOutcome(core: PlanCore): PlanOutcome {
  const completionMs = new Map<number, number | null>();
  for (const [taskId, info] of core.scheduleOutput.taskInfo.entries()) {
    completionMs.set(taskId, info.plannedCompletionAt ? new Date(info.plannedCompletionAt).getTime() : null);
  }
  return { completionMs };
}

export function analyzeWorkload(input: {
  tasks: EngineTask[];
  availability: AvailabilitySlot[];
  now?: Date;
  config?: Partial<EngineConfig>;
}): AnalysisResult {
  const now = input.now ?? new Date();
  const config = normalizeConfig(input.config);
  const tasks = input.tasks.map((task) => ({
    ...task,
    remainingHours: Math.max(0, task.remainingHours),
    progress: clamp(task.progress, 0, 100),
  }));

  const core = runPlan(tasks, input.availability, now, config);
  const { ranked, scheduleOutput, bottlenecks, deadlines } = core;

  const analyses: TaskAnalysis[] = ranked.map((item, index) => {
    const info = scheduleOutput.taskInfo.get(item.task.id);
    const bottleneck = core.bottleneckById.get(item.task.id);
    const risk = assessRisk(item.task, now, input.availability, config, bottleneck?.contribution ?? 0, deadlines.get(item.task.id));
    const effectiveDueAt = item.priority.effectiveDueAt ?? item.task.dueAt;
    const explanation = buildTaskExplanation({
      task: item.task,
      priority: item.priority,
      risk,
      now,
      effectiveDueAt,
    });
    explanation.rankReason = rankReasonFor(index, ranked);
    return {
      task: item.task,
      priority: item.priority,
      risk,
      scheduledMinutes: info?.scheduledMinutes ?? 0,
      plannedCompletionAt: info?.plannedCompletionAt ?? null,
      explanation,
    };
  });

  // include completed tasks at the end for completeness
  for (const task of tasks.filter((t) => t.status === 'completed' || t.remainingHours <= 0)) {
    analyses.push({
      task,
      priority: {
        score: 0,
        rank: analyses.length + 1,
        factors: { urgency: 0, workload: 0, dependency: 0, bottleneck: 0 },
        contributions: [],
        overdue: false,
        blocksCount: 0,
        summary: `${task.title}: completed.`,
      },
      risk: { level: 'safe', label: 'Completed', reasons: ['Task completed.'], slackHours: null },
      scheduledMinutes: 0,
      plannedCompletionAt: null,
    });
  }

  const workloadBase = buildWorkloadSummary(tasks, input.availability, now, config.horizonDays);
  const workload = {
    ...workloadBase,
    daily: buildDailyScheduleLoad(workloadBase.daily, scheduleOutput.plan.sessions),
  };

  const summaryParts = [summarizeWorkload(workload), scheduleOutput.plan.summary];
  if (bottlenecks.length > 0) {
    summaryParts.push(`${bottlenecks.length} crowded stretch${bottlenecks.length === 1 ? '' : 'es'} found where work due is more than your free study time.`);
  }

  const result: AnalysisResult = {
    generatedAt: now.toISOString(),
    tasks: analyses,
    bottlenecks,
    workload,
    schedule: scheduleOutput.plan,
    config,
    summary: summaryParts.join(' '),
    overview: explainPlan({ workload, bottlenecks, schedule: scheduleOutput.plan, config }),
  };

  const uncertaintyConfig = config.uncertainty;
  if (uncertaintyConfig && uncertaintyConfig.samples > 0) {
    const effectiveDueAt = new Map(
      Array.from(deadlines.entries()).map(([taskId, info]) => [taskId, info.effectiveDueAt]),
    );
    result.uncertainty = samplePlan({
      tasks,
      availability: input.availability,
      now,
      config: uncertaintyConfig,
      plan: (perturbedTasks, perturbedAvailability) =>
        planOutcome(runPlan(perturbedTasks, perturbedAvailability, now, config)),
      effectiveDueAt,
    });
    for (const item of analyses) {
      if (!item.explanation) continue;
      const taskUncertainty = result.uncertainty.tasks.find((entry) => entry.taskId === item.task.id);
      item.explanation.confidence = explainConfidence(taskUncertainty, result.uncertainty.samples);
    }
  }

  if (config.counterfactuals !== false && config.strategy !== 'edf' && ranked.length >= 2) {
    result.counterfactuals = buildCounterfactuals({
      tasks,
      availability: input.availability,
      now,
      config,
      ranked,
      bottlenecks,
      deadlines,
    });
  }

  return result;
}

export function diffPlans(previous: AnalysisResult | null, next: AnalysisResult, trigger: string): PlanChanges {
  const prevById = new Map(previous?.tasks.map((item) => [item.task.id, item]) ?? []);
  const nextById = new Map(next.tasks.map((item) => [item.task.id, item]));

  const priorityChanges: PlanChanges['priorityChanges'] = [];
  for (const item of next.tasks.filter((t) => t.task.status !== 'completed')) {
    const prev = prevById.get(item.task.id);
    const delta = prev ? round(item.priority.score - prev.priority.score, 2) : null;
    const rankDelta = prev ? prev.priority.rank - item.priority.rank : null;
    if (!prev || Math.abs(delta ?? 0) >= 0.5 || rankDelta !== 0) {
      priorityChanges.push({
        taskId: item.task.id,
        title: item.task.title,
        previousScore: prev?.priority.score ?? null,
        score: item.priority.score,
        previousRank: prev?.priority.rank ?? null,
        rank: item.priority.rank,
        delta,
      });
    }
  }

  const addedTasks = next.tasks
    .filter((item) => !prevById.has(item.task.id) && item.task.status !== 'completed')
    .map((item) => item.task.title);
  const removedTasks = (previous?.tasks ?? [])
    .filter((item) => !nextById.has(item.task.id) && item.task.status !== 'completed')
    .map((item) => item.task.title);

  const prevSessions = new Set((previous?.schedule.sessions ?? []).map((s) => `${s.taskId}|${s.startAt}|${s.endAt}`));
  const nextSessions = new Set(next.schedule.sessions.map((s) => `${s.taskId}|${s.startAt}|${s.endAt}`));
  let sessionsAdded = 0;
  let sessionsRemoved = 0;
  for (const s of nextSessions) if (!prevSessions.has(s)) sessionsAdded += 1;
  for (const s of prevSessions) if (!nextSessions.has(s)) sessionsRemoved += 1;
  const prevByTask = new Map<string, string>();
  for (const s of previous?.schedule.sessions ?? []) prevByTask.set(`${s.taskId}|${s.minutes}`, s.startAt);
  let sessionsMoved = 0;
  for (const s of next.schedule.sessions) {
    const prevStart = prevByTask.get(`${s.taskId}|${s.minutes}`);
    if (prevStart && prevStart !== s.startAt) sessionsMoved += 1;
  }

  const statusWord = (value: string | null | undefined): string =>
    value === 'feasible'
      ? 'everything fits'
      : value === 'tight'
        ? 'it fits, but barely'
        : value === 'infeasible'
          ? "some work doesn't fit yet"
          : 'no plan yet';

  const summary: string[] = [];
  if (addedTasks.length) summary.push(`New assignments: ${addedTasks.join(', ')}.`);
  if (removedTasks.length) summary.push(`Finished or removed: ${removedTasks.join(', ')}.`);
  if (priorityChanges.length) summary.push(`${priorityChanges.length} task${priorityChanges.length === 1 ? '' : 's'} changed place or score.`);
  if (sessionsAdded || sessionsRemoved || sessionsMoved) summary.push(`Study sessions updated: ${sessionsAdded} new, ${sessionsRemoved} removed, ${sessionsMoved} moved.`);
  if (previous?.schedule.feasibility !== next.schedule.feasibility) {
    summary.push(`Plan status changed from “${statusWord(previous?.schedule.feasibility)}” to “${statusWord(next.schedule.feasibility)}”.`);
  }
  const changed = summary.length > 0;
  if (!changed) summary.push('Nothing important changed in your plan.');

  return {
    trigger,
    summary,
    priorityChanges: priorityChanges.slice(0, 12),
    addedTasks,
    removedTasks,
    sessionsAdded,
    sessionsRemoved,
    sessionsMoved,
    previousFeasibility: previous?.schedule.feasibility ?? null,
    feasibility: next.schedule.feasibility,
    changed,
  };
}
