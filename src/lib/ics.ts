export interface IcsSession {
  title: string;
  courseName?: string;
  startAt: string;
  endAt: string;
  minutes: number;
}

export interface IcsDeadline {
  id: number;
  title: string;
  courseName?: string;
  dueAt: string;
  riskLabel?: string;
}

function utc(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeText(value: string) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function fold(line: string) {
  // RFC 5545 asks for lines no longer than 75 octets; stay under that with plain characters.
  const chunks: string[] = [];
  let current = '';
  for (const ch of line) {
    if ((current + ch).length > 72) {
      chunks.push(current);
      current = ` ${ch}`;
    } else {
      current += ch;
    }
  }
  chunks.push(current);
  return chunks.join('\r\n');
}

export function buildCalendarIcs(sessions: IcsSession[], deadlines: IcsDeadline[], now = new Date()) {
  const stamp = utc(now);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Learnova//Study Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Learnova study plan',
  ];

  sessions.forEach((session, index) => {
    const start = utc(session.startAt);
    const end = utc(session.endAt);
    if (!start || !end) return;
    const description = [
      session.courseName ? `Course: ${session.courseName}` : '',
      `Planned study session (${session.minutes} min) from Learnova.`,
    ].filter(Boolean).join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:learnova-session-${utc(session.startAt)}-${index}@learnova.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escapeText(`Study: ${session.title}`)}`,
      `DESCRIPTION:${escapeText(description)}`,
      'END:VEVENT',
    );
  });

  deadlines.forEach((deadline) => {
    const startDate = new Date(deadline.dueAt);
    if (Number.isNaN(startDate.getTime())) return;
    const endDate = new Date(startDate.getTime() + 15 * 60000);
    const description = [
      deadline.courseName ? `Course: ${deadline.courseName}` : '',
      deadline.riskLabel ? `Plan status: ${deadline.riskLabel}` : '',
      'Assignment deadline from Learnova.',
    ].filter(Boolean).join('\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:learnova-deadline-${deadline.id}@learnova.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utc(startDate)}`,
      `DTEND:${utc(endDate)}`,
      `SUMMARY:${escapeText(`Due: ${deadline.title}`)}`,
      `DESCRIPTION:${escapeText(description)}`,
      'END:VEVENT',
    );
  });

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function downloadCalendarIcs(sessions: IcsSession[], deadlines: IcsDeadline[]) {
  const ics = buildCalendarIcs(sessions, deadlines);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'learnova-study-plan.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return ics;
}
