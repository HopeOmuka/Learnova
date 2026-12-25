import { db } from './db.js';
import { analyzeWorkload, diffPlans, DEFAULT_CONFIG, type AnalysisResult, type AvailabilitySlot, type EngineTask } from '../shared/engine/index.js';

export function getAvailability(studentId: number): AvailabilitySlot[] {
  const rows = db.prepare(
    'SELECT id, weekday, start_minute as startMinute, end_minute as endMinute FROM availability WHERE student_id = ? ORDER BY weekday, start_minute'
  ).all(studentId) as any[];
  return rows.map((r) => ({ id: r.id, weekday: r.weekday, startMinute: r.startMinute, endMinute: r.endMinute }));
}

export function getStudentTasks(studentId: number): EngineTask[] {
  const rows = db.prepare(`
    SELECT
      st.id as task_id,
      st.assignment_id,
      st.progress,
      st.remaining_hours,
      st.status,
      a.title,
      a.description,
      a.due_at,
      a.estimated_hours,
      a.class_id,
      c.name as course_name
    FROM student_tasks st
    JOIN assignments a ON a.id = st.assignment_id
    JOIN classes c ON c.id = a.class_id
    WHERE st.student_id = ?
    ORDER BY a.due_at ASC
  `).all(studentId) as any[];

  const depRows = db.prepare(`
    SELECT d.assignment_id, d.depends_on_assignment_id, a.title, a.due_at, c.name as course_name,
           st.id as dep_task_id, st.progress, st.remaining_hours, st.status
    FROM dependencies d
    JOIN assignments a ON a.id = d.depends_on_assignment_id
    JOIN classes c ON c.id = a.class_id
    LEFT JOIN student_tasks st ON st.assignment_id = d.depends_on_assignment_id AND st.student_id = ?
    WHERE d.assignment_id IN (
      SELECT assignment_id FROM student_tasks WHERE student_id = ?
    )
  `).all(studentId, studentId) as any[];

  const depsByAssignment = new Map<number, any[]>();
  for (const dep of depRows) {
    const list = depsByAssignment.get(dep.assignment_id) ?? [];
    list.push(dep);
    depsByAssignment.set(dep.assignment_id, list);
  }

  return rows.map((row) => {
    const deps = (depsByAssignment.get(row.assignment_id) ?? []).map((dep) => ({
      // The engine works with student-task ids, not assignment ids.
      taskId: dep.dep_task_id ?? dep.depends_on_assignment_id,
      title: dep.title,
      courseName: dep.course_name === '__personal__' ? 'Personal tasks' : dep.course_name,
      completed: dep.status === 'completed' || Number(dep.progress) >= 100,
      progress: Number(dep.progress ?? 0),
      remainingHours: Number(dep.remaining_hours ?? 0),
      dueAt: dep.due_at,
    }));
    return {
      id: row.task_id,
      assignmentId: row.assignment_id,
      classId: row.class_id,
      title: row.title,
      description: row.description || '',
      courseName: row.course_name === '__personal__' ? 'Personal tasks' : row.course_name,
      dueAt: row.due_at,
      estimatedHours: Number(row.estimated_hours),
      remainingHours: Number(row.remaining_hours),
      progress: Number(row.progress),
      status: row.status,
      dependencies: deps,
    };
  });
}

export function getLatestRun(studentId: number): { id: number; result: AnalysisResult } | null {
  const row = db.prepare(
    'SELECT id, result_json FROM schedule_runs WHERE student_id = ? ORDER BY generated_at DESC, id DESC LIMIT 1'
  ).get(studentId) as any;
  if (!row) return null;
  try {
    return { id: row.id, result: JSON.parse(row.result_json) as AnalysisResult };
  } catch {
    return null;
  }
}

export function saveRun(studentId: number, trigger: string, result: AnalysisResult, previous: AnalysisResult | null) {
  const changes = diffPlans(previous, result, trigger);
  const info = db.prepare(`
    INSERT INTO schedule_runs (student_id, trigger, generated_at, summary, feasibility, config_json, result_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    studentId,
    trigger,
    result.generatedAt,
    result.summary,
    result.schedule.feasibility,
    JSON.stringify(result.config),
    JSON.stringify(result),
  );
  const runId = Number(info.lastInsertRowid);

  const insertSession = db.prepare(`
    INSERT INTO schedule_sessions (run_id, student_id, task_id, assignment_id, title, course_name, start_at, end_at, minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const session of result.schedule.sessions) {
    insertSession.run(runId, studentId, session.taskId, session.assignmentId, session.title, session.courseName, session.startAt, session.endAt, session.minutes);
  }

  const insertHistory = db.prepare(`
    INSERT INTO analysis_history
    (run_id, student_id, task_id, assignment_id, priority_score, rank, risk_level, risk_reasons_json, explanation, factors_json, planned_completion_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of result.tasks.filter((t) => t.task.status !== 'completed')) {
    insertHistory.run(
      runId,
      studentId,
      item.task.id,
      item.task.assignmentId,
      item.priority.score,
      item.priority.rank,
      item.risk.level,
      JSON.stringify(item.risk.reasons),
      item.explanation?.headline ?? item.priority.summary,
      JSON.stringify(item.priority.factors),
      item.plannedCompletionAt,
      result.generatedAt,
    );
  }

  return { runId, changes };
}

export function refreshAnalysis(studentId: number, trigger: string) {
  const tasks = getStudentTasks(studentId);
  const availability = getAvailability(studentId);
  const previous = getLatestRun(studentId)?.result ?? null;
  const result = analyzeWorkload({
    tasks,
    availability,
    config: {
      ...DEFAULT_CONFIG,
      // The live app shows confidence and counterfactuals; the offline
      // evaluation runs the rule without them so the two are measured apart.
      uncertainty: { samples: 48, seed: studentId * 31 + 7, effortSigma: 0.35, dropoutProbability: 0.15 },
      counterfactuals: true,
    },
  });
  const { runId, changes } = saveRun(studentId, trigger, result, previous);
  return { runId, result, changes, previous };
}

export function ensureDefaultAvailability(studentId: number) {
  const existing = db.prepare('SELECT COUNT(*) as count FROM availability WHERE student_id = ?').get(studentId) as any;
  if (Number(existing.count) > 0) return;
  const insert = db.prepare('INSERT INTO availability (student_id, weekday, start_minute, end_minute) VALUES (?, ?, ?, ?)');
  const defaults: Array<[number, number, number]> = [
    [1, 18 * 60, 21 * 60],
    [2, 18 * 60, 21 * 60],
    [3, 18 * 60, 21 * 60],
    [4, 18 * 60, 21 * 60],
    [5, 18 * 60, 20 * 60],
    [6, 10 * 60, 13 * 60],
    [0, 15 * 60, 18 * 60],
  ];
  for (const [weekday, start, end] of defaults) insert.run(studentId, weekday, start, end);
}
