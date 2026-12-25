import { describe, expect, it } from 'vitest';
import { analyzeWorkload, DEFAULT_CONFIG, FACTOR_NAME, normalizeConfig } from '../shared/engine/index';
import { randomScenario, runEvaluationSuite } from '../shared/engine/comparison';
import { runTermSimulation } from '../shared/engine/term_simulation';
import type { EngineTask, AvailabilitySlot } from '../shared/engine/types';

const now = new Date('2026-11-26T08:00:00.000Z');
const availability: AvailabilitySlot[] = [
  { weekday: 4, startMinute: 9 * 60, endMinute: 12 * 60 }, // Thu
  { weekday: 5, startMinute: 9 * 60, endMinute: 12 * 60 }, // Fri
  { weekday: 6, startMinute: 10 * 60, endMinute: 13 * 60 }, // Sat
];

function mk(id: number, title: string, dueHours: number, remainingHours: number, deps: number[] = []): EngineTask {
  return {
    id, assignmentId: id, classId: 1, title, description: '', courseName: 'CS',
    dueAt: new Date(now.getTime() + dueHours * 3600000).toISOString(),
    estimatedHours: remainingHours, remainingHours, progress: 0, status: 'not_started',
    dependencies: deps.map(d => ({ taskId: d, title: `Task ${d}`, courseName: 'CS', completed: false, progress: 0, remainingHours: 1, dueAt: new Date(now.getTime() + 24 * 3600000).toISOString() })),
  };
}

describe('Learnova engine', () => {
  it('ranks urgent tasks higher', () => {
    const result = analyzeWorkload({
      now,
      availability,
      tasks: [mk(1, 'Later task', 72, 2), mk(2, 'Urgent task', 6, 2)],
    });
    const urgent = result.tasks.find(t => t.task.id === 2)!;
    const later = result.tasks.find(t => t.task.id === 1)!;
    expect(urgent.priority.score).toBeGreaterThan(later.priority.score);
    expect(urgent.priority.rank).toBeLessThan(later.priority.rank);
  });

  it('detects infeasible bottlenecks when demand exceeds availability', () => {
    const result = analyzeWorkload({
      now,
      availability: [{ weekday: 4, startMinute: 9 * 60, endMinute: 10 * 60 }],
      tasks: [mk(1, 'Big task', 24, 5)],
    });
    expect(result.bottlenecks.length).toBeGreaterThan(0);
    expect(result.schedule.feasibility).toBe('infeasible');
    expect(result.schedule.unscheduled.length).toBeGreaterThan(0);
  });

  it('respects dependencies in scheduling order', () => {
    const result = analyzeWorkload({
      now,
      availability,
      tasks: [mk(1, 'Outline', 48, 2), mk(2, 'Report', 72, 2, [1])],
    });
    const outlineSessions = result.schedule.sessions.filter(s => s.taskId === 1);
    const reportSessions = result.schedule.sessions.filter(s => s.taskId === 2);
    expect(outlineSessions.length).toBeGreaterThan(0);
    expect(reportSessions.length).toBeGreaterThan(0);
    const outlineEnd = Math.max(...outlineSessions.map(s => new Date(s.endAt).getTime()));
    const reportStart = Math.min(...reportSessions.map(s => new Date(s.startAt).getTime()));
    expect(outlineEnd).toBeLessThanOrEqual(reportStart);
  });

  it('runs evaluation suite', () => {
    const suite = runEvaluationSuite(now);
    expect(suite.results.length).toBeGreaterThan(3);
    expect(suite.aggregate.learnovaOnTimeRate).toBeGreaterThanOrEqual(0);
    expect(suite.aggregate.edfOnTimeRate).toBeGreaterThanOrEqual(0);
  });
});

describe('engine invariants', () => {
  it('normalizes weights to sum to one and keeps scores in [0, 100]', () => {
    const config = normalizeConfig({ weights: { urgency: 2, workload: 1, dependency: 1, bottleneck: 0 } });
    const total = config.weights.urgency + config.weights.workload + config.weights.dependency + config.weights.bottleneck;
    expect(total).toBeCloseTo(1, 6);
    expect(DEFAULT_CONFIG.weights.urgency).toBeGreaterThan(0);

    for (let seed = 0; seed < 12; seed += 1) {
      const bundle = randomScenario(3000 + seed, now);
      const result = analyzeWorkload({ tasks: bundle.tasks, availability: bundle.availability, now });
      for (const item of result.tasks) {
        expect(item.priority.score).toBeGreaterThanOrEqual(0);
        expect(item.priority.score).toBeLessThanOrEqual(100);
      }
    }
  });

  it('never extends a deadline through inheritance', () => {
    for (let seed = 0; seed < 12; seed += 1) {
      const bundle = randomScenario(4000 + seed, now);
      const result = analyzeWorkload({ tasks: bundle.tasks, availability: bundle.availability, now });
      for (const item of result.tasks) {
        const own = new Date(item.task.dueAt).getTime();
        const effective = new Date(item.priority.effectiveDueAt ?? item.task.dueAt).getTime();
        expect(effective).toBeLessThanOrEqual(own);
      }
    }
  });

  it('never starts a task before its prerequisite finishes, across 20 random scenarios', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const bundle = randomScenario(5000 + seed, now);
      const result = analyzeWorkload({ tasks: bundle.tasks, availability: bundle.availability, now });
      const completion = new Map<number, number>();
      for (const session of result.schedule.sessions) {
        const previous = completion.get(session.taskId) ?? 0;
        completion.set(session.taskId, Math.max(previous, new Date(session.endAt).getTime()));
      }
      const starts = new Map<number, number>();
      for (const session of result.schedule.sessions) {
        const start = new Date(session.startAt).getTime();
        starts.set(session.taskId, Math.min(starts.get(session.taskId) ?? Infinity, start));
      }
      for (const task of bundle.tasks) {
        const start = starts.get(task.id);
        if (start === undefined) continue;
        for (const dep of task.dependencies) {
          if (dep.completed) continue;
          const depDone = completion.get(dep.taskId);
          if (depDone !== undefined) expect(start).toBeGreaterThanOrEqual(depDone);
        }
      }
    }
  });

  it('emits prerequisites before the tasks they block in the ranking', () => {
    const result = analyzeWorkload({
      now,
      availability,
      tasks: [mk(1, 'Root', 72, 2), mk(2, 'Middle', 48, 2, [1]), mk(3, 'Final', 24, 2, [2])],
    });
    const rank = new Map(result.tasks.map(t => [t.task.id, t.priority.rank]));
    expect(rank.get(1)!).toBeLessThan(rank.get(2)!);
    expect(rank.get(2)!).toBeLessThan(rank.get(3)!);
  });
});

describe('uncertainty layer', () => {
  it('produces probabilities in [0, 1] and is reproducible for a fixed seed', () => {
    const tasks = [mk(1, 'Essay', 48, 3), mk(2, 'Problem set', 30, 2), mk(3, 'Project', 80, 4)];
    const config = { uncertainty: { samples: 24, seed: 5, effortSigma: 0.4, dropoutProbability: 0.2 } };
    const first = analyzeWorkload({ now, availability, tasks, config });
    const second = analyzeWorkload({ now, availability, tasks, config });
    expect(first.uncertainty).toBeDefined();
    expect(JSON.stringify(first.uncertainty)).toBe(JSON.stringify(second.uncertainty));
    for (const task of first.uncertainty!.tasks) {
      expect(task.onTimeProbability).toBeGreaterThanOrEqual(0);
      expect(task.onTimeProbability).toBeLessThanOrEqual(1);
      expect(task.effectiveOnTimeProbability).toBeLessThanOrEqual(task.onTimeProbability + 1e-9);
      expect(task.unscheduledProbability).toBeGreaterThanOrEqual(0);
      expect(task.unscheduledProbability).toBeLessThanOrEqual(1);
    }
    const plan = first.uncertainty!.plan;
    expect(plan.expectedOnTimeRate).toBeGreaterThanOrEqual(0);
    expect(plan.expectedOnTimeRate).toBeLessThanOrEqual(1);
    expect(plan.cvar95TardinessHours).toBeGreaterThanOrEqual(plan.expectedTardinessHours - 1e-9);
  });

  it('is disabled by default and leaves the deterministic plan unchanged', () => {
    const tasks = [mk(1, 'Essay', 48, 3), mk(2, 'Problem set', 30, 2)];
    const plain = analyzeWorkload({ now, availability, tasks });
    const noisy = analyzeWorkload({ now, availability, tasks, config: { uncertainty: { samples: 8, seed: 1, effortSigma: 0.3, dropoutProbability: 0.1 } } });
    expect(plain.uncertainty).toBeUndefined();
    expect(noisy.schedule.sessions.map(s => `${s.taskId}|${s.startAt}|${s.minutes}`)).toEqual(
      plain.schedule.sessions.map(s => `${s.taskId}|${s.startAt}|${s.minutes}`),
    );
  });
});

describe('counterfactual explanations', () => {
  it('explains the top recommendation with bounded, plain-language statements', () => {
    const result = analyzeWorkload({
      now,
      availability,
      tasks: [mk(1, 'Research', 72, 3), mk(2, 'Draft', 48, 2), mk(3, 'Final', 24, 2, [2])],
    });
    const counterfactuals = result.counterfactuals!;
    expect(counterfactuals.topTaskId).toBeGreaterThan(0);
    expect(counterfactuals.flips.length).toBeLessThanOrEqual(3);
    for (const flip of counterfactuals.flips) {
      expect(flip.statement.length).toBeGreaterThan(20);
      expect(flip.statement.endsWith('.')).toBe(true);
    }
    expect(counterfactuals.marginByFactor).toHaveLength(4);
  });

  it('is deterministic', () => {
    const tasks = [mk(1, 'A', 60, 3), mk(2, 'B', 40, 2), mk(3, 'C', 20, 2)];
    const a = analyzeWorkload({ now, availability, tasks });
    const b = analyzeWorkload({ now, availability, tasks });
    expect(JSON.stringify(a.counterfactuals)).toBe(JSON.stringify(b.counterfactuals));
  });
});

describe('plain-language explanation layer', () => {
  it('explains every active task with real numbers and friendly factor names', () => {
    const result = analyzeWorkload({
      now,
      availability,
      tasks: [mk(1, 'Slides', 20, 2), mk(2, 'Outline', 48, 2), mk(3, 'Report', 72, 2, [2])],
      config: { uncertainty: { samples: 16, seed: 9, effortSigma: 0.35, dropoutProbability: 0.15 } },
    });
    expect(result.overview?.steps).toHaveLength(4);
    expect(result.overview!.steps.every(step => step.text.length > 20)).toBe(true);
    for (const item of result.tasks.filter(t => t.task.status !== 'completed')) {
      const explanation = item.explanation!;
      expect(explanation).toBeDefined();
      expect(explanation.headline.length).toBeGreaterThan(20);
      expect(explanation.rankReason.length).toBeGreaterThan(20);
      expect(explanation.nextStep.length).toBeGreaterThan(10);
      expect(explanation.factors).toHaveLength(4);
      expect(explanation.factors.map(f => f.label)).toEqual(Object.values(FACTOR_NAME));
      for (const factor of explanation.factors) {
        expect(factor.level).toBeGreaterThanOrEqual(0);
        expect(factor.level).toBeLessThanOrEqual(1);
        expect(factor.text.length).toBeGreaterThan(10);
        expect(['strong', 'moderate', 'slight', 'none']).toContain(factor.strength);
      }
      expect(explanation.timeCheck.availableHours).toBeCloseTo(item.priority.facts!.availableHoursBeforeDeadline, 5);
      expect(explanation.timeCheck.spareHours).toBeCloseTo(
        explanation.timeCheck.availableHours - explanation.timeCheck.neededHours,
        1,
      );
      const taskUncertainty = result.uncertainty!.tasks.find(t => t.taskId === item.task.id)!;
      expect(explanation.confidence).not.toBeNull();
      expect(explanation.confidence!.percent).toBe(Math.round(taskUncertainty.onTimeProbability * 100));
      expect(explanation.confidence!.text).toMatch(/what-if tries/);
      expect(explanation.risk.headline.length).toBeGreaterThan(10);
    }
  });

  it('uses friendly risk labels for work that will not fit and for overdue work', () => {
    const result = analyzeWorkload({
      now,
      availability: [{ weekday: 4, startMinute: 9 * 60, endMinute: 10 * 60 }],
      tasks: [mk(1, 'Big task', 24, 5), mk(2, 'Late task', -5, 2)],
    });
    const big = result.tasks.find(t => t.task.id === 1)!;
    const late = result.tasks.find(t => t.task.id === 2)!;
    expect(big.risk.label).toBe("Won't fit");
    expect(late.risk.label).toBe('Overdue');
    expect(big.explanation!.headline).toMatch(/short|no free study time/i);
    expect(big.explanation!.risk.headline.length).toBeGreaterThan(10);
    expect(late.explanation!.headline).toMatch(/was due/i);
    expect(result.summary).not.toMatch(/bottleneck window|weight x factor/i);
  });

  it('explains rank order through deadline blocks and prerequisites', () => {
    const result = analyzeWorkload({
      now,
      availability,
      tasks: [mk(1, 'Outline', 72, 2), mk(2, 'Report', 48, 2, [1]), mk(3, 'Slides', 20, 2)],
    });
    const byTitle = new Map(result.tasks.map(t => [t.task.title, t]));
    expect(byTitle.get('Slides')!.explanation!.rankReason).toMatch(/due sooner|comes first/);
    expect(byTitle.get('Slides')!.priority.rank).toBe(1);
    expect(byTitle.get('Report')!.explanation!.rankReason).toMatch(/Outline/);
    expect(byTitle.get('Report')!.explanation!.rankReason).toMatch(/depend|finished first/);
  });

  it('describes counterfactual margins and flips in plain words', () => {
    const result = analyzeWorkload({
      now,
      availability,
      tasks: [mk(1, 'Research', 24, 2), mk(2, 'Draft', 48, 3), mk(3, 'Final', 72, 2, [2])],
    });
    const counterfactuals = result.counterfactuals!;
    expect(counterfactuals.marginLabel).toBeTruthy();
    expect(counterfactuals.marginSummary!.length).toBeGreaterThan(15);
    expect(counterfactuals.marginSummary!.endsWith('.')).toBe(true);
    for (const factor of counterfactuals.marginByFactor) {
      expect(['top', 'runner-up', 'level']).toContain(factor.advantage);
      expect(factor.text!.length).toBeGreaterThan(10);
    }
    for (const flip of counterfactuals.flips) {
      expect(flip.kindLabel).toBeTruthy();
      expect(flip.statement).not.toMatch(/null|undefined/);
      expect(flip.statement.endsWith('.')).toBe(true);
    }
  });

  it('summarises how the plan survives a bad week and leaves confidence null without sampling', () => {
    const tasks = [mk(1, 'Essay', 48, 3), mk(2, 'Problem set', 30, 2)];
    const plain = analyzeWorkload({ now, availability, tasks });
    expect(plain.tasks[0].explanation!.confidence).toBeNull();
    expect(plain.uncertainty).toBeUndefined();

    const noisy = analyzeWorkload({
      now,
      availability,
      tasks,
      config: { uncertainty: { samples: 12, seed: 3, effortSigma: 0.35, dropoutProbability: 0.15 } },
    });
    expect(noisy.uncertainty!.plan.headline).toBeTruthy();
    expect(noisy.uncertainty!.plan.advice).toMatch(/simulated weeks|what-if/);
    expect(noisy.tasks[0].explanation!.confidence).not.toBeNull();
  });
});

describe('closed-loop term simulation', () => {
  it('is reproducible and returns bounded metrics for every policy', () => {
    const options = { days: 10, students: 2, seed: 77 };
    const first = runTermSimulation(options);
    const second = runTermSimulation(options);
    expect(first.aggregate.map(row => row.policy)).toEqual(['learnova', 'edf', 'random', 'shortest']);
    for (const row of first.aggregate) {
      expect(row.onTimeRate).toBeGreaterThanOrEqual(0);
      expect(row.onTimeRate).toBeLessThanOrEqual(1);
      expect(row.meanLatenessHours).toBeGreaterThanOrEqual(0);
      expect(row.blockedPickRate).toBeGreaterThanOrEqual(0);
      expect(row.blockedPickRate).toBeLessThanOrEqual(1);
      expect(row.utilization).toBeGreaterThanOrEqual(0);
      expect(row.utilization).toBeLessThanOrEqual(1);
    }
    expect(JSON.stringify(first.aggregate)).toBe(JSON.stringify(second.aggregate));
  });
});
