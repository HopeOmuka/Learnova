/**
 * Small hand-drawn SVG illustrations for empty states and the tour.
 * They use the product palette and no external assets, so they render
 * offline and scale sharply at any size.
 */

interface IllustrationProps {
  width?: number;
}

export function EmptyTasksIllustration({ width = 140 }: IllustrationProps) {
  return (
    <svg viewBox="0 0 160 110" width={width} role="img" aria-label="An empty checklist">
      <defs>
        <linearGradient id="et-card" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#eff6ff" />
          <stop offset="1" stopColor="#e0f2fe" />
        </linearGradient>
      </defs>
      <rect x="26" y="14" width="108" height="78" rx="12" fill="url(#et-card)" stroke="#bfdbfe" />
      <rect x="38" y="28" width="10" height="10" rx="3" fill="#bfdbfe" />
      <rect x="54" y="30" width="58" height="6" rx="3" fill="#93c5fd" />
      <rect x="38" y="48" width="10" height="10" rx="3" fill="#bfdbfe" />
      <rect x="54" y="50" width="44" height="6" rx="3" fill="#93c5fd" />
      <rect x="38" y="68" width="10" height="10" rx="3" fill="#bfdbfe" />
      <rect x="54" y="70" width="52" height="6" rx="3" fill="#93c5fd" />
      <circle cx="126" cy="82" r="16" fill="#0ea5a4" />
      <path d="M119 82l5 5 9 -10" stroke="#fff" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="30" cy="90" r="4" fill="#fbbf24" />
      <circle cx="140" cy="26" r="3" fill="#93c5fd" />
    </svg>
  );
}

export function EmptyCalendarIllustration({ width = 140 }: IllustrationProps) {
  return (
    <svg viewBox="0 0 160 110" width={width} role="img" aria-label="An empty calendar">
      <rect x="24" y="22" width="112" height="72" rx="12" fill="#f8fafc" stroke="#cbd5e1" />
      <rect x="24" y="22" width="112" height="20" rx="12" fill="#e2e8f0" />
      <rect x="24" y="34" width="112" height="8" fill="#e2e8f0" />
      <rect x="38" y="14" width="6" height="16" rx="3" fill="#94a3b8" />
      <rect x="116" y="14" width="6" height="16" rx="3" fill="#94a3b8" />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={36 + col * 24}
            y={52 + row * 14}
            width="16"
            height="8"
            rx="3"
            fill={row === 1 && col === 2 ? '#99f6e4' : '#e2e8f0'}
          />
        )),
      )}
      <circle cx="132" cy="84" r="12" fill="#2563eb" />
      <path d="M127 84h10M132 79v10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function EmptyBottleneckIllustration({ width = 140 }: IllustrationProps) {
  return (
    <svg viewBox="0 0 160 110" width={width} role="img" aria-label="A balanced workload chart">
      <rect x="24" y="18" width="112" height="74" rx="12" fill="#f8fafc" stroke="#e2e8f0" />
      {[34, 52, 40, 60, 44].map((height, index) => (
        <rect
          key={index}
          x={38 + index * 18}
          y={84 - height}
          width="12"
          height={height}
          rx="4"
          fill={index === 3 ? '#0ea5a4' : '#bfdbfe'}
        />
      ))}
      <line x1="34" y1="84" x2="126" y2="84" stroke="#cbd5e1" strokeWidth="1.5" />
      <circle cx="126" cy="30" r="10" fill="#dcfce7" />
      <path d="M121 30l3.4 3.4 6 -6.4" stroke="#059669" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TourCelebration({ width = 120 }: IllustrationProps) {
  return (
    <svg viewBox="0 0 160 110" width={width} role="img" aria-label="Celebration">
      <circle cx="80" cy="58" r="34" fill="#eff6ff" />
      <path d="M80 34l6.2 13.4 14.6 1.8-10.8 10 2.8 14.4L80 66.8 67.2 73.6l2.8-14.4-10.8-10 14.6-1.8z" fill="#fbbf24" />
      <circle cx="42" cy="30" r="4" fill="#60a5fa" />
      <circle cx="122" cy="36" r="3" fill="#34d399" />
      <circle cx="118" cy="82" r="4" fill="#f472b6" />
      <circle cx="40" cy="76" r="3" fill="#a78bfa" />
      <path d="M30 56c6-4 8-10 8-16M130 60c-6-4-8-10-8-16" stroke="#bfdbfe" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
