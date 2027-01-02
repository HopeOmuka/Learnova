# Learnova

Learnova is a local-first academic workload intelligence system. It goes beyond a simple assignment list by analyzing deadlines, estimated effort, progress, dependencies, and study availability to produce:

- adaptive priority scores,
- bottleneck and deadline-risk detection,
- dependency-aware, constraint-aware study schedules,
- explainable recommendations, including counterfactuals ("what would change this plan?"),
- Monte Carlo confidence: on-time probabilities and worst-case tardiness under overruns,
- teacher workload/risk analytics,
- a Learnova-vs-EDF evaluation harness with a closed-loop term simulation and calibration check.

## Project basis

This build follows the Learnova concept in `logic.docx`: a modular academic workload intelligence engine, not a generic LMS. The core engine is separated into workload analysis, bottleneck detection, priority scoring, scheduling, and explanation/replanning.

## Local-first / PC-hosted

- **Backend:** Node.js + Express
- **Database:** internal SQLite database on this PC using Node's built-in `node:sqlite`
- **DB file:** `data/learnova.db` (created automatically)
- **No external database server required**
- **No internet connection required at runtime:** the interface font is bundled in `src/assets/fonts`, all assets are served by the app, and the CSP allows same-origin resources only. The only step that needs a connection is the first `npm install` if `node_modules` is not already present.

## Storage note

The project now lives on the `D:` drive (it was originally kept on a 1 TB `H:` drive):

- Project folder: `D:\Projects\Learnova`
- SQLite DB/data: `D:\Projects\Learnova\data`
- npm cache: `D:\Projects\Learnova\.cache\npm` (relative `.cache/npm` in `.npmrc`, so it resolves on the project drive)
- `node_modules`: `D:\Projects\Learnova\node_modules`

Node.js is installed through `winget` and is on `PATH`.

## Prerequisites

- Node.js 22+ recommended (tested with Node v26.15.1). Node 22+ includes built-in `node:sqlite`.
- npm

If Node is not on PATH in a new terminal, add:

```powershell
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
```

## Setup

From `D:\Projects\Learnova`:

```powershell
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
npm install
npm run seed
```

`npm run seed` creates demo users and sample assignments. Use `npm run seed:reset` to wipe and reseed the local DB.

## Run in development

```powershell
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000

## Run production-style

```powershell
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
npm run build
npm start
```

Then open http://localhost:4000.

## Managing the application

`manage.ps1` is a single control panel for the project:

```powershell
.\manage.ps1        # console menu
.\manage.ps1 -Gui   # Windows Forms window (or double-click manage.cmd)
```

It can start and stop the local server, open the app, show its status, run the tests and the build, seed or reset the demo database, back up the database, and open the project, documents and data folders. If Windows blocks the script, use `manage.cmd` or run `powershell -ExecutionPolicy Bypass -File .\manage.ps1`.

School administrators can also download a consistent one-click database backup (a `.db` snapshot) from **Teacher -> Classes & Assignments -> Data backup**; the file is additionally saved to `data/backups/`. Individual users can export their own data as JSON from **Account -> Your data**.

## Demo accounts

After seeding:

- Teacher: `teacher@learnova.local` / `password123`
- Student: `hope@learnova.local` / `password123`
- Student: `emmanuel@learnova.local` / `password123`

## Optional SMTP (real email delivery)

By default join-request emails are recorded locally in `data/outbox/` (offline-first). To also send real emails, set:

- `SMTP_HOST` (required)
- `SMTP_PORT` (default `587`, use `465` for SMTPS)
- `SMTP_USER` / `SMTP_PASS` (if needed)
- `SMTP_FROM` (sender address)

## Local AI coach (optional)

The student Overview includes a **Study coach** panel.
- If a local Ollama server is running, Learnova uses it (OLLAMA_URL, default http://127.0.0.1:11434; LEARNOVA_AI_MODEL, default qwen2.5:0.5b-instruct).
- If no local model is available, it falls back to a built-in rule-based explanation using the student's real plan (still works offline).

## Modes

Learnova now has two modes (chosen at sign-in/setup):

- **Personal mode** — private homework space on this device. No school, no teacher, no approval. You add your own tasks.
- **School mode** — a school workspace. The school admin sets up the school first. Students/teachers request to join; the school admin approves them in the app. Join requests are recorded and an email/outbox message is created for the school admin. The sign-in screen separates returning sign-in from three clear first-time paths (create a personal space, join a school with its code, or set up a school), each with a guided form and a dedicated pending-approval confirmation screen.

## What to test

### Student
1. Sign in as Hope, Emmanuel, or Amina.
2. Read the plain-language **What you should know** cards: what to start first and why (with real hours and the deadline), whether anything is tight, and the plan status.
3. Walk through **How your plan is built** (four plain steps: what's due, time you have, crowded stretches, order and study slots).
4. Click tasks in **Prioritized tasks** and read **Why this priority?**: the headline reason, next step, priority score colour band and legend (no formula), **Time check** (free vs needed vs spare), the four checks in plain words with strength labels, the rank reason, dependencies, **If things don't go to plan** (48 what-if replays, median/p90 finish, average late), and the friendly risk label (On track, Comfortable, Watch, Tight, At risk, Won't fit, Overdue).
5. Read **What would change this plan?** (margin summary, qualitative bars and the smallest changes that swap the top two), **When to study next**, **Crowded stretches**, and open **What the numbers mean** for the glossary.
6. Open **My assignments**: search/filter, read the status labels and info hints, update progress with edit-then-save, and turn in work (you can unsubmit until it is graded).
7. Edit study availability and save; the plan replans and any deadline warning appears on Calendar.
8. Check the month calendar (sessions and deadlines with friendly risk labels), the warnings panel, and planned sessions.
9. Open **Chat**: pick a class, read the pinned announcement, comment on a post, edit or delete your own post, and watch the unread badge in the top bar clear once you read the class.
10. Use the **Focus timer** (15/25/45 min), see the weekly goal / Mon-Sun strip, and optionally apply finished focus time to the task.
11. Press **Ctrl+K** (Cmd+K on Mac) for quick search; use **Export .ics** on Overview/Calendar; download your data from **Account**.
12. Open the gear icon for **Settings** (light/dark/system theme, reduced motion, background on/off, install-as-app) and your name for **Account**.

### Teacher
1. Sign in as teacher.
2. **Classes & Assignments**: create a class, enroll a student by email, and post assignments (due date, estimated hours, optional prerequisites).
3. Review join requests, search members, reset a password (temporary password shown once + local outbox record), and inspect the local mail outbox (search, status counts, CSV export, copy emails, download .eml).
4. **Reports**: see plain-language attention items and the colour-coded completion matrix; the selected student plan also shows the plain-language headline for each task.
5. Click a student to inspect their current plan.
6. **Submissions**: see turned-in/missing work, open links, leave feedback, and grade.
7. **Class chat**: choose a class, post a pinned announcement (use the Pin toggle), pin or delete any post, answer in the comments, and see unread counts on the class cards.
8. Run the synthetic evaluation (Learnova vs EDF) from Reports.

### Appearance and account
- The gear icon opens **Settings**: light, dark or system theme; full or reduced motion; page background on or off; **Show technical details** (off by default); and **Install as app** when supported.
- Click your name for **Account**: profile details, password change, workspace statistics, data export, and shortcuts.

## Tests

```powershell
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
npm test
```

The suite has **34 Vitest tests** (all passing): the engine/explanation suite, calendar `.ics` export tests, and an 11-test Express + SQLite API integration suite (setup, auth/sessions, personal tasks, focus logging, data export, school join/approval, outbox/.eml and password reset). Engine coverage includes ranking and scheduling invariants, prerequisite-before-start over random
scenarios, uncertainty bounds and reproducibility, counterfactual determinism, term-simulation
reproducibility, the plain-language explanation layer (headlines, time checks, friendly factor names
and risk labels, rank reasons, confidence statements, plan steps and counterfactual wording), and the offline
calendar export (.ics timestamps, escaping, CRLF folding).

## Architecture

```text
Presentation (React + Vite)
  Student dashboard / Teacher dashboard / Evaluation view
        |
        | REST / JSON
        v
Backend (Express + Node.js)
  Auth, classes, assignments, progress, availability, analytics
        |
        v
Workload Intelligence Engine (shared TypeScript)
  Workload Analyzer (workload.ts)
  Bottleneck & Deadline-Risk Detector (bottlenecks.ts, deadlines.ts)
  Adaptive Priority Calculator + PriorityFacts (priority.ts)
  Constraint-Aware Scheduler (scheduler.ts)
  Monte Carlo Uncertainty (uncertainty.ts)
  Counterfactual Search (counterfactual.ts)
  Plain-Language Explanation Layer (explain.ts)
        |
        v
Data Layer (SQLite, local file)
  users, sessions, classes, enrollments, assignments, student_tasks,
  dependencies, availability, schedule_runs, schedule_sessions,
  analysis_history, class_messages, class_message_comments, class_reads
```

## Engine reference (developer-only; the interface never shows the formula)

The interface explains every recommendation in plain words using `shared/engine/explain.ts`: a
headline built from real hours and dates, a time check (free study time before the deadline, work
needed, spare or short hours), the four checks named in ordinary words with strength labels, a rank
reason, a dependency note, a confidence sentence built from the what-if replays, a friendly risk label
(On track, Comfortable, Watch, Tight, At risk, Won't fit, Overdue), a four-step "How your plan is built"
strip, and counterfactual flips with qualitative margins. A glossary ("What the numbers mean") defines
every term on the page.

For audit and the evaluation, the underlying score in `shared/engine/priority.ts` is:

```text
P = 100 * (0.35*U + 0.30*W + 0.20*D + 0.15*B)
```

Where:
- `U` = deadline pressure from slack before the effective deadline (24-hour scale)
- `W` = normalised remaining workload
- `D` = dependency impact (downstream breadth and critical-path depth)
- `B` = crowded study time (bottleneck) contribution

Weights are design hypotheses and are configurable in `DEFAULT_CONFIG` (`shared/engine/analysis.ts`).

## Evaluation

The evaluation endpoint/UI runs synthetic scenarios and compares Learnova against an EDF baseline using the same dependency-aware scheduler. Metrics include on-time rate, missed rate, unscheduled hours, dependency violations, workload balance, utilization, and latency. This is a simulation harness, not a claim of real-world academic improvement. A term-long plan for testing the system with real classes is in `PILOT_PLAN.md`; it has not been run.

## KSEF 2026 submission package

The `ksef/` folder contains the full submission package (report, abstract, logbook, user guide, slides, display board, evaluation data, and a presentation/explanation script).

- Start here: `ksef/README.md`
- Presentation/explanation + physical-diary copy: `ksef/08_project_explanation_and_presentation_script.docx` (also `.md`)

## Notes / limitations

- Risk detection is transparent and rule-based; no trained ML model is claimed.
- Schedule feasibility depends on user-provided estimates and availability.
- Teacher analytics are supportive and should not be used to label students.
- SQLite is local to this PC by design.
