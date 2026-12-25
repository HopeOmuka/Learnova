import type { FactorKey, Feasibility, RiskLevel } from '@shared/engine';

/** Friendly label for a risk level when only the internal key is available. */
export const RISK_LABEL: Record<RiskLevel, string> = {
  overdue: 'Overdue',
  critical: 'At risk',
  high: 'Tight',
  medium: 'Watch',
  low: 'Comfortable',
  safe: 'On track',
};

export function riskFallbackLabel(level: string | undefined): string {
  if (!level) return '';
  return RISK_LABEL[level as RiskLevel] ?? level;
}

/** Friendly name, icon and colour for each of the four checks behind the score. */
export const FACTOR_UI: Record<FactorKey, { icon: string; color: string; short: string }> = {
  urgency: { icon: 'bi-clock', color: '#0ea5a4', short: 'Deadline' },
  workload: { icon: 'bi-hourglass-split', color: '#2563eb', short: 'Workload' },
  dependency: { icon: 'bi-link-45deg', color: '#d97706', short: 'Unlocks work' },
  bottleneck: { icon: 'bi-cone-striped', color: '#7c3aed', short: 'Crowded time' },
};

export type PlanTone = 'good' | 'warn' | 'bad';

/** Feasibility in words a student can act on, with the internal value kept in a hint. */
export function feasibilityMeta(feasibility: Feasibility): { label: string; tone: PlanTone; hint: string } {
  if (feasibility === 'feasible') {
    return {
      label: 'Everything fits',
      tone: 'good',
      hint: 'Every piece of work has a free study slot before its deadline.',
    };
  }
  if (feasibility === 'tight') {
    return {
      label: 'Fits, but barely',
      tone: 'warn',
      hint: 'All the work fits, but there are warnings worth checking on the Calendar page.',
    };
  }
  return {
    label: "Doesn't fit yet",
    tone: 'bad',
    hint: 'Some work has no free study slot before its deadline. Add study time, or check the hours in Assignments.',
  };
}

export type ConfidenceTone = 'good' | 'mid' | 'low';

/** Colour band for an on-time probability, matching the plain labels in the engine. */
export function confidenceTone(probability: number): ConfidenceTone {
  if (probability >= 0.75) return 'good';
  if (probability >= 0.4) return 'mid';
  return 'low';
}

/** "48 what-if runs" wording for the uncertainty pill. */
export function whatIfTitle(percent: number, samples: number): string {
  return `${percent}% of ${samples} what-if runs finished this before its deadline.`;
}
