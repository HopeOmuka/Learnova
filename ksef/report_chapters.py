"""Condensed KSEF report chapters (main content kept near 20 pages)."""
import json
from pathlib import Path

from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

from docx_helpers import (
    body, bullets, caption, figure, heading, note, page_break, plain, table,
)

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"
DATA = json.loads((BASE / "07_evaluation_data" / "evaluation_results.json").read_text())
CMP = {c["key"]: c for c in DATA["comparison"]}


def pct(value, digits=1):
    return f"{value * 100:.{digits}f}%"


def pval(value):
    return "< 0.001" if value < 0.001 else f"{value:.3f}"


def chapter_one(doc):
    heading(doc, "CHAPTER ONE: INTRODUCTION", 1)
    heading(doc, "1.1 Background of the Study", 2)
    body(doc, "Senior school students in Kenya's Competency-Based Curriculum (CBC) manage several learning "
              "areas at once. A Grade 10 student may be preparing a Biology practical report, a Mathematics "
              "problem set and a Computer Science project in the same week. The tasks differ in length and "
              "deadline, and some depend on others: research must be finished before a draft, and the draft "
              "before the final report. CBC expects learners to plan and manage such work independently "
              "(KICD, 2023), which makes time management part of the curriculum rather than an extra skill.")
    body(doc, "Schools usually distribute work through a learning management system or a class group. Google "
              "Classroom lets a teacher post an assignment, set a due date and receive a submission (Google, "
              "2024); Moodle adds quizzes, forums and a gradebook (Moodle, 2024). These tools record what is "
              "due and send reminders, but they do not tell a student what to do first when three assignments "
              "compete for two evening hours. They also do not show that one task must wait for another.")
    body(doc, "That is a scheduling problem. The obvious rule, do the nearest deadline first, is often "
              "effective: earliest-deadline-first (EDF) minimises maximum lateness for single-machine work "
              "without prerequisites (Pinedo, 2016). Its blind spot is the prerequisite. The nearest deadline "
              "may belong to a task that cannot be started yet, so a deadline-only list recommends the "
              "impossible. Teachers see the results in a gradebook but not the cause, and may read a missed "
              "deadline as carelessness rather than a crowded week or a blocked chain. Learnova addresses "
              "both problems with a local-first application: students receive an explainable, dependency-aware "
              "plan, and teachers receive supportive class reports without automatic labels.")

    heading(doc, "1.2 Statement of the Problem", 2)
    body(doc, "Current assignment tools leave prioritisation to the student. A list sorted by due date ignores "
              "remaining effort, progress, prerequisites and the study time actually available. Students may "
              "start work that cannot be finished, delay a prerequisite that unlocks several later tasks, or "
              "discover too late that two deadlines collide. Teachers lack a workload view that would help "
              "them adjust the timing of assignments and offer support early.")
    body(doc, "There is therefore no transparent mechanism that converts ordinary assignment data into a "
              "dependency-aware, time-aware order of work and explains the result in language a student can "
              "act on. Learnova is designed to provide that mechanism and to be evaluated against a credible "
              "baseline rather than assumed to be better.")

    heading(doc, "1.3 Objectives of the Study", 2)
    body(doc, "The general objective was to design, develop and evaluate an intelligent academic workload "
              "analysis and assignment prioritisation system for senior school students. The specific "
              "objectives were to:")
    bullets(doc, [
        "design a workload model for deadlines, remaining effort, progress, availability and dependencies;",
        "develop an explainable priority rule that combines deadline, workload, dependency and bottleneck "
        "pressure;",
        "implement a dependency-aware scheduler that produces realistic study sessions and replans when "
        "conditions change;",
        "build a local-first web application with separate student and teacher workspaces, submission and "
        "feedback; and",
        "evaluate the rule against earliest-deadline-first and report its strengths and limitations honestly.",
    ], numbered=True)

    heading(doc, "1.4 Research Questions", 2)
    bullets(doc, [
        "How can deadlines, remaining workload, progress and dependencies be combined into a priority score "
        "that a student can understand?",
        "How can prerequisites be respected when a schedule is generated under limited availability?",
        "How does Learnova compare with earliest-deadline-first on on-time completion, blocked "
        "recommendations, tardiness and response time?",
        "How can the results be presented so that they support decisions rather than label people?",
    ], numbered=True)

    heading(doc, "1.5 Significance of the Study", 2)
    body(doc, "For students, Learnova turns a passive list into a plan and explains why a task is recommended, "
              "which supports self-regulated learning (Zimmerman, 2002). For teachers, class reports reveal "
              "completion patterns and workload pressure that can inform the timing of future assignments. For "
              "the school, a local-first application avoids recurring cloud costs and keeps learner data on a "
              "machine it controls. The project supports Sustainable Development Goal 4 on quality education "
              "(UNESCO, 2015) and demonstrates the computational thinking that CBC expects: define a problem, "
              "model it, build a solution, test it and communicate the result.")

    heading(doc, "1.6 Scope and Limitations", 2)
    body(doc, "The system covers accounts, classes, assignments, per-student progress, submission, teacher "
              "feedback and grading, a weekly availability template, a class discussion stream with pinned "
              "announcements and comments, a light/dark appearance setting, a plain-language explanation "
              "layer (headline reasons, a time check, risk labels, confidence statements, a what-would-change-"
              "this-plan card and a glossary), the workload engine, study schedules and class reports. It "
              "runs on one computer or a school local-area network and stores data in an embedded SQLite "
              "database.")
    body(doc, "It is not a full learning management system. It has no private messaging, video lessons, parent "
              "accounts, cloud synchronisation or native mobile app. The engine is rule-based, not "
              "machine-learned: it does not predict grades or diagnose difficulties. Evaluation uses "
              "synthetic workloads rather than a classroom trial, so results describe the algorithm, not "
              "changes in academic achievement. Effort estimates come from teachers or students and are only "
              "as accurate as those estimates.")

    heading(doc, "1.7 Assumptions", 2)
    bullets(doc, [
        "Teachers can estimate the hours a typical student needs for an assignment.",
        "Students update progress often enough for remaining workload to stay meaningful.",
        "The weekly availability template fairly represents the time a student can study.",
        "Work can be divided into sessions of roughly 30 to 60 minutes.",
        "The dependency graph is normally acyclic; cycles are tolerated but cannot be ordered perfectly.",
    ], numbered=True)

    heading(doc, "1.8 Definition of Terms", 2)
    body(doc, "A workload is the estimated hours that remain on a task. A priority score is a number from 0 "
              "to 100 expressing how soon the task should be worked on. A dependency means that one task must "
              "finish before another starts, and an effective deadline is the earlier of a task's own deadline "
              "and the latest time it can finish without delaying dependent work. A bottleneck is a period "
              "where available study time is smaller than the work competing for it. EDF is the "
              "earliest-deadline-first baseline, and local-first describes software that stores and processes "
              "data on the user's own device.")
    page_break(doc)


def chapter_two(doc):
    heading(doc, "CHAPTER TWO: LITERATURE REVIEW", 1)
    heading(doc, "2.1 Digital Assignment Management", 2)
    body(doc, "Learning management systems are now common in secondary and tertiary education. Their core "
              "functions are content distribution, assignment collection, grading and communication. Google "
              "Classroom describes itself as a paperless way to create, distribute and grade assignments "
              "(Google, 2024), while Moodle provides an open-source environment with quizzes, forums, "
              "gradebooks and plugins (Moodle, 2024). Research on LMS adoption often focuses on engagement, "
              "ease of use and infrastructure, and notes that benefits depend on reliable connectivity and "
              "teacher training (Kaliisa et al., 2019).")
    body(doc, "These platforms answer \"what has been set and what has been submitted?\" They are less good at "
              "\"what should this student do tonight?\" The gradebook is organised around the teacher's view of "
              "the class, reminders follow the calendar, and neither accounts for remaining effort or "
              "dependencies. Learnova assumes distribution already works and adds a planning layer on top.")

    heading(doc, "2.2 Scheduling and Priority Rules", 2)
    body(doc, "Scheduling theory provides many rules for allocating time. Earliest-deadline-first is one of "
              "the best known: for a single machine without precedence constraints, ordering jobs by deadline "
              "minimises maximum lateness (Pinedo, 2016). This explains why deadline lists are popular and why "
              "EDF is a serious baseline rather than a straw man. It is also cheap to compute and easy to "
              "explain.")
    body(doc, "EDF has two limitations in academic work. It assumes every job is available at the start, but "
              "a report cannot be drafted before the research is finished. It also treats jobs as equally "
              "important apart from their deadlines, so a two-hour prerequisite that unlocks a six-hour "
              "project may deserve attention before a thirty-minute worksheet that is due slightly earlier. "
              "Rules that include processing time, slack and downstream work can perform better, but they are "
              "harder to explain.")
    body(doc, "The critical path method offers a way to reason about dependencies: the critical path is the "
              "longest chain of dependent work, and delay on it delays the whole project (Kelley & Walker, "
              "1959). Learnova borrows the backward pass. It calculates how late a prerequisite can finish "
              "without delaying its successors and uses that moment as an inherited deadline. The result is a "
              "transparent heuristic, not an optimal multi-machine scheduler, but it is fast enough for a "
              "school application.")

    heading(doc, "2.3 Workload, Self-Regulation and Cognitive Load", 2)
    body(doc, "Time management is central to self-regulated learning. Zimmerman (2002) describes "
              "self-regulated learners as people who set goals, monitor progress and adjust strategies. A "
              "plan that shows the next action and its reason supports that cycle; a reminder that only "
              "announces a deadline does not. Cognitive load theory adds a second argument: working memory is "
              "limited, and effort spent working out what to do is effort not spent learning (Sweller, 1988). "
              "A clear ranked plan externalises part of the planning task.")
    body(doc, "Feedback research points the same way. Formative feedback is most useful when it is specific, "
              "timely and actionable (Shute, 2008). Learnova's explanations apply that principle to planning: "
              "instead of \"do this first\", the interface says \"do this first because it is due in 20 hours "
              "and unlocks two later tasks\". The student can disagree with the reason and still decide well.")

    heading(doc, "2.4 Learning Analytics and Teacher Support", 2)
    body(doc, "Learning analytics uses data about learners and contexts to understand and improve learning "
              "(Baker & Inventado, 2014). Most school dashboards focus on engagement counts, submission rates "
              "and grade trends. These are useful but can encourage a deficit view: the dashboard shows who "
              "is behind, not why the work was hard to complete. Learnova's teacher view therefore reports "
              "class-level completion, missing work and workload pressure in neutral language. It does not "
              "assign risk labels to named students; it describes the task and the schedule, not the person.")

    heading(doc, "2.5 Explainability and Local-First Design", 2)
    body(doc, "A recommendation is only useful if the user can understand and challenge it. Research on "
              "explanation argues that good explanations answer the questions users actually have: why this "
              "recommendation, why not another, and what would change the answer (Miller, 2019). Learnova "
              "keeps the scoring equation out of the student interface and instead builds every explanation "
              "from the same facts that drove the score: a headline quoting the real hours and deadline, a "
              "time check comparing free study time with the work needed, the four checks named in plain "
              "words (Deadline pressure, Amount of work, Unlocks other work, Crowded study time) with "
              "strength labels rather than weights, the rank reason inside a deadline block, the dependency "
              "list, a confidence statement expressed as the share of simulated weeks that finished on time, "
              "risk labels in everyday words (On track, Comfortable, Watch, Tight, At risk, Won't fit, "
              "Overdue), and a counterfactual card that states the smallest change that would swap the top "
              "two. Because the rule is transparent, a student can see that a task moved up because it blocks "
              "later work, not because the system has judged their ability.")
    body(doc, "Local-first software keeps the primary copy of data on the user's device and treats the network "
              "as an enhancement (Kleppmann et al., 2019). This improves privacy, reduces dependence on "
              "connectivity and lowers cost, which matters where laboratories have limited bandwidth and "
              "shared devices. Learnova is a single-node local application rather than a full multi-device "
              "local-first system: the server and database run on the school machine, which is appropriate "
              "for the resources available and keeps learner data under the school's control.")

    heading(doc, "2.6 Research Gap", 2)
    body(doc, "The literature offers strong scheduling theory, evidence on self-regulated learning and "
              "principles for explainable analytics. What is less common is a system that combines them in a "
              "form a senior school student can use: a dependency-aware priority rule, a schedule that fits "
              "limited study time, an explanation for every recommendation, and a teacher view that supports "
              "adjustment without labelling. Learnova fills that gap and evaluates its central rule against a "
              "credible baseline rather than assuming that \"intelligent\" scheduling is better.")
    page_break(doc)


def chapter_three(doc):
    heading(doc, "CHAPTER THREE: METHODOLOGY", 1)
    heading(doc, "3.1 Research Design", 2)
    body(doc, "The project used a design science approach, which is appropriate when the goal is to build and "
              "evaluate an artefact that solves a practical problem (Hevner et al., 2004). The work moved "
              "through problem definition, requirements, design, implementation and evaluation. The stages "
              "were not strictly linear: the first evaluation showed that the initial rule was barely "
              "different from EDF, which led to a redesign before the final measurements. That iteration is "
              "reported in Section 4.4 because it is part of the contribution. The evaluation was a "
              "controlled in-process experiment: the same tasks, availability and scheduler were given to two "
              "priority rules, so the ranking rule was the only difference.")

    heading(doc, "3.2 Requirements Analysis", 2)
    body(doc, "Requirements were gathered from the project abstract, the refined concept document, the "
              "technical design notes and discussions with the patron about how assignments are set and "
              "submitted. The functional requirements define what the system must do; the non-functional "
              "requirements define the qualities it must have.")
    table(doc,
          ["Type", "Requirement"],
          [
              ["Functional", "Students and teachers register and sign in with separate roles."],
              ["Functional", "Teachers create classes, enroll students and create assignments with deadlines, "
                             "estimates and optional prerequisites."],
              ["Functional", "Students view assignments, update progress and remaining hours, and submit text "
                             "or a link."],
              ["Functional", "The engine produces a score, rank, risk level, explanation and study schedule."],
              ["Functional", "Students edit weekly availability and see the plan update."],
              ["Functional", "Teachers review submissions, give feedback and record a grade."],
              ["Functional", "Teachers see a completion matrix and plain-language workload reports."],
              ["Functional", "The evaluation page runs the benchmark and exports results."],
              ["Non-functional", "The system runs on one computer with no external database server."],
              ["Non-functional", "Typical analysis finishes well under one second on a school laptop."],
              ["Non-functional", "Learner data stays on the school's machine."],
              ["Non-functional", "Language is supportive and does not label students as weak."],
              ["Non-functional", "The code type-checks, builds and passes automated engine tests."],
          ],
          widths=[3.0, 12.6], align_right_from=99, font_size=8.5)
    caption(doc, "Table 3.1", "Functional and non-functional requirements")

    heading(doc, "3.3 System Architecture", 2)
    body(doc, "Learnova uses a layered modular monolith. A monolith was chosen because the team is small, "
              "there is one deployment target and there is no need for independent service scaling. The layers "
              "are separated by interfaces so the engine can be tested without the web server and the database "
              "can change without rewriting the scoring rules.")
    figure(doc, ASSETS / "fig1_architecture.png", width_cm=14.0)
    caption(doc, "Figure 3.1", "Layered architecture of Learnova")
    body(doc, "The presentation layer is a React single-page application with separate student and teacher "
              "routes. The application layer is an Express server that validates requests, manages sessions "
              "and coordinates the engine. The engine is a pure TypeScript module with no database "
              "dependencies, so the same code runs in the application and in the evaluation script. The data "
              "layer is SQLite, accessed through Node's built-in node:sqlite driver.")

    heading(doc, "3.4 Database Design", 2)
    body(doc, "The database is normalised around users, classes, assignments and student tasks. A student task "
              "records individual progress and submission state, so two students can be at different stages of "
              "the same assignment. Dependencies link assignments, availability is a weekly template per "
              "student, and schedule runs and sessions keep a history for replanning messages.")
    table(doc,
          ["Table", "Purpose"],
          [
              ["users / sessions", "Accounts, roles, password hashes and server-side sessions."],
              ["classes / enrollments", "Class details and which students belong to each class."],
              ["assignments", "Title, instructions, due date, estimate and class."],
              ["student_tasks", "Progress, remaining hours, submission, feedback and grade."],
              ["dependencies", "Prerequisite links between assignments."],
              ["availability", "Weekly study slots for each student."],
              ["schedule_runs / sessions", "Stored analysis results and the study sessions they produced."],
              ["analysis_history", "Changes between runs, used for replanning summaries."],
              ["class_messages / comments", "Class stream posts with pinning and editing, and their comments."],
              ["class_reads", "Last message each user has read in each class, for unread badges."],
          ],
          widths=[4.2, 11.4], align_right_from=99, font_size=8.5)
    caption(doc, "Table 3.2", "Main database tables")
    body(doc, "SQLite was chosen because it is embedded, transactional, widely available and needs no server "
              "process. The database is one file in the project's data folder, so a school can back it up by "
              "copying that file. The trade-off is that SQLite is not designed for many simultaneous writers, "
              "which is acceptable for a single school computer or a small local network.")

    heading(doc, "3.5 The Workload Intelligence Engine", 2)
    body(doc, "The engine takes active tasks with deadlines, estimates, progress, remaining hours and "
              "dependencies, together with the student's availability. It returns a ranked list, risk "
              "assessment, explanation and schedule. The pipeline has six stages: ingest, inherit, score, "
              "rank, schedule and explain (Figure 3.2).")
    figure(doc, ASSETS / "fig2_pipeline.png", width_cm=15.5)
    caption(doc, "Figure 3.2", "The six stages of the workload intelligence engine")

    heading(doc, "3.5.1 Deadline Inheritance", 3)
    body(doc, "A prerequisite is only useful if it finishes early enough for its successors. The engine "
              "therefore performs a backward pass. For each task i, the effective deadline d'(i) is the "
              "earlier of its own deadline d(i) and the latest time it can finish without making any "
              "successor j late:")
    plain(doc, "d'(i) = min( d(i),  min over j in successors(i) [ d'(j) - w(j) ] )",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=11, italic=True, space_after=6)
    body(doc, "Here w(j) is the successor's remaining hours. The pass runs in reverse topological order, so "
              "each successor already has its inherited deadline when its predecessor is processed. The rule "
              "only shortens deadlines, never extends them, so it cannot hide a real deadline. With several "
              "successors it chooses the earliest requirement, which is conservative. The same pass records "
              "the number of downstream tasks and the hours on the longest downstream chain.")

    heading(doc, "3.5.2 Priority Factors", 3)
    body(doc, "Four factors are calculated for each active task and normalised to 0–1. Deadline urgency U "
              "compares available study time before the effective deadline, A(i), with remaining work w(i). "
              "Slack is the time left after the work is done, and S is a 24-hour scale:")
    plain(doc, "U(i) = 1 / ( 1 + max(0, A(i) - w(i)) / S )",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=11, italic=True, space_after=4)
    body(doc, "Workload pressure W measures the share of available time the task would consume:")
    plain(doc, "W(i) = min( 1,  w(i) / max(0.25, A(i)) )",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=11, italic=True, space_after=4)
    body(doc, "Dependency impact D combines breadth (downstream tasks divided by the largest downstream count) "
              "and depth (downstream hours divided by the largest critical path). The weights favour breadth "
              "slightly because unlocking several tasks is usually more valuable than one long chain. A leaf "
              "task has no dependency impact even if it is large, because size is captured by W.")
    plain(doc, "D(i) = 0.55 * breadth(i) + 0.45 * depth(i)",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=11, italic=True, space_after=4)
    body(doc, "Bottleneck pressure B is high when the study time available in a period is smaller than the "
              "work competing for it. The detector groups deadlines into windows, compares work due with "
              "capacity, and divides the deficit by the task's remaining hours, capped at one. The four factors "
              "are combined with weights that sum to one and multiplied by 100:")
    plain(doc, "P(i) = 100 * [ 0.35 U(i) + 0.30 W(i) + 0.20 D(i) + 0.15 B(i) ]",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=11, bold=True, space_after=6)
    body(doc, "The weights reflect design priorities rather than fitting to the evaluation data: urgency "
              "matters most, but workload and dependency together carry half the score. Section 4.4 tests "
              "whether the exact values are fragile.")
    body(doc, "The formula is kept for audit and for the evaluation; it is not shown in the student "
              "interface. A dedicated explanation layer (explain.ts) converts the factors, the facts "
              "computed while scoring (available study time before the effective deadline, whether the "
              "deadline was inherited, the downstream task count, critical-path hours and the deadline-window "
              "index) and the risk assessment into plain-language sentences that quote real hours, dates and "
              "counts. For each task the interface shows a headline, a next step, a time check, the four "
              "checks by name with a strength label and one concrete sentence each, the rank reason, the "
              "dependency note and a confidence statement. Risk labels are everyday words rather than "
              "grades: On track, Comfortable, Watch, Tight, At risk, Won't fit and Overdue.")

    heading(doc, "3.5.3 Ranking and Scheduling", 3)
    body(doc, "A raw score is not enough for a safe order. A task due tomorrow with a score of 40 should not "
              "follow a task due next week with a score of 41. The engine therefore assigns each task to a "
              "deadline window, floor(hours to effective deadline / 24). Earlier windows always rank first; "
              "inside a window the score decides, then the earlier own deadline, then the title. For Learnova, "
              "a final topological adjustment moves prerequisites ahead of the tasks they block while "
              "preserving window order where the graph allows. EDF keeps the simple deadline order so that the "
              "comparison isolates the extra factors.")
    body(doc, "The scheduler walks forward through availability one interval at a time. It considers only "
              "tasks whose prerequisites are complete and applies admission control: a task starts only if "
              "the study time remaining before its effective deadline is at least its remaining work. This "
              "stops an impossible task from consuming time that could finish another assignment. Each chunk "
              "is at most 60 minutes, and the next chunk goes to the highest-ranked eligible task. The result "
              "is chronological, and no session starts before its prerequisite finishes. When capacity cannot "
              "finish a task, the engine reports it as unscheduled rather than pretending a partial session "
              "will meet the deadline.")
    body(doc, "When a student updates progress, changes availability or receives a new assignment, the engine "
              "runs again. A diff module compares runs and produces a plain-language summary of what moved, "
              "what was added and what became at risk.")

    heading(doc, "3.5.4 Uncertainty-Aware Planning", 3)
    body(doc, "An estimate is never exact, and a plan built on one number is overconfident. The engine "
              "therefore re-plans the same week many times under two stated sources of noise: a task's "
              "remaining effort is multiplied by a log-normal factor with median 1 and shape sigma = 0.35, and "
              "each availability interval is independently lost with probability 0.15 to represent an "
              "interrupted evening:")
    plain(doc, "w_s(i) = w(i) * exp( sigma * Z_s ),   Z_s ~ Normal(0, 1)",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=11, italic=True, space_after=4)
    body(doc, "Each sample runs the complete pipeline - inheritance, scoring, ranking and scheduling - so the "
              "result describes the behaviour of the planner itself, not a formula applied afterwards. The "
              "application uses 48 samples; the offline evaluation uses more. For every task the report gives "
              "the probability of finishing before its own deadline, the probability of meeting its inherited "
              "deadline, the probability that it cannot be scheduled at all, the expected tardiness and the "
              "median and 90th-percentile completion times. At plan level it reports the expected on-time "
              "rate, the probability that everything is on time, and the conditional value at risk (CVaR): "
              "the mean total tardiness of the worst 5% of sampled plans. CVaR is included because a student "
              "experiences bad evenings, not averages.")
    body(doc, "The noise model is an assumption, not a measurement of real students. Section 4.7 therefore "
              "tests whether the resulting probabilities stay honest when reality is much harsher than the "
              "forecast assumed.")

    heading(doc, "3.5.5 Counterfactual Explanations", 3)
    body(doc, "A factor bar answers what contributed, but not what would change the advice. For the top "
              "recommendation the engine searches for the smallest single change that flips the order: the "
              "hours removed from the runner-up's remaining work (or added as progress on the top task), "
              "how much earlier the runner-up's deadline would have to be, what happens if the top task's "
              "dependency is removed, and what comes next once the top task is finished. Every candidate "
              "is ranked by re-running the real rules - deadline windows, the score and the topological pass - "
              "with bisection over the magnitude, so the flip point respects exactly the rules that produced "
              "the recommendation. The search is local: it changes one task at a time and holds availability "
              "fixed. Alongside it, the engine reports the score margin between first and second place "
              "decomposed by factor. The interface presents that margin as a plain label from practically "
              "tied to a strong lead, qualitative bars, and at most three flips ordered dependency, "
              "workload, deadline and sequence, each written as an if-then sentence a student can act on.")

    heading(doc, "3.6 Implementation and Interface", 2)
    body(doc, "The frontend uses React 19 with React Router, TanStack Query and Recharts; the backend uses "
              "Node.js 22 or newer, Express 5 and Zod; SQLite is accessed through node:sqlite; the engine is written in "
              "TypeScript and tested with Vitest. The interface follows three principles: separate the roles, "
              "show the reason and keep the language supportive. Students have an overview, an assignments "
              "page, a study calendar, a class chat, an availability editor, an account page and settings "
              "(light, dark or system theme, reduced motion, the page background and an optional Show "
              "technical details control that is off by default). Teachers have reports, "
              "class and assignment management, submissions, class chat, an account page, settings and an "
              "evaluation page. The font, icons and artwork are bundled and the Content-Security-Policy allows "
              "only same-origin resources, so the application runs without an internet connection.")
    body(doc, "Colour distinguishes states, not people. A red cell in the completion matrix means missing or "
              "overdue work; it does not mean the student is weak. Student text names the task and the reason "
              "in plain words, for example: \"It needs 2h 30m and there is about 5h 30m of spare study time "
              "before Mon 28 Dec, 15:04.\" The overview opens with three take-away cards, then a four-step "
              "strip that explains the whole engine (what is due, time available, crowded stretches, and how "
              "order and study slots are set), followed by the ranked list and the selected task's reasons, "
              "time check, confidence and risk, the what-if card, planned sessions, crowded stretches and a "
              "glossary. Teacher reports use phrases such as \"needs review\" and \"workload is high this "
              "week\".")

    body(doc, "The product supports two use modes. Personal mode is a private homework space on one device: "
              "the student adds tasks, sets availability and receives a plan without a school account or teacher. "
              "School mode is a managed school workspace: a school admin sets up the school, students and teachers "
              "request to join, and the admin approves requests inside the web app before access is granted. "
              "Join requests create a local email/outbox record for audit; when SMTP settings are configured "
              "(SMTP_HOST/PORT/USER/PASS/FROM) the system can also send real email, while the default remains "
              "fully offline.")

    body(doc, "The entry experience was redesigned to remove ambiguity between signing in and creating an account. Returning users see a focused email-and-password form with a show/hide password control. First-time users choose one of three plainly described paths - a private personal space, joining a school with its code, or registering a new school - and each path opens its own guided form with a back control, inline help and context-aware blocked states (for example, setup is hidden once a school exists, and join explains what to do when no school exists yet). A successful join request ends on a confirmation screen that lists the next steps - request submitted, administrator approval, then sign in - instead of silently returning the visitor to the login form.")

    body(doc, "A local study coach (Nova) uses the student's real plan data - top tasks, risk reasons, next step, "
              "on-time chance, bottlenecks and what-would-change suggestions - to answer practical questions such as "
              "what to do now. It uses a local Ollama model when available (default small model "
              "qwen2.5:0.5b-instruct) and falls back to a rule-based explanation built from the same plan data when "
              "no model is running. For teachers, a Suggest feedback note action drafts editable feedback from the "
              "real submission, progress and plan context. These AI helpers are optional and local-first: no cloud "
              "API key is required.")

    body(doc, "The workspace also closes the loop between planning and doing. A local focus timer lets a student "
              "choose an active task, run 15, 25 or 45-minute blocks and optionally subtract finished focus time from "
              "the task's remaining hours, which immediately refreshes the plan while keeping the timer accurate across "
              "tab switches and reloads. Finished blocks are stored in the local database and summarised for the "
              "student (today, this week, all sessions) and for teachers as supportive workload signals. The calendar "
              "can export the plan as an .ics file for Outlook, Google Calendar or Apple Calendar without any network "
              "call, and the overview keeps a plain-language timeline of recent plan changes. School administrators "
              "can inspect the local mail outbox inside the web app, including delivery status and the full message "
              "preview, so the offline email audit trail is visible without opening files by hand. Responsive "
              "layouts, mobile bottom navigation, careful text wrapping, print-friendly styles and reduced-motion "
              "support keep the same workflow usable on phones, projectors and low-light screens.")

    body(doc, "Several smaller features round out day-to-day use. A personal weekly focus goal, stored on the device, "
              "sits above a Monday-to-Sunday strip of daily focus minutes with today highlighted and future days "
              "dimmed. Students can edit or delete their own personal tasks in place, and both roles can download "
              "everything Learnova stores about them as a JSON file from the Account page, and teachers can download a consistent full-database .db snapshot from a one-click Data backup card. A keyboard quick-search "
              "palette (Ctrl or Cmd + K) searches pages and the saved workspace data - active tasks for students, "
              "classes, assignments and students for teachers - and jumps straight to the matching assignment or "
              "submission list, without any network call. School administrators can search the member directory, see "
              "each member's role, classes and join date, and issue a one-time temporary password that is queued in "
              "the local outbox when a member forgets theirs. The local outbox also supports search, status-count "
              "filters, CSV export, copying visible recipient emails, and downloading each saved message as an .eml "
              "file. Teachers can also permanently delete a class or a single assignment from the management tables; every deletion is ownership-checked, removes dependent tasks, submissions, grades, focus logs and messages inside one transaction, and refreshes the affected student plans. On the student side, the overview surfaces a 'Today' card, a 'Due in 7 days' card, quick "
              "Nova coach prompts, and an Export .ics shortcut; the calendar page adds a due-in-next-7-days list. "
              "Finally, a web app manifest, custom icons and a pass-through service worker let Learnova be installed "
              "as a standalone app on a laptop or phone while never caching plan data, so the local server always "
              "remains the single source of truth.")

    body(doc, "The production interface is code-split by route. The main bundle fell from about 511 KB to 326 KB, and every page - including the chart-heavy evaluation and the school manager - is a small hashed chunk fetched on demand, with a Suspense loading state between routes. A floating back-to-top control appears on long pages after scrolling. All fourteen student and teacher routes were smoke-tested in a headless browser with zero console, chunk-load or page errors. The API client also centralises session expiry: any protected call rejected with 401 clears the session and returns the user to the login screen with an explanatory notice instead of leaving broken panels.")

    heading(doc, "3.7 Evaluation Design", 2)
    body(doc, "Both conditions used the same tasks, availability and scheduler. Learnova used all four "
              "factors; EDF used urgency only and ranked by each task's own deadline. The dependent variables "
              "were on-time rate (tasks fully scheduled before their own deadline), blocked first "
              "recommendation (1 when the top task has an unfinished prerequisite), weighted tardiness, "
              "dependency violations and analysis latency. Availability, task sets, the clock (20 November "
              "2026, 08:00 UTC) and the random seed base (1000) were controlled.")
    body(doc, "Six fixed scenarios covered normal work, deadline congestion, a dependency bottleneck, limited "
              "availability, an unexpected change and a large workload. Forty randomised workloads provided "
              "repeated measurements: 24 mixed workloads and 16 four-step dependency chains under tight "
              "evening capacity. The fixed cases make behaviour easy to inspect; the randomised cases make the "
              "statistics less dependent on one hand-built example.")
    body(doc, "The paired comparison uses a two-tailed paired t-test on the difference between conditions for "
              "each run, with p < 0.05 treated as evidence of a difference. The same seeds are used for both "
              "conditions, which removes variation caused by scenario difficulty. The test is computed in "
              "TypeScript from the beta function, so every p-value comes from the actual run data. A "
              "weight-sensitivity analysis and a scalability test with 10 to 160 tasks complete the study.")

    body(doc, "The one-shot benchmark measures a single decision. To test the dynamics of using a planner, a "
              "closed-loop term simulation was added. A term lasts 35 days; five courses release assignments "
              "with prerequisite chains, some successors due before their prerequisites; real effort overruns "
              "its estimate by a log-normal factor (sigma = 0.4) that the planner never sees; each day has a "
              "variable energy level between 0.7 and 1.3 of the weekly availability; and the student follows "
              "the top recommendation with probability 0.72, otherwise procrastinating on the nearest "
              "deadline. Four policies - Learnova, EDF, random choice and shortest-first - run on the same "
              "term, the same overruns and the same random draws for each decision (common random numbers), "
              "so differences come from the policy. Three term seeds with twelve students each are pooled.")
    body(doc, "A blocked recommendation only costs time if the student tries to start it, so that cost is an "
              "explicit assumption rather than a hidden one: 0, 30 or 60 lost minutes, each reported "
              "separately, and the conclusion is stated for all three. Finally, a calibration check forecasts "
              "on-time probabilities with the default noise model and scores them against outcomes generated "
              "with sigma = 0.8 and 30% of availability lost. That mismatch is deliberate: it measures "
              "whether the confidence numbers survive a wrong model hypothesis instead of checking the "
              "sampler against itself.")

    heading(doc, "3.8 Testing and Ethics", 2)
    body(doc, "Automated tests (35 in total, all passing) cover deadline inheritance, ranking, scheduling, the "
              "plain-language explanation layer (headlines, factor sentences, time checks, rank reasons, friendly "
              "risk labels, confidence statements, plan steps and counterfactual wording), the evaluation suite, "
              "and the offline calendar export (UTC timestamps, text escaping, 72-octet line folding and CRLF "
              "endings). Twelve additional API integration tests boot the real Express router against a temporary SQLite database and exercise first-run setup, session login/logout, personal-task creation and editing, focus logging, account data export, school join requests and approval, the mail outbox with .eml download, and password reset, including the 400/401/403/409 error paths. The TypeScript compiler checks the codebase and the production build is run before "
              "packaging. The API was tested with scripted requests using seeded student and teacher accounts: "
              "sign in, create a class, enroll a student, create an assignment with a prerequisite, submit work, "
              "give feedback, post and pin stream messages, comment, mark a class read, approve join requests, "
              "edit personal tasks, reset a member password, export account data, and confirm that outsider "
              "accounts receive 403 or 404 responses and that the student's plan updates. The interface was then "
              "walked through in a headless browser in light, dark and phone layouts with zero console or page "
              "errors. A dedicated mobile QA sweep at a 390-pixel viewport measured horizontal overflow on every "
              "key page; the sweep found and fixed a real overflow caused by hidden tooltip boxes, after which all five core mobile pages "
              "measured exactly the device width. The interface also includes a global error boundary with safe recovery actions, a "
              "role-aware 404 page, scroll-to-top on navigation, a keyboard-shortcuts overlay, a skip-to-content link and visible keyboard "
              "focus rings. The Content Security Policy was tightened with object-src 'none', base-uri 'self' and form-action 'self'. The demo database is recreated by a seed "
              "script, which now also seeds a believable spread of focus sessions, so the test can be repeated.")
    body(doc, "The system stores names, email addresses, progress and submission text. It does not collect "
              "grades from other systems, location or biometric data. The demo accounts are fictional. A real "
              "deployment would require the school to inform students and parents, restrict access to the "
              "database file and follow the Data Protection Act. The evaluation uses synthetic tasks with no "
              "personal data, so it raises no consent issues. The interface avoids labelling and treats risk as "
              "a property of the task and schedule, not of the person.")
    page_break(doc)


def chapter_four(doc):
    heading(doc, "CHAPTER FOUR: RESULTS AND DATA ANALYSIS", 1)
    heading(doc, "4.1 Overview", 2)
    body(doc, "This chapter presents the working system and the controlled comparison. The headline is "
              "deliberately modest: Learnova did not produce a large improvement in raw on-time completion. It "
              "did produce a large improvement in whether the first recommendation can actually be started, "
              "and it changed which work was protected when a dependency chain was under pressure. Those "
              "results are consistent with the theory in Chapter Two and are more useful than a claim of "
              "uniform superiority. Section 4.7 adds a closed-loop term simulation and a calibration "
              "check of the confidence estimates.")

    heading(doc, "4.2 Fixed Scenarios", 2)
    body(doc, "Table 4.1 and Figure 4.1 show the six fixed scenarios. In the normal, change and large "
              "workloads, both rules scheduled all work on time. In the congestion scenario both achieved "
              "66.7%: the remaining work genuinely exceeded the time before the deadlines, so no ordering rule "
              "could complete everything. In the limited-availability scenario the workload was far beyond "
              "capacity and both scheduled none of the remaining work before the deadlines. The honest output "
              "there is a critical conflict, not a false promise.")
    body(doc, "The dependency bottleneck is the informative case. A research task, a draft and a presentation "
              "form a chain, with the presentation due first, plus an independent reading task. A deadline-only "
              "rule ranks the presentation at the top even though it cannot be started. Learnova inherits the "
              "presentation's deadline backwards and starts the research first. It completed 75.0% of tasks on "
              "time against 50.0% for EDF and produced no blocked first recommendation.")
    rows = []
    for r in DATA["results"]:
        rows.append([
            r["scenario"]["name"],
            pct(r["learnova"]["onTimeRate"]),
            pct(r["edf"]["onTimeRate"]),
            str(r["learnova"]["dependencyViolations"]),
            str(r["edf"]["dependencyViolations"]),
            "Yes" if r["learnova"]["blockedFirstRecommendation"] else "No",
            "Yes" if r["edf"]["blockedFirstRecommendation"] else "No",
        ])
    table(doc,
          ["Scenario", "LV on-time", "EDF on-time", "LV dep.", "EDF dep.", "LV blocked", "EDF blocked"],
          rows,
          widths=[4.2, 2.1, 2.1, 1.7, 1.8, 2.0, 2.0], font_size=8, align_right_from=1)
    caption(doc, "Table 4.1", "Results for the fixed scenarios")
    note(doc, "LV = Learnova. A blocked first recommendation is a top-ranked task with at least one unfinished "
              "prerequisite. Dependency violations count sessions that start before a prerequisite finishes.")
    figure(doc, ASSETS / "fig3_fixed_scenarios.png", width_cm=14.0)
    caption(doc, "Figure 4.1", "On-time completion in the fixed scenarios")

    heading(doc, "4.3 Paired Comparison", 2)
    body(doc, "Table 4.2 combines the four fixed scenarios used in the statistical comparison with the 40 "
              "randomised workloads, giving 44 paired observations. The on-time rate was 93.5% for Learnova "
              "and 92.7% for EDF. The 0.8-point difference was not significant (p = 0.337). Learnova did not "
              "make deadlines worse, but it did not make them dramatically better either. A deadline-only rule "
              "is a strong baseline for raw lateness, as scheduling theory predicts.")
    body(doc, "The picture changes for decision quality. EDF's first recommendation was blocked by an "
              "unfinished prerequisite in 47.7% of runs; Learnova's was never blocked. The difference is large "
              "and significant (p < 0.001). In practical terms, a student who opens EDF after school and "
              "follows the top item will often be told to work on something that cannot be started. Learnova "
              "always offers a task that can be started immediately.")
    ontime = CMP["onTimeRate"]
    tard = CMP["weightedTardinessHours"]
    blocked = CMP["blockedFirstRecommendation"]
    dep = CMP["dependencyViolations"]
    lat = CMP["latencyMs"]
    table(doc,
          ["Measure", "Learnova", "EDF", "Difference", "p-value", "Better"],
          [
              ["On-time rate", f"{ontime['learnovaMean']:.4f}", f"{ontime['edfMean']:.4f}",
               f"{ontime['difference']:+.4f}", pval(ontime['pValue']), ontime['better']],
              ["Weighted tardiness (h)", f"{tard['learnovaMean']:.4f}", f"{tard['edfMean']:.4f}",
               f"{tard['difference']:+.4f}", pval(tard['pValue']), tard['better']],
              ["Blocked first recommendation", f"{blocked['learnovaMean']:.4f}", f"{blocked['edfMean']:.4f}",
               f"{blocked['difference']:+.4f}", pval(blocked['pValue']), blocked['better']],
              ["Dependency violations", f"{dep['learnovaMean']:.4f}", f"{dep['edfMean']:.4f}",
               f"{dep['difference']:+.4f}", pval(dep['pValue']), dep['better']],
              ["Analysis latency (ms)", f"{lat['learnovaMean']:.4f}", f"{lat['edfMean']:.4f}",
               f"{lat['difference']:+.4f}", pval(lat['pValue']), lat['better']],
          ],
          widths=[5.0, 2.4, 2.2, 2.2, 2.2, 2.2], font_size=9)
    caption(doc, "Table 4.2", "Paired comparison across 44 runs")
    note(doc, "Lower is better for tardiness, blocked recommendations, dependency violations and latency. "
              "The p-value is from a two-tailed paired t-test.")
    figure(doc, ASSETS / "fig4_main_metrics.png", width_cm=14.5)
    caption(doc, "Figure 4.2", "On-time work and startable first recommendations")

    heading(doc, "4.4 What Changed After the First Evaluation", 2)
    body(doc, "The first engine scored urgency from time to deadline and treated workload as task size "
              "relative to other tasks. Its evaluation was almost identical to EDF (29.0% versus 28.6% "
              "on-time) and the scheduler produced dependency violations. That result was disappointing but "
              "useful: adding more numbers to a score does not automatically improve decisions.")
    body(doc, "Three changes followed. Urgency became slack-aware, comparing available study time with "
              "remaining work so that a task can be urgent even when its deadline is not close. The weights "
              "were applied inside deadline windows, so a later deadline can never overtake an earlier one on "
              "score alone. The scheduler was rebuilt as a strictly chronological, chunked, admission-"
              "controlled process, and deadline inheritance was added. The results in this chapter come from "
              "the rebuilt engine. The lesson is that a benchmark is only useful if it can prove the design "
              "wrong.")

    heading(doc, "4.5 Dependency Analysis", 2)
    body(doc, "The randomised chain family tested inheritance beyond one hand-built case. Each scenario "
              "contains two four-step chains and two independent assignments. The final task of each chain is "
              "due first while earlier steps have later nominal deadlines. A deadline-only rule sees the final "
              "task at the top, cannot start it, and moves to independent work. Learnova pulls the roots "
              "forward by the work waiting behind them. Across the 16 chain scenarios both rules completed all "
              "work when capacity was sufficient, which is why the aggregate difference is small. The "
              "advantage appears when the chain is the binding constraint, as in the fixed scenario (75.0% "
              "versus 50.0%). This is a conditional result, not a universal one.")

    heading(doc, "4.6 Sensitivity and Scalability", 2)
    body(doc, "The default weights could be arbitrary, so the congested scenarios were re-run under five "
              "profiles. On-time performance ranged from 72.9% (urgency-heavy, balanced and workload-heavy) to "
              "74.5% (dependency-heavy), with deadline-only at 73.4%. The spread is modest: the deadline "
              "window rule does most of the safety work, and the weights refine the order inside a window. The "
              "dependency-heavy profile performed best, which supports the design argument without proving "
              "that the exact values are optimal.")
    body(doc, "Analysis time grew roughly linearly with workload. At 10 tasks both rules took about 3.3 ms; at "
              "160 tasks Learnova took 45.0 ms and EDF 39.8 ms. The overhead comes from the extra factors and "
              "the dependency pass. Both are far below the threshold at which a user would notice a delay, and "
              "the interface caches results between updates.")

    heading(doc, "4.7 Closed-Loop Term Simulation and Calibration", 2)
    deep = DATA.get("deep", {})
    runs = deep.get("closedLoop", [])
    body(doc, "Table 4.3 reports the whole-term simulation, pooled over three term seeds and twelve students "
              "per policy. The blocked-pick cost is the time lost when the first recommendation cannot be "
              "started; because it is an assumption, all three values are shown.")
    rows = []
    for run in runs:
        rows.append([
            f"{run['blockedCostMinutes']} min",
            pct(run['onTimeLearnova']),
            pct(run['onTimeEdf']),
            pval(run['pOnTime']),
            pct(run['blockedLearnova']),
            pct(run['blockedEdf']),
            pval(run['pBlocked']),
        ])
    table(doc,
          ["Blocked cost", "LV on-time", "EDF on-time", "p", "LV blocked", "EDF blocked", "p"],
          rows,
          widths=[2.4, 2.4, 2.4, 1.8, 2.3, 2.4, 1.8], font_size=8.5, align_right_from=1)
    caption(doc, "Table 4.3", "Closed-loop comparison under three blocked-recommendation costs")
    note(doc, "Each row pools 3 term seeds x 12 simulated students. A blocked recommendation is a day whose "
              "top-ranked task had an unfinished prerequisite. p-values are paired t-tests across students.")
    if runs:
        zero = runs[0]
        thirty = runs[1] if len(runs) > 1 else runs[0]
        sixty = runs[2] if len(runs) > 2 else runs[0]
        body(doc, f"The blocked-recommendation rate fell to zero for Learnova in every configuration "
                  f"(p {pval(zero['pBlocked'])}). On raw punctuality the picture is deliberately mixed. With "
                  f"no blocked-pick cost, EDF was slightly better: {pct(zero['onTimeLearnova'])} against "
                  f"{pct(zero['onTimeEdf'])} (p = {pval(zero['pOnTime'])}). At 30 minutes the difference "
                  f"disappeared ({pct(thirty['onTimeLearnova'])} against {pct(thirty['onTimeEdf'])}, "
                  f"p = {pval(thirty['pOnTime'])}), and at 60 minutes Learnova led "
                  f"({pct(sixty['onTimeLearnova'])} against {pct(sixty['onTimeEdf'])}, "
                  f"p = {pval(sixty['pOnTime'])}). This is exactly what the design predicts: the value of "
                  f"dependency-aware ranking depends on how much a blocked start actually costs, and we report "
                  f"the whole range instead of choosing the flattering end.")
    body(doc, "The simulation also exposes a real trade-off. Learnova's recommendation changed more often "
              "from day to day than EDF's, because it reacts to inherited deadlines and dependency pressure. "
              "More churn can be tiring for a student, and it is a design cost we state rather than hide. "
              "Random choice and shortest-first were included as context; neither is a serious policy, and "
              "both did worse than the two planners on on-time completion.")
    calibration = deep.get("calibration", {})
    if calibration:
        body(doc, "The calibration check is the honesty test for the confidence numbers. On-time "
                  "probabilities were forecast with the default noise model and then scored against outcomes "
                  "generated by a much harsher one (effort sigma 0.8 and 30% of availability lost). Table 4.4 "
                  "shows the reliability bins.")
        bins = [b for b in calibration.get("bins", []) if b["count"] > 0]
        table(doc,
              ["Forecast bin", "Predicted", "Observed", "Count"],
              [[f"{int(b['lower']*100)}-{int(b['upper']*100)}%", pct(b['predicted']), pct(b['observed']), str(b['count'])] for b in bins],
              widths=[4.4, 3.4, 3.4, 2.4], font_size=9, align_right_from=1)
        caption(doc, "Table 4.4", "Calibration of on-time probabilities under a harsher reality")
        body(doc, f"The Brier score was {calibration['brier']} over {calibration['predictions']} forecasts. "
                  f"Every populated bin observed a higher on-time frequency than predicted, so the "
                  f"probabilities were conservative rather than overconfident when reality was harsher than "
                  f"assumed. With only {calibration['predictions']} forecasts the check is coarse; it is "
                  f"evidence that the confidence numbers do not collapse under model mismatch, not proof that "
                  f"they are perfectly calibrated.")

    heading(doc, "4.8 Discussion", 2)
    body(doc, "The results support three conclusions. First, a deadline-only rule is a strong baseline for raw "
              "on-time completion, consistent with EDF's theoretical properties (Pinedo, 2016). A project that "
              "claims to beat EDF must say which measure it improves, because a general claim of superiority "
              "is not supported by the data.")
    body(doc, "Second, Learnova's main benefit is decision quality. A recommendation that cannot be started is "
              "not useful. Eliminating blocked first recommendations is a large, significant improvement, and "
              "it addresses the moment when a student opens the application and asks what to do. The "
              "plain-language explanation layer (headline reason, time check, confidence and counterfactual "
              "card) and the inheritance note make that recommendation explainable, which is the other half of "
              "the design goal.")
    body(doc, "Third, inheritance matters when a chain is the bottleneck. The fixed scenario and the chain "
              "family show that pulling prerequisites forward can protect downstream work. The effect is "
              "conditional, and saying so tells future developers where to invest effort and where a simple "
              "deadline list is good enough.")
    body(doc, "The teacher reports add complementary support. The completion matrix shows class patterns and "
              "the workload signals show where assignments compete for the same evening. These views do not "
              "prove that a student is struggling, and they are worded to avoid that inference. They give the "
              "teacher a basis for a conversation and for adjusting the timing of future work.")

    heading(doc, "4.9 System Verification and Limitations", 2)
    body(doc, "The final build passed the TypeScript compiler, the production build and the eighteen "
              "automated engine tests. A manual API walkthrough confirmed that a teacher can create a class, "
              "enroll a student, create an assignment with a prerequisite, review a submission and return "
              "feedback, and that the student's plan and the teacher's reports update. The rebuilt student "
              "overview and the other student pages were walked through in a headless browser in light, dark "
              "and phone layouts; the pages loaded with zero console or page errors, and the selected-task "
              "panel and the plan after saving progress were checked. The evaluation page runs the same suite "
              "as the command-line script and exports JSON, so the numbers can be reproduced live.")
    body(doc, "The evaluation is a simulation, not a classroom trial. The tasks, estimates and availability "
              "are synthetic and the students are fictional, so the results describe the algorithm under "
              "stated assumptions, not changes in real achievement. No formal usability study was conducted, "
              "so claims about clarity and trust are design arguments rather than measured outcomes. The "
              "scheduler is a greedy heuristic, not an optimal solver, and its conservative admission control "
              "may leave capacity unused. The comparison uses one machine and one implementation of each rule; "
              "different hardware or a different estimate distribution could change the absolute numbers, "
              "although the paired design and fixed seeds reduce that risk.")
    body(doc, "The local AI coach and feedback-note suggestion are optional helpers. They use real plan/submission "
              "data and run on a local model when available, but fall back to rule-based text when no model is "
              "installed; they are not a cloud AI service and were not evaluated as a learning outcome. Email "
              "delivery is also optional: join requests are approved in the web app and recorded in a local outbox, "
              "and real SMTP delivery only runs when a school configures it.")
    page_break(doc)


def chapter_five(doc):
    heading(doc, "CHAPTER FIVE: CONCLUSIONS AND RECOMMENDATIONS", 1)
    heading(doc, "5.1 Summary", 2)
    body(doc, "Learnova began with a simple observation: students are given deadlines, but they are not given "
              "a plan. The project turned that observation into a local-first application with a "
              "dependency-aware engine, separate student and teacher workspaces, submission and feedback, and "
              "a reproducible evaluation page. The engine combines deadline, workload, dependency and "
              "bottleneck pressure into an explainable score, inherits deadlines backwards through "
              "prerequisite chains and builds a chronological plan under the student's available time. It "
              "also re-plans under effort overruns and lost evenings to report how likely each task is to be "
              "on time, and it searches for the smallest change that would flip its own top recommendation.")
    body(doc, "The evaluation compared the rule with EDF on 46 scenarios. Learnova matched EDF on on-time "
              "completion (93.5% versus 92.7%) and eliminated blocked first recommendations (0% versus 47.7%, "
              "p < 0.001). It protected more work in the dependency bottleneck (75.0% versus 50.0%). Analysis "
              "time stayed in the millisecond range for typical workloads. A closed-loop term simulation then "
              "tested the plan over a whole term with a student who follows it imperfectly. It confirmed that "
              "the decision-quality gain grows with the real cost of a blocked recommendation, and it showed "
              "that EDF remains slightly better on raw punctuality when that cost is zero. The project "
              "therefore meets its main goal: it makes assignment advice actionable without claiming a "
              "miracle.")

    heading(doc, "5.2 Conclusions by Objective", 2)
    body(doc, "The workload model is implemented as a typed engine input and an eleven-table relational "
              "schema. The priority rule is transparent and published as a formula for audit, while the "
              "interface explains it in plain words: headline reasons, a time check, named checks with "
              "strength labels, confidence and counterfactual statements, and a glossary. The scheduler "
              "respects prerequisites, chunks work into realistic sessions, applies admission control and "
              "produces replanning diffs in plain language. Uncertainty sampling reports on-time "
              "probabilities and worst-case tardiness, and counterfactual search explains what would change "
              "the advice. The application runs locally with one command and separates student and teacher "
              "pages. The evaluation uses 44 paired runs, fixed scenarios, sensitivity analysis, scalability "
              "measurement and an explicit limitations section. Each objective is therefore supported by a "
              "concrete artefact and by evidence.")

    heading(doc, "5.3 Recommendations", 2)
    bullets(doc, [
        "Pilot the system in one class for a full term, using the teacher reports to adjust assignment timing "
        "and collecting anonymous feedback on whether the plan is clear and realistic.",
        "Agree on a small set of effort estimates (for example 1, 3 or 6 hours) across subjects so that the "
        "workload factor is consistent.",
        "Keep the database on a school-controlled machine, restrict access to the data folder and include it "
        "in the backup routine.",
        "Use the evaluation page as a teaching tool: it shows how an algorithm is tested and why one "
        "impressive-looking result is not enough.",
        "Treat the first recommendation as advice, not a command; the explanation exists to support the "
        "student's judgement.",
    ], numbered=True)

    heading(doc, "5.4 Future Work", 2)
    body(doc, "A progressive web application would let students check the plan on a shared phone without a "
              "laptop. A timetable import would make availability more realistic, and a trained model could "
              "predict late tasks from historical progress and be compared with the rule-based risk score. A "
              "multi-objective scheduler could optimise for balance and stress as well as lateness, and an "
              "explainable diff could show exactly what changed when a deadline moved.")
    body(doc, "The most important next step is a real user study: two classes, one using the plan and one "
              "using a normal deadline list, with consent and ethical approval. That study would test whether "
              "better recommendations translate into better planning behaviour, lower stress or more on-time "
              "submissions. It would also provide the real overrun and interruption data needed to calibrate the "
              "uncertainty model, which is currently based on stated assumptions. It is the bridge between a "
              "promising prototype and a proven educational tool.")

    heading(doc, "5.5 Contribution", 2)
    body(doc, "The project contributes a transparent, dependency-aware priority rule; a scheduler that "
              "respects prerequisites and limited study time; a Monte Carlo uncertainty layer and a "
              "counterfactual explanation layer that let the student question the plan rather than accept it; "
              "a local-first implementation that works without a cloud service; a closed-loop simulation that "
              "tests the planner over a whole term instead of a single decision; and an honest evaluation "
              "method with a strong baseline, statistical tests, sensitivity analysis and a discussion of "
              "limitations. It shows that careful algorithm design and software engineering can address a "
              "real educational problem without exaggerating what the evidence supports.")
    page_break(doc)
