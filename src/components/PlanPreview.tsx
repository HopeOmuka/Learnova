/**
 * Animated product preview for the sign-in page: a miniature of the plan
 * card, with factor bars that grow in and floating chips. Pure CSS animation,
 * no images, and hidden from screen readers because it is decorative.
 */
export function PlanPreview() {
  const factors: Array<[string, number, string]> = [
    ['Deadline pressure', 88, 'teal'],
    ['Amount of work', 71, 'blue'],
    ['Unlocks other work', 54, 'amber'],
    ['Crowded study time', 32, 'violet'],
  ];
  const strengthWord = (value: number) => (value >= 70 ? 'Strong' : value >= 40 ? 'Moderate' : 'Small');
  return (
    <div className="plan-preview" aria-hidden="true">
      <div className="pp-window">
        <div className="pp-bar">
          <span className="pp-dots"><i /><i /><i /></span>
          <span className="pp-url">learnova · my plan</span>
        </div>
        <div className="pp-head">
          <div>
            <div className="pp-kicker">Next up · #1</div>
            <div className="pp-title">Biology practical report</div>
            <div className="pp-meta">due Fri 16:00 · 2.5h left · unlocks 1 task</div>
          </div>
          <div className="pp-score">82<span>/100</span></div>
        </div>
        <div className="pp-factors">
          {factors.map(([label, value, tone], index) => (
            <div className="pp-factor" key={label}>
              <span>{label}</span>
              <div className="pp-bar-track">
                <i className={`pp-fill ${tone}`} style={{ width: `${value}%`, animationDelay: `${180 + index * 140}ms` }} />
              </div>
              <b>{strengthWord(value)}</b>
            </div>
          ))}
        </div>
        <div className="pp-foot">
          <span className="pp-chip ok">✓ 87% on time</span>
          <span className="pp-chip">Why this? →</span>
        </div>
      </div>
      <div className="pp-float pp-float-a">
        <span className="pp-float-icon">✓</span>
        <span><strong>Draft ready</strong><small>unlocks the final report</small></span>
      </div>
      <div className="pp-float pp-float-b">
        <span className="pp-float-icon clock">◷</span>
        <span><strong>2 free hours tonight</strong><small>18:00 – 20:00</small></span>
      </div>
    </div>
  );
}
