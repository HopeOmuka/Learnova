/**
 * End-to-end API integration tests.
 *
 * The server is the real Express router (server/routes.ts) mounted on an
 * ephemeral port, backed by a fresh SQLite database in a temp folder. No
 * network or project demo data is touched: LEARNOVA_DB_PATH / LEARNOVA_DATA_DIR
 * are pointed at the temp folder before any server module is imported.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const tempDir = mkdtempSync(path.join(tmpdir(), 'learnova-api-test-'));
process.env.LEARNOVA_DB_PATH = path.join(tempDir, 'test-learnova.db');
process.env.LEARNOVA_DATA_DIR = tempDir;

class TestClient {
  cookie = '';

  async request(method: string, urlPath: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.cookie) headers.cookie = this.cookie;
    const res = await fetch(base + urlPath, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    const session = setCookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('learnova_session='));
    if (session) this.cookie = session;
    const text = await res.text();
    let data: any = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }
    return { status: res.status, data, headers: res.headers };
  }
  get(p: string) { return this.request('GET', p); }
  post(p: string, b?: unknown) { return this.request('POST', p, b ?? {}); }
  patch(p: string, b?: unknown) { return this.request('PATCH', p, b ?? {}); }
}

let base = '';
let server: import('node:http').Server;
let db: any;
let hashPassword: (pw: string) => string;

const STUDENT_EMAIL = 'e2e.student@learnova.test';
const STUDENT_PW = 'password123';
const TEACHER_EMAIL = 'e2e.teacher@learnova.test';
const TEACHER_PW = 'teacher123';

beforeAll(async () => {
  const express = (await import('express')).default;
  const cookieParser = (await import('cookie-parser')).default;
  const routes = await import('../server/routes');
  const dbModule = await import('../server/db');
  const auth = await import('../server/auth');
  db = dbModule.db;
  hashPassword = auth.hashPassword;
  dbModule.initDb();

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api', routes.api);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('ephemeral server did not bind');
  base = `http://127.0.0.1:${addr.port}`;
}, 30000);

afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  try { db?.close(); } catch { /* already closed */ }
});

describe('system endpoints', () => {
  it('health reports ok and setup starts empty', async () => {
    const anon = new TestClient();
    const health = await anon.get('/api/health');
    expect(health.status).toBe(200);
    expect(health.data.ok).toBe(true);

    const setup = await anon.get('/api/setup/status');
    expect(setup.status).toBe(200);
    expect(setup.data.hasUsers).toBe(false);
  });

  it('protected endpoints reject anonymous requests with 401', async () => {
    const anon = new TestClient();
    const res = await anon.get('/api/student/bootstrap');
    expect(res.status).toBe(401);
    expect(res.data.error).toBeTruthy();
  });
});

describe('personal student flow', () => {
  const student = new TestClient();
  let taskId = 0;

  it('rejects invalid setup input with 400', async () => {
    const bad = new TestClient();
    const res = await bad.post('/api/setup/personal', { name: 'X', email: 'not-an-email', password: '12' });
    expect(res.status).toBe(400);
  });

  it('creates a personal account, starts a session and returns the user', async () => {
    const res = await student.post('/api/setup/personal', {
      name: 'E2E Student',
      email: STUDENT_EMAIL,
      password: STUDENT_PW,
    });
    expect([200, 201]).toContain(res.status);
    expect(res.data.user.email).toBe(STUDENT_EMAIL);
    expect(res.data.user.accountMode).toBe('personal');
    expect(student.cookie).toContain('learnova_session=');

    const me = await student.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.data.user.email).toBe(STUDENT_EMAIL);
  });

  it('creates, finds, edits and progresses a personal task', async () => {
    const due = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const created = await student.post('/api/student/personal-tasks', {
      title: 'E2E personal task',
      description: 'Created by the API integration test.',
      dueAt: due,
      estimatedHours: 3,
    });
    expect(created.status).toBe(201);
    expect(created.data.ok).toBe(true);

    const boot = await student.get('/api/student/bootstrap');
    expect(boot.status).toBe(200);
    const found = boot.data.analysis.tasks.find((t: any) => t.task.title === 'E2E personal task');
    expect(found).toBeTruthy();
    taskId = found.task.id;
    expect(taskId).toBeGreaterThan(0);

    const renamed = await student.patch(`/api/student/personal-tasks/${taskId}`, { title: 'E2E personal task updated' });
    expect(renamed.status).toBe(200);

    const progress = await student.patch(`/api/student/tasks/${taskId}`, { progress: 50, status: 'in_progress' });
    expect(progress.status).toBe(200);
  });

  it('logs a focus block and summarises it', async () => {
    const logged = await student.post('/api/student/focus-sessions', { taskId, minutes: 25 });
    expect(logged.status).toBe(201);
    expect(logged.data.focus.weekMinutes).toBeGreaterThanOrEqual(25);

    const summary = await student.get('/api/student/focus');
    expect(summary.status).toBe(200);
    expect(summary.data.sessions).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(summary.data.daily)).toBe(true);
    expect(summary.data.daily).toHaveLength(7);
  });

  it('exports all account data as JSON', async () => {
    const exported = await student.get('/api/account/export');
    expect(exported.status).toBe(200);
    expect(exported.data.exportVersion).toBeTruthy();
    expect(exported.data.profile.email).toBe(STUDENT_EMAIL);
    expect(Array.isArray(exported.data.focusSessions)).toBe(true);
  });

  it('blocks students from teacher-only endpoints', async () => {
    const res = await student.get('/api/teacher/bootstrap');
    expect([401, 403]).toContain(res.status);
  });

  it('logs out, rejects a wrong password, and logs back in', async () => {
    const out = await student.post('/api/auth/logout');
    expect(out.status).toBe(200);
    const me = await student.get('/api/auth/me');
    expect(me.data.user).toBeNull();

    const wrong = await new TestClient().post('/api/auth/login', { email: STUDENT_EMAIL, password: 'wrong-password' });
    expect(wrong.status).toBe(401);

    const again = await student.post('/api/auth/login', { email: STUDENT_EMAIL, password: STUDENT_PW });
    expect(again.status).toBe(200);
    expect(student.cookie).toContain('learnova_session=');
  });
});

describe('school administration flow', () => {
  const teacher = new TestClient();
  const applicant = new TestClient();
  const SCHOOL_CODE = 'E2E-CODE';
  const APPLICANT_EMAIL = 'e2e.newkid@learnova.test';

  beforeAll(async () => {
    const school = db.prepare('INSERT INTO schools (name, code, contact_email) VALUES (?, ?, ?)')
      .run('E2E School', SCHOOL_CODE, 'e2e.admin@learnova.test');
    const schoolId = Number(school.lastInsertRowid);
    db.prepare(`
      INSERT INTO users (name, email, password_hash, role, account_mode, school_id, approved)
      VALUES (?, ?, ?, 'teacher', 'school', ?, 1)
    `).run('E2E Teacher', TEACHER_EMAIL, hashPassword(TEACHER_PW), schoolId);
  });

  it('teacher signs in and public join requests are created', async () => {
    const login = await teacher.post('/api/auth/login', { email: TEACHER_EMAIL, password: TEACHER_PW });
    expect(login.status).toBe(200);
    expect(login.data.user.role).toBe('teacher');

    const join = await applicant.post('/api/school/join-request', {
      name: 'E2E New Kid',
      email: APPLICANT_EMAIL,
      password: STUDENT_PW,
      role: 'student',
      schoolCode: SCHOOL_CODE,
    });
    expect(join.status).toBe(202);
    expect(join.data.pending).toBe(true);

    const duplicate = await applicant.post('/api/school/join-request', {
      name: 'E2E New Kid',
      email: APPLICANT_EMAIL,
      password: STUDENT_PW,
      role: 'student',
      schoolCode: SCHOOL_CODE,
    });
    expect(duplicate.status).toBe(409);
  });

  it('approves the request, queues email, serves .eml and resets a password', async () => {
    const list = await teacher.get('/api/school/join-requests');
    expect(list.status).toBe(200);
    const request = list.data.requests.find((r: any) => r.email === APPLICANT_EMAIL && r.status === 'pending');
    expect(request).toBeTruthy();

    const decision = await teacher.post(`/api/school/join-requests/${request.id}/resolve`, { action: 'approve' });
    expect(decision.status).toBe(200);

    const outbox = await teacher.get('/api/school/outbox');
    expect(outbox.status).toBe(200);
    expect(outbox.data.messages.length).toBeGreaterThanOrEqual(2);

    const messageId = outbox.data.messages[0].id;
    const eml = await teacher.get(`/api/school/outbox/${messageId}/eml`);
    expect(eml.status).toBe(200);
    expect(String(eml.headers.get('content-type'))).toContain('message/rfc822');
    expect(String(eml.data)).toContain('Subject:');

    const backup = await teacher.get('/api/school/backup');
    expect(backup.status).toBe(200);
    expect(String(backup.headers.get('content-disposition'))).toContain('attachment');

    const info = await teacher.get('/api/school/info');
    expect(info.status).toBe(200);
    const member = info.data.members.find((m: any) => m.email === APPLICANT_EMAIL);
    expect(member).toBeTruthy();

    const reset = await teacher.post(`/api/school/members/${member.id}/reset-password`, {});
    expect(reset.status).toBe(200);
    expect(reset.data.temporaryPassword.length).toBeGreaterThanOrEqual(8);

    // A student session must not reach the teacher outbox.
    const student = new TestClient();
    await student.post('/api/auth/login', { email: STUDENT_EMAIL, password: STUDENT_PW });
    const blocked = await student.get('/api/school/outbox');
    expect([401, 403]).toContain(blocked.status);
  });

  it('manages the class and assignment lifecycle with teacher-only deletion', async () => {
    const createdClass = await teacher.post('/api/teacher/classes', { name: 'E2E Delete Me Class', description: 'temporary' });
    expect([200, 201]).toContain(createdClass.status);
    const classId = createdClass.data.class.id as number;
    expect(classId).toBeGreaterThan(0);

    const due = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const createdAssignment = await teacher.post('/api/teacher/assignments', {
      classId, title: 'E2E Delete Me Assignment', description: 'temporary',
      dueAt: due, estimatedHours: 1, dependencyAssignmentIds: [],
    });
    expect([200, 201]).toContain(createdAssignment.status);
    const assignmentId = createdAssignment.data.assignment.id as number;
    expect(assignmentId).toBeGreaterThan(0);

    const deleteAssignment = await teacher.request('DELETE', `/api/teacher/assignments/${assignmentId}`);
    expect(deleteAssignment.status).toBe(200);
    const deleteAssignmentAgain = await teacher.request('DELETE', `/api/teacher/assignments/${assignmentId}`);
    expect(deleteAssignmentAgain.status).toBe(404);

    const deleteClass = await teacher.request('DELETE', `/api/teacher/classes/${classId}`);
    expect(deleteClass.status).toBe(200);
    const deleteClassAgain = await teacher.request('DELETE', `/api/teacher/classes/${classId}`);
    expect(deleteClassAgain.status).toBe(404);

    // Students cannot use teacher deletion routes.
    const student = new TestClient();
    await student.post('/api/auth/login', { email: STUDENT_EMAIL, password: STUDENT_PW });
    const forbidden = await student.request('DELETE', `/api/teacher/classes/${classId}`);
    expect([401, 403, 404]).toContain(forbidden.status);
  });
});
