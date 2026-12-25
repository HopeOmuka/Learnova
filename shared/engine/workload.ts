import type { EngineTask, WorkloadSummary } from './types';
import {
  addLocalDays,
  availableMinutes,
  dateKey,
  expandAvailability,
  formatHours,
  hoursUntil,
  round,
  shortDayLabel,
  startOfLocalDay,
} from './time';
import type { AvailabilitySlot } from './types';

export function buildWorkloadSummary(
  tasks: EngineTask[],
  availability: AvailabilitySlot[],
  now: Date,
  horizonDays = 14,
): WorkloadSummary {
  const active = tasks.filter((task) => task.status !== 'completed' && task.remainingHours > 0);
  const completed = tasks.filter((task) => task.status === 'completed' || task.remainingHours <= 0);
  const overdueTasks = active.filter((task) => new Date(task.dueAt).getTime() < now.getTime()).length;

  const totalRemainingHours = round(active.reduce((sum, task) => sum + task.remainingHours, 0), 2);

  const start = startOfLocalDay(now);
  const horizonEnd = addLocalDays(start, horizonDays);
  const intervals = expandAvailability(availability, now, horizonEnd);

  const nextDeadlineTask = [...active].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())[0] ?? null;
  const nextDeadline = nextDeadlineTask
    ? {
        taskId: nextDeadlineTask.id,
        title: nextDeadlineTask.title,
        dueAt: nextDeadlineTask.dueAt,
        hoursUntil: round(hoursUntil(nextDeadlineTask.dueAt, now), 2),
      }
    : null;

  const availableHours7d = round(availableMinutes(intervals, now, addLocalDays(now, 7)) / 60, 2);
  const availableHours14d = round(availableMinutes(intervals, now, addLocalDays(now, 14)) / 60, 2);
  const availableHoursBeforeNextDeadline = nextDeadlineTask
    ? round(availableMinutes(intervals, now, new Date(nextDeadlineTask.dueAt)) / 60, 2)
    : availableHours14d;

  const daily = Array.from({ length: horizonDays }, (_, index) => {
    const day = addLocalDays(start, index);
    const dayEnd = addLocalDays(day, 1);
    const from = index === 0 ? now : day;
    const capacityHours = round(availableMinutes(intervals, from, dayEnd) / 60, 2);
    const dueHours = round(
      active
        .filter((task) => {
          const due = new Date(task.dueAt);
          return due >= day && due < dayEnd;
        })
        .reduce((sum, task) => sum + task.remainingHours, 0),
      2,
    );
    return {
      date: dateKey(day),
      label: shortDayLabel(day),
      capacityHours,
      scheduledHours: 0,
      dueHours,
    };
  });

  return {
    totalRemainingHours,
    activeTasks: active.length,
    completedTasks: completed.length,
    overdueTasks,
    availableHours7d,
    availableHours14d,
    availableHoursBeforeNextDeadline,
    nextDeadline,
    daily,
  };
}

export function summarizeWorkload(workload: WorkloadSummary): string {
  if (workload.activeTasks === 0) {
    return 'No active tasks — nothing is waiting to be done.';
  }
  const pressure = workload.availableHours7d - workload.totalRemainingHours;
  const pressureText =
    pressure >= 0
      ? `you have ${formatHours(pressure)} of spare study time in the next 7 days`
      : `you are ${formatHours(Math.abs(pressure))} short of study time in the next 7 days`;
  const next = workload.nextDeadline
    ? `Next deadline: "${workload.nextDeadline.title}" in ${formatHours(Math.max(0, workload.nextDeadline.hoursUntil))}.`
    : 'No upcoming deadline.';
  return `${workload.activeTasks} active task${workload.activeTasks === 1 ? ' needs' : 's need'} ${formatHours(workload.totalRemainingHours)} of work; ${pressureText}. ${next}`;
}
