import { analyzeWorkload } from './analysis';
import type { AvailabilitySlot, ComparisonStat, EngineTask, PriorityStrategy } from './types';
import { hashUniform, lognormal, mulberry32, percentile } from './random';
import { compare, mean } from './stats';
import { HOUR_MS, clamp, round } from './time';

/**
 * Closed-loop term simulation.
 *
 * The one-shot benchmark measures a single planning decision. Real use is a
 * loop: the student studies, progress changes, the plan is rebuilt the next
 * day, and the student follows it only imperfectly. This simulation runs that
 * loop for a whole term:
 *
 *  - assignments are released over the term, with effort, deadlines and
 *    prerequisite chains, and real effort overruns the estimate;
 *  - each day the student has a limited, variable number of study hours;
 *  - the policy under test ranks the work, the student follows the top
 *    recommendation with probability `compliance`, otherwise procrastinates
 *    on the nearest deadline (or gets distracted);
 *  - the same student, the same assignments and the same overruns are used
 *    for every policy (common random numbers), so differences come from the
 *    policy, not from luck.
 *
 * This is still a simulation with stated assumptions, not a claim about real
 * students. Its value is that it tests the *dynamics* of using a planner:
 * blocked recommendations, recommendation churn, and what happens when a
 * plan is followed imperfectly.
 */

export type TermPolicy = 'learnova' | 'edf' | 'random' | 'shortest';

export interface TermSimulationOptions {
  days?: number;
  students?: number;
  courses?: number;
  seed?: number;
  horizonDays?: number;
  sessionMinutes?: number;
  compliance?: number;
  /** Expected share of courses that release an assignment on a given day. */
  releaseProbability?: number;
  /** Probability that a new assignment continues the previous one for its course. */
  dependencyProbability?: number;
  /** Minutes lost when the top recommendation is blocked (frustration / wasted start). */
  blockedCostMinutes?: number;
  availability?: AvailabilitySlot[];
}

interface ResolvedOptions {
  days: number;
  students: number;
  courses: number;
  seed: number;
  horizonDays: number;
  sessionMinutes: number;
  compliance: number;
  releaseProbability: number;
  dependencyProbability: number;
  blockedCostMinutes: number;
  availability: AvailabilitySlot[];
}

export interface TermStudentMetrics {
  policy: TermPolicy;
  onTimeRate: number;
  meanLatenessHours: number;
  missedDeadlines: number;
  blockedPickRate: number;
  switchesPerDay: number;
  utilization: number;
  meanPressure: number;
}

export interface TermPolicyAggregate {
  policy: TermPolicy;
  onTimeRate: number;
  meanLatenessHours: number;
  blockedPickRate: number;
  switchesPerDay: number;
  utilization: number;
  meanPressure: number;
}

export interface TermSimulationResult {
  options: Omit<ResolvedOptions, 'availability'> & { availabilityHoursPerWeek: number };
  aggregate: TermPolicyAggregate[];
  comparison: ComparisonStat[];
  students: TermStudentMetrics[];
  notes: string[];
}

interface SimAssignment {
  id: number;
  courseIndex: number;
  title: string;
  releasedDay: number;
  dueDay: number;
  estimatedHours: number;
  actualHours: number;
  dependencies: number[];
}

const POLICY_LABEL: Record<TermPolicy, string> = {
  learnova: 'Learnova',
  edf: 'Earliest deadline first',
  random: 'Random choice',
  shortest: 'Shortest remaining first',
};

const COURSE_NAMES = ['Biology', 'Mathematics', 'English', 'Computer Science', 'History', 'Physics', 'Chemistry'];

function schoolAvailability(): AvailabilitySlot[] {
  return [
    { weekday: 1, startMinute: 18 * 60, endMinute: 21 * 60 + 30 },
    { weekday: 2, startMinute: 18 * 60, endMinute: 21 * 60 + 30 },
    { weekday: 3, startMinute: 18 * 60, endMinute: 21 * 60 + 30 },
    { weekday: 4, startMinute: 18 * 60, endMinute: 21 * 60 + 30 },
    { weekday: 5, startMinute: 18 * 60, endMinute: 21 * 60 + 30 },
    { weekday: 6, startMinute: 9 * 60, endMinute: 13 * 60 },
    { weekday: 0, startMinute: 14 * 60, endMinute: 17 * 60 },
  ];
}

function templateHours(day: Date, slots: AvailabilitySlot[]): number {
  const weekday = day.getDay();
  return slots
    .filter((slot) => slot.weekday === weekday)
    .reduce((sum, slot) => sum + (slot.endMinute - slot.startMinute) / 60, 0);
}

/** Same assignment stream for every policy: generated once per student. */
function generateTerm(seed: number, options: ResolvedOptions): SimAssignment[] {
  const rng = mulberry32(seed);
  const assignments: SimAssignment[] = [];
  let nextId = 1;
  const lastByCourse = new Map<number, number>();

  const release = (day: number, course: number) => {
    const estimatedHours = round(0.5 + rng() * 3.5, 2);
    const previous = lastByCourse.get(course);
    const dependsOnPrevious = previous !== undefined && rng() < options.dependencyProbability;
    const previousDue = previous !== undefined ? assignments.find((a) => a.id === previous)!.dueDay : 0;
    let dueDay: number;
    if (dependsOnPrevious && rng() < 0.5) {
      // The successor is due *before* its prerequisite: the deadline of the
      // final deliverable is announced, the intermediate step is not. This is
      // the case deadline inheritance exists for.
      dueDay = Math.max(day + 1, previousDue - 1 - Math.floor(rng() * 3));
    } else if (dependsOnPrevious) {
      dueDay = Math.min(options.days - 1, previousDue + 1 + Math.floor(rng() * 4));
    } else {
      dueDay = Math.min(options.days - 1, day + 2 + Math.floor(rng() * 8));
    }
    const assignment: SimAssignment = {
      id: nextId,
      courseIndex: course,
      title: `${COURSE_NAMES[course % COURSE_NAMES.length]} ${
        ['assignment', 'exercise', 'project step', 'worksheet', 'revision task'][Math.floor(rng() * 5)]
      } ${nextId}`,
      releasedDay: day,
      dueDay,
      estimatedHours,
      actualHours: round(clamp(estimatedHours * lognormal(rng, 0.4), estimatedHours * 0.5, estimatedHours * 2.5), 2),
      dependencies: dependsOnPrevious ? [previous!] : [],
    };
    nextId += 1;
    lastByCourse.set(course, assignment.id);
    assignments.push(assignment);
  };

  for (let course = 0; course < options.courses; course += 1) release(0, course);
  for (let day = 1; day < options.days; day += 1) {
    for (let course = 0; course < options.courses; course += 1) {
      if (rng() < options.releaseProbability) release(day, course);
    }
  }
  return assignments;
}

interface AssignmentState {
  remainingActual: number;
  remainingEstimate: number;
  completedDay: number | null;
  completionHour: number | null;
}

function policyStrategy(policy: TermPolicy): PriorityStrategy | null {
  if (policy === 'learnova') return 'learnova';
  if (policy === 'edf') return 'edf';
  return null;
}

function runStudentPolicy(
  studentSeed: number,
  assignments: SimAssignment[],
  policy: TermPolicy,
  options: ResolvedOptions,
): TermStudentMetrics {
  const state = new Map<number, AssignmentState>();
  for (const assignment of assignments) {
    state.set(assignment.id, {
      remainingActual: assignment.actualHours,
      remainingEstimate: assignment.estimatedHours,
      completedDay: null,
      completionHour: null,
    });
  }

  const compliance = clamp(options.compliance + (hashUniform(studentSeed, 0, 555) - 0.5) * 0.3, 0.2, 0.98);
  const strategy = policyStrategy(policy);

  let decisions = 0;
  let looks = 0;
  let blockedPicks = 0;
  let workedMinutes = 0;
  let capacityMinutes = 0;
  let switches = 0;
  let previousTop: number | null = null;
  let pressureSum = 0;
  let pressureDays = 0;

  for (let day = 0; day < options.days; day += 1) {
    const dayDate = new Date(2026, 8, 21 + day); // Monday 21 September 2026
    const energy = 0.7 + 0.6 * hashUniform(studentSeed, day, 777);
    let capacity = templateHours(dayDate, options.availability) * 60 * energy;
    capacityMinutes += capacity;
    if (capacity < 15) continue;

    const released = assignments.filter((assignment) => assignment.releasedDay <= day);
    const isComplete = (id: number) => state.get(id)?.completedDay !== null;
    const isAvailable = (id: number) =>
      released.some((assignment) => assignment.id === id) &&
      !isComplete(id) &&
      assignments.find((assignment) => assignment.id === id)!.dependencies.every(isComplete);

    const plannerTasks: EngineTask[] = released
      .filter((assignment) => !isComplete(assignment.id))
      .map((assignment) => {
        const current = state.get(assignment.id)!;
        return {
          id: assignment.id,
          assignmentId: assignment.id,
          classId: assignment.courseIndex,
          title: assignment.title,
          description: '',
          courseName: COURSE_NAMES[assignment.courseIndex % COURSE_NAMES.length],
          dueAt: new Date(2026, 8, 21 + assignment.dueDay, 23, 59).toISOString(),
          estimatedHours: assignment.estimatedHours,
          remainingHours: round(Math.max(0.1, current.remainingEstimate), 2),
          progress: round(clamp(100 * (1 - current.remainingEstimate / Math.max(0.01, assignment.estimatedHours)), 0, 99), 1),
          status: (current.remainingEstimate < assignment.estimatedHours ? 'in_progress' : 'not_started') as EngineTask['status'],
          dependencies: assignment.dependencies.map((depId) => {
            const dep = assignments.find((candidate) => candidate.id === depId)!;
            return {
              taskId: depId,
              title: dep.title,
              courseName: COURSE_NAMES[dep.courseIndex % COURSE_NAMES.length],
              completed: isComplete(depId),
              progress: 0,
              remainingHours: state.get(depId)?.remainingEstimate ?? 0,
              dueAt: new Date(2026, 8, 21 + dep.dueDay, 23, 59).toISOString(),
            };
          }),
        };
      });

    const pressureHours = templateHours(dayDate, options.availability) * 3;
    const totalRemaining = plannerTasks.reduce((sum, task) => sum + task.remainingHours, 0);
    pressureSum += clamp(totalRemaining / Math.max(1, pressureHours), 0, 2);
    pressureDays += 1;

    let rankedIds: number[] = [];
    if (strategy) {
      const analysis = analyzeWorkload({
        tasks: plannerTasks,
        availability: options.availability,
        now: new Date(2026, 8, 21 + day, 17, 0),
        config: { strategy, horizonDays: options.horizonDays, uncertainty: { samples: 0, seed: 0, effortSigma: 0, dropoutProbability: 0 } },
      });
      rankedIds = analysis.tasks.filter((item) => item.task.status !== 'completed').map((item) => item.task.id);
      const top = rankedIds[0];
      if (top !== undefined) {
        if (previousTop !== null && previousTop !== top) switches += 1;
        previousTop = top;
        const topAssignment = assignments.find((assignment) => assignment.id === top);
        const topBlocked =
          state.get(top)?.completedDay === null &&
          topAssignment !== undefined &&
          !topAssignment.dependencies.every(isComplete);
        if (topBlocked) {
          blockedPicks += 1;
          // A blocked first recommendation costs a stated slice of the evening.
          capacity = Math.max(0, capacity - options.blockedCostMinutes);
        }
        looks += 1;
      }
    }

    let decisionIndex = 0;
    while (capacity >= 10) {
      const available = released.map((assignment) => assignment.id).filter(isAvailable);
      if (available.length === 0) break;

      let choice: number | null = null;
      if (strategy) {
        const recommended = rankedIds.find((id) => available.includes(id)) ?? available[0];
        const u = hashUniform(studentSeed, day, decisionIndex);
        choice =
          u < compliance
            ? recommended
            : [...available].sort((a, b) => {
                const dueA = assignments.find((x) => x.id === a)!.dueDay;
                const dueB = assignments.find((x) => x.id === b)!.dueDay;
                return dueA - dueB || a - b;
              })[0];
      } else if (policy === 'random') {
        choice = available[Math.floor(hashUniform(studentSeed, day, decisionIndex) * available.length)];
      } else {
        choice = [...available].sort((a, b) => {
          const ra = state.get(a)!.remainingEstimate;
          const rb = state.get(b)!.remainingEstimate;
          return ra - rb || a - b;
        })[0];
      }
      if (choice === null) break;

      const current = state.get(choice)!;
      // A task with less than a minute of real work left is finished, not skipped.
      const session = Math.min(capacity, Math.max(1, current.remainingActual * 60), options.sessionMinutes);
      current.remainingActual = round(Math.max(0, current.remainingActual - session / 60), 3);
      current.remainingEstimate = round(Math.max(0, current.remainingEstimate - session / 60), 3);
      capacity -= session;
      workedMinutes += session;
      decisions += 1;
      decisionIndex += 1;

      if (current.remainingActual <= 0.001) {
        current.completedDay = day;
        current.completionHour = 18 + (options.sessionMinutes - Math.min(options.sessionMinutes, capacity)) / 60;
      }
    }
  }

  let onTime = 0;
  let lateness = 0;
  let missed = 0;
  for (const assignment of assignments) {
    const current = state.get(assignment.id)!;
    if (current.completedDay !== null && current.completedDay <= assignment.dueDay) {
      onTime += 1;
      continue;
    }
    missed += 1;
    if (current.completedDay !== null) {
      lateness += (current.completedDay - assignment.dueDay) * 24 + Math.max(0, (current.completionHour ?? 23) - 23.98);
    } else {
      lateness += Math.max(0, (options.days - 1 - assignment.dueDay) * 24) + current.remainingEstimate;
    }
  }

  return {
    policy,
    onTimeRate: assignments.length ? round(onTime / assignments.length, 4) : 1,
    meanLatenessHours: assignments.length ? round(lateness / assignments.length, 2) : 0,
    missedDeadlines: missed,
    blockedPickRate: looks ? round(blockedPicks / looks, 4) : 0,
    switchesPerDay: round(switches / Math.max(1, pressureDays), 3),
    utilization: capacityMinutes > 0 ? round(workedMinutes / capacityMinutes, 4) : 0,
    meanPressure: pressureDays ? round(pressureSum / pressureDays, 3) : 0,
  };
}

export function runTermSimulation(options: TermSimulationOptions = {}): TermSimulationResult {
  const resolved: ResolvedOptions = {
    days: options.days ?? 35,
    students: options.students ?? 24,
    courses: options.courses ?? 5,
    seed: options.seed ?? 2026,
    horizonDays: options.horizonDays ?? 7,
    sessionMinutes: options.sessionMinutes ?? 90,
    compliance: options.compliance ?? 0.72,
    releaseProbability: options.releaseProbability ?? 0.2,
    dependencyProbability: options.dependencyProbability ?? 0.35,
    blockedCostMinutes: options.blockedCostMinutes ?? 30,
    availability: options.availability ?? schoolAvailability(),
  };

  const policies: TermPolicy[] = ['learnova', 'edf', 'random', 'shortest'];
  const students: TermStudentMetrics[] = [];

  for (let student = 0; student < resolved.students; student += 1) {
    const studentSeed = resolved.seed + student * 7919;
    const assignments = generateTerm(mulberry32(studentSeed)() * 1e9 >>> 0, resolved);
    for (const policy of policies) {
      students.push(runStudentPolicy(studentSeed, assignments, policy, resolved));
    }
  }

  const byPolicy = (policy: TermPolicy) => students.filter((student) => student.policy === policy);

  const aggregate: TermPolicyAggregate[] = policies.map((policy) => {
    const rows = byPolicy(policy);
    return {
      policy,
      onTimeRate: round(mean(rows.map((row) => row.onTimeRate)), 4),
      meanLatenessHours: round(mean(rows.map((row) => row.meanLatenessHours)), 2),
      blockedPickRate: round(mean(rows.map((row) => row.blockedPickRate)), 4),
      switchesPerDay: round(mean(rows.map((row) => row.switchesPerDay)), 3),
      utilization: round(mean(rows.map((row) => row.utilization)), 4),
      meanPressure: round(mean(rows.map((row) => row.meanPressure)), 3),
    };
  });

  const get = (policy: TermPolicy) => aggregate.find((row) => row.policy === policy)!;
  const learnovaRows = byPolicy('learnova');
  const edfRows = byPolicy('edf');

  const comparison: ComparisonStat[] = [
    compare('onTimeRate', 'On-time submissions (term simulation)', learnovaRows.map((r) => r.onTimeRate), edfRows.map((r) => r.onTimeRate)),
    compare('meanLatenessHours', 'Mean lateness, hours', learnovaRows.map((r) => r.meanLatenessHours), edfRows.map((r) => r.meanLatenessHours), true),
    compare('blockedPickRate', 'Blocked recommendations', learnovaRows.map((r) => r.blockedPickRate), edfRows.map((r) => r.blockedPickRate), true),
    compare('switchesPerDay', 'Recommendation changes per day', learnovaRows.map((r) => r.switchesPerDay), edfRows.map((r) => r.switchesPerDay), true),
    compare('meanPressure', 'Mean workload pressure', learnovaRows.map((r) => r.meanPressure), edfRows.map((r) => r.meanPressure), true),
  ];

  const availabilityHoursPerWeek = options.availability
    ? round(options.availability.reduce((sum, slot) => sum + (slot.endMinute - slot.startMinute) / 60, 0), 1)
    : round(schoolAvailability().reduce((sum, slot) => sum + (slot.endMinute - slot.startMinute) / 60, 0), 1);

  return {
    options: {
      days: resolved.days,
      students: resolved.students,
      courses: resolved.courses,
      seed: resolved.seed,
      horizonDays: resolved.horizonDays,
      sessionMinutes: resolved.sessionMinutes,
      compliance: resolved.compliance,
      releaseProbability: resolved.releaseProbability,
      dependencyProbability: resolved.dependencyProbability,
      blockedCostMinutes: resolved.blockedCostMinutes,
      availabilityHoursPerWeek,
    },
    aggregate,
    comparison,
    students,
    notes: [
      'Synthetic closed-loop simulation with a stated student behaviour model; not a claim about real students.',
      'Each student runs every policy on the same assignments, overruns and behaviour draws (common random numbers), so differences come from the policy.',
      `Students follow the top recommendation with probability ${resolved.compliance} (±0.15 per student), otherwise they procrastinate on the nearest deadline.`,
      'Actual effort overruns the estimate by a log-normal factor (median 1, sigma 0.4): the planner only ever sees estimates.',
      `When the first recommendation is blocked, the student loses ${resolved.blockedCostMinutes} minutes before falling back; the sensitivity analysis varies this cost.`,
      `Availability is ${availabilityHoursPerWeek}h per week with a daily energy factor between 0.7 and 1.3.`,
      `Median term length of ${resolved.days} days; ${resolved.students} simulated students; ${POLICY_LABEL.learnova} is compared with ${POLICY_LABEL.edf} using a paired t-test across students.`,
    ],
  };
}

export { schoolAvailability };
