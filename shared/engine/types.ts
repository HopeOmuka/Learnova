export type Role = 'student' | 'teacher';

export type TaskStatus = 'not_started' | 'in_progress' | 'completed';

export type RiskLevel = 'overdue' | 'critical' | 'high' | 'medium' | 'low' | 'safe';

export type Feasibility = 'feasible' | 'tight' | 'infeasible';

export interface AvailabilitySlot {
  id?: number;
  weekday: number; // 0 = Sunday ... 6 = Saturday
  startMinute: number; // minutes from local midnight
  endMinute: number;
}

export interface DependencyRef {
  taskId: number;
  title: string;
  courseName: string;
  completed: boolean;
  progress: number;
  remainingHours: number;
  dueAt: string;
}

export interface EngineTask {
  id: number;
  assignmentId: number;
  classId: number;
  title: string;
  description: string;
  courseName: string;
  dueAt: string;
  estimatedHours: number;
  remainingHours: number;
  progress: number;
  status: TaskStatus;
  dependencies: DependencyRef[];
}

export type PriorityStrategy = 'learnova' | 'edf';

/** Monte Carlo settings for the uncertainty layer. `samples: 0` disables it. */
export interface UncertaintyConfig {
  samples: number;
  seed: number;
  /** Log-normal sigma applied to each task's remaining effort. */
  effortSigma: number;
  /** Probability that one availability interval is lost (interruption). */
  dropoutProbability: number;
}

export interface TaskUncertainty {
  taskId: number;
  title: string;
  /** P(planned completion <= own deadline). */
  onTimeProbability: number;
  /** P(planned completion <= inherited effective deadline). */
  effectiveOnTimeProbability: number;
  /** P(the task cannot be scheduled at all under the sampled conditions). */
  unscheduledProbability: number;
  expectedTardinessHours: number;
  /** Median planned completion, in hours from now (null when never scheduled). */
  medianCompletionHours: number | null;
  /** 90th percentile planned completion, in hours from now. */
  p90CompletionHours: number | null;
}

export interface UncertaintyReport {
  samples: number;
  seed: number;
  assumptions: { effortSigma: number; dropoutProbability: number };
  tasks: TaskUncertainty[];
  plan: {
    expectedOnTimeRate: number;
    probabilityAllOnTime: number;
    feasibleProbability: number;
    expectedTardinessHours: number;
    /** Mean total tardiness of the worst 5% of sampled plans. */
    cvar95TardinessHours: number;
  };
}

export interface Counterfactual {
  kind: 'workload' | 'deadline' | 'dependency' | 'sequence';
  statement: string;
  /** The task the statement changes. */
  taskId: number;
  /** The task that currently ranks first. */
  subjectTaskId: number;
  /** Magnitude of the change (hours), when one was found. */
  deltaHours: number | null;
}

export interface CounterfactualReport {
  topTaskId: number;
  runnerUpTaskId: number | null;
  /** Score gap between #1 and #2. */
  margin: number;
  marginByFactor: Array<{
    key: keyof PriorityFactors;
    label: string;
    topPoints: number;
    runnerUpPoints: number;
    delta: number;
  }>;
  flips: Counterfactual[];
}

export interface EngineConfig {
  /** 'learnova' uses the full workload model; 'edf' is the baseline comparison rule. */
  strategy?: PriorityStrategy;
  weights: {
    urgency: number;
    workload: number;
    dependency: number;
    bottleneck: number;
  };
  urgencyScaleHours: number;
  /** Tasks in an earlier deadline window are always considered first. */
  deadlineWindowHours: number;
  horizonDays: number;
  sessionMinutes: number;
  minSessionMinutes: number;
  risk: {
    highBufferRatio: number;
    mediumBufferRatio: number;
  };
  /** Uncertainty sampling. Disabled when omitted or when samples = 0. */
  uncertainty?: UncertaintyConfig;
  /** Counterfactual explanations for the top recommendation (default true). */
  counterfactuals?: boolean;
}

export interface PriorityFactors {
  urgency: number;
  workload: number;
  dependency: number;
  bottleneck: number;
}

export interface PriorityContribution {
  key: keyof PriorityFactors;
  label: string;
  weight: number;
  factor: number;
  points: number;
}

export interface PriorityResult {
  score: number;
  rank: number;
  factors: PriorityFactors;
  contributions: PriorityContribution[];
  overdue: boolean;
  blocksCount: number;
  summary: string;
  /** Earliest moment this task must finish, after dependency inheritance. */
  effectiveDueAt?: string;
  /** True when the effective deadline is earlier than the task's own deadline. */
  deadlineInherited?: boolean;
  /** Transitive number of tasks waiting on this one. */
  downstreamCount?: number;
  /** Remaining work on the longest downstream chain, including this task. */
  criticalPathHours?: number;
  /** Deadline window index (0 = nearest). Earlier windows rank first. */
  windowIndex?: number;
}

export interface RiskResult {
  level: RiskLevel;
  label: string;
  reasons: string[];
  slackHours: number | null;
}

export interface BottleneckWindow {
  startAt: string;
  endAt: string;
  availableHours: number;
  demandHours: number;
  deficitHours: number;
  severity: number;
  taskIds: number[];
  taskTitles: string[];
}

export interface DailyLoadPoint {
  date: string; // local YYYY-MM-DD
  label: string; // e.g. "Mon 30"
  capacityHours: number;
  scheduledHours: number;
  dueHours: number;
}

export interface WorkloadSummary {
  totalRemainingHours: number;
  activeTasks: number;
  completedTasks: number;
  overdueTasks: number;
  availableHours7d: number;
  availableHours14d: number;
  availableHoursBeforeNextDeadline: number;
  nextDeadline: {
    taskId: number;
    title: string;
    dueAt: string;
    hoursUntil: number;
  } | null;
  daily: DailyLoadPoint[];
}

export interface ScheduledSession {
  id?: number;
  taskId: number;
  assignmentId: number;
  title: string;
  courseName: string;
  startAt: string;
  endAt: string;
  minutes: number;
}

export interface UnscheduledTask {
  taskId: number;
  title: string;
  minutes: number;
}

export type ConflictType = 'unscheduled' | 'dependency' | 'overdue' | 'deadline';

export interface ScheduleConflict {
  type: ConflictType;
  taskId?: number;
  message: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface SchedulePlan {
  sessions: ScheduledSession[];
  unscheduled: UnscheduledTask[];
  conflicts: ScheduleConflict[];
  feasibility: Feasibility;
  totalScheduledMinutes: number;
  plannedCompletion: Record<number, string | null>;
  summary: string;
}

export interface TaskAnalysis {
  task: EngineTask;
  priority: PriorityResult;
  risk: RiskResult;
  scheduledMinutes: number;
  plannedCompletionAt: string | null;
}

export interface PlanChanges {
  trigger: string;
  summary: string[];
  priorityChanges: Array<{
    taskId: number;
    title: string;
    previousScore: number | null;
    score: number;
    previousRank: number | null;
    rank: number;
    delta: number | null;
  }>;
  addedTasks: string[];
  removedTasks: string[];
  sessionsAdded: number;
  sessionsRemoved: number;
  sessionsMoved: number;
  previousFeasibility: Feasibility | null;
  feasibility: Feasibility;
  changed: boolean;
}

export interface AnalysisResult {
  generatedAt: string;
  tasks: TaskAnalysis[];
  bottlenecks: BottleneckWindow[];
  workload: WorkloadSummary;
  schedule: SchedulePlan;
  config: EngineConfig;
  summary: string;
  /** Monte Carlo risk report, present when `config.uncertainty.samples > 0`. */
  uncertainty?: UncertaintyReport;
  /** "What would change this plan?" report for the top recommendation. */
  counterfactuals?: CounterfactualReport;
}

export interface EvaluationMetrics {
  tasks: number;
  onTime: number;
  onTimeRate: number;
  missed: number;
  missedRate: number;
  completedTasks: number;
  scheduledMinutes: number;
  unscheduledHours: number;
  dependencyViolations: number;
  /** 1 when the top recommendation is blocked by an unfinished prerequisite. */
  blockedFirstRecommendation: number;
  /** Tasks whose completion unlocks at least one other task. */
  prerequisiteTasks: number;
  /** Of those, how many finished before their own deadline. */
  prerequisiteOnTime: number;
  prerequisiteOnTimeRate: number;
  workloadBalance: number;
  utilization: number;
  latencyMs: number;
  weightedTardinessHours: number;
  meanLatenessHours: number;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  kind: 'normal' | 'congestion' | 'dependency' | 'change' | 'limited' | 'large' | 'mixed';
}

export interface ScenarioResult {
  scenario: ScenarioDefinition;
  learnova: EvaluationMetrics;
  edf: EvaluationMetrics;
  notes: string[];
}

export interface ReplicationResult {
  seed: number;
  scenarioId: string;
  learnova: EvaluationMetrics;
  edf: EvaluationMetrics;
}

/** One closed-loop term simulation, compared under a stated blocked-pick cost. */
export interface ClosedLoopRun {
  blockedCostMinutes: number;
  onTimeLearnova: number;
  onTimeEdf: number;
  blockedLearnova: number;
  blockedEdf: number;
  pOnTime: number;
  pBlocked: number;
  comparison: ComparisonStat[];
}

export interface CalibrationSummary {
  brier: number;
  bins: Array<{ lower: number; upper: number; predicted: number; observed: number; count: number }>;
  predictions: number;
  forecastSigma: number;
  realizedSigma: number;
}

/** Expensive analyses, run offline by the evaluation script rather than per request. */
export interface DeepEvaluation {
  closedLoop: ClosedLoopRun[];
  calibration: CalibrationSummary;
  notes: string[];
}

export interface ComparisonStat {
  key: string;
  label: string;
  learnovaMean: number;
  edfMean: number;
  difference: number;
  pValue: number;
  significant: boolean;
  better: 'learnova' | 'edf' | 'tie';
}

export interface EvaluationSuite {
  generatedAt: string;
  results: ScenarioResult[];
  replications: ReplicationResult[];
  comparison: ComparisonStat[];
  aggregate: {
    learnovaOnTimeRate: number;
    edfOnTimeRate: number;
    learnovaDependencyViolations: number;
    edfDependencyViolations: number;
    learnovaBlockedRate: number;
    edfBlockedRate: number;
    learnovaTardiness: number;
    edfTardiness: number;
    learnovaLatencyMs: number;
    edfLatencyMs: number;
    replications: number;
  };
  /** Present when the suite was run with `deep: true`. */
  deep?: DeepEvaluation;
  notes: string[];
}
