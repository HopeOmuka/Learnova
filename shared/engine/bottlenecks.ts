import type { AvailabilitySlot, BottleneckWindow, EngineTask } from './types';
import { availableMinutes, expandAvailability, round } from './time';

export function detectBottlenecks(
  tasks: EngineTask[],
  availability: AvailabilitySlot[],
  now: Date,
): BottleneckWindow[] {
  const active = tasks
    .filter((task) => task.status !== 'completed' && task.remainingHours > 0)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

  const windows: BottleneckWindow[] = [];
  const seen = new Set<string>();

  for (const task of active) {
    const end = new Date(task.dueAt);
    if (end.getTime() <= now.getTime()) continue;
    const intervals = expandAvailability(availability, now, end);
    const availableHours = round(availableMinutes(intervals, now, end) / 60, 2);
    const dueTasks = active.filter((candidate) => new Date(candidate.dueAt).getTime() <= end.getTime());
    const demandHours = round(dueTasks.reduce((sum, candidate) => sum + candidate.remainingHours, 0), 2);
    const deficitHours = round(demandHours - availableHours, 2);
    if (deficitHours <= 0.01) continue;

    const key = `${end.toISOString()}|${demandHours}|${availableHours}`;
    if (seen.has(key)) continue;
    seen.add(key);

    windows.push({
      startAt: now.toISOString(),
      endAt: end.toISOString(),
      availableHours,
      demandHours,
      deficitHours,
      severity: round(deficitHours / Math.max(demandHours, 0.25), 4),
      taskIds: dueTasks.map((candidate) => candidate.id),
      taskTitles: dueTasks.map((candidate) => candidate.title),
    });
  }

  return windows.sort((a, b) => b.deficitHours - a.deficitHours || new Date(a.endAt).getTime() - new Date(b.endAt).getTime());
}

/**
 * How strongly one task participates in the worst bottleneck window that
 * contains it, in [0, 1]: the share of the window's deficit attributable to
 * this task's remaining work.
 */
export function bottleneckContribution(
  task: EngineTask,
  windows: BottleneckWindow[],
): { contribution: number; window: BottleneckWindow | null } {
  let best = 0;
  let bestWindow: BottleneckWindow | null = null;
  for (const window of windows) {
    if (!window.taskIds.includes(task.id)) continue;
    const contribution = Math.min(1, Math.max(0, window.deficitHours / Math.max(task.remainingHours, 0.25)));
    if (contribution > best) {
      best = contribution;
      bestWindow = window;
    }
  }
  return { contribution: round(best, 4), window: bestWindow };
}
