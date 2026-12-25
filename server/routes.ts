import { Router } from 'express';
import { z } from 'zod';
import { db } from './db.js';
import { attachUser, clearSession, createSession, hashPassword, requireAuth, requireRole, setSessionCookie, verifyPassword } from './auth.js';
import { ensureDefaultAvailability, getAvailability, getLatestRun, refreshAnalysis } from './analysis.js';
import { runEvaluationSuite, runScalability, runWeightSensitivity } from '../shared/engine/comparison.js';
import { dataDir } from './db.js';
import { makeRateLimiterKey, rateLimit } from './security.js';
import fs from 'node:fs';
import path from 'node:path';

export const api = Router();

const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 8,
  key: (req) => makeRateLimiterKey('login', req),
});
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, key: (req) => req.ip ?? 'unknown' });

api.use(attachUser);

function asInt(value: unknown) {
  const n = Number(value);
  return Number.isInteger(n) ? n : NaN;
}

function getUserByEmail(email: string) {
  return db.prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ? COLLATE NOCASE').get(email) as any;
}

function publicUser(row: any) {
  return { id: row.id, name: row.name, email: row.email, role: row.role, createdAt: row.created_at };
}

api.get('/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

api.post('/auth/register', registerLimiter, (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email(),
    password: z.string().min(6).max(128),
    role: z.enum(['student', 'teacher']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { name, email, password, role } = parsed.data;
  const existing = getUserByEmail(email);
  if (existing) return res.status(409).json({ error: 'Email already registered' });
  const hash = hashPassword(password);
  const info = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(name, email.toLowerCase(), hash, role);
  const userId = Number(info.lastInsertRowid);
  if (role === 'student') ensureDefaultAvailability(userId);
  const sessionId = createSession(userId);
  setSessionCookie(res, sessionId);
  res.status(201).json({ user: { id: userId, name, email: email.toLowerCase(), role } });
});

api.post('/auth/login', loginLimiter, (req, res) => {
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = getUserByEmail(parsed.data.email);
  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const sessionId = createSession(row.id);
  setSessionCookie(res, sessionId);
  if (row.role === 'student') ensureDefaultAvailability(row.id);
  res.json({ user: publicUser(row) });
});

api.post('/auth/logout', (req, res) => {
  clearSession(req.cookies?.learnova_session);
  res.clearCookie('learnova_session', { path: '/' });
  res.json({ ok: true });
});

api.get('/auth/me', (req, res) => {
  if (!req.user) return res.status(200).json({ user: null });
  res.json({ user: req.user });
});

api.patch('/auth/profile', requireAuth, (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { name, email } = parsed.data;
  const normalized = email.toLowerCase();
  const existing = getUserByEmail(normalized);
  if (existing && Number(existing.id) !== req.user!.id) {
    return res.status(409).json({ error: 'That email is already registered' });
  }
  db.prepare("UPDATE users SET name = ?, email = ? WHERE id = ?").run(name.trim(), normalized, req.user!.id);
  const row = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(req.user!.id) as any;
  res.json({ user: publicUser(row) });
});

api.post('/auth/password', requireAuth, (req, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(6).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as any;
  if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(parsed.data.newPassword), req.user!.id);
  // Keep this session, end any others so a stolen cookie stops working.
  const currentSession = req.cookies?.learnova_session;
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(req.user!.id, currentSession ?? '');
  res.json({ ok: true });
});

api.get('/student/bootstrap', requireRole('student'), (req, res) => {
  const user = req.user!;
  ensureDefaultAvailability(user.id);
  const classes = db.prepare(`
    SELECT c.id, c.name, c.description, u.name as teacher_name
    FROM enrollments e
    JOIN classes c ON c.id = e.class_id
    JOIN users u ON u.id = c.teacher_id
    WHERE e.student_id = ?
    ORDER BY c.name
  `).all(user.id);
  const availability = getAvailability(user.id);
  const latest = getLatestRun(user.id);
  const result = latest?.result ?? refreshAnalysis(user.id, 'bootstrap').result;
  const history = db.prepare(`
    SELECT id, trigger, generated_at, summary, feasibility
    FROM schedule_runs WHERE student_id = ? ORDER BY generated_at DESC, id DESC LIMIT 10
  `).all(user.id);
  const taskDetails = db.prepare(`
    SELECT st.id as task_id, st.assignment_id, st.submitted_at, st.submission_text, st.submission_link,
           st.teacher_feedback, st.grade, st.submission_status, st.status, st.progress, st.remaining_hours,
           a.title, a.description, a.due_at, a.estimated_hours, c.name as class_name
    FROM student_tasks st
    JOIN assignments a ON a.id = st.assignment_id
    JOIN classes c ON c.id = a.class_id
    WHERE st.student_id = ?
    ORDER BY a.due_at ASC
  `).all(user.id);
  res.json({ classes, availability, analysis: result, history, taskDetails });
});

api.post('/student/analysis/refresh', requireRole('student'), (req, res) => {
  const trigger = typeof req.body?.trigger === 'string' ? req.body.trigger.slice(0, 80) : 'manual-refresh';
  const { result, changes } = refreshAnalysis(req.user!.id, trigger);
  res.json({ analysis: result, changes });
});

api.get('/student/availability', requireRole('student'), (req, res) => {
  res.json({ availability: getAvailability(req.user!.id) });
});

api.put('/student/availability', requireRole('student'), (req, res) => {
  const schema = z.object({
    slots: z.array(z.object({
      weekday: z.number().int().min(0).max(6),
      startMinute: z.number().int().min(0).max(1439),
      endMinute: z.number().int().min(1).max(1440),
    })).min(1).max(50),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  for (const slot of parsed.data.slots) {
    if (slot.endMinute <= slot.startMinute) return res.status(400).json({ error: 'endMinute must be after startMinute' });
  }
  const studentId = req.user!.id;
  const del = db.prepare('DELETE FROM availability WHERE student_id = ?');
  const ins = db.prepare('INSERT INTO availability (student_id, weekday, start_minute, end_minute) VALUES (?, ?, ?, ?)');
  db.exec('BEGIN');
  try {
    del.run(studentId);
    for (const slot of parsed.data.slots) ins.run(studentId, slot.weekday, slot.startMinute, slot.endMinute);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  const { result, changes } = refreshAnalysis(studentId, 'availability-updated');
  res.json({ availability: getAvailability(studentId), analysis: result, changes });
});

api.patch('/student/tasks/:taskId', requireRole('student'), (req, res) => {
  const taskId = asInt(req.params.taskId);
  if (!Number.isInteger(taskId)) return res.status(400).json({ error: 'Invalid task id' });
  const schema = z.object({
    progress: z.number().min(0).max(100).optional(),
    remainingHours: z.number().min(0).max(500).optional(),
    status: z.enum(['not_started', 'in_progress', 'completed']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const row = db.prepare('SELECT * FROM student_tasks WHERE id = ? AND student_id = ?').get(taskId, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Task not found' });

  let progress = parsed.data.progress ?? Number(row.progress);
  let remainingHours = parsed.data.remainingHours ?? Number(row.remaining_hours);
  let status = parsed.data.status ?? row.status;

  if (status === 'completed') {
    progress = 100;
    remainingHours = 0;
  }
  if (progress >= 100) {
    status = 'completed';
    remainingHours = 0;
  }
  if (progress > 0 && status === 'not_started') status = 'in_progress';
  if (remainingHours === 0 && progress < 100 && status !== 'completed') {
    progress = 100;
    status = 'completed';
  }

  db.prepare(`
    UPDATE student_tasks SET progress = ?, remaining_hours = ?, status = ?, updated_at = datetime('now')
    WHERE id = ? AND student_id = ?
  `).run(progress, remainingHours, status, taskId, req.user!.id);

  const { result, changes } = refreshAnalysis(req.user!.id, 'task-updated');
  res.json({ ok: true, analysis: result, changes });
});

api.post('/student/tasks/:taskId/submit', requireRole('student'), (req, res) => {
  const taskId = asInt(req.params.taskId);
  if (!Number.isInteger(taskId)) return res.status(400).json({ error: 'Invalid task id' });
  const schema = z.object({
    submissionText: z.string().max(5000).optional().default(''),
    submissionLink: z.string().max(1000).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = db.prepare('SELECT * FROM student_tasks WHERE id = ? AND student_id = ?').get(taskId, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Task not found' });
  const link = (parsed.data.submissionLink || '').trim();
  if (link && !/^https?:\/\//i.test(link)) return res.status(400).json({ error: 'Submission link must start with http:// or https://' });
  db.prepare(`
    UPDATE student_tasks
    SET submission_text = ?, submission_link = ?, submitted_at = datetime('now'), submission_status = 'submitted', status = 'completed', progress = 100, remaining_hours = 0, updated_at = datetime('now')
    WHERE id = ? AND student_id = ?
  `).run((parsed.data.submissionText || '').trim(), link, taskId, req.user!.id);
  const { result, changes } = refreshAnalysis(req.user!.id, 'task-submitted');
  const detail = db.prepare(`
    SELECT st.id as task_id, st.assignment_id, st.submitted_at, st.submission_text, st.submission_link, st.teacher_feedback, st.grade, st.submission_status
    FROM student_tasks st WHERE st.id = ? AND st.student_id = ?
  `).get(taskId, req.user!.id);
  res.json({ ok: true, analysis: result, changes, task: detail });
});

api.post('/student/tasks/:taskId/unsubmit', requireRole('student'), (req, res) => {
  const taskId = asInt(req.params.taskId);
  if (!Number.isInteger(taskId)) return res.status(400).json({ error: 'Invalid task id' });
  const row = db.prepare('SELECT * FROM student_tasks WHERE id = ? AND student_id = ?').get(taskId, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Task not found' });
  const assignment = db.prepare('SELECT estimated_hours FROM assignments WHERE id = ?').get(row.assignment_id) as any;
  const estimated = Number(assignment?.estimated_hours ?? row.remaining_hours ?? 1);
  db.prepare(`
    UPDATE student_tasks
    SET submitted_at = NULL, submission_status = 'assigned', status = 'in_progress',
        progress = 0, remaining_hours = ?, updated_at = datetime('now')
    WHERE id = ? AND student_id = ?
  `).run(estimated, taskId, req.user!.id);
  const { result, changes } = refreshAnalysis(req.user!.id, 'task-unsubmitted');
  res.json({ ok: true, analysis: result, changes });
});

api.get('/student/history', requireRole('student'), (req, res) => {
  const runs = db.prepare(`
    SELECT id, trigger, generated_at, summary, feasibility FROM schedule_runs
    WHERE student_id = ? ORDER BY generated_at DESC, id DESC LIMIT 20
  `).all(req.user!.id);
  res.json({ runs });
});

api.get('/teacher/bootstrap', requireRole('teacher'), (req, res) => {
  const teacherId = req.user!.id;
  const classes = db.prepare('SELECT id, name, description, created_at FROM classes WHERE teacher_id = ? ORDER BY created_at DESC').all(teacherId) as any[];
  const classIds = classes.map((c) => c.id);
  const assignments = classIds.length ? db.prepare(`
    SELECT a.*, c.name as class_name,
      (SELECT COUNT(*) FROM student_tasks st WHERE st.assignment_id = a.id) as assigned_count,
      (SELECT COUNT(*) FROM student_tasks st WHERE st.assignment_id = a.id AND st.status = 'completed') as completed_count,
      (SELECT COUNT(*) FROM student_tasks st WHERE st.assignment_id = a.id AND st.status != 'completed' AND datetime(a.due_at) < datetime('now')) as overdue_count,
      (SELECT AVG(st.progress) FROM student_tasks st WHERE st.assignment_id = a.id) as avg_progress
    FROM assignments a JOIN classes c ON c.id = a.class_id
    WHERE c.teacher_id = ?
    ORDER BY a.due_at ASC
  `).all(teacherId) : [];

  const students = db.prepare(`
    SELECT DISTINCT u.id, u.name, u.email
    FROM users u
    JOIN enrollments e ON e.student_id = u.id
    JOIN classes c ON c.id = e.class_id
    WHERE c.teacher_id = ?
    ORDER BY u.name
  `).all(teacherId);

  // Which student is in which class, so the interface can filter the matrix.
  const enrollments = db.prepare(`
    SELECT e.class_id, e.student_id
    FROM enrollments e JOIN classes c ON c.id = e.class_id
    WHERE c.teacher_id = ?
  `).all(teacherId);

  // class-level risk overview
  const studentRisks = db.prepare(`
    SELECT u.id, u.name,
      SUM(CASE WHEN st.status != 'completed' AND datetime(a.due_at) < datetime('now') THEN 1 ELSE 0 END) as overdue_tasks,
      SUM(CASE WHEN st.status != 'completed' THEN st.remaining_hours ELSE 0 END) as remaining_hours,
      COUNT(CASE WHEN st.status != 'completed' THEN 1 END) as active_tasks,
      AVG(CASE WHEN st.status != 'completed' THEN st.progress END) as avg_progress
    FROM users u
    JOIN enrollments e ON e.student_id = u.id
    JOIN classes c ON c.id = e.class_id
    LEFT JOIN student_tasks st ON st.student_id = u.id
    LEFT JOIN assignments a ON a.id = st.assignment_id AND a.class_id = c.id
    WHERE c.teacher_id = ?
    GROUP BY u.id, u.name
    ORDER BY overdue_tasks DESC, remaining_hours DESC
  `).all(teacherId);

  const submissions = db.prepare(`
    SELECT st.id as task_id, st.assignment_id, st.student_id, u.name as student_name, u.email as student_email,
           a.title as assignment_title, c.name as class_name, a.due_at, st.status, st.progress,
           st.submitted_at, st.submission_text, st.submission_link, st.teacher_feedback, st.grade, st.submission_status
    FROM student_tasks st
    JOIN users u ON u.id = st.student_id
    JOIN assignments a ON a.id = st.assignment_id
    JOIN classes c ON c.id = a.class_id
    WHERE c.teacher_id = ?
    ORDER BY st.submitted_at DESC, a.due_at ASC
  `).all(teacherId) as any[];

  const now = Date.now();
  const report = {
    totalAssignments: assignments.length,
    totalStudents: students.length,
    totalSubmissions: submissions.filter(s => s.submission_status === 'submitted' || s.submitted_at).length,
    needsReview: submissions.filter(s => (s.submission_status === 'submitted' || s.submitted_at) && !s.grade).length,
    missing: submissions.filter(s => !s.submitted_at && new Date(s.due_at).getTime() < now && s.status !== 'completed').length,
    onTrack: submissions.filter(s => s.submitted_at || s.status === 'completed').length,
  };

  res.json({ classes, assignments, students, enrollments, studentRisks, submissions, report });
});

api.post('/teacher/classes', requireRole('teacher'), (req, res) => {
  const schema = z.object({ name: z.string().min(2).max(120), description: z.string().max(500).optional().default('') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const info = db.prepare('INSERT INTO classes (teacher_id, name, description) VALUES (?, ?, ?)').run(req.user!.id, parsed.data.name, parsed.data.description ?? '');
  res.status(201).json({ class: { id: Number(info.lastInsertRowid), ...parsed.data } });
});

api.post('/teacher/classes/:classId/enroll', requireRole('teacher'), (req, res) => {
  const classId = asInt(req.params.classId);
  const schema = z.object({ email: z.string().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const cls = db.prepare('SELECT id FROM classes WHERE id = ? AND teacher_id = ?').get(classId, req.user!.id);
  if (!cls) return res.status(404).json({ error: 'Class not found' });
  const student = db.prepare("SELECT id, role, name, email FROM users WHERE email = ? COLLATE NOCASE").get(parsed.data.email) as any;
  if (!student || student.role !== 'student') return res.status(404).json({ error: 'Student account not found' });

  db.prepare('INSERT OR IGNORE INTO enrollments (class_id, student_id) VALUES (?, ?)').run(classId, student.id);
  ensureDefaultAvailability(student.id);
  // assign existing class assignments
  const assignments = db.prepare('SELECT id, estimated_hours FROM assignments WHERE class_id = ?').all(classId) as any[];
  const ins = db.prepare(`
    INSERT OR IGNORE INTO student_tasks (student_id, assignment_id, progress, remaining_hours, status)
    VALUES (?, ?, 0, ?, 'not_started')
  `);
  for (const a of assignments) ins.run(student.id, a.id, a.estimated_hours);
  refreshAnalysis(student.id, 'enrolled-in-class');
  res.json({ ok: true, student: { id: student.id, name: student.name, email: student.email } });
});

api.post('/teacher/assignments', requireRole('teacher'), (req, res) => {
  const schema = z.object({
    classId: z.number().int(),
    title: z.string().min(2).max(200),
    description: z.string().max(2000).optional().default(''),
    dueAt: z.string().min(10),
    estimatedHours: z.number().positive().max(500),
    dependencyAssignmentIds: z.array(z.number().int()).optional().default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { classId, title, description, dueAt, estimatedHours, dependencyAssignmentIds } = parsed.data;
  const cls = db.prepare('SELECT id FROM classes WHERE id = ? AND teacher_id = ?').get(classId, req.user!.id);
  if (!cls) return res.status(404).json({ error: 'Class not found' });

  const dueDate = new Date(dueAt);
  if (Number.isNaN(dueDate.getTime())) return res.status(400).json({ error: 'Invalid dueAt' });

  db.exec('BEGIN');
  try {
    const info = db.prepare(`
      INSERT INTO assignments (class_id, title, description, due_at, estimated_hours)
      VALUES (?, ?, ?, ?, ?)
    `).run(classId, title, description ?? '', dueDate.toISOString(), estimatedHours);
    const assignmentId = Number(info.lastInsertRowid);

    const depIns = db.prepare('INSERT OR IGNORE INTO dependencies (assignment_id, depends_on_assignment_id) VALUES (?, ?)');
    for (const depId of dependencyAssignmentIds) {
      if (depId === assignmentId) continue;
      const dep = db.prepare('SELECT id FROM assignments WHERE id = ? AND class_id = ?').get(depId, classId);
      if (dep) depIns.run(assignmentId, depId);
    }

    const students = db.prepare('SELECT student_id FROM enrollments WHERE class_id = ?').all(classId) as any[];
    const taskIns = db.prepare(`
      INSERT OR IGNORE INTO student_tasks (student_id, assignment_id, progress, remaining_hours, status)
      VALUES (?, ?, 0, ?, 'not_started')
    `);
    for (const s of students) taskIns.run(s.student_id, assignmentId, estimatedHours);
    db.exec('COMMIT');

    for (const s of students) refreshAnalysis(s.student_id, 'new-assignment');
    res.status(201).json({ assignment: { id: assignmentId } });
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
});

api.get('/teacher/student/:studentId/analysis', requireRole('teacher'), (req, res) => {
  const studentId = asInt(req.params.studentId);
  const teacherId = req.user!.id;
  const allowed = db.prepare(`
    SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id
    WHERE e.student_id = ? AND c.teacher_id = ? LIMIT 1
  `).get(studentId, teacherId);
  if (!allowed) return res.status(404).json({ error: 'Student not found in your classes' });
  const latest = getLatestRun(studentId);
  const result = latest?.result ?? refreshAnalysis(studentId, 'teacher-view').result;
  const student = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(studentId);
  res.json({ student, analysis: result });
});

api.patch('/teacher/submissions/:taskId/review', requireRole('teacher'), (req, res) => {
  const taskId = asInt(req.params.taskId);
  if (!Number.isInteger(taskId)) return res.status(400).json({ error: 'Invalid task id' });
  const schema = z.object({
    feedback: z.string().max(2000).optional().default(''),
    grade: z.string().max(50).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = db.prepare(`
    SELECT st.id FROM student_tasks st
    JOIN assignments a ON a.id = st.assignment_id
    JOIN classes c ON c.id = a.class_id
    WHERE st.id = ? AND c.teacher_id = ?
  `).get(taskId, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Submission not found' });
  db.prepare(`UPDATE student_tasks SET teacher_feedback = ?, grade = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(parsed.data.feedback.trim(), parsed.data.grade.trim(), taskId);
  res.json({ ok: true });
});

function canAccessClass(userId: number, role: string, classId: number) {
  if (role === 'teacher') {
    return !!db.prepare('SELECT 1 FROM classes WHERE id = ? AND teacher_id = ?').get(classId, userId);
  }
  return !!db.prepare('SELECT 1 FROM enrollments WHERE class_id = ? AND student_id = ?').get(classId, userId);
}

function canManageClass(userId: number, classId: number) {
  return !!db.prepare('SELECT 1 FROM classes WHERE id = ? AND teacher_id = ?').get(classId, userId);
}

function classDetails(classId: number) {
  return db.prepare(`
    SELECT c.id, c.name, c.description, c.teacher_id, u.name as teacher_name,
      (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) as student_count
    FROM classes c JOIN users u ON u.id = c.teacher_id
    WHERE c.id = ?
  `).get(classId) as any;
}

function loadMessage(messageId: number) {
  const message = db.prepare(`
    SELECT m.id, m.class_id, m.body, m.created_at, m.edited_at, m.pinned,
           u.id as user_id, u.name, u.role
    FROM class_messages m JOIN users u ON u.id = m.user_id
    WHERE m.id = ?
  `).get(messageId) as any;
  if (!message) return null;
  message.pinned = !!message.pinned;
  message.comments = db.prepare(`
    SELECT c.id, c.message_id, c.body, c.created_at, u.id as user_id, u.name, u.role
    FROM class_message_comments c JOIN users u ON u.id = c.user_id
    WHERE c.message_id = ? ORDER BY c.created_at ASC, c.id ASC
  `).all(messageId);
  return message;
}

function loadClassMessages(classId: number) {
  const rows = db.prepare(`
    SELECT m.id, m.class_id, m.body, m.created_at, m.edited_at, m.pinned,
           u.id as user_id, u.name, u.role
    FROM class_messages m JOIN users u ON u.id = m.user_id
    WHERE m.class_id = ?
    ORDER BY m.pinned DESC,
      CASE WHEN m.pinned = 1 THEN m.created_at END DESC,
      m.created_at DESC, m.id DESC
    LIMIT 200
  `).all(classId) as any[];
  const comments = db.prepare(`
    SELECT c.id, c.message_id, c.body, c.created_at, u.id as user_id, u.name, u.role
    FROM class_message_comments c
    JOIN users u ON u.id = c.user_id
    JOIN class_messages m ON m.id = c.message_id
    WHERE m.class_id = ?
    ORDER BY c.created_at ASC, c.id ASC
  `).all(classId) as any[];
  const grouped = new Map<number, any[]>();
  for (const comment of comments) {
    const list = grouped.get(comment.message_id);
    if (list) list.push(comment);
    else grouped.set(comment.message_id, [comment]);
  }
  return rows.map((row) => ({ ...row, pinned: !!row.pinned, comments: grouped.get(row.id) ?? [] }));
}

// Unread counts and class cards for the navigation badge and the chat sidebar.
api.get('/chat/summary', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const teacher = req.user!.role === 'teacher';
  const classes = db.prepare(`
    SELECT c.id, c.name, c.description, u.name as teacher_name,
      (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) as student_count,
      (SELECT COUNT(*) FROM class_messages m
        WHERE m.class_id = c.id AND m.user_id != ?
          AND m.id > COALESCE((SELECT r.last_read_id FROM class_reads r WHERE r.class_id = c.id AND r.user_id = ?), 0)
      ) as unread_count,
      (SELECT m.body FROM class_messages m WHERE m.class_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) as last_message,
      (SELECT m.created_at FROM class_messages m WHERE m.class_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) as last_message_at
    FROM classes c JOIN users u ON u.id = c.teacher_id
    WHERE ${teacher ? 'c.teacher_id = ?' : 'c.id IN (SELECT class_id FROM enrollments WHERE student_id = ?)'}
    ORDER BY c.name
  `).all(userId, userId, userId) as any[];
  const totalUnread = classes.reduce((sum, cls) => sum + Number(cls.unread_count || 0), 0);
  res.json({ classes, totalUnread });
});

api.get('/classes/:classId/messages', requireAuth, (req, res) => {
  const classId = asInt(req.params.classId);
  if (!Number.isInteger(classId)) return res.status(400).json({ error: 'Invalid class id' });
  if (!canAccessClass(req.user!.id, req.user!.role, classId)) {
    return res.status(404).json({ error: 'Class not found' });
  }
  const cls = classDetails(classId);
  const read = db.prepare('SELECT last_read_id FROM class_reads WHERE user_id = ? AND class_id = ?')
    .get(req.user!.id, classId) as any;
  res.json({
    class: cls,
    canManage: req.user!.role === 'teacher' && cls.teacher_id === req.user!.id,
    lastReadId: Number(read?.last_read_id ?? 0),
    messages: loadClassMessages(classId),
  });
});

api.post('/classes/:classId/messages', requireAuth, (req, res) => {
  const classId = asInt(req.params.classId);
  if (!Number.isInteger(classId)) return res.status(400).json({ error: 'Invalid class id' });
  if (!canAccessClass(req.user!.id, req.user!.role, classId)) {
    return res.status(404).json({ error: 'Class not found' });
  }
  const schema = z.object({
    body: z.string().trim().min(1).max(2000),
    pinned: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const pinned = parsed.data.pinned === true && canManageClass(req.user!.id, classId) ? 1 : 0;
  const info = db.prepare('INSERT INTO class_messages (class_id, user_id, body, pinned) VALUES (?, ?, ?, ?)')
    .run(classId, req.user!.id, parsed.data.body, pinned);
  res.status(201).json({ message: loadMessage(Number(info.lastInsertRowid)) });
});

api.patch('/messages/:messageId', requireAuth, (req, res) => {
  const messageId = asInt(req.params.messageId);
  if (!Number.isInteger(messageId)) return res.status(400).json({ error: 'Invalid message id' });
  const schema = z.object({
    body: z.string().trim().min(1).max(2000).optional(),
    pinned: z.boolean().optional(),
  }).refine((value) => value.body !== undefined || value.pinned !== undefined, { message: 'Nothing to update' });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = db.prepare('SELECT id, class_id, user_id FROM class_messages WHERE id = ?').get(messageId) as any;
  if (!row || !canAccessClass(req.user!.id, req.user!.role, row.class_id)) {
    return res.status(404).json({ error: 'Message not found' });
  }
  if (parsed.data.body !== undefined && row.user_id !== req.user!.id) {
    return res.status(403).json({ error: 'You can only edit your own messages' });
  }
  if (parsed.data.pinned !== undefined && !canManageClass(req.user!.id, row.class_id)) {
    return res.status(403).json({ error: 'Only the class teacher can pin announcements' });
  }
  if (parsed.data.body !== undefined) {
    db.prepare("UPDATE class_messages SET body = ?, edited_at = datetime('now') WHERE id = ?").run(parsed.data.body, messageId);
  }
  if (parsed.data.pinned !== undefined) {
    db.prepare('UPDATE class_messages SET pinned = ? WHERE id = ?').run(parsed.data.pinned ? 1 : 0, messageId);
  }
  res.json({ message: loadMessage(messageId) });
});

api.delete('/messages/:messageId', requireAuth, (req, res) => {
  const messageId = asInt(req.params.messageId);
  if (!Number.isInteger(messageId)) return res.status(400).json({ error: 'Invalid message id' });
  const row = db.prepare('SELECT id, class_id, user_id FROM class_messages WHERE id = ?').get(messageId) as any;
  if (!row || !canAccessClass(req.user!.id, req.user!.role, row.class_id)) {
    return res.status(404).json({ error: 'Message not found' });
  }
  if (row.user_id !== req.user!.id && !canManageClass(req.user!.id, row.class_id)) {
    return res.status(403).json({ error: 'You can only delete your own messages' });
  }
  db.prepare('DELETE FROM class_messages WHERE id = ?').run(messageId);
  res.json({ ok: true });
});

api.post('/messages/:messageId/comments', requireAuth, (req, res) => {
  const messageId = asInt(req.params.messageId);
  if (!Number.isInteger(messageId)) return res.status(400).json({ error: 'Invalid message id' });
  const schema = z.object({ body: z.string().trim().min(1).max(1000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = db.prepare('SELECT id, class_id FROM class_messages WHERE id = ?').get(messageId) as any;
  if (!row || !canAccessClass(req.user!.id, req.user!.role, row.class_id)) {
    return res.status(404).json({ error: 'Message not found' });
  }
  const info = db.prepare('INSERT INTO class_message_comments (message_id, user_id, body) VALUES (?, ?, ?)')
    .run(messageId, req.user!.id, parsed.data.body);
  const comment = db.prepare(`
    SELECT c.id, c.message_id, c.body, c.created_at, u.id as user_id, u.name, u.role
    FROM class_message_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
  `).get(Number(info.lastInsertRowid));
  res.status(201).json({ comment });
});

api.delete('/comments/:commentId', requireAuth, (req, res) => {
  const commentId = asInt(req.params.commentId);
  if (!Number.isInteger(commentId)) return res.status(400).json({ error: 'Invalid comment id' });
  const row = db.prepare(`
    SELECT c.id, c.user_id, m.class_id
    FROM class_message_comments c JOIN class_messages m ON m.id = c.message_id
    WHERE c.id = ?
  `).get(commentId) as any;
  if (!row || !canAccessClass(req.user!.id, req.user!.role, row.class_id)) {
    return res.status(404).json({ error: 'Comment not found' });
  }
  const allowed = row.user_id === req.user!.id || canManageClass(req.user!.id, row.class_id);
  if (!allowed) return res.status(403).json({ error: 'You cannot delete this comment' });
  db.prepare('DELETE FROM class_message_comments WHERE id = ?').run(commentId);
  res.json({ ok: true });
});

api.post('/classes/:classId/read', requireAuth, (req, res) => {
  const classId = asInt(req.params.classId);
  if (!Number.isInteger(classId)) return res.status(400).json({ error: 'Invalid class id' });
  if (!canAccessClass(req.user!.id, req.user!.role, classId)) {
    return res.status(404).json({ error: 'Class not found' });
  }
  const schema = z.object({ lastMessageId: z.number().int().min(0) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) as max_id FROM class_messages WHERE class_id = ?').get(classId) as any;
  const lastReadId = Math.min(parsed.data.lastMessageId, Number(maxRow.max_id));
  db.prepare(`
    INSERT INTO class_reads (user_id, class_id, last_read_id, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(user_id, class_id) DO UPDATE SET
      last_read_id = MAX(last_read_id, excluded.last_read_id),
      updated_at = excluded.updated_at
  `).run(req.user!.id, classId, lastReadId);
  res.json({ ok: true, lastReadId });
});

api.get('/evaluation/deep', requireAuth, (_req, res) => {
  // The closed-loop simulation takes seconds, so it is produced offline by
  // `npm run evaluate` and served from disk instead of being recomputed on
  // every request.
  const file = path.join(dataDir, 'evaluation-deep.json');
  if (!fs.existsSync(file)) {
    return res.status(404).json({ error: 'Deep evaluation not generated yet. Run `npm run evaluate`.' });
  }
  res.json(JSON.parse(fs.readFileSync(file, 'utf8')));
});

api.get('/evaluation', requireAuth, (_req, res) => {
  // Fixed timestamp keeps the benchmark reproducible between runs.
  const now = new Date('2026-11-20T08:00:00.000Z');
  const suite = runEvaluationSuite(now);
  res.json({
    ...suite,
    sensitivity: runWeightSensitivity(now),
    scalability: runScalability(now),
  });
});
