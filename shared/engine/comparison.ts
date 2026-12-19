import { analyzeWorkload, DEFAULT_CONFIG } from './index';
import type {
  AvailabilitySlot,
  CalibrationSummary,
  ClosedLoopRun,
  ComparisonStat,
  DeepEvaluation,
  EngineConfig,
  EngineTask,
  EvaluationMetrics,
  EvaluationSuite,
  PriorityStrategy,
  ReplicationResult,
  ScenarioDefinition,
  ScenarioResult,
} from './types';
import { runTermSimulation } from './term_simulation';
import { calibrationReport, samplePlan } from './uncertainty';
import { addLocalDays, availableMinutes, expandAvailability, hoursUntil, round, startOfLocalDay } from './time';
import { lognormal, mulberry32 } from './random';
import { compare } from './stats';

function pick<T>(rng: () => number, items: T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

/* -------------------------------------------------------------------------- */
/* Availability templates                                                      */
/* -------------------------------------------------------------------------- */

function defaultAvailability(): AvailabilitySlot[] {
  const slots: AvailabilitySlot[] = [];
  for (const weekday of [1, 2, 3, 4, 5]) {
    slots.push({ weekday, startMinute: 18 * 60, endMinute: 21 * 60 });
  }
  slots.push({ weekday: 6, startMinute: 10 * 60, endMinute: 13 * 60 });
  slots.push({ weekday: 0, startMinute: 15 * 60, endMinute: 18 * 60 });
  return slots;
}

function limitedAvailability(): AvailabilitySlot[] {
  return [
    { weekday: 1, startMinute: 19 * 60, endMinute: 20 * 60 },
    { weekday: 3, startMinute: 19 * 60, endMinute: 20 * 60 },
    { weekday: 6, startMinute: 11 * 60, endMinute: 12 * 60 },
  ];
}

function randomAvailability(rng: () => number): AvailabilitySlot[] {
  const slots: AvailabilitySlot[] = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    if (rng() < 0.1) continue; // some days are unavailable
    const start = 15 * 60 + Math.floor(rng() * 4) * 60; // 15:00 - 18:00
    const length = 120 + Math.floor(rng() * 4) * 30; // 2h - 3.5h
    slots.push({ weekday, startMinute: start, endMinute: Math.min(start + length, 22 * 60) });
  }
  return slots;
}

/* -------------------------------------------------------------------------- */
/* Task construction                                                           */
/* -------------------------------------------------------------------------- */

function mkTask(
  id: number,
  title: string,
  dueHours: number,
  remainingHours: number,
  progress: number,
  deps: number[],
  now: Date,
  courseName = 'Scenario',
): EngineTask {
  const dueAt = new Date(now.getTime() + dueHours * 3_600_000).toISOString();
  return {
    id,
    assignmentId: id,
    classId: 1,
    title,
    description: '',
    courseName,
    dueAt,
    estimatedHours: round(remainingHours / Math.max(0.05, 1 - progress / 100), 2),
    remainingHours,
    progress,
    status: progress >= 100 ? 'completed' : progress > 0 ? 'in_progress' : 'not_started',
    dependencies: deps.map((depId) => ({
      taskId: depId,
      title: `Task ${depId}`,
      courseName,
      completed: false,
      progress: 0,
      remainingHours: 1,
      dueAt: new Date(now.getTime() + 24 * 3_600_000).toISOString(),
    })),
  };
}

/* -------------------------------------------------------------------------- */
/* Metrics                                                                     */
/* -------------------------------------------------------------------------- */

function evaluate(
  tasks: EngineTask[],
  availability: AvailabilitySlot[],
  now: Date,
  strategy: PriorityStrategy,
  config: Partial<EngineConfig> = {},
): EvaluationMetrics {
  const analysisConfig: Partial<EngineConfig> = {
    ...config,
    counterfactuals: false,
    strategy,
    ...(strategy === 'edf'
      ? { weights: { urgency: 1, workload: 0, dependency: 0, bottleneck: 0 } }
      : {}),
  };

  const started = performance.now();
  const result = analyzeWorkload({ tasks, availability, now, config: analysisConfig });
  const latencyMs = round(performance.now() - started, 2);

  const active = result.tasks.filter((t) => t.task.status !== 'completed');
  let onTime = 0;
  let missed = 0;
  let completed = 0;
  let dependencyViolations = 0;
  let tardiness = 0;
  let prerequisiteTasks = 0;
  let prerequisiteOnTime = 0;

  for (const item of active) {
    const due = new Date(item.task.dueAt).getTime();
    const isPrerequisite = (item.priority.downstreamCount ?? 0) > 0;
    if (isPrerequisite) prerequisiteTasks += 1;
    const completion = item.plannedCompletionAt ? new Date(item.plannedCompletionAt).getTime() : null;
    const unscheduled = result.schedule.unscheduled.find((u) => u.taskId === item.task.id);

    if (completion !== null && !unscheduled) {
      completed += 1;
      if (completion <= due) {
        onTime += 1;
        if (isPrerequisite) prerequisiteOnTime += 1;
      } else {
        missed += 1;
        tardiness += (completion - due) / 3_600_000;
      }
    } else {
      missed += 1;
      // Proxy for unscheduled work: the work itself is still outstanding.
      tardiness += Math.max(0, item.task.remainingHours);
    }

    for (const dep of item.task.dependencies) {
      const depCompletion = result.schedule.plannedCompletion[dep.taskId];
      const depDoneAt = dep.completed
        ? Number.NEGATIVE_INFINITY
        : depCompletion
          ? new Date(depCompletion).getTime()
          : Number.POSITIVE_INFINITY;
      const taskStart = result.schedule.sessions
        .filter((s) => s.taskId === item.task.id)
        .sort((a, b) => a.startAt.localeCompare(b.startAt))[0]?.startAt;
      if (taskStart && depDoneAt > new Date(taskStart).getTime()) dependencyViolations += 1;
    }
  }

  // Decision-support quality: can the student start the first recommendation?
  const blockedFirst = active[0]?.task.dependencies.some((dep) => !dep.completed) ? 1 : 0;

  const dailyLoads = result.workload.daily.map((d) => d.scheduledHours);
  const mean = dailyLoads.reduce((s, v) => s + v, 0) / Math.max(1, dailyLoads.length);
  const variance = dailyLoads.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, dailyLoads.length);
  const workloadBalance = round(Math.sqrt(variance), 3);

  const horizonEnd = addLocalDays(startOfLocalDay(now), result.config.horizonDays);
  const capacityMinutes = availableMinutes(expandAvailability(availability, now, horizonEnd), now, horizonEnd);
  const utilization = capacityMinutes > 0 ? round(result.schedule.totalScheduledMinutes / capacityMinutes, 4) : 0;
  const unscheduledHours = round(result.schedule.unscheduled.reduce((s, u) => s + u.minutes, 0) / 60, 2);

  return {
    tasks: active.length,
    onTime,
    onTimeRate: active.length ? round(onTime / active.length, 4) : 1,
    missed,
    missedRate: active.length ? round(missed / active.length, 4) : 0,
    completedTasks: completed,
    scheduledMinutes: result.schedule.totalScheduledMinutes,
    unscheduledHours,
    dependencyViolations,
    blockedFirstRecommendation: blockedFirst,
    prerequisiteTasks,
    prerequisiteOnTime,
    prerequisiteOnTimeRate: prerequisiteTasks ? round(prerequisiteOnTime / prerequisiteTasks, 4) : 1,
    workloadBalance,
    utilization,
    latencyMs,
    weightedTardinessHours: round(tardiness, 2),
    meanLatenessHours: active.length ? round(tardiness / active.length, 2) : 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Fixed scenarios                                                             */
/* -------------------------------------------------------------------------- */

interface ScenarioBundle {
  scenario: ScenarioDefinition;
  tasks: EngineTask[];
  availability: AvailabilitySlot[];
  config?: Partial<EngineConfig>;
}

function fixedScenarios(now: Date): ScenarioBundle[] {
  const normal: ScenarioBundle = {
    scenario: {
      id: 'normal',
      name: 'Normal workload',
      description: 'Four moderate assignments with comfortable study time.',
      kind: 'normal',
    },
    availability: defaultAvailability(),
    tasks: [
      mkTask(1, 'Math problem set', 96, 3, 20, [], now),
      mkTask(2, 'History reading', 120, 2, 0, [], now),
      mkTask(3, 'Biology quiz prep', 144, 2.5, 10, [], now),
      mkTask(4, 'English essay plan', 168, 1.5, 0, [], now),
    ],
  };

  const congestion: ScenarioBundle = {
    scenario: {
      id: 'congestion',
      name: 'Deadline congestion',
      description: 'Six assignments due within four days, with limited evening study time.',
      kind: 'congestion',
    },
    availability: [
      { weekday: 1, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 2, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 3, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 4, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 5, startMinute: 16 * 60, endMinute: 19 * 60 },
      { weekday: 6, startMinute: 9 * 60, endMinute: 12 * 60 },
      { weekday: 0, startMinute: 14 * 60, endMinute: 17 * 60 },
    ],
    tasks: [
      mkTask(1, 'Chemistry lab report', 30, 3, 0, [], now),
      mkTask(2, 'Essay draft', 40, 3.5, 10, [], now),
      mkTask(3, 'Programming assignment', 52, 4, 0, [], now),
      mkTask(4, 'Presentation slides', 66, 2, 0, [], now),
      mkTask(5, 'Statistics exercises', 78, 2.5, 0, [], now),
      mkTask(6, 'Geography map work', 92, 2, 0, [], now),
    ],
  };

  // The predecessor has a later nominal deadline than its successor. EDF sees
  // the successor first but cannot start it; it then chooses unrelated work
  // before the prerequisite, so the dependency chain finishes late.
  const dependency: ScenarioBundle = {
    scenario: {
      id: 'dependency',
      name: 'Dependency bottleneck',
      description: 'A prerequisite must be finished early to unlock work with a closer deadline.',
      kind: 'dependency',
    },
    availability: [
      { weekday: 1, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 2, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 3, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 4, startMinute: 18 * 60, endMinute: 21 * 60 },
      { weekday: 5, startMinute: 18 * 60, endMinute: 20 * 60 },
      { weekday: 6, startMinute: 10 * 60, endMinute: 13 * 60 },
      { weekday: 0, startMinute: 15 * 60, endMinute: 18 * 60 },
    ],
    tasks: [
      mkTask(1, 'Data collection plan', 120, 2, 0, [], now),
      mkTask(2, 'Analysis report', 72, 4, 0, [1], now),
      mkTask(3, 'Presentation slides', 90, 2, 0, [2], now),
      mkTask(4, 'Independent reading', 80, 4, 0, [], now),
    ],
  };

  const limited: ScenarioBundle = {
    scenario: {
      id: 'limited',
      name: 'Limited availability',
      description: 'Available study time is below the total estimated workload.',
      kind: 'limited',
    },
    availability: limitedAvailability(),
    tasks: [
      mkTask(1, 'Project milestone', 48, 4, 0, [], now),
      mkTask(2, 'Reading notes', 72, 3, 0, [], now),
      mkTask(3, 'Quiz revision', 96, 3, 0, [], now),
    ],
  };

  return [normal, congestion, dependency, limited];
}

/* -------------------------------------------------------------------------- */
/* Random scenarios for repeated measurement                                   */
/* -------------------------------------------------------------------------- */

const TASK_NAMES = [
  'Lab report', 'Essay draft', 'Problem set', 'Reading notes', 'Presentation',
  'Research outline', 'Data analysis', 'Revision quiz', 'Project log', 'Map work',
  'Programming task', 'Peer review', 'Summary notes', 'Case study', 'Poster draft',
];

export function randomScenario(seed: number, now: Date): ScenarioBundle {
  const rng = mulberry32(seed);
  const availability = randomAvailability(rng);
  const horizonEnd = addLocalDays(startOfLocalDay(now), 14);
  const capacityHours = availableMinutes(expandAvailability(availability, now, horizonEnd), now, horizonEnd) / 60;

  const count = 6 + Math.floor(rng() * 5); // 6-10 tasks
  // Keep total work below capacity so the comparison tests ordering rather
  // than simply running out of time.
  const targetWork = Math.max(6, capacityHours * (0.55 + rng() * 0.25));
  const rawWeights = Array.from({ length: count }, () => 0.5 + rng() * 1.5);
  const rawTotal = rawWeights.reduce((s, v) => s + v, 0);
  const workHours = rawWeights.map((v) => {
    const hours = (targetWork * v) / rawTotal;
    return Math.max(1, Math.min(6, Math.round(hours * 2) / 2));
  });

  const tasks: EngineTask[] = workHours.map((hours, i) => {
    const earliest = 48 + hours * 2 + Math.floor(rng() * 36);
    const latest = 48 + 12 * 24;
    const dueHours = earliest + Math.floor(rng() * Math.max(1, latest - earliest));
    return mkTask(i + 1, `${pick(rng, TASK_NAMES)} ${i + 1}`, dueHours, hours, rng() < 0.2 ? 10 : 0, [], now);
  });

  // Add dependencies. In most cases the successor is due before its
  // predecessor, so the predecessor must inherit the successor's deadline.
  for (let i = 1; i < tasks.length; i += 1) {
    if (rng() >= 0.4) continue;
    const predIndex = Math.floor(rng() * i);
    const pred = tasks[predIndex];
    const succ = tasks[i];
    succ.dependencies.push({
      taskId: pred.id,
      title: pred.title,
      courseName: pred.courseName,
      completed: false,
      progress: pred.progress,
      remainingHours: pred.remainingHours,
      dueAt: pred.dueAt,
    });

    if (rng() < 0.65) {
      const bufferHours = 6 + rng() * 30;
      const wantedPredDue = new Date(succ.dueAt).getTime() - (succ.remainingHours + bufferHours) * 3_600_000;
      const earliestPredDue = now.getTime() + (pred.remainingHours + 12) * 3_600_000;
      if (wantedPredDue > earliestPredDue) {
        pred.dueAt = new Date(wantedPredDue).toISOString();
      } else {
        // The successor must move later so the chain stays feasible.
        succ.dueAt = new Date(
          now.getTime() + (pred.remainingHours + succ.remainingHours + 24) * 3_600_000,
        ).toISOString();
      }
    }
  }

  return {
    scenario: {
      id: `mixed-${seed}`,
      name: `Random workload ${seed}`,
      description: 'Randomised mix of deadlines, workloads and dependencies.',
      kind: 'mixed',
    },
    tasks,
    availability,
  };
}

/* -------------------------------------------------------------------------- */
/* Statistics                                                                  */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Randomised dependency chains                                                */
/* -------------------------------------------------------------------------- */

/**
 * Builds two four-step prerequisite chains plus two independent assignments
 * under tight capacity. Each chain's final task is due soonest and every
 * earlier step has a later nominal deadline, so a pure earliest-deadline-first
 * rule starts the independent work and leaves the roots of both chains until
 * last. Deadline inheritance pulls each root forward by the work that waits
 * behind it.
 */
export function dependencyScenario(seed: number, now: Date): ScenarioBundle {
  const rng = mulberry32(seed);
  const availability: AvailabilitySlot[] = [
    { weekday: 1, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 2, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 3, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 4, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 5, startMinute: 18 * 60, endMinute: 20 * 60 },
    { weekday: 6, startMinute: 9 * 60, endMinute: 12 * 60 },
    { weekday: 0, startMinute: 15 * 60, endMinute: 18 * 60 },
  ];

  interface Spec {
    title: string;
    hours: number;
    dueHours: number;
    deps: number[];
  }

  const chain = (idOffset: number, finalDueHours: number, prefix: string): Spec[] => {
    const hours = [
      round(0.6 + rng() * 0.6, 1),
      round(0.6 + rng() * 0.6, 1),
      round(0.6 + rng() * 0.6, 1),
      round(0.6 + rng() * 0.6, 1),
    ];
    return [
      { title: `${prefix} research`, hours: hours[0], dueHours: finalDueHours + 72, deps: [] },
      { title: `${prefix} outline`, hours: hours[1], dueHours: finalDueHours + 48, deps: [idOffset] },
      { title: `${prefix} draft`, hours: hours[2], dueHours: finalDueHours + 24, deps: [idOffset + 1] },
      { title: `${prefix} final`, hours: hours[3], dueHours: finalDueHours, deps: [idOffset + 2] },
    ];
  };

  const specs: Spec[] = [
    ...chain(1, 78 + Math.floor(rng() * 18), pick(rng, ['Lab report', 'Project report'])),
    ...chain(5, 90 + Math.floor(rng() * 18), pick(rng, ['Presentation', 'Portfolio'])),
    {
      title: pick(rng, TASK_NAMES),
      hours: round(0.8 + rng() * 0.8, 1),
      dueHours: 100 + Math.floor(rng() * 24),
      deps: [],
    },
    {
      title: pick(rng, TASK_NAMES),
      hours: round(0.8 + rng() * 0.8, 1),
      dueHours: 112 + Math.floor(rng() * 24),
      deps: [],
    },
  ];

  const tasks = specs.map((spec, index) =>
    mkTask(index + 1, spec.title, spec.dueHours, spec.hours, 0, spec.deps, now),
  );

  return {
    scenario: {
      id: `chain-${seed}`,
      name: `Dependency chain ${seed}`,
      description: 'Two four-step prerequisite chains plus urgent independent work.',
      kind: 'dependency',
    },
    tasks,
    availability,
  };
}

/* -------------------------------------------------------------------------- */
/* Suite                                                                       */
/* -------------------------------------------------------------------------- */

export interface EvaluationOptions {
  replications?: number;
  dependencyReplications?: number;
  seed?: number;
  /** Adds the closed-loop term simulation and the calibration check (slow). */
  deep?: boolean;
  termStudents?: number;
  termDays?: number;
}

export function runEvaluationSuite(now = new Date(), options: EvaluationOptions = {}): EvaluationSuite {
  const replications = options.replications ?? 24;
  const dependencyReplications = options.dependencyReplications ?? 16;
  const seedBase = options.seed ?? 1000;

  const results: ScenarioResult[] = [];
  const replicationsOut: ReplicationResult[] = [];
  const learnovaMetrics: Record<string, number[]> = {};
  const edfMetrics: Record<string, number[]> = {};

  const record = (learnova: EvaluationMetrics, edf: EvaluationMetrics, replication?: ReplicationResult) => {
    if (replication) replicationsOut.push(replication);
    for (const key of Object.keys(learnova) as Array<keyof EvaluationMetrics>) {
      const value = learnova[key];
      if (typeof value !== 'number') continue;
      (learnovaMetrics[key] ??= []).push(value);
      (edfMetrics[key] ??= []).push(edf[key]);
    }
  };

  // ---- Fixed scenarios -----------------------------------------------------
  for (const bundle of fixedScenarios(now)) {
    const learnova = evaluate(bundle.tasks, bundle.availability, now, 'learnova', bundle.config);
    const edf = evaluate(bundle.tasks, bundle.availability, now, 'edf', bundle.config);
    const notes: string[] = [];

    if (bundle.scenario.id === 'dependency') {
      const analysis = analyzeWorkload({ tasks: bundle.tasks, availability: bundle.availability, now, config: { strategy: 'learnova' } });
      const inherited = analysis.tasks.filter((t) => t.priority.deadlineInherited);
      notes.push(
        inherited.length
          ? `Deadline inheritance pulled ${inherited.length} task(s) forward, including "${inherited[0].task.title}".`
          : 'No deadline inheritance was required in this scenario.',
      );
    }
    notes.push(
      learnova.onTimeRate >= edf.onTimeRate
        ? 'Learnova matched or exceeded EDF on the on-time rate.'
        : 'EDF achieved a higher on-time rate in this scenario.',
    );
    results.push({ scenario: bundle.scenario, learnova, edf, notes });
    record(learnova, edf);
  }

  // ---- Repeated randomised measurement ------------------------------------
  for (let i = 0; i < replications; i += 1) {
    const seed = seedBase + i;
    const bundle = randomScenario(seed, now);
    const learnova = evaluate(bundle.tasks, bundle.availability, now, 'learnova', bundle.config);
    const edf = evaluate(bundle.tasks, bundle.availability, now, 'edf', bundle.config);
    record(learnova, edf, { seed, scenarioId: bundle.scenario.id, learnova, edf });
  }

  // ---- Randomised dependency chains ---------------------------------------
  // A separate family so the effect of deadline inheritance is measured on
  // many chains rather than on a single hand-built example.
  for (let i = 0; i < dependencyReplications; i += 1) {
    const seed = seedBase + 500 + i;
    const bundle = dependencyScenario(seed, now);
    const learnova = evaluate(bundle.tasks, bundle.availability, now, 'learnova');
    const edf = evaluate(bundle.tasks, bundle.availability, now, 'edf');
    record(learnova, edf, { seed, scenarioId: bundle.scenario.id, learnova, edf });
  }

  // ---- Change scenario (replanning) ---------------------------------------
  const changeBase = [
    mkTask(1, 'Weekly journal', 72, 2, 0, [], now),
    mkTask(2, 'Group report', 96, 5, 20, [], now),
  ];
  const changeAfter = [...changeBase, mkTask(3, 'Unexpected quiz prep', 36, 3, 0, [], now)];
  const before = analyzeWorkload({ tasks: changeBase, availability: defaultAvailability(), now });
  const after = analyzeWorkload({ tasks: changeAfter, availability: defaultAvailability(), now });
  const changed = after.tasks.find((t) => t.task.id === 3);
  results.push({
    scenario: {
      id: 'change',
      name: 'Unexpected change',
      description: 'A new urgent task arrives and the plan is recalculated.',
      kind: 'change',
    },
    learnova: evaluate(changeAfter, defaultAvailability(), now, 'learnova'),
    edf: evaluate(changeAfter, defaultAvailability(), now, 'edf'),
    notes: [
      `New urgent task scored ${changed?.priority.score ?? 0} and ranked #${changed?.priority.rank ?? '-'}.`,
      `Plan feasibility: ${before.schedule.feasibility} → ${after.schedule.feasibility}.`,
      `Sessions changed: ${Math.abs(after.schedule.sessions.length - before.schedule.sessions.length)} difference in session count.`,
    ],
  });

  // ---- Large workload (performance) ---------------------------------------
  const largeAvailability: AvailabilitySlot[] = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    startMinute: 16 * 60,
    endMinute: 22 * 60,
  }));
  const largeTasks: EngineTask[] = Array.from({ length: 60 }, (_, i) =>
    mkTask(i + 1, `Task ${i + 1}`, 24 + i * 8, round(1 + (i % 4) * 0.5, 2), 0, i > 0 && i % 7 === 0 ? [i] : [], now),
  );
  const largeLearnova = evaluate(largeTasks, largeAvailability, now, 'learnova', { horizonDays: 28 });
  const largeEdf = evaluate(largeTasks, largeAvailability, now, 'edf', { horizonDays: 28 });
  results.push({
    scenario: {
      id: 'large',
      name: 'Large workload',
      description: '60 tasks used to measure computational performance.',
      kind: 'large',
    },
    learnova: largeLearnova,
    edf: largeEdf,
    notes: ['Latency is measured in-process with performance.now() for a single analysis run.'],
  });

  const comparison: ComparisonStat[] = [
    compare('onTimeRate', 'On-time rate', learnovaMetrics.onTimeRate ?? [], edfMetrics.onTimeRate ?? []),
    compare('weightedTardinessHours', 'Weighted tardiness (hours)', learnovaMetrics.weightedTardinessHours ?? [], edfMetrics.weightedTardinessHours ?? [], true),
    compare('blockedFirstRecommendation', 'Scenarios whose first recommendation was blocked', learnovaMetrics.blockedFirstRecommendation ?? [], edfMetrics.blockedFirstRecommendation ?? [], true),
    compare('dependencyViolations', 'Dependency violations in schedule', learnovaMetrics.dependencyViolations ?? [], edfMetrics.dependencyViolations ?? [], true),
    compare('workloadBalance', 'Daily workload spread (SD)', learnovaMetrics.workloadBalance ?? [], edfMetrics.workloadBalance ?? [], true),
    compare('latencyMs', 'Analysis latency (ms)', learnovaMetrics.latencyMs ?? [], edfMetrics.latencyMs ?? [], true),
  ];

  const mean = (values: number[] | undefined) => round((values ?? []).reduce((s, v) => s + v, 0) / Math.max(1, (values ?? []).length), 4);

  return {
    generatedAt: now.toISOString(),
    results,
    replications: replicationsOut,
    comparison,
    aggregate: {
      learnovaOnTimeRate: mean(learnovaMetrics.onTimeRate),
      edfOnTimeRate: mean(edfMetrics.onTimeRate),
      learnovaDependencyViolations: (learnovaMetrics.dependencyViolations ?? []).reduce((s, v) => s + v, 0),
      edfDependencyViolations: (edfMetrics.dependencyViolations ?? []).reduce((s, v) => s + v, 0),
      learnovaBlockedRate: mean(learnovaMetrics.blockedFirstRecommendation),
      edfBlockedRate: mean(edfMetrics.blockedFirstRecommendation),
      learnovaTardiness: mean(learnovaMetrics.weightedTardinessHours),
      edfTardiness: mean(edfMetrics.weightedTardinessHours),
      learnovaLatencyMs: mean(learnovaMetrics.latencyMs),
      edfLatencyMs: mean(edfMetrics.latencyMs),
      replications: replicationsOut.length,
    },
    ...(options.deep ? { deep: runDeepEvaluation(now, options) } : {}),
    notes: [
      'Synthetic in-process evaluation of the prioritisation rule, not a claim of real-world academic improvement.',
      'Both conditions share the same dependency-aware, deadline-aware scheduler and the same study availability; only the priority rule differs.',
      'EDF is modelled with urgency weighting only, so it ranks by earliest own deadline and ignores workload, dependencies and bottlenecks.',
      'On-time means the task was fully scheduled before its own deadline under the stated availability assumptions.',
      'Randomised scenarios use a fixed seed base so the experiment is reproducible.',
    ],
  };
}

/**
 * Expensive analyses for the project report:
 *
 *  - closed-loop term simulation under three stated costs of a blocked
 *    recommendation (0 / 30 / 60 wasted minutes), so the reader can see how
 *    much of the result depends on that assumption;
 *  - calibration of the uncertainty layer: probabilities are forecast with the
 *    default noise model, then scored against outcomes generated by a much
 *    harsher one, which tests robustness to model mismatch rather than
 *    re-checking the sampler against itself.
 */
export function runDeepEvaluation(now: Date, options: EvaluationOptions = {}): DeepEvaluation {
  const termStudents = options.termStudents ?? 12;
  const termDays = options.termDays ?? 35;
  const termSeeds = 3;
  const closedLoop: ClosedLoopRun[] = [];

  // One row per blocked-pick cost, pooled over several term seeds and all
  // students: a single seed is too noisy to support a conclusion either way.
  for (const blockedCostMinutes of [0, 30, 60]) {
    const learnovaOnTime: number[] = [];
    const edfOnTime: number[] = [];
    const learnovaBlocked: number[] = [];
    const edfBlocked: number[] = [];
    const learnovaLateness: number[] = [];
    const edfLateness: number[] = [];
    for (let seedIndex = 0; seedIndex < termSeeds; seedIndex += 1) {
      const simulation = runTermSimulation({
        days: termDays,
        students: termStudents,
        blockedCostMinutes,
        seed: (options.seed ?? 1000) + 2026 + seedIndex * 131,
      });
      const rows = simulation.students.filter((row) => row.policy === 'learnova' || row.policy === 'edf');
      for (const row of rows) {
        if (row.policy === 'learnova') {
          learnovaOnTime.push(row.onTimeRate);
          learnovaBlocked.push(row.blockedPickRate);
          learnovaLateness.push(row.meanLatenessHours);
        } else {
          edfOnTime.push(row.onTimeRate);
          edfBlocked.push(row.blockedPickRate);
          edfLateness.push(row.meanLatenessHours);
        }
      }
    }
    const onTime = compare('onTimeRate', 'On-time submissions', learnovaOnTime, edfOnTime);
    const blocked = compare('blockedPickRate', 'Blocked recommendations', learnovaBlocked, edfBlocked, true);
    const lateness = compare('meanLatenessHours', 'Mean lateness (hours)', learnovaLateness, edfLateness, true);
    closedLoop.push({
      blockedCostMinutes,
      onTimeLearnova: onTime.learnovaMean,
      onTimeEdf: onTime.edfMean,
      blockedLearnova: blocked.learnovaMean,
      blockedEdf: blocked.edfMean,
      pOnTime: onTime.pValue,
      pBlocked: blocked.pValue,
      comparison: [onTime, blocked, lateness],
    });
  }

  // ---- Calibration under model mismatch ------------------------------------
  const forecastSigma = 0.35;
  const realizedSigma = 0.8;
  const calibrationSamples = 80;
  const calibrationScenarios = 8;
  const predictions: number[] = [];
  const outcomes: number[] = [];
  const calibrationSeedBase = (options.seed ?? 1000) + 9000;

  for (let i = 0; i < calibrationScenarios; i += 1) {
    const bundle = randomScenario(calibrationSeedBase + i, now);
    const config: Partial<EngineConfig> = { ...bundle.config, uncertainty: { samples: calibrationSamples, seed: 11 + i, effortSigma: forecastSigma, dropoutProbability: 0.15 } };
    const forecast = samplePlan({
      tasks: bundle.tasks,
      availability: bundle.availability,
      now,
      config: config.uncertainty!,
      plan: (tasks, availability) => {
        const analysis = analyzeWorkload({ tasks, availability, now, config: { ...config, uncertainty: { samples: 0, seed: 0, effortSigma: 0, dropoutProbability: 0 } } });
        return { completionMs: new Map(analysis.tasks.map((item) => [item.task.id, item.plannedCompletionAt ? new Date(item.plannedCompletionAt).getTime() : null])) };
      },
    });
    const byTask = new Map(forecast.tasks.map((task) => [task.taskId, task.onTimeProbability]));

    // Realize the same scenarios with harsher noise: heavier overruns and more
    // lost evenings than the forecast assumed.
    const realizedHits = new Map<number, number>();
    const realizedRuns = 60;
    for (let run = 0; run < realizedRuns; run += 1) {
      const rng = mulberry32(calibrationSeedBase + i * 100 + run);
      const hardTasks = bundle.tasks.map((task) => ({
        ...task,
        remainingHours: Math.max(0.1, task.remainingHours * lognormal(rng, realizedSigma)),
      }));
      const hardAvailability = bundle.availability.filter(() => rng() >= 0.3);
      const analysis = analyzeWorkload({ tasks: hardTasks, availability: hardAvailability, now, config: { ...config, uncertainty: { samples: 0, seed: 0, effortSigma: 0, dropoutProbability: 0 } } });
      for (const item of analysis.tasks) {
        if (item.task.status === 'completed') continue;
        const due = new Date(item.task.dueAt).getTime();
        const completion = item.plannedCompletionAt ? new Date(item.plannedCompletionAt).getTime() : null;
        const hit = completion !== null && completion <= due ? 1 : 0;
        realizedHits.set(item.task.id, (realizedHits.get(item.task.id) ?? 0) + hit);
      }
    }

    for (const [taskId, probability] of byTask) {
      const hits = realizedHits.get(taskId);
      if (hits === undefined) continue;
      predictions.push(probability);
      outcomes.push(hits / realizedRuns);
    }
  }

  const calibration = calibrationReport(predictions, outcomes);
  const calibrationSummary: CalibrationSummary = {
    ...calibration,
    forecastSigma,
    realizedSigma,
  };

  return {
    closedLoop,
    calibration: calibrationSummary,
    notes: [
      'Closed-loop runs pool 3 term seeds x 12 simulated students over 35 days; the only difference between the policies is the ranking rule.',
      'The blocked-pick cost is an assumption, not a measurement; the three runs show how the conclusion depends on it.',
      `Calibration forecasts use effort sigma ${forecastSigma} but outcomes are generated with sigma ${realizedSigma} and 30% lost availability, so a good score is evidence of robustness to a wrong model, not of a perfect model.`,
    ],
  };
}

export { DEFAULT_CONFIG };

/* -------------------------------------------------------------------------- */
/* Supporting analyses for the project report                                  */
/* -------------------------------------------------------------------------- */

export interface SensitivityRow {
  profile: string;
  weights: EngineConfig['weights'];
  onTimeRate: number;
  blockedRate: number;
  tardiness: number;
}

/**
 * Re-runs the randomised scenarios under alternative weight profiles. This is
 * the evidence behind the default weights: the report can show whether the
 * balanced profile is a reasonable choice rather than an arbitrary one.
 */
/**
 * Congested scenarios concentrate several assignments into the same 24-hour
 * deadline window. The default random scenarios spread deadlines out, so the
 * deadline-window rule decides almost every comparison and the weights have
 * nothing to act on. These scenarios make the weight choice observable.
 */
function congestedScenario(seed: number, now: Date): ScenarioBundle {
  const rng = mulberry32(seed);
  const availability: AvailabilitySlot[] = [
    { weekday: 1, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 2, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 3, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 4, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 5, startMinute: 18 * 60, endMinute: 21 * 60 },
    { weekday: 6, startMinute: 9 * 60, endMinute: 12 * 60 },
    { weekday: 6, startMinute: 15 * 60, endMinute: 17 * 60 },
    { weekday: 0, startMinute: 9 * 60, endMinute: 12 * 60 },
    { weekday: 0, startMinute: 15 * 60, endMinute: 17 * 60 },
  ];

  const count = 8;
  const rawWeights = Array.from({ length: count }, () => 0.6 + rng() * 1.4);
  const rawTotal = rawWeights.reduce((s, v) => s + v, 0);
  const targetWork = 20 + rng() * 3; // hours of work in a ~5 day horizon
  const workHours = rawWeights.map((v) =>
    Math.max(1, Math.round(((targetWork * v) / rawTotal) * 2) / 2),
  );

  const tasks: EngineTask[] = workHours.map((hours, i) => {
    const dueHours = 28 + Math.floor(rng() * 90);
    return mkTask(
      i + 1,
      `${pick(rng, TASK_NAMES)} ${i + 1}`,
      dueHours,
      hours,
      rng() < 0.2 ? 10 : 0,
      [],
      now,
    );
  });

  for (let i = 1; i < tasks.length; i += 1) {
    if (rng() >= 0.4) continue;
    const pred = tasks[Math.floor(rng() * i)];
    const succ = tasks[i];
    succ.dependencies.push({
      taskId: pred.id,
      title: pred.title,
      courseName: pred.courseName,
      completed: false,
      progress: pred.progress,
      remainingHours: pred.remainingHours,
      dueAt: pred.dueAt,
    });
    if (rng() < 0.7) {
      const wanted = new Date(succ.dueAt).getTime() - (succ.remainingHours + 4 + rng() * 14) * 3_600_000;
      const earliest = now.getTime() + (pred.remainingHours + 8) * 3_600_000;
      if (wanted > earliest) pred.dueAt = new Date(wanted).toISOString();
    }
  }

  return {
    scenario: {
      id: `congested-${seed}`,
      name: `Congested workload ${seed}`,
      description: 'Several assignments share each deadline window, so ordering matters.',
      kind: 'congestion',
    },
    tasks,
    availability,
  };
}

export function runWeightSensitivity(now = new Date(), replications = 24): SensitivityRow[] {
  const profiles: Array<{ profile: string; weights: EngineConfig['weights'] }> = [
    { profile: 'Urgency-heavy', weights: { urgency: 0.55, workload: 0.15, dependency: 0.2, bottleneck: 0.1 } },
    { profile: 'Balanced (default)', weights: { urgency: 0.35, workload: 0.3, dependency: 0.2, bottleneck: 0.15 } },
    { profile: 'Workload-heavy', weights: { urgency: 0.2, workload: 0.5, dependency: 0.2, bottleneck: 0.1 } },
    { profile: 'Dependency-heavy', weights: { urgency: 0.25, workload: 0.15, dependency: 0.45, bottleneck: 0.15 } },
    { profile: 'Deadline-only (EDF)', weights: { urgency: 1, workload: 0, dependency: 0, bottleneck: 0 } },
  ];

  return profiles.map(({ profile, weights }) => {
    let onTime = 0;
    let blocked = 0;
    let tardiness = 0;
    for (let i = 0; i < replications; i += 1) {
      const bundle = congestedScenario(2000 + i, now);
      const metrics = evaluate(bundle.tasks, bundle.availability, now, 'learnova', { weights });
      onTime += metrics.onTimeRate;
      blocked += metrics.blockedFirstRecommendation;
      tardiness += metrics.weightedTardinessHours;
    }
    return {
      profile,
      weights,
      onTimeRate: round(onTime / replications, 4),
      blockedRate: round(blocked / replications, 4),
      tardiness: round(tardiness / replications, 4),
    };
  });
}

export interface ScalabilityRow {
  tasks: number;
  learnovaMs: number;
  edfMs: number;
}

/** Median analysis latency as the number of tasks grows. */
export function runScalability(now = new Date()): ScalabilityRow[] {
  const sizes = [10, 20, 40, 80, 160];
  const rows: ScalabilityRow[] = [];

  for (const size of sizes) {
    const tasks: EngineTask[] = Array.from({ length: size }, (_, i) =>
      mkTask(
        i + 1,
        `Task ${i + 1}`,
        48 + i * 6,
        round(1 + (i % 5) * 0.5, 2),
        0,
        i > 0 && i % 9 === 0 ? [i] : [],
        now,
      ),
    );
    const availability = defaultAvailability();
    const learnovaTimes: number[] = [];
    const edfTimes: number[] = [];

    for (let run = 0; run < 5; run += 1) {
      let start = performance.now();
      analyzeWorkload({ tasks, availability, now, config: { strategy: 'learnova', horizonDays: 28, counterfactuals: false } });
      learnovaTimes.push(performance.now() - start);

      start = performance.now();
      analyzeWorkload({
        tasks,
        availability,
        now,
        config: { strategy: 'edf', horizonDays: 28, counterfactuals: false, weights: { urgency: 1, workload: 0, dependency: 0, bottleneck: 0 } },
      });
      edfTimes.push(performance.now() - start);
    }

    const median = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    rows.push({
      tasks: size,
      learnovaMs: round(median(learnovaTimes), 2),
      edfMs: round(median(edfTimes), 2),
    });
  }
  return rows;
}
