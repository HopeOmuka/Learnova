# Learnova — Project Explanation and Presentation Script

**Project:** Learnova — Intelligent Academic Workload Analysis and Assignment Prioritisation System  
**Students:** Hope Omuka and Emmanuel Kiptoo  
**School:** Starehe Boys' Centre, Starehe, Nairobi County  
**Category:** Computer Science / Software Engineering  
**Fair:** Kenya Science and Engineering Fair 2026

Use this to explain the project to a judge, teacher, parent, or visitor. The “Physical diary version” section is ready to copy into your physical diary.

## 1. One-minute explanation (say this first)
Learnova is a local-first web app that helps students decide what schoolwork to do next. Many students have a list of assignments, but a list does not show which task is most urgent, which one unlocks other work, or whether there is enough free time before the deadlines. Learnova takes a student's assignments, due dates, estimated hours, dependencies and available study time, then produces a clear priority order, a realistic study plan, and a plain-language explanation of why each task is ranked that way. It runs on one computer or school network, keeps data local, and works without internet.

## 1b. Quick demo setup (if asked to show it)
- **Start:** open PowerShell in `D:\Projects\Learnova` and run: `. .\manage.ps1 -NoMenu; Start-Server` (or `npm start`). Then open `http://localhost:4000`.
- **Demo teacher:** `teacher@learnova.local` / `password123`
- **Demo students:** `hope@learnova.local` / `emmanuel@learnova.local` / `amina@learnova.local` (password: `password123`)
- **If data looks messy:** run `npm run seed:reset` (resets to clean demo data).

## 2. The problem
Senior school students often manage several subjects at once. The real problem is not only "having homework" — it is deciding what to do first when deadlines, workload, and free time compete. A normal to-do list or calendar can show when work is due, but it does not answer:

- Which task should I start now?
- Do I actually have enough free time before the deadline?
- Is one task blocked because another task must be done first?
- What will happen to my plan if I delay or miss time?

This can lead to late submissions, last-minute pressure, and poor study decisions even when the student is trying hard.

## 3. Our solution
Learnova solves this by combining four things:

- **Priority scoring** — ranks tasks using due date pressure, workload, dependency impact, and progress.
- **Realistic scheduling** — places study sessions into the student's real free-time slots (not imaginary time).
- **Plain-language explanation** — tells the student why a task is first, how tight time is, and what would change the plan.
- **Local-first design** — the app runs locally (Node.js + SQLite), so student data stays on the school/device and no internet is required.

## 4. How Learnova works (simple 4-step flow)
1. **What is due?** The student/teacher enters assignments with title, class, due date, estimated hours, progress, and optional prerequisite.
2. **When can I study?** The student sets weekly availability (the times they are actually free).
3. **Where is time tight?** Learnova calculates remaining work, compares it with free time before deadlines, and detects crowded stretches/bottlenecks.
4. **What should I do next?** Learnova ranks tasks, builds study sessions in free slots, shows risk/confidence, and explains the reason in plain words.

## 5. Key features to demonstrate
- **Two modes:** Personal mode (private homework planner) and School mode (admin/school workspace with join approval).
- **Student overview:** top task, plain-language reasons, time check, risk/confidence, crowded stretches, and planned sessions.
- **Assignments page:** update progress, submit work, add/edit personal tasks (personal mode).
- **Calendar:** month view, planned sessions, deadlines, and offline .ics export.
- **Focus timer:** 15/25/45-minute focus blocks, local focus log, weekly goal, Mon–Sun strip, and option to apply focus time to the plan.
- **Nova study coach:** local helper that uses real plan data (local Ollama model when available; rule-based fallback when not).
- **Teacher workspace:** classes, assignments, submissions, feedback/grades, reports, workload signals, class chat.
- **School admin tools:** join requests, member directory, password reset (temporary password queued in local outbox), local outbox viewer/search/export/download .eml.
- **Practical tools:** Ctrl+K quick search, `?` keyboard-shortcuts help, skip-to-content and visible focus rings, JSON data export, install-as-app (PWA), dark/light/system theme, reduced motion, offline operation, plus an error boundary and friendly 404 page.

## 6. 10-minute demo script (for judges/visitors)
- **0:00–1:00 — Problem:** Explain that students do not just need a list; they need to know what to do first and whether time is enough.
- **1:00–2:00 — Sign in / mode:** Show the two modes: Personal and School. Sign in with the demo student account.
- **2:00–4:00 — Student overview:** Point to the top task, "Why this priority?" explanation, time check, confidence/risk, and Today / Due in 7 days cards.
- **4:00–5:00 — Calendar and plan:** Open Calendar. Show planned sessions, due-in-next-7-days panel, and Export .ics.
- **5:00–6:00 — Focus timer:** Start/describe a focus block, show weekly goal and day strip. Explain that it can update remaining work and refresh the plan.
- **6:00–7:00 — Quick tools:** Show Ctrl+K search, data export, or install-as-app in Settings. Mention offline/local-first.
- **7:00–8:30 — Teacher side:** Sign in as teacher. Show reports/workload matrix, submissions, join requests/outbox, member management.
- **8:30–9:30 — Evidence:** Open Evaluation page/results: 93.48% vs 92.69% on-time (not significant, p=0.337), but blocked-first recommendation 0% vs 47.73% (p < 0.001). Explain honestly: Learnova gives safer, more actionable advice without making deadlines worse.
- **9:30–10:00 — Close:** State impact: helps students plan realistically, reduces confusion, supports teachers, and keeps data local. Mention next step: real school pilot.

## 7. Evidence / results (be honest)
We tested Learnova against an Earliest Deadline First (EDF) baseline using the same tasks, availability, and scheduler. The evaluation used fixed scenarios and 40 randomised runs (plus stress/dependency cases).

- **On-time completion:** Learnova 93.48% vs EDF 92.69% (p = 0.337, not significant) — Learnova did not make deadlines worse.
- **Blocked-first recommendation:** Learnova 0% vs EDF 47.73% (p < 0.001) — Learnova avoided recommending tasks that could not be started yet.
- **Fixed dependency scenario:** Learnova 75% vs EDF 50% on time.
- **Average analysis time:** about 3.3 ms (Learnova) vs 2.8 ms (EDF), fast enough for normal school use.
- **Automated tests:** 35/35 passing (engine, explanations, evaluation, calendar export, 12 API flows).

*Important honesty point: this evaluation measures the planning rule on synthetic workloads. We do not claim it has already improved real student grades. The next step is a real classroom pilot.*

## 8. Why it is useful / impact
- Students get a clear next step instead of a confusing list.
- The plan is realistic because it uses actual free time.
- Explanations build trust and help students learn to plan.
- Teachers can see workload pressure and support students early.
- Schools can run it locally with low cost and better data control.

## 9. Limitations and ethics
- The system depends on honest estimates and availability entered by users.
- The current evidence is from simulated workloads, not a full school trial.
- Recommendations are advice, not commands; students can choose differently.
- The app stores data locally and should be protected by the school/device owner.
- The design avoids labeling students; it highlights workload and schedule risk.

## 10. Short closing statement
> “Learnova turns schoolwork from a stressful list into a clear, realistic plan. It shows students what to do next, why it matters, and whether their time is enough — while keeping their data local and the advice easy to understand.”

## 11. Physical diary version (copy/write this)
*Copy this into your physical diary. Edit dates/details if needed.*

---
**Date:** ____________________

**Project:** Learnova — Intelligent Academic Workload Analysis and Assignment Prioritisation System  
**Students:** Hope Omuka and Emmanuel Kiptoo

Today I worked on/finalized our KSEF project, Learnova. Learnova is a local-first app that helps students decide what to do first. It uses assignment deadlines, estimated hours, dependencies, progress, and available study time to create a priority list and a realistic study plan.

**What Learnova does:**
- Ranks tasks by urgency, workload, dependency, and progress.
- Builds study sessions in the student's real free time.
- Explains the plan in plain language (why this task, time check, confidence/risk).
- Works offline and stores data locally (Node.js + SQLite).

**Features I can demonstrate:**
- Personal mode and School mode.
- Student overview, assignments, calendar, and .ics export.
- Focus timer with weekly goal and day-by-day strip.
- Nova study coach (local AI helper with fallback).
- Teacher reports, submissions, class chat, join requests, local outbox, member password reset.
- Ctrl+K search, data export, install as app.

**Evidence:**
- Learnova 93.48% vs EDF 92.69% on-time (p = 0.337, not significant).
- Blocked-first recommendation: 0% vs 47.73% (p < 0.001).
- 35/35 automated tests passing (including 12 end-to-end API flow tests).

**Conclusion:**
Learnova gives safer and clearer study advice without making deadlines worse. The next step is to test it with real students in a school pilot.

**Reflection:**
I learned that a good system must not only be smart — it must also be explainable, practical, and fair to the user.

---

## 12. Quick answers to likely judge questions
**Q: Why not just use a to-do list?**  
A: A to-do list shows tasks, but it does not calculate free time, dependency blocking, or schedule feasibility. Learnova explains what to do first and why.

**Q: Does it need internet?**  
A: No. It runs locally. The optional AI coach uses a local model if installed; otherwise a rule-based local fallback works.

**Q: Is the AI making the decision?**  
A: The core ranking/scheduling is a transparent rule-based engine. The AI coach only explains/suggests using real plan data.

**Q: What if the estimate is wrong?**  
A: The plan is updated when the student changes progress/availability. We also tested uncertainty with Monte Carlo and sensitivity checks.

**Q: Is student data safe?**  
A: Data is stored locally in SQLite on the device/school machine. A real deployment should use access control and school data-protection policies.

**Q: What did your tests prove?**  
A: Learnova avoided impossible first recommendations much better than EDF, without worsening on-time completion in our benchmark.
