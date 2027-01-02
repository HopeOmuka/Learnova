import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { db } from './db.js';
import { attachUser, clearSession, createSession, hashPassword, requireAuth, requireRole, setSessionCookie, verifyPassword } from './auth.js';
import { ensureDefaultAvailability, getAvailability, getLatestRun, refreshAnalysis } from './analysis.js';
import { runEvaluationSuite, runScalability, runWeightSensitivity } from '../shared/engine/comparison.js';
import { dataDir } from './db.js';
import { makeRateLimiterKey, rateLimit } from './security.js';
import { queueEmail } from './email.js';
import { coachReply, feedbackSuggestion } from './coach.js';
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
  return db.prepare(`
    SELECT u.id, u.name, u.email, u.password_hash, u.role, u.created_at, u.account_mode, u.school_id, u.approved,
           s.name as school_name
    FROM users u LEFT JOIN schools s ON s.id = u.school_id
    WHERE u.email = ? COLLATE NOCASE
  `).get(email) as any;
}

function publicUser(row: any) {
  return {
    id: row.id, name: row.name, email: row.email, role: row.role,
    accountMode: row.account_mode === 'personal' ? 'personal' : 'school',
    schoolId: row.school_id == null ? null : Number(row.school_id),
    schoolName: row.school_name ?? null,
    approved: Number(row.approved ?? 1) === 1,
    createdAt: row.created_at,
  };
}

function getSchool() {
  return db.prepare('SELECT id, name, code, contact_email, admin_user_id, created_at FROM schools ORDER BY id LIMIT 1').get() as any;
}

function makeSchoolCode(name: string) {
  const base = name.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 6) || 'SCHOOL';
  return `${base}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

api.get('/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

api.get('/setup/status', (_req, res) => {
  const school = getSchool();
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as any).c as number;
  res.json({
    hasSchool: !!school,
    school: school ? { id: school.id, name: school.name, code: school.code } : null,
    hasUsers: userCount > 0,
  });
});

api.post('/setup/personal', registerLimiter, (req, res) => {
  const schema = z.object({ name: z.string().min(2).max(80), email: z.string().email(), password: z.string().min(6).max(128) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { name, email, password } = parsed.data;
  const existing = getUserByEmail(email);
  if (existing) return res.status(409).json({ error: 'Email already registered' });
  const hash = hashPassword(password);
  const info = db.prepare("INSERT INTO users (name, email, password_hash, role, account_mode, approved) VALUES (?, ?, ?, 'student', 'personal', 1)").run(name.trim(), email.toLowerCase(), hash);
  const userId = Number(info.lastInsertRowid);
  ensureDefaultAvailability(userId);
  const sessionId = createSession(userId);
  setSessionCookie(res, sessionId);
  const row = getUserByEmail(email.toLowerCase());
  res.status(201).json({ user: publicUser(row) });
});

api.post('/setup/school', registerLimiter, (req, res) => {
  const schema = z.object({
    schoolName: z.string().min(2).max(120),
    adminName: z.string().min(2).max(80),
    adminEmail: z.string().email(),
    password: z.string().min(6).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  if (getSchool()) return res.status(409).json({ error: 'A school is already set up on this system. Ask the school admin to approve your account.' });
  const { schoolName, adminName, adminEmail, password } = parsed.data;
  if (getUserByEmail(adminEmail)) return res.status(409).json({ error: 'Email already registered' });
  const code = makeSchoolCode(schoolName);
  const hash = hashPassword(password);
  db.exec('BEGIN');
  let userId = 0;
  try {
    const schoolInfo = db.prepare('INSERT INTO schools (name, code, contact_email) VALUES (?, ?, ?)').run(schoolName.trim(), code, adminEmail.toLowerCase());
    const schoolId = Number(schoolInfo.lastInsertRowid);
    const userInfo = db.prepare("INSERT INTO users (name, email, password_hash, role, account_mode, school_id, approved) VALUES (?, ?, ?, 'teacher', 'school', ?, 1)")
      .run(adminName.trim(), adminEmail.toLowerCase(), hash, schoolId);
    userId = Number(userInfo.lastInsertRowid);
    db.prepare('UPDATE schools SET admin_user_id = ? WHERE id = ?').run(userId, schoolId);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  const sessionId = createSession(userId);
  setSessionCookie(res, sessionId);
  const row = getUserByEmail(adminEmail.toLowerCase());
  res.status(201).json({ user: publicUser(row), schoolCode: code });
});

api.post('/school/join-request', registerLimiter, (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email(),
    password: z.string().min(6).max(128),
    role: z.enum(['student', 'teacher']),
    schoolCode: z.string().trim().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const school = getSchool();
  if (!school) return res.status(400).json({ error: 'No school has been set up on this system yet. Ask your school to set up Learnova first, or use Personal mode.' });
  const { name, email, password, role, schoolCode } = parsed.data;
  if (schoolCode && schoolCode.trim().toUpperCase() !== String(school.code).toUpperCase()) {
    return res.status(400).json({ error: 'School code does not match the school set up on this system.' });
  }
  const normalized = email.toLowerCase();
  if (getUserByEmail(normalized)) return res.status(409).json({ error: 'Email already registered' });
  const existingReq = db.prepare("SELECT id, status FROM school_join_requests WHERE school_id = ? AND email = ? COLLATE NOCASE AND status = 'pending'").get(school.id, normalized) as any;
  if (existingReq) return res.status(409).json({ error: 'A join request for this email is already pending approval.' });
  const hash = hashPassword(password);
  db.prepare("INSERT INTO school_join_requests (school_id, name, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?, 'pending')")
    .run(school.id, name.trim(), normalized, hash, role);
  queueEmail({
    to: school.contact_email,
    subject: `Learnova join request: ${name.trim()} (${role})`,
    body: `A new ${role} has asked to join ${school.name} on Learnova.\n\nName: ${name.trim()}\nEmail: ${normalized}\nRole: ${role}\n\nSign in as the school admin in Learnova to approve or reject this request. This message was also saved to Learnova's local outbox.`,
  });
  res.status(202).json({ ok: true, pending: true, message: `Your request to join ${school.name} was sent to the school admin for approval.` });
});

api.get('/school/info', requireRole('teacher'), (req, res) => {
  const school = getSchool();
  if (!school || !req.user || Number(req.user.schoolId) !== Number(school.id)) return res.json({ school: null });
  const members = (db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.created_at,
      (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) as class_count
    FROM users u WHERE u.school_id = ?
    ORDER BY (u.id = ?) DESC, u.role, u.name
  `).all(school.id, school.admin_user_id ?? 0) as any[])
    .map((u: any) => ({
      id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.created_at,
      classCount: u.class_count, isAdmin: Number(u.id) === Number(school.admin_user_id),
    }));
  res.json({ school: { id: school.id, name: school.name, code: school.code, contactEmail: school.contact_email, adminUserId: school.admin_user_id }, members });
});

api.post('/school/members/:id/reset-password', requireRole('teacher'), (req, res) => {
  const id = asInt(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid member id' });
  const school = getSchool();
  if (!school || !req.user || Number(req.user.schoolId) !== Number(school.id)) return res.status(403).json({ error: 'School admin access required' });
  const member = db.prepare('SELECT id, name, email, role, school_id FROM users WHERE id = ? AND school_id = ?').get(id, school.id) as any;
  if (!member) return res.status(404).json({ error: 'Member not found in this school' });
  if (Number(member.id) === Number(req.user.id)) return res.status(400).json({ error: 'Use your Account page to change your own password.' });
  const schema = z.object({ password: z.string().min(6).max(128).optional() });
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  // Readable temporary password: no ambiguous characters (0/O, 1/l/I).
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const generated = parsed.data.password ?? Array.from({ length: 8 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(generated), member.id);
  // End every active session for this member so old sign-ins stop working.
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(member.id);
  queueEmail({
    to: member.email,
    subject: `Learnova: your ${school.name} password was reset`,
    body: `Hello ${member.name},\n\nYour ${school.name} admin reset your Learnova password. Your temporary password is: ${generated}\n\nSign in and change it from the Account page.\n\nThis message was also saved to Learnova's local outbox.`,
  });
  res.json({ ok: true, memberId: member.id, name: member.name, email: member.email, temporaryPassword: generated });
});

api.get('/school/outbox', requireRole('teacher'), (req, res) => {
  const school = getSchool();
  if (!school || !req.user || Number(req.user.schoolId) !== Number(school.id)) return res.json({ messages: [], smtpConfigured: false });
  const messages = db.prepare(`
    SELECT id, to_email, subject, body, status, error, created_at, sent_at
    FROM email_outbox ORDER BY id DESC LIMIT 100
  `).all();
  res.json({ messages, smtpConfigured: !!process.env.SMTP_HOST });
});

api.get('/school/outbox/:id/eml', requireRole('teacher'), (req, res) => {
  const school = getSchool();
  if (!school || !req.user || Number(req.user.schoolId) !== Number(school.id)) return res.status(403).json({ error: 'Outbox not available' });
  const id = asInt(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid message id' });
  const row = db.prepare('SELECT id, to_email, subject, body FROM email_outbox WHERE id = ?').get(id) as any;
  if (!row) return res.status(404).json({ error: 'Message not found' });
  // Prefer the exact .eml file written when the message was queued; rebuild it from
  // the database if the outbox folder was cleaned, so the download always works.
  let content = '';
  try {
    const outDir = path.join(dataDir, 'outbox');
    const match = fs.existsSync(outDir)
      ? fs.readdirSync(outDir).filter((f) => f.startsWith(`${id}-`) && f.endsWith('.eml')).sort().pop()
      : undefined;
    if (match) content = fs.readFileSync(path.join(outDir, match), 'utf8');
  } catch {
    content = '';
  }
  if (!content) {
    content = ['To: ' + row.to_email, 'From: ' + (process.env.SMTP_FROM || 'learnova@localhost'), 'Subject: ' + row.subject, '', row.body, ''].join('\n');
  }
  res.setHeader('Content-Type', 'message/rfc822; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="learnova-message-${id}.eml"`);
  res.send(content);
});

api.get('/school/backup', requireRole('teacher'), (req, res) => {
  const school = getSchool();
  if (!school || !req.user || Number(req.user.schoolId) !== Number(school.id)) {
    return res.status(403).json({ error: 'School admin access required' });
  }
  try {
    const backupDir = path.join(dataDir, 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `learnova-backup-${stamp}.db`;
    const filePath = path.join(backupDir, fileName);
    // VACUUM INTO writes one consistent, compact snapshot even while the WAL is active.
    const sqlPath = filePath.split(path.sep).join('/').replace(/'/g, "''");
    db.exec(`VACUUM INTO '${sqlPath}'`);
    res.download(filePath, fileName, (err) => {
      if (err && !res.headersSent) res.status(500).json({ error: 'Could not send the backup file' });
    });
  } catch (e: any) {
    res.status(500).json({ error: 'Backup failed', detail: String(e?.message || e).slice(0, 300) });
  }
});

api.get('/school/join-requests', requireRole('teacher'), (req, res) => {
  const school = getSchool();
  if (!school || !req.user || Number(req.user.schoolId) !== Number(school.id)) return res.json({ requests: [] });
  const requests = db.prepare(`
    SELECT id, name, email, role, status, created_at, resolved_at, note
    FROM school_join_requests WHERE school_id = ? ORDER BY status='pending' DESC, created_at DESC LIMIT 200
  `).all(school.id);
  res.json({ requests, school: { id: school.id, name: school.name, code: school.code, contactEmail: school.contact_email } });
});

api.post('/school/join-requests/:id/resolve', requireRole('teacher'), (req, res) => {
  const id = asInt(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid request id' });
  const schema = z.object({ action: z.enum(['approve', 'reject']), note: z.string().max(300).optional().default('') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const school = getSchool();
  if (!school || !req.user || Number(req.user.schoolId) !== Number(school.id)) return res.status(403).json({ error: 'School admin access required' });
  const jr = db.prepare('SELECT * FROM school_join_requests WHERE id = ? AND school_id = ?').get(id, school.id) as any;
  if (!jr) return res.status(404).json({ error: 'Request not found' });
  if (jr.status !== 'pending') return res.status(400).json({ error: 'Request already resolved' });
  if (parsed.data.action === 'reject') {
    db.prepare("UPDATE school_join_requests SET status='rejected', resolved_at=datetime('now'), resolved_by=?, note=? WHERE id=?").run(req.user.id, parsed.data.note || '', id);
    return res.json({ ok: true, status: 'rejected' });
  }
  if (getUserByEmail(jr.email)) return res.status(409).json({ error: 'A user with this email already exists' });
  db.exec('BEGIN');
  let userId = 0;
  try {
    const info = db.prepare("INSERT INTO users (name,email,password_hash,role,account_mode,school_id,approved) VALUES (?,?,?,?, 'school', ?, 1)")
      .run(jr.name, jr.email, jr.password_hash, jr.role, school.id);
    userId = Number(info.lastInsertRowid);
    if (jr.role === 'student') ensureDefaultAvailability(userId);
    db.prepare("UPDATE school_join_requests SET status='approved', resolved_at=datetime('now'), resolved_by=?, note=? WHERE id=?").run(req.user!.id, parsed.data.note || '', id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  queueEmail({
    to: jr.email,
    subject: `Learnova: your ${school.name} account was approved`,
    body: `Hello ${jr.name},\n\nYour Learnova ${jr.role} account for ${school.name} was approved. You can now sign in with your email and password.\n\nThis message was also saved to Learnova's local outbox.`,
  });
  res.json({ ok: true, status: 'approved', userId });
});

// Legacy registration endpoint: only personal self-registration is allowed now.
api.post('/auth/register', registerLimiter, (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80),
    email: z.string().email(),
    password: z.string().min(6).max(128),
    role: z.enum(['student', 'teacher']),
    mode: z.enum(['personal']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { name, email, password, role } = parsed.data;
  // School-mode users must go through school setup or join request.
  if (role === 'teacher' || parsed.data.mode !== 'personal') {
    return res.status(400).json({ error: 'School accounts must be created through school setup or a school join request. Use Personal mode for a private homework workspace.' });
  }
  const existing = getUserByEmail(email);
  if (existing) return res.status(409).json({ error: 'Email already registered' });
  const hash = hashPassword(password);
  const info = db.prepare("INSERT INTO users (name, email, password_hash, role, account_mode, approved) VALUES (?, ?, ?, 'student', 'personal', 1)").run(name, email.toLowerCase(), hash);
  const userId = Number(info.lastInsertRowid);
  ensureDefaultAvailability(userId);
  const sessionId = createSession(userId);
  setSessionCookie(res, sessionId);
  const row = getUserByEmail(email.toLowerCase());
  res.status(201).json({ user: publicUser(row) });
});

api.post('/auth/login', loginLimiter, (req, res) => {
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = getUserByEmail(parsed.data.email);
  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    const pending = db.prepare("SELECT id, status FROM school_join_requests WHERE email = ? COLLATE NOCASE ORDER BY created_at DESC LIMIT 1").get(parsed.data.email.toLowerCase()) as any;
    if (pending?.status === 'pending') return res.status(403).json({ error: 'Your school join request is still waiting for admin approval.' });
    if (pending?.status === 'rejected') return res.status(403).json({ error: 'Your school join request was not approved. Please contact the school admin.' });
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

api.get('/account/export', requireAuth, (req, res) => {
  const user = req.user!;
  const profile = {
    id: user.id, name: user.name, email: user.email, role: user.role,
    accountMode: user.accountMode, approved: user.approved, createdAt: user.createdAt,
    schoolName: user.accountMode === 'school' ? user.schoolName ?? null : null,
  };
  const messages = db.prepare(`
    SELECT m.id, c.name as class_name, m.body, m.created_at, m.edited_at, m.pinned
    FROM class_messages m JOIN classes c ON c.id = m.class_id
    WHERE m.user_id = ? ORDER BY m.id DESC LIMIT 500
  `).all(user.id);
  let data: any;
  if (user.role === 'student') {
    const classes = (db.prepare(`
      SELECT c.id, c.name, c.description, u.name as teacher_name
      FROM enrollments e
      JOIN classes c ON c.id = e.class_id
      JOIN users u ON u.id = c.teacher_id
      WHERE e.student_id = ? ORDER BY c.name
    `).all(user.id) as any[]).map(c => ({ ...c, name: c.name === '__personal__' ? 'Personal tasks' : c.name }));
    const tasks = db.prepare(`
      SELECT st.id as task_id, st.assignment_id, st.status, st.progress, st.remaining_hours,
             st.submitted_at, st.submission_text, st.submission_link, st.teacher_feedback, st.grade,
             st.submission_status, a.title, a.description, a.due_at, a.estimated_hours,
             CASE WHEN c.name = '__personal__' THEN 'Personal tasks' ELSE c.name END as class_name
      FROM student_tasks st
      JOIN assignments a ON a.id = st.assignment_id
      JOIN classes c ON c.id = a.class_id
      WHERE st.student_id = ? ORDER BY a.due_at ASC
    `).all(user.id);
    const focusSessions = db.prepare(`
      SELECT id, task_id, assignment_id, minutes, started_at, completed_at
      FROM focus_sessions WHERE student_id = ? ORDER BY completed_at DESC
    `).all(user.id);
    const planHistory = db.prepare(`
      SELECT id, trigger, generated_at, summary, feasibility
      FROM schedule_runs WHERE student_id = ? ORDER BY id DESC LIMIT 25
    `).all(user.id);
    const availability = getAvailability(user.id);
    const latest = getLatestRun(user.id);
    data = { classes, tasks, availability, focusSessions, plan: latest?.result ?? null, planHistory, messages };
  } else {
    const classes = db.prepare(`
      SELECT c.id, c.name, c.description, c.created_at,
        (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) as student_count,
        (SELECT COUNT(*) FROM assignments a WHERE a.class_id = c.id) as assignment_count
      FROM classes c WHERE c.teacher_id = ? ORDER BY c.name
    `).all(user.id);
    const assignments = db.prepare(`
      SELECT a.id, a.title, a.description, a.due_at, a.estimated_hours, c.name as class_name
      FROM assignments a JOIN classes c ON c.id = a.class_id
      WHERE c.teacher_id = ? ORDER BY a.due_at ASC
    `).all(user.id);
    const submissions = db.prepare(`
      SELECT st.id as task_id, st.assignment_id, u.name as student_name, u.email as student_email,
             a.title as assignment_title, c.name as class_name, a.due_at, st.status, st.progress,
             st.remaining_hours, st.submitted_at, st.submission_text, st.submission_link,
             st.teacher_feedback, st.grade, st.submission_status
      FROM student_tasks st
      JOIN users u ON u.id = st.student_id
      JOIN assignments a ON a.id = st.assignment_id
      JOIN classes c ON c.id = a.class_id
      WHERE c.teacher_id = ? ORDER BY a.due_at ASC
    `).all(user.id);
    const students = db.prepare(`
      SELECT DISTINCT u.id, u.name, u.email
      FROM users u JOIN enrollments e ON e.student_id = u.id JOIN classes c ON c.id = e.class_id
      WHERE c.teacher_id = ? ORDER BY u.name
    `).all(user.id);
    data = { classes, assignments, submissions, students, messages };
  }
  res.setHeader('Content-Disposition', `attachment; filename="learnova-data-${user.role}-${user.id}.json"`);
  res.json({ app: 'Learnova', exportVersion: 1, exportedAt: new Date().toISOString(), profile, ...data });
});

api.get('/student/bootstrap', requireRole('student'), (req, res) => {
  const user = req.user!;
  ensureDefaultAvailability(user.id);
  const classes = (db.prepare(`
    SELECT c.id, c.name, c.description, u.name as teacher_name
    FROM enrollments e
    JOIN classes c ON c.id = e.class_id
    JOIN users u ON u.id = c.teacher_id
    WHERE e.student_id = ?
    ORDER BY c.name
  `).all(user.id) as any[]).map(c => ({ ...c, name: c.name === '__personal__' ? 'Personal tasks' : c.name, isPersonal: c.name === '__personal__' }));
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
           a.title, a.description, a.due_at, a.estimated_hours,
           CASE WHEN c.name = '__personal__' THEN 'Personal tasks' ELSE c.name END as class_name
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

api.post('/student/coach', requireRole('student'), async (req, res) => {
  const schema = z.object({ question: z.string().max(500).optional().default('') });
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const latest = getLatestRun(req.user!.id);
  const result = latest?.result ?? refreshAnalysis(req.user!.id, 'coach').result;
  const reply = await coachReply(result, parsed.data.question || '');
  res.json(reply);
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


api.post('/student/personal-tasks', requireRole('student'), (req, res) => {
  if (req.user!.accountMode !== 'personal') return res.status(400).json({ error: 'Personal tasks are only available in Personal mode.' });
  const schema = z.object({
    title: z.string().min(2).max(160),
    description: z.string().max(4000).optional().default(''),
    dueAt: z.string().min(1),
    estimatedHours: z.number().positive().max(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { title, description, dueAt, estimatedHours } = parsed.data;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return res.status(400).json({ error: 'Invalid due date' });
  const studentId = req.user!.id;
  let cls = db.prepare("SELECT id FROM classes WHERE name = '__personal__' AND teacher_id = ?").get(studentId) as any;
  if (!cls) {
    const info = db.prepare("INSERT INTO classes (teacher_id, name, description) VALUES (?, '__personal__', 'Personal workspace')").run(studentId);
    cls = { id: Number(info.lastInsertRowid) };
    db.prepare("INSERT OR IGNORE INTO enrollments (class_id, student_id) VALUES (?, ?)").run(cls.id, studentId);
  }
  const a = db.prepare("INSERT INTO assignments (class_id, title, description, due_at, estimated_hours) VALUES (?, ?, ?, ?, ?)")
    .run(cls.id, title.trim(), description || '', due.toISOString(), estimatedHours);
  const assignmentId = Number(a.lastInsertRowid);
  db.prepare("INSERT INTO student_tasks (student_id, assignment_id, progress, remaining_hours, status) VALUES (?, ?, 0, ?, 'not_started')")
    .run(studentId, assignmentId, estimatedHours);
  const { result, changes } = refreshAnalysis(studentId, 'personal-task-created');
  res.status(201).json({ ok: true, analysis: result, changes });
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

api.patch('/student/personal-tasks/:taskId', requireRole('student'), (req, res) => {
  const taskId = asInt(req.params.taskId);
  if (!Number.isInteger(taskId)) return res.status(400).json({ error: 'Invalid task id' });
  const schema = z.object({
    title: z.string().min(2).max(160).optional(),
    description: z.string().max(4000).optional(),
    dueAt: z.string().optional(),
    estimatedHours: z.number().positive().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const row = db.prepare(`
    SELECT st.id, st.assignment_id, st.progress, st.remaining_hours, st.status,
           a.title, a.description, a.due_at, a.estimated_hours, c.name as class_name, c.teacher_id
    FROM student_tasks st
    JOIN assignments a ON a.id = st.assignment_id
    JOIN classes c ON c.id = a.class_id
    WHERE st.id = ? AND st.student_id = ?
  `).get(taskId, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Task not found' });
  const isPersonal = row.class_name === '__personal__' && Number(row.teacher_id) === req.user!.id;
  if (!isPersonal) return res.status(403).json({ error: 'Only personal tasks can be edited here.' });

  const title = parsed.data.title !== undefined ? parsed.data.title.trim() : row.title;
  const description = parsed.data.description !== undefined ? parsed.data.description.trim() : row.description;
  let dueAt = row.due_at;
  if (parsed.data.dueAt !== undefined) {
    const due = new Date(parsed.data.dueAt);
    if (Number.isNaN(due.getTime())) return res.status(400).json({ error: 'Invalid due date' });
    dueAt = due.toISOString();
  }
  const estimatedHours = parsed.data.estimatedHours !== undefined ? parsed.data.estimatedHours : Number(row.estimated_hours);
  const hoursChanged = Math.abs(estimatedHours - Number(row.estimated_hours)) > 0.001;
  const progress = Number(row.progress || 0);
  let remainingHours = Number(row.remaining_hours || 0);
  let status = row.status;
  if (hoursChanged) {
    if (status === 'completed' || progress >= 100) {
      remainingHours = 0;
    } else {
      remainingHours = Math.max(0.1, Math.round(estimatedHours * Math.max(0.05, 1 - progress / 100) * 100) / 100);
      if (progress > 0 && status === 'not_started') status = 'in_progress';
    }
  }

  db.prepare('UPDATE assignments SET title = ?, description = ?, due_at = ?, estimated_hours = ? WHERE id = ?')
    .run(title, description, dueAt, estimatedHours, row.assignment_id);
  db.prepare('UPDATE student_tasks SET remaining_hours = ?, status = ?, updated_at = datetime(\'now\') WHERE id = ? AND student_id = ?')
    .run(remainingHours, status, taskId, req.user!.id);
  const { result, changes } = refreshAnalysis(req.user!.id, 'personal-task-updated');
  const task = db.prepare(`
    SELECT st.id as task_id, st.assignment_id, st.status, st.progress, st.remaining_hours, st.updated_at,
           a.title, a.description, a.due_at, a.estimated_hours
    FROM student_tasks st JOIN assignments a ON a.id = st.assignment_id
    WHERE st.id = ? AND st.student_id = ?
  `).get(taskId, req.user!.id);
  res.json({ ok: true, analysis: result, changes, task });
});

api.delete('/student/tasks/:taskId', requireRole('student'), (req, res) => {
  const taskId = asInt(req.params.taskId);
  if (!Number.isInteger(taskId)) return res.status(400).json({ error: 'Invalid task id' });
  const row = db.prepare(`
    SELECT st.id, st.assignment_id, c.teacher_id as class_owner, c.name as class_name
    FROM student_tasks st JOIN assignments a ON a.id = st.assignment_id JOIN classes c ON c.id = a.class_id
    WHERE st.id = ? AND st.student_id = ?
  `).get(taskId, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Task not found' });
  const isPersonal = row.class_name === '__personal__' && Number(row.class_owner) === req.user!.id;
  if (!isPersonal) return res.status(403).json({ error: 'Only personal tasks can be deleted here.' });
  db.prepare('DELETE FROM dependencies WHERE assignment_id = ? OR depends_on_assignment_id = ?').run(row.assignment_id, row.assignment_id);
  db.prepare('DELETE FROM student_tasks WHERE assignment_id = ?').run(row.assignment_id);
  db.prepare('DELETE FROM assignments WHERE id = ?').run(row.assignment_id);
  const { result, changes } = refreshAnalysis(req.user!.id, 'personal-task-deleted');
  res.json({ ok: true, analysis: result, changes });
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

function focusSummary(studentId: number) {
  const rows = db.prepare(`
    SELECT fs.id, fs.task_id, fs.assignment_id, fs.minutes, fs.started_at, fs.completed_at,
           a.title as task_title, c.name as class_name
    FROM focus_sessions fs
    LEFT JOIN student_tasks st ON st.id = fs.task_id
    LEFT JOIN assignments a ON a.id = st.assignment_id
    LEFT JOIN classes c ON c.id = a.class_id
    WHERE fs.student_id = ?
    ORDER BY fs.completed_at DESC, fs.id DESC
  `).all(studentId) as any[];
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const mondayOffset = (now.getDay() + 6) % 7;
  const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset).getTime();
  // Monday-to-Sunday strip for the current week, in the server's local time.
  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayKey = dateKey(now);
  const daily = dayLabels.map((label, index) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset + index);
    const key = dateKey(d);
    return { date: key, label, minutes: 0, isToday: key === todayKey, isFuture: key > todayKey };
  });
  const dayIndex = new Map(daily.map((day, index) => [day.date, index]));
  let todayMinutes = 0;
  let weekMinutes = 0;
  let totalMinutes = 0;
  const byTask: Record<string, number> = {};
  for (const r of rows) {
    const raw = String(r.completed_at || '');
    const parsed = raw.includes('T') || raw.endsWith('Z') ? Date.parse(raw) : Date.parse(raw.replace(' ', 'T') + 'Z');
    const when = Number.isFinite(parsed) ? parsed : Date.now();
    const mins = Number(r.minutes || 0);
    totalMinutes += mins;
    if (when >= startOfDay) todayMinutes += mins;
    if (when >= startOfWeek) weekMinutes += mins;
    const localDay = dateKey(new Date(when));
    const dayAt = dayIndex.get(localDay);
    if (dayAt !== undefined) daily[dayAt].minutes += mins;
    if (r.task_id != null) {
      const key = String(r.task_id);
      byTask[key] = (byTask[key] || 0) + mins;
    }
  }
  const recent = rows.slice(0, 5).map((r) => ({
    id: r.id,
    taskId: r.task_id,
    title: r.task_title || 'Study session',
    className: r.class_name === '__personal__' ? 'Personal tasks' : (r.class_name || ''),
    minutes: r.minutes,
    completedAt: r.completed_at,
  }));
  return { todayMinutes, weekMinutes, totalMinutes, sessions: rows.length, byTask, daily, recent };
}

api.get('/student/focus', requireRole('student'), (req, res) => {
  res.json(focusSummary(req.user!.id));
});

api.post('/student/focus-sessions', requireRole('student'), (req, res) => {
  const schema = z.object({
    taskId: z.number().int(),
    minutes: z.number().int().min(1).max(240),
    startedAt: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const task = db.prepare('SELECT id, assignment_id FROM student_tasks WHERE id = ? AND student_id = ?').get(parsed.data.taskId, req.user!.id) as any;
  if (!task) return res.status(404).json({ error: 'Task not found' });
  const startedAt = parsed.data.startedAt || new Date(Date.now() - parsed.data.minutes * 60000).toISOString();
  db.prepare('INSERT INTO focus_sessions (student_id, task_id, assignment_id, minutes, started_at) VALUES (?, ?, ?, ?, ?)')
    .run(req.user!.id, task.id, task.assignment_id, parsed.data.minutes, startedAt);
  res.status(201).json({ ok: true, focus: focusSummary(req.user!.id) });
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
      AVG(CASE WHEN st.status != 'completed' THEN st.progress END) as avg_progress,
      (SELECT COALESCE(SUM(fs.minutes), 0) FROM focus_sessions fs WHERE fs.student_id = u.id AND fs.completed_at >= datetime('now', '-7 days')) as focus_minutes_7d,
      (SELECT COUNT(*) FROM focus_sessions fs WHERE fs.student_id = u.id AND fs.completed_at >= datetime('now', '-7 days')) as focus_sessions_7d
    FROM users u
    JOIN enrollments e ON e.student_id = u.id
    JOIN classes c ON c.id = e.class_id
    LEFT JOIN student_tasks st ON st.student_id = u.id
    LEFT JOIN assignments a ON a.id = st.assignment_id AND a.class_id = c.id
    WHERE c.teacher_id = ?
    GROUP BY u.id, u.name
    ORDER BY overdue_tasks DESC, remaining_hours DESC
  `).all(teacherId);

  const submissionsRaw = db.prepare(`
    SELECT st.id as task_id, st.assignment_id, st.student_id, u.name as student_name, u.email as student_email,
           a.title as assignment_title, c.name as class_name, a.due_at, st.status, st.progress, st.remaining_hours,
           st.submitted_at, st.submission_text, st.submission_link, st.teacher_feedback, st.grade, st.submission_status
    FROM student_tasks st
    JOIN users u ON u.id = st.student_id
    JOIN assignments a ON a.id = st.assignment_id
    JOIN classes c ON c.id = a.class_id
    WHERE c.teacher_id = ?
    ORDER BY st.submitted_at DESC, a.due_at ASC
  `).all(teacherId) as any[];

  // Attach real plan notes (risk/why) so teachers see data-backed context.
  const latestByStudent = new Map<number, any>();
  for (const s of submissionsRaw) {
    if (latestByStudent.has(s.student_id)) continue;
    const run = db.prepare('SELECT result_json FROM schedule_runs WHERE student_id = ? ORDER BY generated_at DESC, id DESC LIMIT 1').get(s.student_id) as any;
    if (run?.result_json) {
      try { latestByStudent.set(s.student_id, JSON.parse(run.result_json)); } catch {}
    }
  }
  const submissions = submissionsRaw.map((s: any) => {
    const result = latestByStudent.get(s.student_id);
    const task = result?.tasks?.find((x: any) => Number(x.task?.id) === Number(s.task_id));
    return {
      ...s,
      plan_risk: task?.risk?.label || null,
      plan_note: task?.explanation?.headline || task?.priority?.summary || null,
      plan_next_step: task?.explanation?.nextStep || null,
    };
  });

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

api.delete('/teacher/assignments/:assignmentId', requireRole('teacher'), (req, res) => {
  const assignmentId = asInt(req.params.assignmentId);
  if (!Number.isInteger(assignmentId)) return res.status(400).json({ error: 'Invalid assignment id' });
  const assignment = db.prepare(`
    SELECT a.id, c.teacher_id
    FROM assignments a JOIN classes c ON c.id = a.class_id
    WHERE a.id = ?
  `).get(assignmentId) as any;
  if (!assignment || Number(assignment.teacher_id) !== Number(req.user!.id)) {
    return res.status(404).json({ error: 'Assignment not found' });
  }
  const affected = db.prepare('SELECT DISTINCT student_id FROM student_tasks WHERE assignment_id = ?')
    .all(assignmentId) as Array<{ student_id: number }>;
  db.exec('BEGIN');
  try {
    // Focus rows reference the assignment by plain id, so remove them explicitly.
    db.prepare('DELETE FROM focus_sessions WHERE assignment_id = ?').run(assignmentId);
    // student_tasks and dependencies cascade from assignments.
    db.prepare('DELETE FROM assignments WHERE id = ?').run(assignmentId);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  for (const row of affected) {
    try { refreshAnalysis(row.student_id, 'teacher-assignment-deleted'); } catch { /* plan refresh is best-effort */ }
  }
  res.json({ ok: true, id: assignmentId });
});

api.delete('/teacher/classes/:classId', requireRole('teacher'), (req, res) => {
  const classId = asInt(req.params.classId);
  if (!Number.isInteger(classId)) return res.status(400).json({ error: 'Invalid class id' });
  const cls = db.prepare('SELECT id, teacher_id FROM classes WHERE id = ?').get(classId) as any;
  if (!cls || Number(cls.teacher_id) !== Number(req.user!.id)) {
    return res.status(404).json({ error: 'Class not found' });
  }
  const affected = db.prepare('SELECT DISTINCT student_id FROM enrollments WHERE class_id = ?')
    .all(classId) as Array<{ student_id: number }>;
  db.exec('BEGIN');
  try {
    db.prepare(`
      DELETE FROM focus_sessions
      WHERE assignment_id IN (SELECT id FROM assignments WHERE class_id = ?)
    `).run(classId);
    // Cascades: assignments -> student_tasks/dependencies; enrollments, messages -> comments, reads.
    db.prepare('DELETE FROM classes WHERE id = ?').run(classId);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  for (const row of affected) {
    try { refreshAnalysis(row.student_id, 'teacher-class-deleted'); } catch { /* best-effort */ }
  }
  res.json({ ok: true, id: classId });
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


api.post('/teacher/submissions/:taskId/suggest-feedback', requireRole('teacher'), async (req, res) => {
  const taskId = asInt(req.params.taskId);
  if (!Number.isInteger(taskId)) return res.status(400).json({ error: 'Invalid task id' });
  const row = db.prepare(`
    SELECT st.id, st.progress, st.remaining_hours, st.submission_text, st.student_id,
           u.name as student_name, a.title as assignment_title
    FROM student_tasks st
    JOIN users u ON u.id = st.student_id
    JOIN assignments a ON a.id = st.assignment_id
    JOIN classes c ON c.id = a.class_id
    WHERE st.id = ? AND c.teacher_id = ?
  `).get(taskId, req.user!.id) as any;
  if (!row) return res.status(404).json({ error: 'Submission not found' });
  let riskLabel = ''; let reason = '';
  try {
    const latest = db.prepare('SELECT result_json FROM schedule_runs WHERE student_id = ? ORDER BY generated_at DESC, id DESC LIMIT 1').get(row.student_id) as any;
    if (latest?.result_json) {
      const result = JSON.parse(latest.result_json);
      const task = (result.tasks || []).find((x: any) => Number(x.task?.id) === taskId);
      if (task) { riskLabel = task.risk?.label || ''; reason = task.explanation?.headline || task.priority?.summary || ''; }
    }
  } catch {}
  const suggestion = await feedbackSuggestion({
    studentName: row.student_name,
    taskTitle: row.assignment_title,
    submissionText: row.submission_text || '',
    progress: Number(row.progress || 0),
    remainingHours: Number(row.remaining_hours || 0),
    riskLabel, reason,
  });
  res.json(suggestion);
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
