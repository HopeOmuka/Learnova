import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

export const dataDir = path.resolve(projectRoot, process.env.LEARNOVA_DATA_DIR || 'data');
export const dbPath = path.resolve(projectRoot, process.env.LEARNOVA_DB_PATH || path.join('data', 'learnova.db'));

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      contact_email TEXT NOT NULL,
      admin_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS school_join_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      note TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS email_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (class_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      due_at TEXT NOT NULL,
      estimated_hours REAL NOT NULL CHECK (estimated_hours > 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      progress REAL NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
      remaining_hours REAL NOT NULL CHECK (remaining_hours >= 0),
      status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, assignment_id)
    );

    CREATE TABLE IF NOT EXISTS dependencies (
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      depends_on_assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      PRIMARY KEY (assignment_id, depends_on_assignment_id),
      CHECK (assignment_id != depends_on_assignment_id)
    );

    CREATE TABLE IF NOT EXISTS availability (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      weekday INTEGER NOT NULL CHECK (weekday >= 0 AND weekday <= 6),
      start_minute INTEGER NOT NULL CHECK (start_minute >= 0 AND start_minute < 1440),
      end_minute INTEGER NOT NULL CHECK (end_minute > 0 AND end_minute <= 1440),
      CHECK (end_minute > start_minute)
    );

    CREATE TABLE IF NOT EXISTS schedule_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trigger TEXT NOT NULL,
      generated_at TEXT NOT NULL DEFAULT (datetime('now')),
      summary TEXT NOT NULL DEFAULT '',
      feasibility TEXT NOT NULL DEFAULT 'feasible',
      config_json TEXT NOT NULL DEFAULT '{}',
      result_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedule_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL REFERENCES schedule_runs(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER NOT NULL,
      assignment_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      course_name TEXT NOT NULL,
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      minutes INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analysis_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER REFERENCES schedule_runs(id) ON DELETE SET NULL,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER NOT NULL,
      assignment_id INTEGER NOT NULL,
      priority_score REAL NOT NULL,
      rank INTEGER NOT NULL,
      risk_level TEXT NOT NULL,
      risk_reasons_json TEXT NOT NULL,
      explanation TEXT NOT NULL,
      factors_json TEXT NOT NULL,
      planned_completion_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      edited_at TEXT,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_message_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL REFERENCES class_messages(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_reads (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      last_read_id INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, class_id)
    );

    CREATE TABLE IF NOT EXISTS focus_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id INTEGER,
      assignment_id INTEGER,
      minutes INTEGER NOT NULL CHECK (minutes > 0),
      started_at TEXT NOT NULL,
      completed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_focus_student ON focus_sessions(student_id, completed_at);
    CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
    CREATE INDEX IF NOT EXISTS idx_assignments_class ON assignments(class_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_student ON student_tasks(student_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_assignment ON student_tasks(assignment_id);
    CREATE INDEX IF NOT EXISTS idx_runs_student ON schedule_runs(student_id, generated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_history_student ON analysis_history(student_id, created_at DESC);
  `);
  // Indexes for the foreign keys and history lookups used by the API.
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_student_tasks_student ON student_tasks(student_id);
    CREATE INDEX IF NOT EXISTS idx_student_tasks_assignment ON student_tasks(assignment_id);
    CREATE INDEX IF NOT EXISTS idx_assignments_class ON assignments(class_id);
    CREATE INDEX IF NOT EXISTS idx_enrollments_class ON enrollments(class_id);
    CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
    CREATE INDEX IF NOT EXISTS idx_dependencies_assignment ON dependencies(assignment_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_schedule_runs_student ON schedule_runs(student_id, generated_at);
    CREATE INDEX IF NOT EXISTS idx_schedule_sessions_run ON schedule_sessions(run_id);
    CREATE INDEX IF NOT EXISTS idx_analysis_history_run ON analysis_history(run_id);
    CREATE INDEX IF NOT EXISTS idx_class_messages_class ON class_messages(class_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_class_comments_message ON class_message_comments(message_id);
  `);

  ensureColumn('class_messages', 'edited_at', 'TEXT');
  ensureColumn('class_messages', 'pinned', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('student_tasks', 'submitted_at', 'TEXT');
  ensureColumn('student_tasks', 'submission_text', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('student_tasks', 'submission_link', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('student_tasks', 'teacher_feedback', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('student_tasks', 'grade', 'TEXT');
  ensureColumn('student_tasks', 'submission_status', "TEXT NOT NULL DEFAULT 'assigned'");
  ensureColumn('users', 'account_mode', "TEXT NOT NULL DEFAULT 'school'");
  ensureColumn('users', 'school_id', 'INTEGER REFERENCES schools(id) ON DELETE SET NULL');
  ensureColumn('users', 'approved', 'INTEGER NOT NULL DEFAULT 1');
}

function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as any[];
  if (cols.some((c) => c.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

export function nowIso() {
  return new Date().toISOString();
}

export function resetDb() {
  db.exec(`
    DELETE FROM focus_sessions;
    DELETE FROM analysis_history;
    DELETE FROM schedule_sessions;
    DELETE FROM schedule_runs;
    DELETE FROM class_message_comments;
    DELETE FROM class_reads;
    DELETE FROM class_messages;
    DELETE FROM availability;
    DELETE FROM dependencies;
    DELETE FROM student_tasks;
    DELETE FROM assignments;
    DELETE FROM enrollments;
    DELETE FROM classes;
    DELETE FROM email_outbox;
    DELETE FROM school_join_requests;
    DELETE FROM sessions;
    DELETE FROM users;
    DELETE FROM schools;
  `);
}
