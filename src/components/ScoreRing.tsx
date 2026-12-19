export function ScoreRing({ score }: { score: number }) {
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100);
  return (
    <svg className="score-ring" width="52" height="52" viewBox="0 0 52 52" aria-label={`Priority ${Math.round(score)} out of 100`}>
      <circle cx="26" cy="26" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="5" />
      <circle
        cx="26" cy="26" r={radius} fill="none" stroke="url(#scoreGradient)" strokeWidth="5"
        strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset}
        transform="rotate(-90 26 26)"
      />
      <defs>
        <linearGradient id="scoreGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#0ea5a4" />
        </linearGradient>
      </defs>
      <text x="26" y="30" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0f172a">{Math.round(score)}</text>
    </svg>
  );
}
