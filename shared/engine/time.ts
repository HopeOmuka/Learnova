export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

export interface Interval {
  start: number;
  end: number;
}

export interface WeeklySlot {
  weekday: number;
  startMinute: number;
  endMinute: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function startOfLocalDay(input: Date): Date {
  return new Date(input.getFullYear(), input.getMonth(), input.getDate(), 0, 0, 0, 0);
}

export function addLocalDays(input: Date, days: number): Date {
  const next = new Date(input);
  next.setDate(next.getDate() + days);
  return next;
}

export function atLocalMinute(day: Date, minutes: number): Date {
  const next = startOfLocalDay(day);
  next.setMinutes(minutes);
  return next;
}

export function dateKey(input: Date): string {
  const year = input.getFullYear();
  const month = String(input.getMonth() + 1).padStart(2, '0');
  const day = String(input.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shortDayLabel(input: Date): string {
  return input.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
}

export function hoursUntil(iso: string, now: Date): number {
  return (new Date(iso).getTime() - now.getTime()) / HOUR_MS;
}

export function minutesBetween(start: number, end: number): number {
  return Math.max(0, Math.round((end - start) / MINUTE_MS));
}

export function formatHours(hours: number): string {
  if (!Number.isFinite(hours)) return '—';
  if (hours === 0) return '0h';
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  return minutes > 0 ? `${whole}h ${minutes}m` : `${whole}h`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function mergeIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Interval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i];
    const last = merged[merged.length - 1];
    if (current.start <= last.end) {
      last.end = Math.max(last.end, current.end);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

/**
 * Expands a weekly availability template into concrete local-time intervals.
 * The resulting intervals are clipped to [from, to].
 */
export function expandAvailability(
  slots: WeeklySlot[],
  from: Date,
  to: Date,
): Interval[] {
  if (to.getTime() <= from.getTime()) return [];
  const intervals: Interval[] = [];
  const firstDay = startOfLocalDay(from);
  const lastDay = startOfLocalDay(to);
  const cursor = new Date(firstDay);

  while (cursor.getTime() <= lastDay.getTime()) {
    const weekday = cursor.getDay();
    for (const slot of slots) {
      if (slot.weekday !== weekday) continue;
      const start = Math.max(atLocalMinute(cursor, slot.startMinute).getTime(), from.getTime());
      const end = Math.min(atLocalMinute(cursor, slot.endMinute).getTime(), to.getTime());
      if (end - start >= MINUTE_MS) {
        intervals.push({ start, end });
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return mergeIntervals(intervals);
}

export function availableMinutes(
  intervals: Interval[],
  from: Date,
  to: Date,
): number {
  const start = from.getTime();
  const end = to.getTime();
  let total = 0;
  for (const interval of intervals) {
    const overlap = Math.min(interval.end, end) - Math.max(interval.start, start);
    if (overlap > 0) total += overlap;
  }
  return Math.round(total / MINUTE_MS);
}

export function subtractInterval(intervals: Interval[], used: Interval): Interval[] {
  const next: Interval[] = [];
  for (const interval of intervals) {
    if (used.end <= interval.start || used.start >= interval.end) {
      next.push(interval);
      continue;
    }
    if (used.start > interval.start) {
      next.push({ start: interval.start, end: Math.min(used.start, interval.end) });
    }
    if (used.end < interval.end) {
      next.push({ start: Math.max(used.end, interval.start), end: interval.end });
    }
  }
  return next.filter((interval) => interval.end > interval.start);
}

export function isOverdue(dueAt: string, now: Date): boolean {
  return new Date(dueAt).getTime() < now.getTime();
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}
