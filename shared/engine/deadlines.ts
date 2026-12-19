import type { EngineTask } from './types';
import { HOUR_MS, round } from './time';

/**
 * Deadline inheritance for dependency chains.
 *
 * A prerequisite is only useful if it finishes early enough for its successors
 * to finish by their own deadlines. For every task we therefore compute an
 * "effective deadline": the earlier of its own deadline and the latest moment
 * it can finish without making a downstream task late.
 *
 * The rule is applied backwards along each dependency edge:
 *
 *   effectiveDue(predecessor) <= effectiveDue(successor) - remaining(successor)
 *
 * This is a conservative heuristic: when one predecessor feeds several
 * successors, the predecessor is pulled towards the earliest of them. It never
 * extends a deadline, only shortens it, so it cannot hide a real deadline.
 */
export interface DeadlineInfo {
  /** ISO timestamp: the moment this task should be finished by. */
  effectiveDueAt: string;
  /** True when the effective deadline is earlier than the task's own deadline. */
  inherited: boolean;
  /** How many hours earlier than its own deadline the task must finish. */
  pulledForwardHours: number;
  /** Number of tasks that transitively depend on this one. */
  downstreamCount: number;
  /** Remaining work (hours) on the longest downstream chain, including this task. */
  criticalPathHours: number;
}

export function computeDeadlineInfo(tasks: EngineTask[], now: Date): Map<number, DeadlineInfo> {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const successors = new Map<number, number[]>();

  for (const task of tasks) {
    for (const dep of task.dependencies) {
      if (!byId.has(dep.taskId) || dep.taskId === task.id) continue;
      const list = successors.get(dep.taskId) ?? [];
      if (!list.includes(task.id)) list.push(task.id);
      successors.set(dep.taskId, list);
    }
  }

  // Reverse topological order. Cycles are tolerated: a node already on the
  // current path is treated as a back-edge and ignored.
  const order: number[] = [];
  const state = new Map<number, 0 | 1 | 2>();
  const visit = (id: number) => {
    const current = state.get(id) ?? 0;
    if (current !== 0) return;
    state.set(id, 1);
    for (const succ of successors.get(id) ?? []) visit(succ);
    state.set(id, 2);
    order.push(id);
  };
  for (const task of tasks) visit(task.id);

  const effectiveDueMs = new Map<number, number>();
  for (const task of tasks) effectiveDueMs.set(task.id, new Date(task.dueAt).getTime());

  // `order` is post-order, so every successor is processed before its
  // predecessors and already carries its own inherited deadline.
  for (const id of order) {
    const task = byId.get(id);
    if (!task) continue;
    const current = effectiveDueMs.get(id) ?? new Date(task.dueAt).getTime();
    for (const succId of successors.get(id) ?? []) {
      const succ = byId.get(succId);
      if (!succ) continue;
      const succDue = effectiveDueMs.get(succId) ?? new Date(succ.dueAt).getTime();
      const latestStart = succDue - Math.max(0, succ.remainingHours) * HOUR_MS;
      if (latestStart < current) effectiveDueMs.set(id, latestStart);
    }
  }

  const downstream = new Map<number, Set<number>>();
  const critical = new Map<number, number>();
  for (const id of order) {
    const task = byId.get(id);
    if (!task) continue;
    const seen = new Set<number>();
    let longestDownstream = 0;
    for (const succId of successors.get(id) ?? []) {
      seen.add(succId);
      for (const transitive of downstream.get(succId) ?? []) seen.add(transitive);
      longestDownstream = Math.max(longestDownstream, critical.get(succId) ?? 0);
    }
    downstream.set(id, seen);
    critical.set(id, Math.max(0, task.remainingHours) + longestDownstream);
  }

  const result = new Map<number, DeadlineInfo>();
  for (const task of tasks) {
    const own = new Date(task.dueAt).getTime();
    const effective = Math.min(own, effectiveDueMs.get(task.id) ?? own);
    result.set(task.id, {
      effectiveDueAt: new Date(effective).toISOString(),
      inherited: effective < own - 60_000,
      pulledForwardHours: round(Math.max(0, (own - effective) / HOUR_MS), 2),
      downstreamCount: downstream.get(task.id)?.size ?? 0,
      criticalPathHours: round(critical.get(task.id) ?? task.remainingHours, 2),
    });
  }
  return result;
}
