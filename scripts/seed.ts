/**
 * Demo seed for Learnova.
 *
 * Builds a small school: 347 students, six teachers, fifteen classes and a
 * term of assignments with mixed deadlines, dependencies, progress,
 * submissions and grades. Most students end up with a workable plan, a few
 * with a tight or impossible one, the way a real school looks.
 *
 * Only a handful of accounts can sign in (the demo accounts below); the rest
 * exist so the reports, the matrix and the workload lists look real.
 *
 * Usage:
 *   npm run seed          # only if the database is empty
 *   npm run seed:reset    # wipe and recreate
 */
import { initDb, db, resetDb } from '../server/db.js';
import { hashPassword } from '../server/auth.js';
import { ensureDefaultAvailability, refreshAnalysis } from '../server/analysis.js';
import { mulberry32 } from '../shared/engine/random.js';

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

// One hash for every demo account: hashing 350 times would make the seed slow,
// and these are fictional local accounts with the same known password.
const demoHash = hashPassword('password123');
const rng = mulberry32(2026);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let DEMO_SCHOOL_ID = 0;
function createUser(name: string, email: string, role: 'student' | 'teacher') {
  const info = db.prepare('INSERT INTO users (name, email, password_hash, role, account_mode, school_id, approved) VALUES (?, ?, ?, ?, ?, ?, 1)')
    .run(name, email, demoHash, role, 'school', DEMO_SCHOOL_ID || null);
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

function postMessage(classId: number, userId: number, body: string, minutesAgo: number, pinned = false) {
  const info = db.prepare("INSERT INTO class_messages (class_id, user_id, body, pinned, created_at) VALUES (?, ?, ?, ?, datetime('now', ?))")
    .run(classId, userId, body, pinned ? 1 : 0, `-${minutesAgo} minutes`);
  return Number(info.lastInsertRowid);
}

function postComment(messageId: number, userId: number, body: string, minutesAgo: number) {
  db.prepare("INSERT INTO class_message_comments (message_id, user_id, body, created_at) VALUES (?, ?, ?, datetime('now', ?))")
    .run(messageId, userId, body, `-${minutesAgo} minutes`);
}

interface CreatedAssignment { id: number; classId: number; subject: string; title: string }

function createAssignment(classId: number, subject: string, title: string, description: string, dueInHours: number, estimatedHours: number, deps: number[] = []): CreatedAssignment {
  const dueAt = new Date(Date.now() + dueInHours * 3600000).toISOString();
  const info = db.prepare('INSERT INTO assignments (class_id, title, description, due_at, estimated_hours) VALUES (?, ?, ?, ?, ?)')
    .run(classId, title, description, dueAt, estimatedHours);
  const id = Number(info.lastInsertRowid);
  const depIns = db.prepare('INSERT OR IGNORE INTO dependencies (assignment_id, depends_on_assignment_id) VALUES (?, ?)');
  for (const dep of deps) depIns.run(id, dep);
  const students = db.prepare('SELECT student_id FROM enrollments WHERE class_id = ?').all(classId) as any[];
  const taskIns = db.prepare("INSERT OR IGNORE INTO student_tasks (student_id, assignment_id, progress, remaining_hours, status) VALUES (?, ?, 0, ?, 'not_started')");
  for (const s of students) taskIns.run(s.student_id, id, estimatedHours);
  return { id, classId, subject, title };
}

const FIRST_NAMES = ['Aisha', 'Brian', 'Cynthia', 'David', 'Esther', 'Faith', 'George', 'Grace', 'Hassan', 'Irene',
  'James', 'Joy', 'Kelvin', 'Kevin', 'Lucy', 'Mary', 'Michael', 'Mercy', 'Nancy', 'Peter',
  'Sarah', 'Sharon', 'Victor', 'Wanjiru', 'Collins', 'Dennis', 'Diana', 'Edwin', 'Fiona', 'Geoffrey',
  'Hellen', 'Ian', 'Jane', 'John', 'Joseph', 'Karen', 'Lilian', 'Margaret', 'Martin', 'Naomi',
  'Paul', 'Rebecca', 'Samuel', 'Susan', 'Timothy', 'Vivian', 'Walter', 'Yvonne'];
const LAST_NAMES = ['Otieno', 'Wanjiku', 'Mwangi', 'Ochieng', 'Kiptoo', 'Hassan', 'Njeri', 'Kimani', 'Omondi', 'Mutua',
  'Chebet', 'Wekesa', 'Onyango', 'Kamau', 'Auma', 'Barasa', 'Cheruiyot', 'Gitau', 'Juma', 'Kariuki',
  'Koech', 'Makori', 'Njoroge', 'Nyambura', 'Oduya', 'Rotich', 'Simiyu', 'Wambui', 'Maina', 'Muthoni'];

function generatePeople(count: number) {
  const people: Array<{ name: string; email: string }> = [];
  const used = new Set<string>();
  for (let i = 0; i < count; i += 1) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length];
    const base = `${first}.${last}`.toLowerCase();
    let email = base;
    let suffix = 2;
    while (used.has(email)) { email = `${base}${suffix}`; suffix += 1; }
    used.add(email);
    people.push({ name: `${first} ${last}`, email: `${email}@learnova.local` });
  }
  return people;
}

// ---------------------------------------------------------------------------
// School setup (demo)
// ---------------------------------------------------------------------------
const schoolInfo = db.prepare('INSERT INTO schools (name, code, contact_email) VALUES (?, ?, ?)')
  .run('Starehe Boys Centre Demo', 'STAREHE-DEMO', 'admin@learnova.local');
DEMO_SCHOOL_ID = Number(schoolInfo.lastInsertRowid);

// ---------------------------------------------------------------------------
// People: 6 teachers and 347 students (the three demo students included)
// ---------------------------------------------------------------------------

// One transaction for the whole build: without it SQLite commits (and fsyncs)
// every insert, which turns a two-second seed into minutes.
let studentIds: number[] = [];
db.exec('BEGIN');
try {

const teacherNames = ['Ms. Achieng', 'Mr. Otieno', 'Mrs. Wanjiru', 'Mr. Kamau', 'Ms. Njeri', 'Mr. Barasa'];
const teacherIds = teacherNames.map((name, index) =>
  createUser(name, index === 0 ? 'teacher@learnova.local' : `teacher${index + 1}@learnova.local`, 'teacher'));

const demoStudents = [
  { name: 'Hope Omuka', email: 'hope@learnova.local' },
  { name: 'Emmanuel Kiptoo', email: 'emmanuel@learnova.local' },
  { name: 'Amina Hassan', email: 'amina@learnova.local' },
];
const generated = generatePeople(347 - demoStudents.length);
studentIds = [];
for (const person of demoStudents) studentIds.push(createUser(person.name, person.email, 'student'));
for (const person of generated) studentIds.push(createUser(person.name, person.email, 'student'));
console.log(`${studentIds.length} students created.`);

// ---------------------------------------------------------------------------
// Classes (15) and enrollments
// ---------------------------------------------------------------------------

const classSpecs = [
  { teacher: 0, name: 'Computer Science', description: 'Algorithms, systems, and software engineering' },
  { teacher: 0, name: 'Mathematics', description: 'Problem solving and analysis' },
  { teacher: 0, name: 'English', description: 'Academic writing and communication' },
  { teacher: 0, name: 'Biology', description: 'Cells, ecology and practical reports' },
  { teacher: 0, name: 'History', description: 'Kenyan and world history' },
  { teacher: 1, name: 'Physics', description: 'Motion, electricity and energy' },
  { teacher: 1, name: 'Chemistry', description: 'Practical and theory' },
  { teacher: 2, name: 'Kiswahili', description: 'Lugha na fasihi' },
  { teacher: 2, name: 'Geography', description: 'Physical and human geography' },
  { teacher: 3, name: 'Business Studies', description: 'Accounts and entrepreneurship' },
  { teacher: 3, name: 'Agriculture', description: 'Crop and animal science' },
  { teacher: 4, name: 'CRE', description: 'Christian religious education' },
  { teacher: 4, name: 'Music', description: 'Theory and practice' },
  { teacher: 5, name: 'Art & Design', description: 'Drawing and design' },
  { teacher: 5, name: 'Physical Education', description: 'Fitness and sports science' },
];
const classes = classSpecs.map((spec) => ({
  ...spec,
  id: createClass(teacherIds[spec.teacher], spec.name, spec.description),
}));

// Every student is in one of Ms. Achieng's classes; about half are also in
// one or two classes taught by other teachers.
const achiengClasses = classes.filter((c) => c.teacher === 0);
studentIds.forEach((studentId, index) => {
  enroll(achiengClasses[index % achiengClasses.length].id, studentId);
  if (rng() < 0.45) {
    const others = classes.filter((c) => c.teacher !== 0);
    enroll(others[Math.floor(rng() * others.length)].id, studentId);
  }
  if (rng() < 0.12) {
    const others = classes.filter((c) => c.teacher !== 0);
    enroll(others[Math.floor(rng() * others.length)].id, studentId);
  }
});

// ---------------------------------------------------------------------------
// Availability and progress personas
// ---------------------------------------------------------------------------

const personaByStudent = new Map<number, 'diligent' | 'steady' | 'struggling'>();
studentIds.forEach((studentId, index) => {
  const roll = rng();
  const persona = roll < 0.3 ? 'diligent' : roll < 0.82 ? 'steady' : 'struggling';
  personaByStudent.set(studentId, persona);
  const variant = rng();
  if (variant < 0.25) {
    // tight: four weekdays of an hour and a half
    setAvailability(studentId, [[1, 19 * 60, 20 * 60 + 30], [2, 19 * 60, 20 * 60 + 30], [3, 19 * 60, 20 * 60 + 30], [4, 19 * 60, 20 * 60 + 30]]);
  } else if (variant < 0.75) {
    // normal
    setAvailability(studentId, [[1, 18 * 60, 21 * 60], [2, 18 * 60, 21 * 60], [3, 18 * 60, 21 * 60], [4, 18 * 60, 21 * 60], [5, 18 * 60, 21 * 60], [6, 10 * 60, 14 * 60], [0, 14 * 60, 18 * 60]]);
  } else {
    // generous
    setAvailability(studentId, [[1, 16 * 60, 21 * 60], [2, 16 * 60, 21 * 60], [3, 16 * 60, 21 * 60], [4, 16 * 60, 21 * 60], [5, 16 * 60, 20 * 60], [6, 8 * 60, 13 * 60], [0, 14 * 60, 18 * 60]]);
  }
});
// The demo students get deliberate, different situations.
setAvailability(studentIds[0], [[1, 18 * 60, 21 * 60], [2, 18 * 60, 21 * 60], [3, 18 * 60, 21 * 60], [4, 18 * 60, 21 * 60], [5, 18 * 60, 20 * 60], [6, 10 * 60, 13 * 60], [0, 15 * 60, 18 * 60]]);
setAvailability(studentIds[1], [[1, 19 * 60, 21 * 60], [2, 19 * 60, 21 * 60], [3, 19 * 60, 21 * 60], [4, 19 * 60, 21 * 60], [6, 9 * 60, 11 * 60]]);
setAvailability(studentIds[2], [[1, 16 * 60, 20 * 60], [2, 16 * 60, 20 * 60], [3, 16 * 60, 20 * 60], [4, 16 * 60, 20 * 60], [5, 16 * 60, 19 * 60], [6, 8 * 60, 12 * 60], [0, 14 * 60, 18 * 60]]);

// ---------------------------------------------------------------------------
// Assignments: 4-6 per class, spread from two days ago to two weeks ahead
// ---------------------------------------------------------------------------

const SUBJECT_TASKS: Record<string, string[]> = {
  'Computer Science': ['Algorithm worksheet', 'Programming project', 'Debugging exercise', 'Database design task', 'Research report'],
  'Mathematics': ['Calculus problem set', 'Statistics revision', 'Geometry worksheet', 'Probability quiz prep', 'Algebra exercise'],
  'English': ['Essay draft', 'Peer review feedback', 'Reading journal', 'Poetry analysis', 'Debate notes'],
  'Biology': ['Cell practical report', 'Ecology field notes', 'Genetics worksheet', 'Dissection write-up', 'Classification task'],
  'History': ['Map work', 'Source analysis', 'Timeline project', 'Essay outline'],
  'Physics': ['Motion practical', 'Circuit worksheet', 'Energy report', 'Waves exercise'],
  'Chemistry': ['Titration practical', 'Periodic table exercise', 'Bonding worksheet', 'Lab safety quiz'],
  'Kiswahili': ['Insha draft', 'Utungaji wa maneno', 'Vitendawili exercise'],
  'Geography': ['Climate map', 'Field study notes', 'Weather diary'],
  'Business Studies': ['Ledger exercise', 'Case study', 'Business plan draft'],
  'Agriculture': ['Soil report', 'Garden project log', 'Pest identification'],
  'CRE': ['Parable reflection', 'Ethics essay'],
  'Music': ['Rhythm exercise', 'Song analysis'],
  'Art & Design': ['Poster draft', 'Still-life drawing'],
  'Physical Education': ['Fitness log', 'Sports rules quiz'],
};

const created: CreatedAssignment[] = [];
for (const cls of classes) {
  const titles = SUBJECT_TASKS[cls.name] ?? ['Class task'];
  const previous: number[] = [];
  titles.forEach((title, index) => {
    const overdue = rng() < 0.025;
    // At least two days of notice, up to two weeks, so plans are usually workable.
    const dueInHours = overdue ? -(6 + rng() * 48) : 48 + rng() * 11 * 24;
    const estimated = Math.round((1 + rng() * 2.5) * 2) / 2;
    const deps = index > 0 && rng() < 0.25 ? [previous[previous.length - 1]] : [];
    const assignment = createAssignment(cls.id, cls.name, title, `${title} for ${cls.name}.`, dueInHours, estimated, deps);
    created.push(assignment);
    previous.push(assignment.id);
  });
}
console.log(`${created.length} assignments created.`);

// ---------------------------------------------------------------------------
// Progress and submissions: a busy but believable school
// ---------------------------------------------------------------------------

interface TaskRow { id: number; student_id: number; assignment_id: number; estimated_hours: number; due_at: string }
const taskRows = db.prepare(`
  SELECT st.id, st.student_id, st.assignment_id, a.estimated_hours, a.due_at
  FROM student_tasks st JOIN assignments a ON a.id = st.assignment_id
`).all() as unknown as TaskRow[];

const updateTask = db.prepare('UPDATE student_tasks SET progress = ?, remaining_hours = ?, status = ? WHERE id = ?');
const submitTaskStmt = db.prepare(`
  UPDATE student_tasks
  SET submitted_at = ?, submission_text = ?, submission_status = 'submitted', status = 'completed', progress = 100, remaining_hours = 0
  WHERE id = ?
`);
const reviewTaskStmt = db.prepare('UPDATE student_tasks SET teacher_feedback = ?, grade = ? WHERE id = ?');

const grades = ['A', 'A-', 'B+', 'B', 'B-', 'C+', '85%', '78%', '92%', 'Excellent', 'Good'];
const feedbackLines = [
  'Good structure. Add one worked example next time.',
  'Clear work, but the conclusion needs evidence.',
  'Well organised and submitted early.',
  'Check the units in the last question.',
  'Nice attempt. Review the feedback and resubmit the final part.',
];

let submitted = 0;
  let graded = 0;
  for (const row of taskRows) {
    const persona = personaByStudent.get(row.student_id) ?? 'steady';
    const roll = rng();
    let progress = 0;
    if (persona === 'diligent') progress = roll < 0.4 ? 100 : Math.round(35 + rng() * 60);
    else if (persona === 'steady') progress = roll < 0.16 ? 100 : Math.round(rng() * 75);
    else progress = roll < 0.06 ? 100 : Math.round(rng() * 35);
    progress = Math.max(0, Math.min(100, progress));
    const estimated = Number(row.estimated_hours);
    const remaining = Math.max(0, Math.round(estimated * (1 - progress / 100) * 100) / 100);
    const status = progress >= 100 ? 'completed' : progress > 0 ? 'in_progress' : 'not_started';
    updateTask.run(progress, remaining, status, row.id);

    // About a third of the finished work was handed in, and most of that was graded.
    if (progress >= 100 && rng() < 0.55) {
      const due = new Date(row.due_at).getTime();
      const submittedAt = new Date(Math.min(Date.now(), due - rng() * 24 * 3600000)).toISOString();
      submitTaskStmt.run(submittedAt, 'Submitted through Learnova.', row.id);
      submitted += 1;
      if (rng() < 0.6) {
        reviewTaskStmt.run(feedbackLines[Math.floor(rng() * feedbackLines.length)], grades[Math.floor(rng() * grades.length)], row.id);
        graded += 1;
      }
    }
  }
  console.log(`progress set on ${taskRows.length} tasks; ${submitted} submitted, ${graded} graded.`);

// A few deliberate situations for the three demo students.
function tasksOf(studentId: number) {
  return db.prepare(`
    SELECT st.id, a.title FROM student_tasks st JOIN assignments a ON a.id = st.assignment_id
    WHERE st.student_id = ? ORDER BY a.due_at
  `).all(studentId) as Array<{ id: number; title: string }>;
}
function curate(studentId: number, completeCount: number, progressCount: number) {
  const rows = tasksOf(studentId);
  rows.slice(0, completeCount).forEach((row, index) => {
    submitTaskStmt.run(new Date(Date.now() - (index + 2) * 3600000).toISOString(), 'Submitted through Learnova.', row.id);
    reviewTaskStmt.run(feedbackLines[index % feedbackLines.length], grades[index % grades.length], row.id);
  });
  rows.slice(completeCount, completeCount + progressCount).forEach((row, index) => {
    updateTask.run(45 + index * 10, Math.max(0.5, 2.5 - index * 0.5), 'in_progress', row.id);
  });
}
curate(studentIds[0], 2, 2); // Hope: some finished, some moving
curate(studentIds[2], 2, 2); // Amina: ahead of the class
// Emmanuel stays mostly untouched: the heavy case.

// A few finished focus blocks so the focus timer, weekly goal and teacher
// workload signals have believable data on a fresh seed.
const seedFocusStmt = db.prepare(`
  INSERT INTO focus_sessions (student_id, task_id, assignment_id, minutes, started_at, completed_at)
  VALUES (?, ?, ?, ?, datetime('now', ?), datetime('now', ?))
`);
function seedFocus(studentId: number, entries: Array<{ minutes: number; hoursAgo: number }>) {
  const rows = db.prepare('SELECT st.id, st.assignment_id FROM student_tasks st WHERE st.student_id = ? ORDER BY st.id LIMIT ?')
    .all(studentId, entries.length) as Array<{ id: number; assignment_id: number }>;
  entries.forEach((entry, index) => {
    const row = rows[index];
    if (!row) return;
    seedFocusStmt.run(studentId, row.id, row.assignment_id, entry.minutes, `-${entry.hoursAgo + 0.5} hours`, `-${entry.hoursAgo} hours`);
  });
}
seedFocus(studentIds[0], [
  { minutes: 25, hoursAgo: 2 },
  { minutes: 45, hoursAgo: 20 },
  { minutes: 25, hoursAgo: 44 },
  { minutes: 15, hoursAgo: 70 },
]);
seedFocus(studentIds[2], [
  { minutes: 25, hoursAgo: 4 },
  { minutes: 25, hoursAgo: 30 },
]);
seedFocus(studentIds[1], [{ minutes: 15, hoursAgo: 26 }]);

// A few class-stream messages so the chat has something to show.
const classByName = (name: string) => classes.find((c) => c.name === name)!;
const memberOf = (classId: number) =>
  (db.prepare('SELECT student_id FROM enrollments WHERE class_id = ? ORDER BY student_id LIMIT 1').get(classId) as any)?.student_id ?? studentIds[0];
const csClass = classByName('Computer Science');
const mathClass = classByName('Mathematics');
const englishClass = classByName('English');
const welcome = postMessage(csClass.id, teacherIds[0], 'Welcome to the class stream. I post reminders and answer questions here — ask anything, no question is too small.', 60 * 40, true);
const debugQuestion = postMessage(csClass.id, studentIds[0], 'Is the debugging exercise due on Friday or Saturday?', 60 * 26);
postMessage(csClass.id, teacherIds[0], 'Friday before midnight. Bring your questions to class.', 60 * 25);
postComment(debugQuestion, teacherIds[0], 'Good question — several people asked the same thing.', 60 * 25 + 8);
postComment(welcome, memberOf(csClass.id), 'Thank you! I will check here before I start each assignment.', 60 * 38);
postMessage(mathClass.id, teacherIds[0], 'Statistics revision is due tonight. Ask here if something is unclear.', 60 * 5, true);
postMessage(mathClass.id, memberOf(mathClass.id), 'Could we get one more example of conditional probability?', 60 * 3);
postMessage(englishClass.id, teacherIds[0], 'Peer review pairs are posted. Be kind and specific in your feedback.', 60 * 20);

db.exec('COMMIT');
} catch (error) {
  try { db.exec('ROLLBACK'); } catch { /* transaction already closed */ }
  throw error;
}

// ---------------------------------------------------------------------------
// Plans for the demo accounts
// ---------------------------------------------------------------------------

for (const studentId of studentIds.slice(0, 3)) {
  refreshAnalysis(studentId, 'seed');
}

console.log('Seed complete.');
console.log('Teacher login: teacher@learnova.local / password123');
console.log('Student login: hope@learnova.local / password123');
console.log('Student login: emmanuel@learnova.local / password123');
console.log('Student login: amina@learnova.local / password123');
