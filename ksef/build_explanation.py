from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH

BASE = Path(__file__).resolve().parent
OUT = BASE / "08_project_explanation_and_presentation_script.docx"

doc = Document()

def set_style(name, size=11, bold=False, italic=False, color=RGBColor(0x1A,0x20,0x2C), space_before=0, space_after=6, font='Calibri', align=None):
    st = doc.styles[name] if name in [s.name for s in doc.styles] else doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
    p = st.paragraph_format
    p.space_before = Pt(space_before)
    p.space_after = Pt(space_after)
    if align is not None:
        p.alignment = align
    r = st.font
    r.name = font
    r.size = Pt(size)
    r.bold = bold
    r.italic = italic
    r.color.rgb = color

set_style('Normal', 11, False, False, RGBColor(0x1A,0x20,0x2C), 0, 6)
set_style('TitleDoc', 20, True, False, RGBColor(0x0A,0x4D,0x68), 0, 6, align=WD_ALIGN_PARAGRAPH.CENTER)
set_style('SubDoc', 11, False, True, RGBColor(0x4A,0x55,0x68), 0, 12, align=WD_ALIGN_PARAGRAPH.CENTER)
set_style('H1', 14, True, False, RGBColor(0x0A,0x4D,0x68), 8, 4)
set_style('H2', 12, True, False, RGBColor(0x05,0xBF,0xDB), 4, 2)
set_style('Body', 11, False, False, RGBColor(0x1A,0x20,0x2C), 0, 5)
set_style('Small', 10, False, False, RGBColor(0x4A,0x55,0x68), 0, 4)
set_style('Quote', 11, False, True, RGBColor(0x0A,0x4D,0x68), 2, 6)

for section in doc.sections:
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)
    section.top_margin = Inches(1.0)
    section.bottom_margin = Inches(1.0)


def p(text='', style='Body', bold=False, italic=False, color=None, size=None, align=None, space_before=None, space_after=None):
    para = doc.add_paragraph(style=style)
    if align is not None:
        para.alignment = align
    if space_before is not None:
        para.paragraph_format.space_before = Pt(space_before)
    if space_after is not None:
        para.paragraph_format.space_after = Pt(space_after)
    run = para.add_run(text)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color
    if size is not None:
        run.font.size = Pt(size)
    return para


def bullet(text, level=0):
    para = doc.add_paragraph(style='Body')
    para.style = doc.styles['List Bullet']
    para.paragraph_format.left_indent = Inches(0.3 + level * 0.3)
    para.paragraph_format.space_before = Pt(1)
    para.paragraph_format.space_after = Pt(2)
    para.clear()
    para.add_run(text)
    return para


def label_value(label, value):
    para = doc.add_paragraph(style='Body')
    para.paragraph_format.space_before = Pt(1)
    para.paragraph_format.space_after = Pt(2)
    r = para.add_run(label)
    r.bold = True
    r.font.color.rgb = RGBColor(0x0A,0x4D,0x68)
    para.add_run(value)

# Title
p('LEARNOVA', 'TitleDoc')
p('Project Explanation and Presentation Script', 'SubDoc')
label_value('Project: ', 'Learnova — Intelligent Academic Workload Analysis and Assignment Prioritisation System')
label_value('Students: ', 'Hope Omuka and Emmanuel Kiptoo')
label_value('School: ', 'Starehe Boys\' Centre, Starehe, Nairobi County')
label_value('Category: ', 'Computer Science / Software Engineering')
label_value('Fair: ', 'Kenya Science and Engineering Fair 2026')
p('Use this document to explain the project to a judge, teacher, parent, or visitor. The last section is a short diary version you can copy into your physical diary.', 'Small', italic=True)

p('1. One-minute explanation (say this first)', 'H1')
p('Learnova is a local-first web app that helps students decide what schoolwork to do next. Many students have a list of assignments, but a list does not show which task is most urgent, which one unlocks other work, or whether there is enough free time before the deadlines. Learnova takes a student\'s assignments, due dates, estimated hours, dependencies and available study time, then produces a clear priority order, a realistic study plan, and a plain-language explanation of why each task is ranked that way. It runs on one computer or school network, keeps data local, and works without internet.', 'Body')

p('1b. Quick demo setup (if asked to show it)', 'H1')
for t in [
    'Start: open PowerShell in D:\\Projects\\Learnova and run: . .\\manage.ps1 -NoMenu; Start-Server (or npm start). Then open http://localhost:4000.',
    'Demo teacher: teacher@learnova.local / password123',
    'Demo students: hope@learnova.local / emmanuel@learnova.local / amina@learnova.local (password: password123)',
    'If data looks messy: run npm run seed:reset (resets to clean demo data).',
]:
    bullet(t)

p('2. The problem', 'H1')
p('Senior school students often manage several subjects at once. The real problem is not only "having homework" — it is deciding what to do first when deadlines, workload, and free time compete. A normal to-do list or calendar can show when work is due, but it does not answer:', 'Body')
for t in [
    'Which task should I start now?',
    'Do I actually have enough free time before the deadline?',
    'Is one task blocked because another task must be done first?',
    'What will happen to my plan if I delay or miss time?',
]:
    bullet(t)
p('This can lead to late submissions, last-minute pressure, and poor study decisions even when the student is trying hard.', 'Body')

p('3. Our solution', 'H1')
p('Learnova solves this by combining four things:', 'Body')
for t in [
    'Priority scoring — ranks tasks using due date pressure, workload, dependency impact, and progress.',
    'Realistic scheduling — places study sessions into the student\'s real free-time slots (not imaginary time).',
    'Plain-language explanation — tells the student why a task is first, how tight time is, and what would change the plan.',
    'Local-first design — the app runs locally (Node.js + SQLite), so student data stays on the school/device and no internet is required.',
]:
    bullet(t)

p('4. How Learnova works (simple 4-step flow)', 'H1')
steps = [
    ('Step 1 — What is due?', 'The student/teacher enters assignments with title, class, due date, estimated hours, progress, and optional prerequisite.'),
    ('Step 2 — When can I study?', 'The student sets weekly availability (the times they are actually free).'),
    ('Step 3 — Where is time tight?', 'Learnova calculates remaining work, compares it with free time before deadlines, and detects crowded stretches/bottlenecks.'),
    ('Step 4 — What should I do next?', 'Learnova ranks tasks, builds study sessions in free slots, shows risk/confidence, and explains the reason in plain words.'),
]
for s, d in steps:
    label_value(s + ' ', d)

p('5. Key features to demonstrate', 'H1')
for t in [
    'Two modes: Personal mode (private homework planner) and School mode (admin/school workspace with join approval).',
    'Student overview: top task, plain-language reasons, time check, risk/confidence, crowded stretches, and planned sessions.',
    'Assignments page: update progress, submit work, add/edit personal tasks (personal mode).',
    'Calendar: month view, planned sessions, deadlines, and offline .ics export.',
    'Focus timer: 15/25/45-minute focus blocks, local focus log, weekly goal, Mon–Sun strip, and option to apply focus time to the plan.',
    'Nova study coach: local helper that uses real plan data (local Ollama model when available; rule-based fallback when not).',
    'Teacher workspace: classes, assignments, submissions, feedback/grades, reports, workload signals, class chat.',
    'School admin tools: join requests, member directory, password reset (temporary password queued in local outbox), local outbox viewer/search/export/download .eml.',
    'Practical tools: Ctrl+K quick search, ? keyboard-shortcuts help, skip-to-content and visible focus rings, JSON data export, install-as-app (PWA), dark/light/system theme, reduced motion, offline operation, plus an error boundary and friendly 404 page.',
]:
    bullet(t)

p('6. 10-minute demo script (for judges/visitors)', 'H1')
demo = [
    ('0:00–1:00 — Problem', 'Explain that students do not just need a list; they need to know what to do first and whether time is enough.'),
    ('1:00–2:00 — Sign in / mode', 'Show the two modes: Personal and School. Sign in with the demo student account.'),
    ('2:00–4:00 — Student overview', 'Point to the top task, "Why this priority?" explanation, time check, confidence/risk, and Today / Due in 7 days cards.'),
    ('4:00–5:00 — Calendar and plan', 'Open Calendar. Show planned sessions, due-in-next-7-days panel, and Export .ics.'),
    ('5:00–6:00 — Focus timer', 'Start/describe a focus block, show weekly goal and day strip. Explain that it can update remaining work and refresh the plan.'),
    ('6:00–7:00 — Quick tools', 'Show Ctrl+K search, data export, or install-as-app in Settings. Mention offline/local-first.'),
    ('7:00–8:30 — Teacher side', 'Sign in as teacher. Show reports/workload matrix, submissions, join requests/outbox, member management.'),
    ('8:30–9:30 — Evidence', 'Open Evaluation page/results: 93.48% vs 92.69% on-time (not significant, p=0.337), but blocked-first recommendation 0% vs 47.73% (p < 0.001). Explain honestly: Learnova gives safer, more actionable advice without making deadlines worse.'),
    ('9:30–10:00 — Close', 'State impact: helps students plan realistically, reduces confusion, supports teachers, and keeps data local. Mention next step: real school pilot.'),
]
for t, d in demo:
    label_value(t + ': ', d)

p('7. Evidence / results (be honest)', 'H1')
p('We tested Learnova against an Earliest Deadline First (EDF) baseline using the same tasks, availability, and scheduler. The evaluation used fixed scenarios and 40 randomised runs (plus stress/dependency cases).', 'Body')
for t in [
    'On-time completion: Learnova 93.48% vs EDF 92.69% (p = 0.337, not significant) — Learnova did not make deadlines worse.',
    'Blocked-first recommendation: Learnova 0% vs EDF 47.73% (p < 0.001) — Learnova avoided recommending tasks that could not be started yet.',
    'Fixed dependency scenario: Learnova 75% vs EDF 50% on time.',
    'Average analysis time: about 3.3 ms (Learnova) vs 2.8 ms (EDF), fast enough for normal school use.',
    'Automated tests: 34/34 passing (engine, explanations, evaluation, calendar export, 11 API flows).',
]:
    bullet(t)
p('Important honesty point: this evaluation measures the planning rule on synthetic workloads. We do not claim it has already improved real student grades. The next step is a real classroom pilot.', 'Small', italic=True)

p('8. Why it is useful / impact', 'H1')
for t in [
    'Students get a clear next step instead of a confusing list.',
    'The plan is realistic because it uses actual free time.',
    'Explanations build trust and help students learn to plan.',
    'Teachers can see workload pressure and support students early.',
    'Schools can run it locally with low cost and better data control.',
]:
    bullet(t)

p('9. Limitations and ethics', 'H1')
for t in [
    'The system depends on honest estimates and availability entered by users.',
    'The current evidence is from simulated workloads, not a full school trial.',
    'Recommendations are advice, not commands; students can choose differently.',
    'The app stores data locally and should be protected by the school/device owner.',
    'The design avoids labeling students; it highlights workload and schedule risk.',
]:
    bullet(t)

p('10. Short closing statement', 'H1')
p('“Learnova turns schoolwork from a stressful list into a clear, realistic plan. It shows students what to do next, why it matters, and whether their time is enough — while keeping their data local and the advice easy to understand.”', 'Quote')

p('11. Physical diary version (copy/write this)', 'H1')
p('You can copy this into your physical diary. Edit dates/details if needed.', 'Small', italic=True)
diary = """Date: ____________________

Project: Learnova — Intelligent Academic Workload Analysis and Assignment Prioritisation System
Students: Hope Omuka and Emmanuel Kiptoo

Today I worked on/finalized our KSEF project, Learnova. Learnova is a local-first app that helps students decide what to do first. It uses assignment deadlines, estimated hours, dependencies, progress, and available study time to create a priority list and a realistic study plan.

What Learnova does:
- Ranks tasks by urgency, workload, dependency, and progress.
- Builds study sessions in the student's real free time.
- Explains the plan in plain language (why this task, time check, confidence/risk).
- Works offline and stores data locally (Node.js + SQLite).

Features I can demonstrate:
- Personal mode and School mode.
- Student overview, assignments, calendar, and .ics export.
- Focus timer with weekly goal and day-by-day strip.
- Nova study coach (local AI helper with fallback).
- Teacher reports, submissions, class chat, join requests, local outbox, member password reset.
- Ctrl+K search, data export, install as app.

Evidence:
- Learnova 93.48% vs EDF 92.69% on-time (p = 0.337, not significant).
- Blocked-first recommendation: 0% vs 47.73% (p < 0.001).
- 34/34 automated tests passing (including 11 end-to-end API flow tests).

Conclusion:
Learnova gives safer and clearer study advice without making deadlines worse. The next step is to test it with real students in a school pilot.

Reflection:
I learned that a good system must not only be smart — it must also be explainable, practical, and fair to the user."""
para = doc.add_paragraph()
para.paragraph_format.space_before = Pt(2)
para.paragraph_format.space_after = Pt(2)
run = para.add_run(diary)
run.font.name = 'Consolas'
run.font.size = Pt(9.5)
run.font.color.rgb = RGBColor(0x1A,0x20,0x2C)

p('12. Quick answers to likely judge questions', 'H1')
qa = [
    ('Why not just use a to-do list?', 'A to-do list shows tasks, but it does not calculate free time, dependency blocking, or schedule feasibility. Learnova explains what to do first and why.'),
    ('Does it need internet?', 'No. It runs locally. The optional AI coach uses a local model if installed; otherwise a rule-based local fallback works.'),
    ('Is the AI making the decision?', 'The core ranking/scheduling is a transparent rule-based engine. The AI coach only explains/suggests using real plan data.'),
    ('What if the estimate is wrong?', 'The plan is updated when the student changes progress/availability. We also tested uncertainty with Monte Carlo and sensitivity checks.'),
    ('Is student data safe?', 'Data is stored locally in SQLite on the device/school machine. A real deployment should use access control and school data-protection policies.'),
    ('What did your tests prove?', 'Learnova avoided impossible first recommendations much better than EDF, without worsening on-time completion in our benchmark.'),
]
for q,a in qa:
    label_value('Q: ' + q + ' ', 'A: ' + a)

doc.save(OUT)
print('wrote', OUT)
