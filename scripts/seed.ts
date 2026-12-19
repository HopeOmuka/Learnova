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

function createUser(name: string, email: string, password: string, role: 'student' | 'teacher') {
  const info = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)').run(name, email, hashPassword(password), role);
  return Number(info.lastInsertRowid);
}

function createClass(teacherId: number, name: string, description = '') {
  const info = db.prepare('INSERT INTO classes (teacher_id, name, description) VALUES (?, ?, ?)').run(teacherId, name, description);
  return Number(info.lastInsertRowid);
}

function enroll(classId: number, studentId: number) {
  db.prepare('INSERT OR IGNORE INTO enrollments (class_id, student_id) VALUES (?, ?)').run(classId, studentId);
  ensureDefaultAvailability(studentId);
}

function createAssignment(classId: number, title: string, description: string, dueInHours: number, estimatedHours: number, deps: number[] = []) {
  const dueAt = new Date(Date.now() + dueInHours * 3600000).toISOString();
  const info = db.prepare('INSERT INTO assignments (class_id, title, description, due_at, estimated_hours) VALUES (?, ?, ?, ?, ?)').run(classId, title, description, dueAt, estimatedHours);
  const id = Number(info.lastInsertRowid);
  const depIns = db.prepare('INSERT OR IGNORE INTO dependencies (assignment_id, depends_on_assignment_id) VALUES (?, ?)');
  for (const dep of deps) depIns.run(id, dep);
  const students = db.prepare('SELECT student_id FROM enrollments WHERE class_id = ?').all(classId) as any[];
  const taskIns = db.prepare('INSERT OR IGNORE INTO student_tasks (student_id, assignment_id, progress, remaining_hours, status) VALUES (?, ?, ?, ?, ?)');
  for (const s of students) {
    // give slightly varied progress for demo
    const progress = title.includes('Research outline') ? 40 : title.includes('Math') ? 20 : 0;
    const remaining = Math.max(0, +(estimatedHours * (1 - progress / 100)).toFixed(2));
    const status = progress >= 100 ? 'completed' : progress > 0 ? 'in_progress' : 'not_started';
    taskIns.run(s.student_id, id, progress, remaining, status);
  }
  return id;
}

const teacherId = createUser('Ms. Achieng', 'teacher@learnova.local', 'password123', 'teacher');
const studentId = createUser('Hope Omuka', 'hope@learnova.local', 'password123', 'student');
const student2Id = createUser('Emmanuel Kiptoo', 'emmanuel@learnova.local', 'password123', 'student');
const student3Id = createUser('Amina Hassan', 'amina@learnova.local', 'password123', 'student');

const csClass = createClass(teacherId, 'Computer Science', 'Algorithms, systems, and software engineering');
const mathClass = createClass(teacherId, 'Mathematics', 'Problem solving and analysis');
const engClass = createClass(teacherId, 'English', 'Academic writing and communication');
enroll(csClass, studentId); enroll(csClass, student2Id); enroll(csClass, student3Id);
enroll(mathClass, studentId); enroll(mathClass, student2Id); enroll(mathClass, student3Id);
enroll(engClass, studentId); enroll(engClass, student3Id);

const outline = createAssignment(csClass, 'Research outline', 'Create the project outline and research questions.', 30, 3);
const report = createAssignment(csClass, 'Research report', 'Write the full Learnova technical report.', 72, 6, [outline]);
createAssignment(csClass, 'Presentation slides', 'Prepare the demo presentation.', 96, 3, [report]);
createAssignment(csClass, 'Algorithm test plan', 'Define test cases for the scheduler and priority engine.', 54, 4);
createAssignment(mathClass, 'Calculus problem set', 'Complete problem set 7.', 48, 4);
createAssignment(mathClass, 'Statistics revision', 'Revise probability distributions for quiz.', 24, 2.5);
createAssignment(engClass, 'Essay draft', 'Draft the literature review essay.', 60, 5);
createAssignment(engClass, 'Peer review feedback', 'Review two classmates\' drafts and provide feedback.', 84, 2);

// Give student 2 a heavier workload / overdue
db.prepare("UPDATE student_tasks SET progress=10, remaining_hours=4.5, status='in_progress' WHERE student_id=? AND assignment_id=?").run(student2Id, outline);
db.prepare("UPDATE student_tasks SET progress=0, remaining_hours=6, status='not_started' WHERE student_id=? AND assignment_id=?").run(student2Id, report);

// Give student 3 a completed task and a near-due task for variety
db.prepare("UPDATE student_tasks SET progress=100, remaining_hours=0, status='completed' WHERE student_id=? AND assignment_id=?").run(student3Id, outline);
db.prepare("UPDATE assignments SET due_at=? WHERE title='Statistics revision'").run(new Date(Date.now() + 18 * 3600000).toISOString());

refreshAnalysis(studentId, 'seed');
refreshAnalysis(student2Id, 'seed');
refreshAnalysis(student3Id, 'seed');

console.log('Seed complete.');
console.log('Teacher login: teacher@learnova.local / password123');
console.log('Student login: hope@learnova.local / password123');
console.log('Student login: emmanuel@learnova.local / password123');
console.log('Student login: amina@learnova.local / password123');
