import { describe, expect, it } from 'vitest';
import { buildCalendarIcs, type IcsDeadline, type IcsSession } from '../src/lib/ics';

const sessions: IcsSession[] = [
  {
    title: 'Research report, part 1',
    courseName: 'Computer Science',
    startAt: '2026-12-30T15:00:00.000Z',
    endAt: '2026-12-30T16:00:00.000Z',
    minutes: 60,
  },
];

const deadlines: IcsDeadline[] = [
  {
    id: 42,
    title: 'Database design task',
    courseName: 'Computer Science',
    dueAt: '2026-12-31T20:00:00.000Z',
    riskLabel: 'Watch',
  },
];

describe('buildCalendarIcs', () => {
  it('wraps events in a VCALENDAR with CRLF line endings', () => {
    const ics = buildCalendarIcs(sessions, deadlines, new Date('2026-12-29T10:00:00.000Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('PRODID:-//Learnova//Study Calendar//EN');
    // Every line break must be CRLF (no bare LF).
    expect(/(^|[^\r])\n/.test(ics)).toBe(false);
    expect((ics.match(/BEGIN:VEVENT/g) || []).length).toBe(2);
    expect((ics.match(/END:VEVENT/g) || []).length).toBe(2);
  });

  it('writes sessions and deadlines with UTC timestamps', () => {
    const ics = buildCalendarIcs(sessions, deadlines, new Date('2026-12-29T10:00:00.000Z')).replace(/\r\n[ \t]/g, '');
    expect(ics).toContain('DTSTAMP:20261229T100000Z');
    expect(ics).toContain('DTSTART:20261230T150000Z');
    expect(ics).toContain('DTEND:20261230T160000Z');
    expect(ics).toContain('SUMMARY:Study: Research report\\, part 1');
    expect(ics).toContain('DESCRIPTION:Course: Computer Science\\nPlanned study session (60 min) from Learnova.');
    expect(ics).toContain('DTSTART:20261231T200000Z');
    expect(ics).toContain('SUMMARY:Due: Database design task');
    expect(ics).toContain('Plan status: Watch\\nAssignment deadline from Learnova.');
  });

  it('skips entries with invalid dates', () => {
    const ics = buildCalendarIcs(
      [{ ...sessions[0], startAt: 'not-a-date' }],
      [{ ...deadlines[0], dueAt: 'also-not-a-date' }],
    );
    expect(ics).not.toContain('BEGIN:VEVENT');
  });

  it('folds long lines at 72 octets and unfolds back to the original text', () => {
    const longTitle = 'A very long assignment title that keeps going and going so folding has to happen more than once in the summary line';
    const ics = buildCalendarIcs([{ ...sessions[0], title: longTitle }], []);
    const lines = ics.split('\r\n').filter(Boolean);
    for (const line of lines) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    }
    const unfolded = ics.replace(/\r\n[ \t]/g, '');
    expect(unfolded).toContain(`SUMMARY:Study: ${longTitle}`);
  });

  it('escapes backslashes, commas, semicolons and newlines in text fields', () => {
    const ics = buildCalendarIcs(
      [{ ...sessions[0], title: 'Read; review, and\\repeat', courseName: 'Maths, unit 1' }],
      [],
    );
    expect(ics).toContain('SUMMARY:Study: Read\\; review\\, and\\\\repeat');
    expect(ics).toContain('DESCRIPTION:Course: Maths\\, unit 1\\nPlanned study session');
  });
});
