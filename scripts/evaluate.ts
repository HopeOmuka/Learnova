/**
 * Reproducible evaluation harness for the KSEF project.
 *
 * Runs the Learnova priority engine against an earliest-deadline-first (EDF)
 * baseline on the same synthetic scenarios, then writes machine-readable
 * results for the project report and appendix.
 *
 * Usage:
 *   npm run evaluate
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runEvaluationSuite, runScalability, runWeightSensitivity } from '../shared/engine/comparison.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'ksef', '07_evaluation_data');
fs.mkdirSync(outDir, { recursive: true });
const dataDir = path.resolve(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

// A fixed timestamp makes the run reproducible.
const now = new Date('2026-11-20T08:00:00.000Z');
const suite = runEvaluationSuite(now, { deep: true });
const sensitivity = runWeightSensitivity(now);
const scalability = runScalability(now);

fs.writeFileSync(path.join(outDir, 'evaluation_results.json'), JSON.stringify(suite, null, 2));
if (suite.deep) {
  // Served by /api/evaluation/deep so the app can show the closed-loop
  // results without paying for the simulation on every request.
  fs.writeFileSync(path.join(dataDir, 'evaluation-deep.json'), JSON.stringify({ generatedAt: suite.generatedAt, ...suite.deep }, null, 2));
}

const header = [
  'scenario',
  'kind',
  'method',
  'tasks',
  'on_time',
  'on_time_rate',
  'missed',
  'missed_rate',
  'completed_tasks',
  'unscheduled_hours',
  'dependency_violations',
  'blocked_first_recommendation',
  'prerequisite_on_time_rate',
  'workload_balance_sd',
  'utilisation',
  'latency_ms',
  'weighted_tardiness_hours',
  'mean_lateness_hours',
];
const rows: string[] = [header.join(',')];
for (const result of suite.results) {
  for (const method of ['learnova', 'edf'] as const) {
    const m = result[method];
    rows.push([
      JSON.stringify(result.scenario.name),
      result.scenario.kind,
      method,
      m.tasks,
      m.onTime,
      m.onTimeRate,
      m.missed,
      m.missedRate,
      m.completedTasks,
      m.unscheduledHours,
      m.dependencyViolations,
      m.blockedFirstRecommendation,
      m.prerequisiteOnTimeRate,
      m.workloadBalance,
      m.utilization,
      m.latencyMs,
      m.weightedTardinessHours,
      m.meanLatenessHours,
    ].join(','));
  }
}
fs.writeFileSync(path.join(outDir, 'evaluation_results.csv'), rows.join('\n') + '\n');

fs.writeFileSync(
  path.join(outDir, 'weight_sensitivity.csv'),
  ['profile,urgency,workload,dependency,bottleneck,on_time_rate,blocked_first_rate,tardiness_hours',
    ...sensitivity.map((r) =>
      [r.profile, r.weights.urgency, r.weights.workload, r.weights.dependency, r.weights.bottleneck, r.onTimeRate, r.blockedRate, r.tardiness].join(','),
    )].join('\n') + '\n',
);

fs.writeFileSync(
  path.join(outDir, 'scalability.csv'),
  ['tasks,learnova_ms,edf_ms', ...scalability.map((r) => [r.tasks, r.learnovaMs, r.edfMs].join(','))].join('\n') + '\n',
);

const summary = [
  '# Learnova vs EDF - evaluation summary',
  '',
  `Generated: ${suite.generatedAt}`,
  `Randomised replications: ${suite.aggregate.replications}`,
  '',
  '## Fixed scenarios',
  '',
  '| Scenario | Learnova on-time | EDF on-time | Learnova dep. violations | EDF dep. violations |',
  '|---|---|---|---|---|',
  ...suite.results.map((r) =>
    `| ${r.scenario.name} | ${(r.learnova.onTimeRate * 100).toFixed(1)}% | ${(r.edf.onTimeRate * 100).toFixed(1)}% | ${r.learnova.dependencyViolations} | ${r.edf.dependencyViolations} |`,
  ),
  '',
  '## Paired comparison across all runs',
  '',
  '| Measure | Learnova | EDF | Difference | p-value | Better |',
  '|---|---|---|---|---|---|',
  ...suite.comparison.map((c) =>
    `| ${c.label} | ${c.learnovaMean} | ${c.edfMean} | ${c.difference} | ${c.pValue} | ${c.better} |`,
  ),
  '',
  '## Closed-loop term simulation',
  '',
  '| Blocked-pick cost | Learnova on-time | EDF on-time | p | Learnova blocked | EDF blocked | p |',
  '|---|---|---|---|---|---|---|',
  ...(suite.deep?.closedLoop ?? []).map((run) =>
    `| ${run.blockedCostMinutes} min | ${(run.onTimeLearnova * 100).toFixed(1)}% | ${(run.onTimeEdf * 100).toFixed(1)}% | ${run.pOnTime} | ${(run.blockedLearnova * 100).toFixed(1)}% | ${(run.blockedEdf * 100).toFixed(1)}% | ${run.pBlocked} |`,
  ),
  '',
  '## Uncertainty calibration (forecast vs harsher reality)',
  '',
  suite.deep
    ? `Brier score: ${suite.deep.calibration.brier} over ${suite.deep.calibration.predictions} forecasts (forecast sigma ${suite.deep.calibration.forecastSigma}, realized sigma ${suite.deep.calibration.realizedSigma}).`
    : 'Not run.',
  '',
  ...(suite.deep?.calibration.bins ?? []).map((bin) => `- ${bin.lower.toFixed(1)}-${bin.upper.toFixed(1)}: predicted ${bin.predicted}, observed ${bin.observed} (n=${bin.count})`),
  '',
  '## Weight sensitivity',
  '',
  '| Profile | On-time | Blocked first | Tardiness |',
  '|---|---|---|---|',
  ...sensitivity.map((r) => `| ${r.profile} | ${(r.onTimeRate * 100).toFixed(1)}% | ${(r.blockedRate * 100).toFixed(1)}% | ${r.tardiness} |`),
  '',
  '## Scalability (median latency)',
  '',
  '| Tasks | Learnova (ms) | EDF (ms) |',
  '|---|---|---|',
  ...scalability.map((r) => `| ${r.tasks} | ${r.learnovaMs} | ${r.edfMs} |`),
  '',
  '## Notes',
  '',
  ...suite.notes.map((n) => `- ${n}`),
  ...(suite.deep?.notes ?? []).map((n) => `- ${n}`),
  '',
].join('\n');
fs.writeFileSync(path.join(outDir, 'evaluation_summary.md'), summary);

console.log(summary);
console.log(`Wrote results to ${outDir}`);
