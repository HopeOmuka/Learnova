/**
 * A small info icon that explains a number or a label on hover or keyboard
 * focus. The tooltip text is also exposed to screen readers.
 */
export function InfoHint({ tip, align = 'center' }: { tip: string; align?: 'center' | 'right' }) {
  return (
    <span
      className={`info-hint ${align === 'right' ? 'align-right' : ''}`}
      data-tip={tip}
      tabIndex={0}
      role="note"
      aria-label={tip}
    >
      <i className="bi bi-info-circle" aria-hidden="true" />
    </span>
  );
}
