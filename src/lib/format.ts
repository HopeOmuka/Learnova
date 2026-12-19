export const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function fmtHours(h: number) {
  if (!Number.isFinite(h)) return '—';
  if (Math.abs(h) < 1) return `${Math.round(h * 60)}m`;
  const w = Math.floor(Math.abs(h));
  const m = Math.round((Math.abs(h) - w) * 60);
  return `${h < 0 ? '-' : ''}${w}h${m ? ` ${m}m` : ''}`;
}

export function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function minutesToTime(m: number) {
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}
