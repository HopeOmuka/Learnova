"""Week 13 and Week 14 entries and documentary appendices for the KSEF research logbook."""
import json
from pathlib import Path

from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm

from docx_helpers import body, bullets, caption, figure, heading, page_break, plain, table

WEEK_13 = {
    "week": 13,
    "dates": "Monday 14 – Wednesday 16 December 2026",
    "term": "Post-term consolidation",
    "hours": "14",
    "objectives": "Raise the project from a working prototype to a production-level system with a stronger, "
                 "non-generic research contribution before the fair.",
    "work": [
        "Reviewed the project against the strongest Computer Science entries: a dashboard with a weighted "
        "score is common, so the differentiator had to be a measurable decision-support contribution, not "
        "another screen.",
        "Added a Monte Carlo uncertainty layer (uncertainty.ts). The app re-plans a student's week 48 times "
        "(hundreds of times in the evaluation) with log-normal effort overruns and randomly lost study "
        "evenings, then reports a per-task on-time probability, median and 90th-percentile completion, "
        "expected tardiness, and a plan-level worst-case (CVaR) measure.",
        "Added counterfactual explanations (counterfactual.ts). For the top recommendation the engine "
        "searches for the smallest change that flips the order: hours removed from the runner-up, an earlier "
        "deadline, or a completed prerequisite. It also reports the factor margin between #1 and #2.",
        "Built a closed-loop term simulation (term_simulation.ts): 35-day terms, assignment release with "
        "prerequisite chains, real effort overruns, daily energy, and imperfect compliance. Every policy runs "
        "on the same term with common random numbers, so differences come from the policy.",
        "Extended the evaluation with the closed loop under three stated blocked-pick costs (0, 30 and 60 "
        "minutes), pooled over three term seeds, and a calibration check that forecasts with one noise "
        "model and scores the probabilities against a harsher one.",
        "Refactored the engine into analysis.ts plus a barrel index, extracted the shared statistics, and "
        "cached priority scores inside the counterfactual search so the explanation layer does not slow the "
        "plan down.",
        "Expanded the automated tests from four to thirteen: ranking invariants, prerequisite-before-start "
        "over twenty random scenarios, uncertainty bounds and determinism, counterfactual determinism, and "
        "simulation reproducibility.",
    ],
    "observation": "The closed-loop experiment was the most humbling part. When a blocked recommendation "
                    "costs nothing, earliest-deadline-first is actually slightly better at raw punctuality "
                    "(90.2% vs 89.0%, p = 0.002); the difference disappears at a 30-minute cost and moves "
                    "towards Learnova as the cost grows. What is unambiguous is that Learnova never "
                    "recommends blocked work: 0% of days against about 5–6% for EDF (p < 0.001). We report "
                    "all three cost assumptions instead of choosing the flattering one, because that is the "
                    "honest version of the result.",
    "challenge": "The first closed-loop version was invalid. A student following a plan stopped working "
                 "when the plan ran out of feasible tasks while other policies kept working, so compliance was "
                 "confounded with effort; and a task with a zero-hour estimate could strand its dependants "
                 "forever. We fixed the effort accounting, made every policy fall back to the nearest deadline "
                 "instead of resting, and clamped estimates above zero. Only then did the comparison mean "
                 "anything.",
    "next": "Finish the interface upgrade (animated tour, confidence chips, counterfactual card), harden the "
            "server, refresh the screenshots and rebuild the documents.",
}

WEEK_14 = {
    "week": 14,
    "dates": "Thursday 17 – Friday 18 December 2026",
    "term": "Post-term consolidation",
    "hours": "9",
    "objectives": "Audit the whole submission package, reconcile every reported number with the evaluation "
                 "data, and rebuild the documents after the project moved to its final drive.",
    "work": [
        "Re-read the complete package (report DOCX and PDF, abstract, logbook, user guide, presentation and "
        "display board) beside the source code and the evaluation data.",
        "Found that the latency figures had drifted apart between documents: the report table showed 2.84 ms "
        "against 2.19 ms, the slides 2.9 ms, the board 2.4 ms and the abstract claimed under 3 ms, while the "
        "current evaluation_results.json reports 3.28 ms against 2.83 ms (p = 0.497) and scalability.csv "
        "reports 44.97 ms for 160 tasks.",
        "Corrected every hand-typed latency claim in the abstract, the report text, the slides and the board, "
        "and kept the report table generated from the JSON so it can never disagree with the data again.",
        "Corrected two earlier entries: the Week 8 latency line and the Week 11 slide count.",
        "Moved the project from the H: drive to D: and updated the README storage note, setup paths and drive "
        "references.",
        "Reinstalled the build toolchain (Python 3 with python-docx, python-pptx and matplotlib, LibreOffice "
        "for PDF export, and Node.js for the application) because the original laptop setup no longer existed.",
        "Bundled the Manrope font with the application and tightened the Content-Security-Policy to "
        "same-origin only, so the interface makes no request to the internet.",
        "Added a PowerShell manager (manage.ps1, with a console menu and a Windows Forms window) that starts "
        "and stops the server, shows its status, runs the tests and the build, seeds or resets the demo "
        "database, backs up the database and opens the project folders.",
        "Refreshed the interface screenshots from the running application after finding that the teacher "
        "evaluation image shipped in the package was a byte-for-byte duplicate of the reports page, and "
        "rebuilt the board, the slides and this logbook with the new images.",
        "Applied the KSEF writeup guide to the report: the official category name (Computer Science / "
        "Software Engineering), 1.5 line spacing, page borders, 1-inch margins, Level and Sub-County cover "
        "fields, and an abstract of 291 words inside the required 250-500 range.",
        "Re-laid the display board as the classic three-panel KSEF trifold shown in the guide (introduction, "
        "title with materials, procedure and results, then conclusion and future directions), keeping the "
        "three pages print-ready at 40 + 80 + 40 cm by 100 cm.",
        "Added a ten-page 16:9 PowerPoint version of the board topics (06_display_board_pages.pptx) so each "
        "topic can be printed and mounted separately.",
        "Improved the interface across every tab: Bootstrap Icons in navigation, cards and states; a tooltip "
        "and a glossary that explain every number on screen; a visual score breakdown (a stacked bar with "
        "colour-coded reasons and a tie explanation instead of the formula); an Assignments page with a "
        "summary strip, search, filters, sorting, status badges and expandable submission panels; an explicit "
        "edit-then-save progress editor with a styled slider that sends one request per save instead of one "
        "per slider move; an interactive calendar with a day detail panel; and motion for lists, cards, "
        "progress bars and the score ring.",
        "Expanded the demo seed to a whole school: 347 students, six teachers, fifteen classes and 52 "
        "assignments with mixed deadlines, dependencies, submissions and grades. Sampled plans now come out "
        "roughly 13 feasible, 20 tight and 7 infeasible in 40, instead of everything being infeasible.",
        "Fixed a real data-mapping bug found while investigating that: prerequisite ids from the database "
        "were assignment ids while the engine compares student-task ids, so dependencies never unlocked, "
        "deadline inheritance never applied to real data and plans were marked infeasible.",
        "Made the counterfactual card produce real statements (for example how much earlier the runner-up "
        "would need to be due, or what comes next after the top task) instead of an empty margin.",
        "Used the Learnova wave artwork as the page background, switching between the portrait and "
        "landscape versions by viewport shape, and derived matching dark-mode artwork so both themes have "
        "their own image.",
        "Added a Settings page and a full dark theme (light, dark or system; animation level; background "
        "on or off), and a class chat stream shared by students and teachers.",
        "Upgraded the class chat into a complete class stream: class cards with the last message and unread "
        "counts, a class banner, pinned announcements that stay at the top, comments under posts, author-only "
        "editing, teacher pinning and moderation, read markers that clear the navigation badge, an "
        "upcoming-work sidebar and a plain-language rules card, in light and dark themes.",
        "Modernised the Assignments workspace (assignments grouped by urgency, progress editing and turn-in "
        "inside one card) and added an Account page for both roles with profile editing, password change, "
        "workspace statistics and shortcuts.",
        "Rebuilt the student overview around plain-language explanations (explain.ts): a What you "
        "should know summary, a four-step How your plan is built strip, and a Why this priority panel "
        "with a headline quoting real hours and dates, a next step, a time check (free, needed, spare), "
        "the four checks named in ordinary words with strength labels instead of points, a rank reason, "
        "a dependency explanation, a what-if confidence box, a friendly risk box and a glossary — no "
        "formula anywhere on screen.",
        "Rewrote risk labels, reasons and plan summaries in everyday words (On track, Comfortable, "
        "Watch, Tight, At risk, Won't fit, Overdue) and turned counterfactual margins into qualitative "
        "labels and ordered flips (dependency, workload, deadline, sequence) with plain statements; "
        "updated the tour, login preview, assignments, calendar, availability and teacher plan views to "
        "match, and expanded the engine tests from 13 to 18 for the explanation layer.",
        "Verified the rebuilt overview and the other student pages in a headless browser in light, "
        "dark and phone layouts, with zero console or page errors, and refreshed the screenshots.",
        "Added a Settings toggle for Show technical details (off by default) so the app speaks in plain "
        "language first and only shows score numbers, deadline-block rules and simulation counts when the "
        "user asks for them; simplified the rank and plan-step wording further.",
        "Added two use modes at sign-in: Personal (private homework management on one device, no school/teacher) "
        "and School (school ecosystem). School mode now requires school setup by an admin; students/teachers "
        "request to join and the admin approves them, with an email/outbox record created for the school.",
        "Applied the new Learnova identity: the logo in the top bar, the login page and the favicon, the Deep "
        "Teal / Soft Cyan / Warm Coral palette, and decorative header accents. Reduced form clutter by "
        "opening the class, assignment, review, profile, password and availability editors only on request.",
        "Rebuilt all documents from the scripts in this folder and checked each PDF against its DOCX: page "
        "count, table of contents, figures and the cover date.",
    ],
    "observation": "Documentation drifts silently, and so does jargon. Each file was rebuilt at a different "
                    "moment, so four documents quoted four different latency numbers and all of them looked "
                    "plausible; similarly, the first score breakdown was accurate and still unreadable to the "
                    "student who had to act on it. The evaluation JSON and the scalability CSV are now the "
                    "single source of truth, a number typed by hand instead of generated is treated as a "
                    "defect, and every sentence on screen is built from the same facts that drive the score.",
    "challenge": "The build machine had changed: no Python, Node.js or LibreOffice were available, and the "
                 "README still pointed at the old H: drive. Reinstalling the toolchain and fixing the paths "
                 "took longer than the text edits, and every PDF had to be re-checked after export because the "
                 "table of contents is a field that only updates while the document is converted.",
    "next": "Submit the package and prepare for judge questions.",
}


def _load_results(base: Path) -> dict:
    path = base / "07_evaluation_data" / "evaluation_results.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text())


def _screenshots(doc, base: Path):
    heading(doc, "APPENDIX A: SYSTEM SCREENSHOTS", 1)
    body(doc, "The screenshots below were captured from the running application with the demo database "
              "seeded. They show the same plan a judge would see during the demonstration: the ranked "
              "student plan with its explanation, the class report, and the evaluation page.")
    shots = [
        ("screenshots/student_priority.jpeg",
         "A1: Student plan. The plain-language overview: What you should know, the four-step How your plan "
         "is built strip, and the selected task's headline reason, next step, time check, confidence box, "
         "risk explanation and What would change this plan card.", 15.2),
        ("screenshots/teacher_reports.jpeg",
         "A2: Teacher class report. Workload signals and the completion matrix, using neutral language such "
         "as needs review rather than labels of the student.", 15.2),
        ("screenshots/teacher_evaluation.jpeg",
         "A3: Teacher evaluation page. The comparison against earliest-deadline-first, the fixed scenarios, "
         "weight sensitivity and scalability, all produced by the same engine as the command-line script.",
         15.2),
    ]
    for name, text, width in shots:
        path = base / "assets" / name
        if path.exists():
            figure(doc, path, width_cm=width)
            caption(doc, "Figure", text)
        else:
            plain(doc, f"[Screenshot not found: {name}]", size=10, italic=True)


def _documentation(doc, base: Path):
    heading(doc, "APPENDIX B: PROJECT DOCUMENTATION", 1)
    body(doc, "This appendix is the single-page reference for the project as submitted: what was built, how "
              "it is organised, how it was measured, and how to reproduce every number.")

    heading(doc, "B.1 What the system does", 2)
    body(doc, "Learnova is a local-first academic workload and assignment prioritisation system. A student "
              "sees a ranked plan of what to do next, the reasons behind each recommendation, how confident "
              "the plan is under uncertainty, and what would have to change for the advice to change. A "
              "teacher sees class workload signals, a completion matrix, submissions with feedback, and the "
              "evaluation evidence. Everything runs on one computer with an internal SQLite database.")

    heading(doc, "B.2 Architecture", 2)
    table(doc, ["Layer", "Technology", "Responsibility"], [
        ["Interface", "React 19 + Vite", "Student and teacher pages, explanation panels, calendar, charts."],
        ["API", "Express 5", "Sessions, classes, assignments, submissions, feedback, analysis endpoints."],
        ["Engine", "Pure TypeScript", "Priority, dependency and deadline reasoning, scheduling, uncertainty, counterfactuals, evaluation."],
        ["Storage", "SQLite (node:sqlite)", "One database file inside the project; no database server."],
    ], widths=[2.4, 4.0, 9.2], font_size=9, align_right_from=99)
    caption(doc, "Table", "The four layers of Learnova")

    heading(doc, "B.3 Engine modules", 2)
    table(doc, ["Module", "Contribution"], [
        ["deadlines.ts", "Backward pass that inherits deadlines along dependency chains; downstream breadth and critical path."],
        ["priority.ts", "The 0–100 score (urgency, workload, dependency impact, bottleneck pressure), the facts behind it and risk assessment."],
        ["explain.ts", "Turns scores, facts, risk and uncertainty into plain-language headlines, factor sentences, rank reasons, time checks, plan steps and confidence statements."],
        ["scheduler.ts", "Chronological, chunked, admission-controlled scheduling with prerequisite gating."],
        ["uncertainty.ts", "Monte Carlo re-planning with effort overruns and interruptions; on-time probabilities and CVaR."],
        ["counterfactual.ts", "Smallest change that would flip the top recommendation; factor margin decomposition."],
        ["term_simulation.ts", "Closed-loop whole-term simulation with a student behaviour model and common random numbers."],
        ["stats.ts, random.ts", "The paired t-test and seeded generators shared by every experiment."],
        ["analysis.ts", "Orchestrates one planning pass and assembles the result; index.ts is a barrel."],
    ], widths=[3.6, 12.0], font_size=9, align_right_from=99)
    caption(doc, "Table", "The parts of the decision engine that make the project original")

    heading(doc, "B.4 Data storage", 2)
    body(doc, "The SQLite file holds eleven tables: users, sessions, classes, enrollments, assignments, "
              "student_tasks, dependencies, availability, schedule_runs, schedule_sessions and "
              "analysis_history. Every schedule run is stored with its full result, so the plan history and "
              "the replanning diff can be inspected later. The database is inside the project folder and can "
              "be backed up by copying one file.")

    heading(doc, "B.5 API surface", 2)
    plain(doc, "Authentication: POST /api/auth/register, POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me.", size=10)
    plain(doc, "Student: GET /api/student/bootstrap, POST /api/student/analysis/refresh, GET/PUT /api/student/availability, "
              "PATCH /api/student/tasks/:id, POST /api/student/tasks/:id/submit, POST /api/student/tasks/:id/unsubmit, "
              "GET /api/student/history.", size=10)
    plain(doc, "Teacher: GET /api/teacher/bootstrap, POST /api/teacher/classes, POST /api/teacher/classes/:id/enroll, "
              "POST /api/teacher/assignments, GET /api/teacher/student/:id/analysis, "
              "PATCH /api/teacher/submissions/:id/review.", size=10)
    plain(doc, "Evidence: GET /api/evaluation (fast benchmark), GET /api/evaluation/deep (closed-loop and calibration), "
              "GET /api/health.", size=10)

    heading(doc, "B.6 How the evaluation works", 2)
    body(doc, "Both conditions use the same scheduler, the same availability and the same synthetic tasks; only "
              "the ranking rule changes. EDF is modelled as urgency-only, which is the standard "
              "earliest-deadline-first rule. A two-tailed paired t-test is applied to the per-run differences. "
              "The closed-loop simulation adds a student who reacts to the plan: effort overruns, some evenings "
              "are lost, and the top recommendation is followed only most of the time. The calibration check "
              "measures whether the on-time probabilities stay honest when reality is harsher than the "
              "forecast assumed.")

    results = _load_results(base)
    if results:
        agg = results.get("aggregate", {})
        comparison = {row["key"]: row for row in results.get("comparison", [])}
        rows = [
            ["On-time completion", f"{agg.get('learnovaOnTimeRate', 0) * 100:.1f}%", f"{agg.get('edfOnTimeRate', 0) * 100:.1f}%",
             str(comparison.get("onTimeRate", {}).get("pValue", "–"))],
            ["Blocked first recommendation", f"{agg.get('learnovaBlockedRate', 0) * 100:.1f}%", f"{agg.get('edfBlockedRate', 0) * 100:.1f}%",
             str(comparison.get("blockedFirstRecommendation", {}).get("pValue", "–"))],
            ["Tardiness (hours, mean)", f"{agg.get('learnovaTardiness', 0):.2f}", f"{agg.get('edfTardiness', 0):.2f}",
             str(comparison.get("weightedTardinessHours", {}).get("pValue", "–"))],
            ["Analysis latency (ms)", f"{agg.get('learnovaLatencyMs', 0):.2f}", f"{agg.get('edfLatencyMs', 0):.2f}",
             str(comparison.get("latencyMs", {}).get("pValue", "–"))],
        ]
        heading(doc, "B.7 Headline results", 2)
        table(doc, ["Measure", "Learnova", "EDF", "p-value"], rows, widths=[6.4, 3.2, 3.2, 2.8], font_size=9)
        caption(doc, "Table", f"Paired comparison over {agg.get('replications', 0)} randomised runs plus fixed scenarios")
        plain(doc, "The on-time difference is not statistically significant. The decision-quality difference "
                   "(blocked recommendations) is. The report states both.", size=10, italic=True, space_after=8)

        deep = results.get("deep", {})
        if deep:
            heading(doc, "B.8 Closed-loop term simulation", 2)
            body(doc, "Each row pools three term seeds and twelve simulated students per policy. The "
                      "blocked-pick cost is the time a student loses when the first recommendation cannot be "
                      "started; it is an assumption, so three values are reported.")
            rows = [
                [f"{run['blockedCostMinutes']} min",
                 f"{run['onTimeLearnova'] * 100:.1f}%",
                 f"{run['onTimeEdf'] * 100:.1f}%",
                 str(run["pOnTime"]),
                 f"{run['blockedLearnova'] * 100:.1f}% vs {run['blockedEdf'] * 100:.1f}%",
                 str(run["pBlocked"])]
                for run in deep.get("closedLoop", [])
            ]
            table(doc, ["Blocked cost", "Learnova on-time", "EDF on-time", "p", "Blocked recs", "p"],
                  rows, widths=[2.6, 2.9, 2.7, 1.9, 3.6, 1.9], font_size=8.5)
            caption(doc, "Table", "Closed-loop comparison under three blocked-recommendation costs")
            plain(doc, f"Calibration Brier score under a harsher-than-assumed reality: "
                      f"{deep.get('calibration', {}).get('brier', '–')}.", size=10)

    heading(doc, "B.9 Reproduce everything", 2)
    plain(doc, "npm install                  # install the dependencies", size=10)
    plain(doc, "npm run seed:reset           # rebuild the demo database", size=10)
    plain(doc, "npm start                    # http://localhost:4000", size=10)
    plain(doc, "npm run test                 # 18 automated tests", size=10)
    plain(doc, "npm run evaluate             # regenerate all evaluation data", size=10)
    plain(doc, "The evaluation is deterministic under fixed seeds and a fixed clock, so the numbers above "
              "can be regenerated exactly.", size=10)


def _checklist(doc):
    heading(doc, "APPENDIX C: KSEF COMPETITION CHECKLIST", 1)
    body(doc, "Everything that has to be ready for the fair, in one place. Items marked TO DO depend on "
              "details that were not available while the package was built.")

    heading(doc, "C.1 Documents", 2)
    table(doc, ["Item", "File", "Status"], [
        ["Project report (print + editable)", "01_project_report.pdf / .docx", "Ready"],
        ["Standalone abstract", "02_abstract.docx", "Ready"],
        ["Research logbook (this document)", "03_research_logbook.docx", "Ready"],
        ["User guide", "04_user_guide.docx", "Ready"],
        ["Presentation", "05_presentation.pptx", "Ready"],
        ["Display board (40 + 80 + 40 x 100 cm)", "06_display_board.pdf", "Ready – print at 100%"],
        ["Evaluation data", "07_evaluation_data/", "Ready"],
        ["Package index", "README.md (this folder)", "Ready"],
        ["School, district, region, venue, patron, principal, date", "All documents", "TO DO – replace placeholders"],
    ], widths=[7.2, 5.6, 3.0], font_size=9, align_right_from=99)
    caption(doc, "Table", "Submission documents")

    heading(doc, "C.2 Placeholders to replace", 2)
    table(doc, ["Placeholder", "Where"], [
        ["Starehe Boys Centre", "Report cover, abstract, logbook, board, slide 1"],
        ["Starehe, Nairobi", "Report cover, abstract, logbook, board, slide 1"],
        ["[Venue], [Patron Name], Fred Okono", "Report cover and logbook cover"],
    ], widths=[7.0, 8.8], font_size=9, align_right_from=99)

    heading(doc, "C.3 Demonstration kit", 2)
    bullets(doc, [
        "Project laptop with Node.js 22 installed and the repository folder copied locally.",
        "A charged battery, the power adapter, and a backup of the whole project on a flash drive.",
        "The demo database seeded immediately before the fair: npm run seed:reset.",
        "The start script (start.cmd on Windows) tested on the actual demonstration laptop.",
        "No internet is required at any point; if the venue has no power, the app still runs on battery.",
        "Printed board panels, mounting tape, and a printed copy of the report and logbook.",
        "The demo accounts written on a card: teacher@learnova.local and hope@learnova.local, password123.",
    ])

    heading(doc, "C.4 Judge questions we have prepared for", 2)
    table(doc, ["Question", "Our answer"], [
        ["Is this just a to-do list?", "No: the plan is dependency-aware, deadline-inheriting and measured against EDF; blocked recommendations go from 47.7% to 0% in the benchmark."],
        ["Did you really build the AI?", "We call it intelligent decision support: a transparent rule-based engine, not a neural network. The weights and formula are published in the report for audit, while the interface explains every recommendation in plain words without showing the equation, and the evaluation shows what the rule does and does not achieve."],
        ["Are your results significant?", "The on-time difference is not significant and we say so. The blocked-recommendation difference is (p < 0.001), and the closed loop shows the on-time advantage only when a blocked recommendation costs time."],
        ["Why not use Google Classroom / a phone app?", "Those manage submissions; none of them plans a student's week around dependencies, effort and limited time. Learnova is local-first and keeps learner data on the school computer."],
        ["Does it work offline?", "Yes. The database is a file inside the project and the whole app runs on one machine."],
        ["What would you do next?", "A term-long pilot with two classes and a real comparison, plus collecting real overrun data to calibrate the uncertainty model."],
    ], widths=[5.6, 10.2], font_size=9, align_right_from=99)

    heading(doc, "C.5 Rehearsal plan", 2)
    bullets(doc, [
        "Ten-minute presentation: problem (1 min), blind spot (1), mechanism (3), live demo (2), results (2), limitations and next steps (1).",
        "Live demo script: sign in as a student, show the ranked plan and its explanation, open the counterfactual card, show the confidence numbers, then sign in as the teacher and open the evaluation page.",
        "Practice the three-judge scenario twice: once with the projector, once without, using the board only.",
        "Keep the answers in C.4 short: one sentence, one number, then stop.",
    ])


WEEK_15 = {
    "week": 15,
    "dates": "Thursday 24 - Friday 25 December 2026",
    "term": "Post-term consolidation",
    "hours": "8",
    "objectives": "Add real-use modes (personal and school), make school join approval work from the web app, and add a local AI helper that uses real plan data.",
    "work": [
        "Added two modes at sign-in/setup: Personal mode (private homework space on one device, no school/teacher, student adds own tasks) and School mode (school ecosystem).",
        "Implemented school setup by an admin (creates the school workspace and admin account) and a join-request flow: students/teachers request to join, the school admin approves or rejects from the web app (Teacher Overview and Classes & assignments).",
        "Added local outbox email records for join requests/approvals (saved as .eml in data/outbox and recorded in the database) and wired optional real SMTP delivery through environment variables (SMTP_HOST/PORT/USER/PASS/FROM) while keeping offline local-first behaviour as the default.",
        "Added a local Nova study coach on the student Overview. It reads real plan data (top tasks, risk reasons, next step, on-time chance, bottlenecks, what-would-change) and uses a local Ollama model when available (OLLAMA_URL, LEARNOVA_AI_MODEL, default qwen2.5:0.5b-instruct); if no model is running it falls back to a rule-based explanation using the same real data.",
        "Added teacher 'Suggest feedback note' in Submissions. The suggestion uses the real submission, progress, remaining time and plan risk/reason; teacher can edit before saving.",
        "Polished the UI with Nova mascot character art, stronger motion/enterprise styling, mode-aware navigation labels, school code display, and plan-note context in submission review.",
        "Updated README/KSEF docs and rebuilt the user guide and logbook; rebuilt report/slides/board outputs to keep the package consistent.",
        "Added a mobile responsiveness pass (stacked topbar/nav, scrollable calendar/tables, single-column cards, touch-friendly controls) and captured before/after phone screenshots.",
        "Added a visual beauty pass (gradients, polished cards, mascot accents, mode switch styling) and a mobile bottom navigation bar for app-like phone use; captured stage screenshots.",
        "Improved personal-mode empty states with a clear first-task action and clearer no-task guidance.",
        "Added text-wrap/overflow safety rules, account workspace-mode card, and clearer login message when a school join request is still pending/rejected.",
        "Improved chat stream layout for mobile (stacked class list + stream, readable composer/posts).",
        "Added a mobile-friendly calendar agenda list (upcoming deadlines/sessions) alongside the month grid.",
        "Enriched teacher submission review with progress/remaining-hours and real plan notes for data-backed feedback.",
        "Added personal-task delete flow (personal mode only) with plan refresh and mobile-friendly controls.",
        "Set principal name (Fred Okono) in KSEF documents and added print-plan action/print-friendly styles.",
        "Added export-plan JSON, copy-join-instructions for schools, and small management UX improvements.",
        "Added CSV export for teacher submissions including plan notes/risk for reporting.",
        "Added a local focus timer on the student overview: pick a task, run 15/25/45-minute blocks, resume after refresh, and log finished focus minutes (today/week/all-time stats and recent sessions).",
        "Added a local mail outbox viewer for school admins showing queued/logged/sent/failed join emails with expandable message previews.",
        "Linked the focus timer to the planner: when a block finishes (or is logged early), students can subtract that time from the task's remaining hours and trigger a plan refresh automatically.",
        "Surfaced student focus effort (minutes and blocks over the last 7 days) in the teacher workload signals list.",
        "Added offline .ics calendar export for planned study sessions and deadlines (works with Outlook, Google Calendar and Apple Calendar).",
        "Added a 'Recent plan changes' timeline on the student overview showing why and when the plan was recalculated, plus the resulting plan status; the focus timer can now also finish and log a session while still running.",
        "Added in-place editing for personal tasks (title, description, due date and estimated hours) with automatic remaining-work recalculation and plan refresh.",
        "Added a school members directory for admins with search, role badges, class counts and a safe password reset that generates a one-time temporary password, signs out old sessions and writes a local outbox record.",
        "Added a one-click data export on the Account page so students and teachers can download everything Learnova stores for them as a JSON file (data portability and backup).",
        "Added a keyboard quick-search palette (Ctrl/Cmd+K) that searches pages, active assignments and tasks for students, and pages, classes, assignments and students for teachers; choosing a task or student jumps to the filtered Assignments or Submissions page.",
        "Added a personal weekly focus goal to the focus timer with an inline editable target, accessible progress bar and a plain-language 'time to go' caption; the target is stored on the device and survives reloads.",
        "Made Learnova installable as a standalone app with a web app manifest, custom 192/512/maskable/apple-touch icons and a pass-through service worker that never caches plan data; also fixed production builds so the shipped frontend uses the optimized React bundle instead of the development bundle.",
        "Added a day-by-day focus strip to the weekly goal (Monday to Sunday, today highlighted, future days dimmed) and made the focus summary API return the per-day breakdown in local time.",
        "Added automated tests for the offline calendar export (line endings, UTC timestamps, escaping, 72-octet folding) and seeded focus history so a fresh database shows a realistic week.",
        "Upgraded the local mail outbox: search by recipient, subject or body, status filter chips when several statuses exist, a plain-language status legend, page-by-page loading ('Show 8 more') and a Download .eml button that serves the original saved message (rebuilt from the database if the file was cleaned); the outbox API now returns up to 100 messages.",
        "Contained the school member directory in a bounded scrollable list with a live match count, so the Classes & Assignments page no longer stretches to more than twenty thousand pixels with hundreds of members.",
        "Added outbox CSV export (respecting the current search/filter) and a Copy message button beside each saved email, making the local audit trail easier to share or archive.",
        "Added a 'Due in 7 days' stat card on the student overview (with the next due task named) and quick prompt chips for the Nova study coach, plus Enter-to-ask.",
        "Made the Settings install card smarter: it shows a real Install button when the browser offers the PWA install prompt, shows an Installed state when running standalone, and keeps manual install instructions as fallback.",
        "Added an Export .ics shortcut on the student overview (same calendar export as the Calendar page) and improved the admin outbox with status-count summary chips plus a Copy visible emails action.",
        "Added a 'Due in the next 7 days' panel on the student Calendar page so upcoming deadlines are visible without scanning the month grid.",
        "Added a 'Today' card on the student overview showing deadlines due today (or overdue attention) and the next planned study session with time and course.",
        "Finalized the KSEF package for presentation: rebuilt report/abstract/logbook/user guide/slides/board, reset the demo database to a clean seed, and added a project explanation/presentation script (DOCX + MD) with a physical-diary copy section.",
        "Added a keyboard shortcuts overlay (? key, also linked from the quick-search footer), a global error boundary with safe recovery actions, a friendly 404 page, and scroll-to-top on navigation so route changes never open halfway down a page.",
        "Ran a formal mobile QA sweep at 390px: compacted the phone top bar to a single icon row, turned the overview action buttons into a two-column grid, and fixed a real horizontal-overflow bug caused by hidden InfoHint tooltips still occupying layout width; all five key mobile pages now measure exactly 390px with no console errors.",
        "Hardened accessibility and security: added a skip-to-content link, visible keyboard focus rings, and tightened the Content Security Policy with object-src 'none', base-uri 'self' and form-action 'self'; captured the mobile login screen and the focused skip link as evidence.",
        "Compacted the phone sign-in screen after mobile QA: the oversized logo artwork, mascot and decorative plan preview were shortened/hidden below 640px so the demo-account chips and sign-in form appear on the first screen (hero height roughly 1500px to 504px), with no horizontal overflow.",
        "Added a 10-test end-to-end API integration suite that starts the real Express router on an ephemeral port with a temporary SQLite database: first-run setup, login/logout and sessions, personal-task create/edit/progress, focus logging and the daily strip, account JSON export, role-based 403 protection, wrong-password 401, school join request/duplicate 409/approval, outbox listing, .eml download and member password reset. Total automated tests now 33/33 passing.",
        "Code-split the React application by route with React.lazy and Suspense: the main bundle dropped from about 511 KB to 326 KB and each page ships as its own small hashed chunk loaded on demand; smoke-tested all 14 student and teacher routes with zero console or chunk-load errors.",
        "Added a floating Back-to-top button on both workspaces that appears after scrolling on long pages, with reduced-motion handling and a safe position above the mobile bottom navigation.",
        "Centralised expired-session handling: a protected API call returning 401 now clears the session, redirects to sign-in and shows a plain-language notice (verified by clearing the cookie mid-session in a browser); added an anonymous-401 API test, bringing the suite to 34/34.",
        "Redesigned the confusing sign-in screen: returning users now get a focused email/password form (with show/hide password and no prefilled password), while first-time users choose one of three descriptive cards - Create a personal space, Join a school, or Set up a school - each opening a dedicated guided form with a back control, inline help, contextual blocked states, and a three-step indicator. A join request now lands on a Request sent confirmation screen that explains the admin-approval step instead of silently returning to the form; fixed the duplicate password-reveal icon from the Edge native control and verified all five screens on desktop and 390px mobile with zero errors.",
        "Added a one-click Data backup card for school administrators: GET /api/school/backup uses SQLite VACUUM INTO to produce a consistent, compact snapshot while the server is running, streams it as a downloadable learnova-backup-<timestamp>.db file, and keeps a timestamped copy in data/backups; the guide now documents weekly backup and restore, JSON account export, the session-expired notice and keyboard shortcuts.",
        "Refreshed all four fair-facing presentation screenshots (student priority list with explanation, student calendar plan, teacher completion matrix, and evaluation page) from the current interface at the original 2592x1724 resolution, and rebuilt the slides, display board and board pages so the fair materials show the latest design.",
        "Completed class and assignment lifecycle management: teachers can now delete a class or a single assignment from the web app. The new DELETE /api/teacher/classes/:id and /api/teacher/assignments/:id routes verify ownership, explicitly remove focus logs, then rely on foreign-key cascades for tasks, dependencies, enrolments, messages and comments inside a transaction, and refresh every affected student plan afterwards. The UI adds trash actions with explanatory confirmation dialogs; a lifecycle integration test covers create -> delete -> 404 and student denial, bringing the suite to 35/35 passing (12 API flows)."
        "Ran a full dark-mode audit across all eight key screens (sign-in, student overview/assignments/calendar, teacher reports/manage/submissions/evaluation); all surfaces, charts, matrix heat-cells, tooltips and the new auth/backup/delete components kept correct contrast. The audit caught a real responsive defect: between 1421px and 1600px the roomier base navigation made the teacher top bar wrap Sign out onto a second row, so the compact laptop navigation band was extended to 1600px; geometry checks confirm a single 79px row at 1440/1536px.",
        "Hardened keyboard accessibility of the modal overlays with a shared useDialogFocus hook: Tab and Shift+Tab now wrap inside the command palette and shortcuts dialog instead of escaping to the background, and focus returns to the control that opened the dialog on close. A scripted 14-Tab browser check confirmed focus never leaves either dialog and is restored to the search trigger afterwards."
    ],
    "observation": "The two-mode split made the product easier to explain: personal mode is a simple private planner, while school mode keeps the managed class workflow. The local AI coach is useful even without a model because the fallback is grounded in the real plan data rather than generic advice.",
    "challenge": "Email approval had to respect the local-first constraint. We kept approval inside the web app and recorded every message in a local outbox; real SMTP is supported only when configured, so the system still works fully offline.",
    "next": "Pilot with real students/teachers, collect real overrun data for calibration, and add optional managed SMTP/mail settings in the UI for schools that want automatic delivery.",
}

def _dev_stages(doc, base: Path):
    heading(doc, "APPENDIX D: DEVELOPMENT STAGES (SCREENSHOTS)", 1)
    body(doc, "These screenshots show the main development stages of Learnova as the product evolved from the "
              "basic planner into a two-mode system with school approval and a local data-driven study coach.")
    stages = [
        ("stage1_modes_login.png", "Stage 1 - Sign-in with two modes (Personal and School)."),
        ("stage2_personal_mode.png", "Stage 2 - Personal mode setup (private homework space, no school/teacher)."),
        ("stage3_school_join.png", "Stage 3 - School join request flow (approval required by school admin)."),
        ("stage4_student_overview.png", "Stage 4 - Student overview with plain-language plan explanation."),
        ("stage5_nova_coach.png", "Stage 5 - Nova study coach using real plan data (local model or fallback)."),
        ("stage6_assignments.png", "Stage 6 - Assignments workspace with progress/turn-in and personal task support."),
        ("stage7_dark_mode.png", "Stage 7 - Dark mode / polished UI pass."),
        ("stage8_teacher_overview.png", "Stage 8 - Teacher overview with reports and pending join approvals."),
        ("stage9_submissions_ai_note.png", "Stage 9 - Submission review with plan note and AI feedback suggestion."),
        ("stage10_school_manage.png", "Stage 10 - School management: school code and join-request approvals."),
        ("stage11_mobile_login.png", "Stage 11 - Mobile adaptation: login/mode selection on phone screen."),
        ("stage12_mobile_overview.png", "Stage 12 - Mobile adaptation: student overview and plan cards on phone."),
        ("stage13_mobile_assignments.png", "Stage 13 - Mobile adaptation: assignments workspace on phone."),
        ("stage14_mobile_teacher.png", "Stage 14 - Mobile adaptation: teacher overview on phone."),
        ("stage15_mobile_school_manage.png", "Stage 15 - Mobile adaptation: school management on phone."),
        ("stage16_beauty_login.png", "Stage 16 - Visual polish pass: premium login with Nova mascot and mode cards."),
        ("stage17_beauty_overview.png", "Stage 17 - Visual polish pass: overview with clearer cards and coach panel."),
        ("stage18_mobile_bottomnav_login.png", "Stage 18 - Mobile app-style bottom navigation (login/phone layout)."),
        ("stage19_mobile_bottomnav_overview.png", "Stage 19 - Mobile bottom navigation on student overview."),
        ("stage20_mobile_bottomnav_tasks.png", "Stage 20 - Mobile bottom navigation on tasks/assignments."),
        ("stage21_personal_empty_state.png", "Stage 21 - Personal mode empty state with clear first-task call to action."),
        ("stage22_wrap_login_mobile.png", "Stage 22 - Text-wrap/overflow safety pass on mobile login."),
        ("stage22b_wrap_overview_mobile.png", "Stage 22b - Text-wrap/overflow safety pass on mobile overview."),
        ("stage22c_wrap_login_desktop.png", "Stage 22c - Text-wrap/overflow safety pass on desktop login."),
        ("stage23_mobile_chat.png", "Stage 23 - Mobile chat/stream layout stacked for phone screens."),
        ("stage24_mobile_calendar_agenda.png", "Stage 24 - Mobile calendar with upcoming agenda list for easy phone reading."),
        ("stage25_submission_plan_notes.png", "Stage 25 - Teacher submissions with plan-data note and AI feedback suggestion."),
        ("stage26_personal_task_delete.png", "Stage 26 - Personal mode task management with delete action."),
        ("stage27_print_plan_button.png", "Stage 27 - Student overview with print-plan action and print-friendly styling."),
        ("stage28_school_share_instructions.png", "Stage 28 - School management with copyable join instructions and share actions."),
        ("stage29_submissions_export.png", "Stage 29 - Teacher submissions export (CSV) with plan notes."),
        ("stage30_focus_timer.png", "Stage 30 - Student focus timer with task picker, ring countdown and logged focus stats."),
        ("stage30b_mobile_focus_timer.png", "Stage 30b - Focus timer adapted for phone screens."),
        ("stage31_school_outbox.png", "Stage 31 - School admin local mail outbox viewer with delivery status and message preview."),
        ("stage32_focus_plan_link.png", "Stage 32 - Focus timer linked to the plan: finished focus time updates remaining work and refreshes the analysis."),
        ("stage33_teacher_student_focus.png", "Stage 33 - Teacher workload signals show each student's focus minutes and logged blocks from the last 7 days."),
        ("stage34_calendar_ics_export.png", "Stage 34 - Calendar export to .ics so planned sessions and deadlines can be opened in any calendar app."),
        ("stage35_recent_plan_changes.png", "Stage 35 - Recent plan changes timeline explaining every replan in plain language."),
        ("stage36_personal_task_edit.png", "Stage 36 - Personal tasks can be edited in place (title, due date, estimated hours, description) and the plan recalculates."),
        ("stage37_school_members_reset.png", "Stage 37 - School members directory with admin-initiated password reset, one-time temporary password and audit email."),
        ("stage38_account_data_export.png", "Stage 38 - Account page data export: one JSON file with the student's profile, tasks, focus sessions, plan and history."),
        ("stage39_command_palette_student.png", "Stage 39 - Quick-search palette (Ctrl+K) for students, searching pages and active assignments offline."),
        ("stage39b_command_palette_teacher.png", "Stage 39b - The same palette for teachers, jumping straight to a student or class in Submissions."),
        ("stage40_weekly_focus_goal.png", "Stage 40 - Weekly focus goal with progress bar, plain-language remaining time and an editable target saved on the device."),
        ("stage41_install_as_app.png", "Stage 41 - Installable app metadata (web app manifest, icons and pass-through service worker) with install guidance in Settings."),
        ("stage42_focus_week_strip.png", "Stage 42 - Day-by-day focus strip under the weekly goal: Monday to Sunday, today highlighted, future days dimmed, with exact minutes on hover."),
        ("stage43_outbox_search.png", "Stage 43 - Local mail outbox with search ('approved' shows 4 of 10 messages), an expanded message and one-click Download .eml."),
        ("stage43b_outbox_list.png", "Stage 43b - Outbox list view: 8 of 10 messages loaded with a Show 8 more button, status chips and the plain-language status legend."),
        ("stage43c_members_scroll.png", "Stage 43c - School member directory now scrolls inside its own panel (357 members) with a live match count, keeping the page short."),
        ("stage44_outbox_export_copy.png", "Stage 44 - Outbox export and copy: Export list (CSV) respects the current filter, and each message has Copy message plus Download .eml."),
        ("stage45_due_soon_stat.png", "Stage 45 - Student overview stat cards now include 'Due in 7 days' with the next deadline named."),
        ("stage45b_coach_prompts.png", "Stage 45b - Nova study coach quick prompt chips and Enter-to-ask for common questions."),
        ("stage46_install_prompt_card.png", "Stage 46 - Settings install card with manual-install fallback and support for a real browser install prompt / installed state."),
        ("stage47_overview_ics_export.png", "Stage 47 - Student overview now has an Export .ics button beside Export plan / Print plan."),
        ("stage47b_outbox_status_counts.png", "Stage 47b - Outbox shows status-count summary chips and a Copy visible emails action for the current filter."),
        ("stage48_calendar_due_soon.png", "Stage 48 - Calendar page shows a 'Due in the next 7 days' panel with the deadline, course, risk label and time left."),
        ("stage49_today_panel.png", "Stage 49 - Student overview 'Today' card: overdue/due-today attention and the next planned study session."),
        ("stage50_docs_finalized.png", "Stage 50 - Final presentation-ready package: rebuilt KSEF documents, clean seeded demo, and explanation/presentation script."),
        ("stage51_keyboard_shortcuts.png", "Stage 51 - Keyboard shortcuts overlay opened with ? (also reachable from the quick-search footer)."),
        ("stage51b_not_found.png", "Stage 51b - Friendly 404 page for unknown addresses, with role-aware recovery links."),
        ("stage52_mobile_student_overview.png", "Stage 52 - Mobile QA (390px): compact single-row top bar, two-column action grid, no horizontal overflow."),
        ("stage52b_mobile_assignments.png", "Stage 52b - Mobile Assignments: progress ring, stat cards and bottom navigation fit the phone width."),
        ("stage52c_mobile_calendar.png", "Stage 52c - Mobile Calendar page checked for overflow and touch-friendly spacing."),
        ("stage52d_mobile_teacher_manage.png", "Stage 52d - Mobile Classes & Assignments: school code, admin contact, members and join requests stack cleanly."),
        ("stage52e_mobile_submissions.png", "Stage 52e - Mobile Submissions review page checked at phone width."),
        ("stage52f_mobile_login.png", "Stage 52f - Compact mobile sign-in landing at 390px: brand, demo chips and the form mode switch fit the first screen with no overflow."),
        ("stage53_skip_link_focus.png", "Stage 53 - Accessibility: the Skip to main content link appears on keyboard focus, alongside visible focus rings."),
        ("stage54_mobile_login_form.png", "Stage 54 - The mobile sign-in form (mode switch, email, password, Sign in) reached without a long scroll after the hero compaction."),
        ("stage55_back_to_top.png", "Stage 55 - Floating back-to-top control on the long student overview (bottom-right), shown after scrolling."),
        ("stage56_session_expired.png", "Stage 56 - Expired or reset session safely returns the user to sign-in with an explanatory notice instead of broken panels."),
        ("stage57_auth_signin_redesign.png", "Stage 57 - Redesigned sign-in: returning login is separated from three clearly explained first-time paths."),
        ("stage57b_auth_join_form.png", "Stage 57b - Guided Join school form with three-step indicator, prefilled demo school code, role select and password show/hide."),
        ("stage57c_auth_pending.png", "Stage 57c - After requesting to join: a clear Request sent confirmation explaining admin approval and the next sign-in."),
        ("stage57d_auth_mobile.png", "Stage 57d - Redesigned sign-in on a 390px phone screen with no horizontal overflow."),
        ("stage57e_auth_personal.png", "Stage 57e - Guided Personal space registration with inline password guidance and back-to-sign-in."),
        ("stage58_database_backup.png", "Stage 58 - Teacher Data backup card: one click downloads a consistent SQLite snapshot with restore guidance."),
        ("stage59_class_delete.png", "Stage 59 - Class management gains a guarded delete action next to Enrol, with a full impact confirmation."),
        ("stage59b_assignment_delete.png", "Stage 59b - Posted assignments table gains an Actions column with per-assignment delete."),
        ("stage60_dark_login.png", "Stage 60 - Dark mode sign-in and onboarding cards audited for contrast."),
        ("stage60b_dark_student_overview.png", "Stage 60b - Dark mode student overview with compact single-row top navigation."),
        ("stage60c_dark_teacher_reports.png", "Stage 60c - Dark mode teacher reports and completion matrix."),
        ("stage60d_dark_teacher_manage.png", "Stage 60d - Dark mode school management (members, outbox, backup)."),
    ]
    for i, (name, cap) in enumerate(stages, start=1):
        img = base / "assets" / "dev_stages" / name
        if img.exists():
            figure(doc, img, width_cm=14.5)
            caption(doc, f"Figure D.{i}", cap)
        else:
            body(doc, f"[Missing screenshot: {name}]")


def build_appendices(doc, base: Path):
    page_break(doc)
    _screenshots(doc, base)
    page_break(doc)
    _dev_stages(doc, base)
    page_break(doc)
    _documentation(doc, base)
    page_break(doc)
    _checklist(doc)
