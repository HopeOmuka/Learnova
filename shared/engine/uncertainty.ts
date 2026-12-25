import type { AvailabilitySlot, EngineTask, TaskUncertainty, UncertaintyConfig, UncertaintyReport } from './types';
import { HOUR_MS, clamp, round } from './time';
import { lognormal, mulberry32, percentile } from './random';

/**
 * Monte Carlo uncertainty layer.
 *
 * The deterministic plan is a single point estimate: it assumes that each
 * task takes exactly the estimated effort and that every study slot happens.
 * Both assumptions are optimistic. This module re-plans the same workload
 * many times under two stated sources of noise:
 *
 *  - effort overruns: remaining work is multiplied by a log-normal factor
 *    (median 1, shape `effortSigma`), because students systematically
 *    mis-estimate how long work takes;
 *  - interruptions: each availability interval is independently lost with
 *    probability `dropoutProbability`, because some evenings disappear.
 *
 * The output is a per-task on-time probability and a plan-level risk profile,
 * not a promise. The noise model is an explicit assumption, not a claim about
 * real students; the report states it next to every number that depends on it.
 */

export interface PlanOutcome {
  /** Planned completion instant (ms since epoch) per task, or null when unscheduled. */
  completionMs: Map<number, number | null>;
}

export type PlanFn = (tasks: EngineTask[], availability: AvailabilitySlot[]) => PlanOutcome;

export interface SamplePlanInput {
  tasks: EngineTask[];
  availability: AvailabilitySlot[];
  now: Date;
  config: UncertaintyConfig;
  plan: PlanFn;
  /** Effective (dependency-inherited) deadline per task, for the second probability. */
  effectiveDueAt?: Map<number, string>;
  /** Titles for the report; falls back to the task itself. */
  titles?: Map<number, string>;
}

export function samplePlan(input: SamplePlanInput): UncertaintyReport {
  const { tasks, availability, now, config, plan } = input;
  const samples = Math.max(1, Math.floor(config.samples));
  const effortSigma = Math.max(0, config.effortSigma);
  const dropoutProbability = clamp(config.dropoutProbability, 0, 1);
  const rng = mulberry32(config.seed >>> 0);
  const nowMs = now.getTime();

  const active = tasks.filter((task) => task.status !== 'completed' && task.remainingHours > 0);

  const completionByTask = new Map<number, Array<number | null>>(active.map((task) => [task.id, []]));
  const perSampleOnTime: number[] = [];
  const perSampleAllOnTime: number[] = [];
  const perSampleFeasible: number[] = [];
  const perSampleTardiness: number[] = [];

  for (let sample = 0; sample < samples; sample += 1) {
    const perturbed = active.map((task) => ({
      ...task,
      remainingHours: round(
        clamp(task.remainingHours * lognormal(rng, effortSigma), 0.1, Math.max(0.5, task.remainingHours * 6)),
        3,
      ),
    }));
    const perturbedAvailability = availability.filter(() => rng() >= dropoutProbability);
    const outcome = plan(perturbed, perturbedAvailability);

    let onTimeCount = 0;
    let allOnTime = true;
    let feasible = true;
    let totalTardiness = 0;

    for (const task of active) {
      const completion = outcome.completionMs.get(task.id) ?? null;
      completionByTask.get(task.id)?.push(completion);
      const ownDue = new Date(task.dueAt).getTime();
      const effectiveDue = new Date(input.effectiveDueAt?.get(task.id) ?? task.dueAt).getTime();
      if (completion === null) {
        feasible = false;
        allOnTime = false;
        // Outstanding work is the honest lower bound on lateness.
        totalTardiness += task.remainingHours;
        continue;
      }
      totalTardiness += Math.max(0, completion - ownDue) / HOUR_MS;
      if (completion <= ownDue) onTimeCount += 1;
      else allOnTime = false;
      if (completion > effectiveDue) allOnTime = false;
    }

    perSampleOnTime.push(active.length > 0 ? onTimeCount / active.length : 1);
    perSampleAllOnTime.push(allOnTime ? 1 : 0);
    perSampleFeasible.push(feasible ? 1 : 0);
    perSampleTardiness.push(totalTardiness);
  }

  const taskReports: TaskUncertainty[] = active.map((task) => {
    const completions = completionByTask.get(task.id) ?? [];
    const ownDue = new Date(task.dueAt).getTime();
    const effectiveDue = new Date(input.effectiveDueAt?.get(task.id) ?? task.dueAt).getTime();
    const finite = completions.filter((value): value is number => value !== null).sort((a, b) => a - b);
    const onTime = completions.filter((value) => value !== null && value <= ownDue).length;
    const effectiveOnTime = completions.filter((value) => value !== null && value <= effectiveDue).length;
    const unscheduled = completions.filter((value) => value === null).length;
    const tardiness = completions.reduce<number>((sum, value) => {
      if (value === null) return sum + task.remainingHours;
      return sum + Math.max(0, value - ownDue) / HOUR_MS;
    }, 0);
    return {
      taskId: task.id,
      title: input.titles?.get(task.id) ?? task.title,
      onTimeProbability: round(onTime / samples, 4),
      effectiveOnTimeProbability: round(effectiveOnTime / samples, 4),
      unscheduledProbability: round(unscheduled / samples, 4),
      expectedTardinessHours: round(tardiness / samples, 2),
      medianCompletionHours: finite.length > 0 ? round((percentile(finite, 0.5) - nowMs) / HOUR_MS, 2) : null,
      p90CompletionHours: finite.length > 0 ? round((percentile(finite, 0.9) - nowMs) / HOUR_MS, 2) : null,
    };
  });

  const sortedTardiness = [...perSampleTardiness].sort((a, b) => a - b);
  const worstCount = Math.max(1, Math.round(sortedTardiness.length * 0.05));
  const cvar95 = sortedTardiness.slice(sortedTardiness.length - worstCount).reduce((sum, value) => sum + value, 0) / worstCount;

  const expectedOnTimeRate = round(perSampleOnTime.reduce((sum, value) => sum + value, 0) / samples, 4);
  const probabilityAllOnTime = round(perSampleAllOnTime.reduce((sum, value) => sum + value, 0) / samples, 4);
  const feasibleProbability = round(perSampleFeasible.reduce((sum, value) => sum + value, 0) / samples, 4);
  const expectedTardinessHours = round(perSampleTardiness.reduce((sum, value) => sum + value, 0) / samples, 2);
  const cvar95TardinessHours = round(cvar95, 2);

  const allOnTimePct = Math.round(probabilityAllOnTime * 100);
  let headline: string;
  let advice: string;
  if (active.length === 0) {
    headline = 'There is no active work to test yet.';
    advice = 'Add an assignment or update your progress to see how the plan holds up.';
  } else if (allOnTimePct >= 75) {
    headline = 'Your plan holds up well to a bad week.';
    advice = `In ${allOnTimePct}% of ${samples} simulated weeks — with some work running long and some study slots lost — everything still finished on time.`;
  } else if (allOnTimePct >= 40) {
    headline = 'Your plan survives most bad weeks, but some could slip.';
    advice = `Everything finished on time in ${allOnTimePct}% of ${samples} simulated weeks. A little more free study time would make it sturdier.`;
  } else if (allOnTimePct > 0) {
    headline = 'Your plan is fragile if anything runs over.';
    advice = `Everything finished on time in only ${allOnTimePct}% of ${samples} simulated weeks. More free study time, or starting earlier, would make it sturdier.`;
  } else {
    headline = 'Your plan does not survive a bad week as it stands.';
    advice = `In none of the ${samples} simulated weeks did everything finish on time. More free study time, or starting earlier, would help.`;
  }

  return {
    samples,
    seed: config.seed,
    assumptions: { effortSigma: round(effortSigma, 2), dropoutProbability: round(dropoutProbability, 2) },
    tasks: taskReports,
    plan: {
      expectedOnTimeRate,
      probabilityAllOnTime,
      feasibleProbability,
      expectedTardinessHours,
      cvar95TardinessHours,
      headline,
      advice,
    },
  };
}

export interface CalibrationBin {
  lower: number;
  upper: number;
  predicted: number;
  observed: number;
  count: number;
}

export interface CalibrationReport {
  bins: CalibrationBin[];
  /** Brier score: mean squared error of the probability forecasts (lower is better). */
  brier: number;
  predictions: number;
}

/**
 * Reliability of the on-time probabilities: groups forecasts into bins and
 * compares the mean forecast with the observed frequency. The caller is
 * expected to generate the outcomes with a *different* (harsher) noise model
 * than the one used to forecast, so this measures robustness to model
 * mismatch rather than re-checking the sampler against itself.
 */
export function calibrationReport(predictions: number[], outcomes: number[], binCount = 5): CalibrationReport {
  const n = Math.min(predictions.length, outcomes.length);
  const bins: CalibrationBin[] = Array.from({ length: binCount }, (_, index) => ({
    lower: index / binCount,
    upper: (index + 1) / binCount,
    predicted: 0,
    observed: 0,
    count: 0,
  }));
  let squaredError = 0;
  for (let i = 0; i < n; i += 1) {
    const p = clamp(predictions[i], 0, 1);
    const y = outcomes[i] ? 1 : 0;
    squaredError += (p - y) ** 2;
    const index = Math.min(binCount - 1, Math.floor(p * binCount));
    const bin = bins[index];
    bin.predicted += p;
    bin.observed += y;
    bin.count += 1;
  }
  for (const bin of bins) {
    if (bin.count > 0) {
      bin.predicted = round(bin.predicted / bin.count, 4);
      bin.observed = round(bin.observed / bin.count, 4);
    }
  }
  return { bins, brier: n > 0 ? round(squaredError / n, 4) : 0, predictions: n };
}
