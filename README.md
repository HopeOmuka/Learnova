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

## Demo accounts

After seeding:

- Teacher: `teacher@learnova.local` / `password123`
- Student: `hope@learnova.local` / `password123`
- Student: `emmanuel@learnova.local` / `password123`

## What to test

### Student
1. Sign in as Hope, Emmanuel, or Amina.
2. Read the plain-language “What you should know” summary.
3. Review prioritized tasks, the score ring, priority mix, dependencies, and explanation panel.
4. Open “My assignments & turn in work”, add a note/link, and click **Turn in** (Google Classroom-style). You can unsubmit later.
5. Update progress/remaining hours; the plan recalculates.
6. Edit study availability and save; schedule replans.
7. Check the month calendar, bottlenecks, conflicts, and schedule sessions.
8. Open **Chat**: pick a class, read the pinned announcement, comment on a post, edit or delete your own post, and watch the unread badge in the top bar clear once you read the class.

### Teacher
1. Sign in as teacher.
2. **Classes & Assignments**: create a class, enroll a student by email, and post assignments (due date, estimated hours, optional prerequisites).
3. **Reports**: see plain-language attention items and the colour-coded completion matrix.
4. Click a student to inspect their current plan.
5. **Submissions**: see turned-in/missing work, open links, leave feedback, and grade.
6. **Class chat**: choose a class, post a pinned announcement (use the Pin toggle), pin or delete any post, answer in the comments, and see unread counts on the class cards.
7. Run the synthetic evaluation (Learnova vs EDF) from Reports.

### Appearance and account
- The gear icon opens **Settings**: light, dark or system theme; full or reduced motion; page background on or off. Everything is stored in the browser and survives a reload.
- Click your name for **Account**: profile details, password change, workspace statistics and shortcuts.

## Tests

```powershell
$env:Path = "$env:LOCALAPPDATA\Programs\nodejs;$env:Path"
npm test
```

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
  Workload Analyzer
  Bottleneck & Deadline-Risk Detector
  Adaptive Priority Calculator
  Constraint-Aware Scheduler
  Explanation & Replanning/Diff
        |
        v
Data Layer (SQLite, local file)
  users, classes, enrollments, assignments, student_tasks,
  dependencies, availability, schedule_runs, schedule_sessions,
  analysis_history
```

## Scoring model (initial transparent rule-based version)

Priority score:

```text
P = 100 * (0.35*U + 0.30*W + 0.20*D + 0.15*B)
```

Where:
- `U` = deadline urgency (`1 / (1 + h/H)`, overdue handled explicitly)
- `W` = normalized remaining workload
- `D` = dependency impact (downstream tasks blocked)
- `B` = bottleneck contribution

Weights are initial hypotheses and are configurable in code (`shared/engine/index.ts`).

## Evaluation

The evaluation endpoint/UI runs synthetic scenarios and compares Learnova against an EDF baseline using the same dependency-aware scheduler. Metrics include on-time rate, missed rate, unscheduled hours, dependency violations, workload balance, utilization, and latency. This is a simulation harness, not a claim of real-world academic improvement. A term-long plan for testing the system with real classes is in `PILOT_PLAN.md`; it has not been run.

## Notes / limitations

- Risk detection is transparent and rule-based; no trained ML model is claimed.
- Schedule feasibility depends on user-provided estimates and availability.
- Teacher analytics are supportive and should not be used to label students.
- SQLite is local to this PC by design.
