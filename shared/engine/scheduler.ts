import type {
  AvailabilitySlot,
  EngineConfig,
  EngineTask,
  ScheduleConflict,
  SchedulePlan,
  ScheduledSession,
  UnscheduledTask,
} from './types';
import type { DeadlineInfo } from './deadlines';
import {
  MINUTE_MS,
  addLocalDays,
  availableMinutes,
  expandAvailability,
  formatDateTime,
  formatHours,
  round,
  startOfLocalDay,
} from './time';

interface ScheduledTaskInfo {
  task: EngineTask;
  score: number;
  plannedCompletionAt: string | null;
  scheduledMinutes: number;
}

export interface SchedulerOutput {
  plan: SchedulePlan;
  taskInfo: Map<number, ScheduledTaskInfo>;
}

function buildConflicts(
  tasks: EngineTask[],
  unscheduled: UnscheduledTask[],
  taskInfo: Map<number, ScheduledTaskInfo>,
  now: Date,
  deadlines: Map<number, DeadlineInfo>,
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];

  for (const task of tasks.filter((t) => t.status !== 'completed' && t.remainingHours > 0)) {
    const due = new Date(task.dueAt).getTime();
    const info = taskInfo.get(task.id);
    if (due < now.getTime()) {
      conflicts.push({
        type: 'overdue',
        taskId: task.id,
        severity: 'critical',
        message: `"${task.title}" is overdue — it was due ${formatDateTime(task.dueAt)}.`,
      });
    }
    const incompleteDeps = task.dependencies.filter((dep) => !dep.completed);
    if (incompleteDeps.length > 0) {
      conflicts.push({
        type: 'dependency',
        taskId: task.id,
        severity: 'warning',
        message: `"${task.title}" can't start until ${incompleteDeps.map((dep) => `"${dep.title}"`).join(' and ')} ${incompleteDeps.length === 1 ? 'is' : 'are'} finished.`,
      });
    }
    if (info?.plannedCompletionAt && new Date(info.plannedCompletionAt).getTime() > due) {
      conflicts.push({
        type: 'deadline',
        taskId: task.id,
        severity: 'critical',
        message: `"${task.title}" is planned to finish on ${formatDateTime(info.plannedCompletionAt)}, after its deadline at ${formatDateTime(task.dueAt)}.`,
      });
    }
    const inherited = deadlines.get(task.id);
    if (
      inherited?.inherited &&
      info?.plannedCompletionAt &&
      new Date(info.plannedCompletionAt).getTime() > new Date(inherited.effectiveDueAt).getTime()
    ) {
      conflicts.push({
        type: 'dependency',
        taskId: task.id,
        severity: 'warning',
        message: `"${task.title}" finishes after ${formatDateTime(inherited.effectiveDueAt)}, the time it needs to be done so the tasks that wait on it stay on time.`,
      });
    }
  }

  for (const item of unscheduled) {
    conflicts.push({
      type: 'unscheduled',
      taskId: item.taskId,
      severity: 'critical',
      message: `"${item.title}" has ${formatHours(item.minutes / 60)} of work with no free study slot before its deadline.`,
    });
  }

  const deduped = new Map<string, ScheduleConflict>();
  for (const conflict of conflicts) {
    const key = `${conflict.type}:${conflict.taskId ?? ''}:${conflict.message}`;
    if (!deduped.has(key)) deduped.set(key, conflict);
  }
  return Array.from(deduped.values());
}

/**
 * Chronological, dependency-aware, deadline-aware greedy scheduler.
 *
 * Both Learnova and the EDF baseline use this same scheduler. The only
 * difference between the two conditions is the priority score handed in via
 * `priorityById`, which isolates the effect of the prioritisation rule.
 *
 * Design rules, applied to both conditions:
 *  - Time moves forward. A study slot can never be filled with work on a task
 *    whose prerequisite only finishes later.
 *  - Work is allocated in study-sized chunks, so a short urgent task is not
 *    starved by a long task.
 *  - A task is only started when the remaining capacity before its deadline
 *    is enough to finish it (admission control). This stops a hopeless task
 *    from consuming time that could complete other work.
 *  - Prerequisites must be finished before a dependent task is started.
 */
export function generateSchedule(
  tasks: EngineTask[],
  availability: AvailabilitySlot[],
  priorityById: Map<number, number>,
  config: EngineConfig,
  now: Date,
  deadlines: Map<number, DeadlineInfo> = new Map(),
): SchedulerOutput {
  const active = tasks
    .filter((task) => task.status !== 'completed' && task.remainingHours > 0)
    .map((task) => ({ ...task }));

  const horizonEnd = addLocalDays(startOfLocalDay(now), Math.max(1, config.horizonDays));
  const freeIntervals = expandAvailability(availability, now, horizonEnd);

  const sessions: ScheduledSession[] = [];
  const taskInfo = new Map<number, ScheduledTaskInfo>();
  const unscheduled: UnscheduledTask[] = [];
  const completedIds = new Set<number>(
    tasks.filter((t) => t.status === 'completed' || t.remainingHours <= 0).map((t) => t.id),
  );

  const remainingMinutes = new Map<number, number>();
  for (const task of active) {
    remainingMinutes.set(task.id, Math.max(0, Math.round(task.remainingHours * 60)));
    taskInfo.set(task.id, {
      task,
      score: priorityById.get(task.id) ?? 0,
      plannedCompletionAt: null,
      scheduledMinutes: 0,
    });
  }

  const minChunk = Math.max(10, config.minSessionMinutes);
  const effectiveDeadlineMs = (task: EngineTask): number => {
    const own = new Date(task.dueAt).getTime();
    if (config.strategy === 'edf') return own;
    const inherited = deadlines.get(task.id);
    return inherited ? Math.min(own, new Date(inherited.effectiveDueAt).getTime()) : own;
  };

  const pickTask = (candidates: EngineTask[]): EngineTask =>
    [...candidates].sort((a, b) => {
      const scoreDiff = (priorityById.get(b.id) ?? 0) - (priorityById.get(a.id) ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
    })[0];

  const maxIterations = active.length * 1000 + 1000;
  let iterations = 0;

  while (freeIntervals.length > 0 && iterations < maxIterations) {
    iterations += 1;
    const interval = freeIntervals[0];

    const eligible = active.filter(
      (task) =>
        (remainingMinutes.get(task.id) ?? 0) > 0 &&
        task.dependencies.every((dep) => dep.completed || completedIds.has(dep.taskId)),
    );
    if (eligible.length === 0) break;

    // Admission control: only start work that can still be finished before its
    // deadline using the capacity that is actually left.
    const feasible = eligible.filter((task) => {
      const deadline = effectiveDeadlineMs(task);
      const capacity = availableMinutes(freeIntervals, now, new Date(deadline));
      return capacity >= (remainingMinutes.get(task.id) ?? 0);
    });
    if (feasible.length === 0) break;

    const task = pickTask(feasible);
    const deadline = effectiveDeadlineMs(task);
    const usableEnd = Math.min(interval.end, deadline);
    const available = Math.round((usableEnd - interval.start) / MINUTE_MS);

    if (available < Math.min(minChunk, remainingMinutes.get(task.id) ?? 0)) {
      // This slot is too short for the chosen task; move past it.
      freeIntervals.shift();
      continue;
    }

    const chunk = Math.min(
      remainingMinutes.get(task.id) ?? 0,
      available,
      config.sessionMinutes,
    );
    if (chunk <= 0) {
      freeIntervals.shift();
      continue;
    }

    const start = interval.start;
    const end = start + chunk * MINUTE_MS;
    sessions.push({
      taskId: task.id,
      assignmentId: task.assignmentId,
      title: task.title,
      courseName: task.courseName,
      startAt: new Date(start).toISOString(),
      endAt: new Date(end).toISOString(),
      minutes: chunk,
    });

    const info = taskInfo.get(task.id);
    if (info) {
      info.scheduledMinutes += chunk;
      info.plannedCompletionAt = new Date(end).toISOString();
    }

    remainingMinutes.set(task.id, (remainingMinutes.get(task.id) ?? 0) - chunk);
    if ((remainingMinutes.get(task.id) ?? 0) <= 0) {
      completedIds.add(task.id);
    }

    if (end >= interval.end) {
      freeIntervals.shift();
    } else {
      interval.start = end;
    }
  }

  for (const task of active) {
    const left = remainingMinutes.get(task.id) ?? 0;
    if (left > 0) unscheduled.push({ taskId: task.id, title: task.title, minutes: left });
  }

  sessions.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const plannedCompletion: Record<number, string | null> = {};
  for (const [taskId, info] of taskInfo.entries()) {
    plannedCompletion[taskId] = info.plannedCompletionAt;
  }

  const conflicts = buildConflicts(tasks, unscheduled, taskInfo, now, deadlines);
  const feasibility = conflicts.some((conflict) => conflict.severity === 'critical')
    ? 'infeasible'
    : conflicts.length > 0
      ? 'tight'
      : 'feasible';
  const totalScheduledMinutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
  const summary =
    feasibility === 'feasible'
      ? `Everything fits: ${sessions.length} study session${sessions.length === 1 ? '' : 's'}${sessions.length > 0 ? ` (${formatHours(totalScheduledMinutes / 60)})` : ''} planned before the deadlines.`
      : feasibility === 'tight'
        ? `It fits, but barely: ${sessions.length} session${sessions.length === 1 ? '' : 's'} planned, with ${conflicts.length} warning${conflicts.length === 1 ? '' : 's'} to check.`
        : `Some work won't fit: ${formatHours(unscheduled.reduce((sum, item) => sum + item.minutes, 0) / 60)} of work has no free study slot before its deadline.`;

  return {
    plan: {
      sessions,
      unscheduled,
      conflicts,
      feasibility,
      totalScheduledMinutes,
      plannedCompletion,
      summary,
    },
    taskInfo,
  };
}
