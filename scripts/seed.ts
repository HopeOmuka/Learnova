/**
 * Demo seed for Learnova.
 *
 * Creates one teacher, three students in different situations and a term's
 * worth of classes, assignments, dependencies, progress, submissions and
 * availability. The aim is variety: overdue work next to work due today,
 * dependency chains, completed and graded items, a heavy and a light student,
 * tight and generous study time.
 *
 * Usage:
 *   npm run seed          # only if the database is empty
 *   npm run seed:reset    # wipe and recreate
 */
import { initDb, db, resetDb } from '../server/db.js';
import { hashPassword } from '../server/auth.js';
import { ensureDefaultAvailability, refreshAnalysis } from '../server/analysis.js';

const shouldReset = process.argv.includes('--reset');

initDb();
if (shouldReset) {
  resetDb();
  console.log('Database reset.');
}

const existing = db.prepare('SELECT COUNT(*) as count FROM users').get() as any;
if (Number(existing.count) > 0 && !shouldReset) {
  console.log('Database already has data. Use --reset to reseed.');
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createUser(name: string, email: string, password: string, role: 'student' | 'teacher') {
  const info = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name, email, hashPassword(password), role);
  return Number(info.lastInsertRowid);
}

function createClass(teacherId: number, name: string, description = '') {
  const info = db.prepare('INSERT INTO classes (teacher_id, name, description) VALUES (?, ?, ?)')
    .run(teacherId, name, description);
  return Number(info.lastInsertRowid);
}

function enroll(classId: number, studentId: number) {
  db.prepare('INSERT OR IGNORE INTO enrollments (class_id, student_id) VALUES (?, ?)').run(classId, studentId);
  ensureDefaultAvailability(studentId);
}

function setAvailability(studentId: number, slots: Array<[number, number, number]>) {
  db.prepare('DELETE FROM availability WHERE student_id = ?').run(studentId);
  const insert = db.prepare('INSERT INTO availability (student_id, weekday, start_minute, end_minute) VALUES (?, ?, ?, ?)');
  for (const [weekday, start, end] of slots) insert.run(studentId, weekday, start, end);
}

function createAssignment(classId: number, title: string, description: string, dueInHours: number, estimatedHours: number, deps: number[] = []) {
  const dueAt = new Date(Date.now() + dueInHours * 3600000).toISOString();
  const info = db.prepare('INSERT INTO assignments (class_id, title, description, due_at, estimated_hours) VALUES (?, ?, ?, ?, ?)')
    .run(classId, title, description, dueAt, estimatedHours);
  const id = Number(info.lastInsertRowid);
  const depIns = db.prepare('INSERT OR IGNORE INTO dependencies (assignment_id, depends_on_assignment_id) VALUES (?, ?)');
  for (const dep of deps) depIns.run(id, dep);
  const students = db.prepare('SELECT student_id FROM enrollments WHERE class_id = ?').all(classId) as any[];
  const taskIns = db.prepare("INSERT OR IGNORE INTO student_tasks (student_id, assignment_id, progress, remaining_hours, status) VALUES (?, ?, 0, ?, 'not_started')");
  for (const s of students) taskIns.run(s.student_id, id, estimatedHours);
  return id;
}

interface TaskPatch {
  progress?: number;
  remaining?: number;
  status?: 'not_started' | 'in_progress' | 'completed';
  submittedAt?: string;
  submissionText?: string;
  submissionLink?: string;
  feedback?: string;
  grade?: string;
}

function findTask(studentEmail: string, assignmentTitle: string) {
  return db.prepare(`
    SELECT st.id
    FROM student_tasks st
    JOIN users u ON u.id = st.student_id
    JOIN assignments a ON a.id = st.assignment_id
    WHERE u.email = ? AND a.title = ?
  `).get(studentEmail, assignmentTitle) as any;
}

function patchTask(studentEmail: string, assignmentTitle: string, patch: TaskPatch) {
  const row = findTask(studentEmail, assignmentTitle);
  if (!row) {
    console.warn('  (no task found for', studentEmail, assignmentTitle, ')');
    return;
  }
  const current = db.prepare('SELECT progress, remaining_hours, status FROM student_tasks WHERE id = ?').get(row.id) as any;
  const progress = patch.progress ?? Number(current.progress);
  const remaining = patch.remaining ?? Number(current.remaining_hours);
  const status = patch.status ?? (progress >= 100 ? 'completed' : progress > 0 ? 'in_progress' : current.status);
  const submittedAt = patch.submittedAt ?? null;
  const submissionStatus = submittedAt ? 'submitted' : 'assigned';
  db.prepare(`
    UPDATE student_tasks
    SET progress = ?, remaining_hours = ?, status = ?, submitted_at = ?,
        submission_text = ?, submission_link = ?, submission_status = ?,
        teacher_feedback = ?, grade = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    progress, remaining, status, submittedAt,
    patch.submissionText ?? '', patch.submissionLink ?? '', submissionStatus,
    patch.feedback ?? '', patch.grade ?? '', row.id,
  );
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

const teacherId = createUser('Ms. Achieng', 'teacher@learnova.local', 'password123', 'teacher');
const hopeId = createUser('Hope Omuka', 'hope@learnova.local', 'password123', 'student');
const emmanuelId = createUser('Emmanuel Kiptoo', 'emmanuel@learnova.local', 'password123', 'student');
const aminaId = createUser('Amina Hassan', 'amina@learnova.local', 'password123', 'student');

// Availability differs per student: tight, normal and generous.
setAvailability(hopeId, [
  [1, 18 * 60, 21 * 60], [2, 18 * 60, 21 * 60], [3, 18 * 60, 21 * 60],
  [4, 18 * 60, 21 * 60], [5, 18 * 60, 20 * 60], [6, 10 * 60, 13 * 60], [0, 15 * 60, 18 * 60],
]);
setAvailability(emmanuelId, [
  [1, 19 * 60, 21 * 60], [2, 19 * 60, 21 * 60], [3, 19 * 60, 21 * 60],
  [4, 19 * 60, 21 * 60], [5, 18 * 60, 20 * 60], [6, 9 * 60, 11 * 60],
]);
setAvailability(aminaId, [
  [1, 16 * 60, 20 * 60], [2, 16 * 60, 20 * 60], [3, 16 * 60, 20 * 60],
  [4, 16 * 60, 20 * 60], [5, 16 * 60, 19 * 60], [6, 8 * 60, 12 * 60], [0, 14 * 60, 18 * 60],
]);

const csClass = createClass(teacherId, 'Computer Science', 'Algorithms, systems, and software engineering');
const mathClass = createClass(teacherId, 'Mathematics', 'Problem solving and analysis');
const engClass = createClass(teacherId, 'English', 'Academic writing and communication');
const bioClass = createClass(teacherId, 'Biology', 'Cells, ecology and practical reports');
const histClass = createClass(teacherId, 'History', 'Kenyan and world history');

enroll(csClass, hopeId); enroll(csClass, emmanuelId); enroll(csClass, aminaId);
enroll(mathClass, hopeId); enroll(mathClass, emmanuelId); enroll(mathClass, aminaId);
enroll(engClass, hopeId); enroll(engClass, aminaId);
enroll(bioClass, hopeId); enroll(bioClass, aminaId);
enroll(histClass, emmanuelId); enroll(histClass, aminaId);

// ---------------------------------------------------------------------------
// Assignments: -40h overdue through +10 days
// ---------------------------------------------------------------------------

// Computer Science: a three-step chain plus independent work.
const outline = createAssignment(csClass, 'Research outline', 'Create the project outline and research questions.', 18, 3);
const report = createAssignment(csClass, 'Research report', 'Write the full Learnova technical report.', 72, 6, [outline]);
createAssignment(csClass, 'Presentation slides', 'Prepare the demo presentation.', 96, 3, [report]);
createAssignment(csClass, 'Algorithm test plan', 'Define test cases for the scheduler and priority engine.', 40, 4);
createAssignment(csClass, 'Debugging exercise', 'Find and fix the three failing cases.', -30, 2);
createAssignment(csClass, 'Database design task', 'Model the tables and write the queries.', 7 * 24, 5);

// Mathematics: one overdue, one due tonight, one this week, one next week.
createAssignment(mathClass, 'Calculus problem set', 'Complete problem set 7.', 30, 4);
createAssignment(mathClass, 'Statistics revision', 'Revise probability distributions for the quiz.', 6, 2.5);
createAssignment(mathClass, 'Probability quiz prep', 'Work through the past paper.', -12, 2);
createAssignment(mathClass, 'Geometry worksheet', 'Constructions and proofs.', 5 * 24, 2);

// English, Biology and History.
createAssignment(engClass, 'Essay draft', 'Draft the literature review essay.', 48, 5);
createAssignment(engClass, 'Peer review feedback', 'Review two classmates drafts and provide feedback.', 84, 2);
createAssignment(engClass, 'Reading journal', 'Weekly reflection on the set text.', 10 * 24, 1.5);
createAssignment(bioClass, 'Cell practical report', 'Write up the microscope practical.', 20, 3);
createAssignment(bioClass, 'Ecology field notes', 'Organise the field trip observations.', 6 * 24, 2.5);
createAssignment(histClass, 'Map work', 'Label and explain the trade routes.', 36, 2);
createAssignment(histClass, 'Source analysis', 'Analyse three primary sources.', 8 * 24, 3);

// ---------------------------------------------------------------------------
// Progress, submissions and grades: three different student situations
// ---------------------------------------------------------------------------

// Hope: steady, some work done, a couple of submissions, an overdue task.
patchTask('hope@learnova.local', 'Research outline', { progress: 40, remaining: 1.8 });
patchTask('hope@learnova.local', 'Research report', { progress: 15, remaining: 5.1 });
patchTask('hope@learnova.local', 'Essay draft', { progress: 25, remaining: 3.75 });
patchTask('hope@learnova.local', 'Cell practical report', { progress: 50, remaining: 1.5 });
patchTask('hope@learnova.local', 'Debugging exercise', { progress: 60, remaining: 0.8 });
patchTask('hope@learnova.local', 'Geometry worksheet', {
  progress: 100, remaining: 0, status: 'completed', submittedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
  submissionText: 'Constructions completed, proofs written in the margin.', feedback: 'Clear proofs, label the figures next time.', grade: '85%',
});
patchTask('hope@learnova.local', 'Reading journal', {
  progress: 100, remaining: 0, status: 'completed', submittedAt: new Date(Date.now() - 26 * 3600000).toISOString(),
  submissionText: 'Chapter 4 reflection.', feedback: 'Thoughtful.', grade: 'A',
});

// Emmanuel: heavy workload, little done, an overdue item.
patchTask('emmanuel@learnova.local', 'Research outline', { progress: 10, remaining: 2.7 });
patchTask('emmanuel@learnova.local', 'Calculus problem set', { progress: 20, remaining: 3.2 });
patchTask('emmanuel@learnova.local', 'Debugging exercise', { progress: 0, remaining: 2 });
patchTask('emmanuel@learnova.local', 'Map work', {
  progress: 100, remaining: 0, status: 'completed', submittedAt: new Date(Date.now() - 5 * 3600000).toISOString(),
  submissionText: 'Map attached in the folder.', feedback: 'Good detail on the routes.', grade: 'B+',
});

// Amina: mostly on top of things, with one task in progress.
patchTask('amina@learnova.local', 'Research outline', { progress: 100, remaining: 0, status: 'completed', submittedAt: new Date(Date.now() - 72 * 3600000).toISOString(), feedback: 'Strong outline.', grade: 'A-' });
patchTask('amina@learnova.local', 'Calculus problem set', { progress: 100, remaining: 0, status: 'completed', submittedAt: new Date(Date.now() - 30 * 3600000).toISOString() });
patchTask('amina@learnova.local', 'Cell practical report', { progress: 100, remaining: 0, status: 'completed', submittedAt: new Date(Date.now() - 10 * 3600000).toISOString() });
patchTask('amina@learnova.local', 'Map work', { progress: 100, remaining: 0, status: 'completed', submittedAt: new Date(Date.now() - 8 * 3600000).toISOString() });
patchTask('amina@learnova.local', 'Statistics revision', { progress: 30, remaining: 1.75 });

// Rebuild the plan for every student so the first screen is instant.
for (const studentId of [hopeId, emmanuelId, aminaId]) {
  refreshAnalysis(studentId, 'seed');
}

console.log('Seed complete.');
console.log('Teacher login: teacher@learnova.local / password123');
console.log('Student login: hope@learnova.local / password123');
console.log('Student login: emmanuel@learnova.local / password123');
console.log('Student login: amina@learnova.local / password123');
