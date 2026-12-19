import type { ComparisonStat } from './types';
import { round } from './time';

/**
 * Statistics used by every experiment in the project: the one-shot benchmark,
 * the uncertainty calibration check and the closed-loop term simulation.
 * Keeping them in one module means all reported p-values come from exactly the
 * same two-tailed paired t-test implementation.
 */

export function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function logGamma(x: number): number {
  const cof = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j += 1) {
    y += 1;
    ser += cof[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function regularizedBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Two-tailed paired t-test p-value. */
export function pairedPValue(differences: number[]): number {
  const n = differences.length;
  if (n < 2) return 1;
  const m = mean(differences);
  const variance = differences.reduce((sum, value) => sum + (value - m) ** 2, 0) / (n - 1);
  if (variance <= 1e-12) return m === 0 ? 1 : 0;
  const t = m / Math.sqrt(variance / n);
  const df = n - 1;
  return round(regularizedBeta(df / (df + t * t), df / 2, 0.5), 4);
}

/** Paired comparison of two conditions, reported as a table row. */
export function compare(
  key: string,
  label: string,
  learnovaValues: number[],
  edfValues: number[],
  lowerIsBetter = false,
): ComparisonStat {
  const n = Math.min(learnovaValues.length, edfValues.length);
  const diffs = Array.from({ length: n }, (_, i) => learnovaValues[i] - edfValues[i]);
  const learnovaMean = round(mean(learnovaValues.slice(0, n)), 4);
  const edfMean = round(mean(edfValues.slice(0, n)), 4);
  const difference = round(learnovaMean - edfMean, 4);
  const pValue = pairedPValue(diffs);
  const better: ComparisonStat['better'] =
    Math.abs(difference) < 1e-9 ? 'tie' : lowerIsBetter ? (difference < 0 ? 'learnova' : 'edf') : difference > 0 ? 'learnova' : 'edf';
  return {
    key,
    label,
    learnovaMean,
    edfMean,
    difference,
    pValue,
    significant: pValue < 0.05,
    better,
  };
}
