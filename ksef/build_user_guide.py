"""Build the Learnova user guide (DOCX)."""
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

from docx_helpers import (
    body, bullets, caption, configure_styles, footer_page_numbers, heading, note,
    page_break, plain, table,
)

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"


def build():
    doc = Document()
    configure_styles(doc)
    footer_page_numbers(doc)
    section = doc.sections[0]
    section.top_margin = Cm(2.2)
    section.bottom_margin = Cm(2.2)

    # Cover
    plain(doc, "", space_after=30)
    plain(doc, "LEARNOVA", align=WD_ALIGN_PARAGRAPH.CENTER, size=32, bold=True, space_after=4)
    plain(doc, "Academic workload analysis and assignment prioritisation",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=14, italic=True, space_after=30)
    plain(doc, "USER GUIDE", align=WD_ALIGN_PARAGRAPH.CENTER, size=22, bold=True, space_after=10)
    plain(doc, "For students, teachers and demonstration judges",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=12, space_after=30)
    plain(doc, "Version 1.0  |  2026", align=WD_ALIGN_PARAGRAPH.CENTER, size=11, space_after=6)
    plain(doc, "Hope Omuka and Emmanuel Kiptoo", align=WD_ALIGN_PARAGRAPH.CENTER, size=11, bold=True)
    plain(doc, "Kenya Science and Engineering Fair 2026  |  Computer Science / Software Engineering",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=10, space_after=40)
    plain(doc, "This guide explains how to start the application, sign in, use the student workspace, use "
              "the teacher workspace and demonstrate the evaluation. It assumes no programming knowledge.",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=10, italic=True)
    page_break(doc)

    heading(doc, "1. What Learnova Does", 1)
    body(doc, "Learnova is a local web application that helps a student decide what to work on next. It "
              "reads the assignments in the student's classes, the time left before each deadline, the "
              "estimated hours of work that remain, the student's progress and the links between tasks. It "
              "then produces a ranked plan, a set of study sessions and a short explanation for every "
              "recommendation.")
    body(doc, "Teachers use the same application to create classes and assignments, collect submissions, "
              "give feedback and see class-level reports. The reports describe patterns in the class; they "
              "do not label individual students.")
    body(doc, "Everything runs on one computer. The database is a single file in the project's data folder, "
              "and the browser connects to a small server on the same machine. No internet connection is "
              "needed at any point: the interface, its font and all data are served by the application "
              "itself.")

    heading(doc, "2. Starting the Application", 1)
    body(doc, "When you open Learnova you choose a mode. Personal mode is a private homework space on this device (no school, no teacher). School mode is a school ecosystem: a school admin sets up the school first, then students and teachers request to join and the admin approves them. Join requests create an email/outbox record for the school.")

    heading(doc, "2.1 On Windows", 2)
    bullets(doc, [
        "Open the project folder.",
        "Double-click start.cmd. A black window opens and shows the server address.",
        "Wait until the window says that Learnova is running, then open http://localhost:4000 in a browser.",
        "Leave the black window open while you use the application. Closing it stops the server.",
    ], numbered=True)
    heading(doc, "2.2 On Linux or macOS", 2)
    bullets(doc, [
        "Open a terminal in the project folder.",
        "Run npm install the first time only.",
        "Run npm run seed:reset once to create the demo database, then npm start.",
        "Open http://localhost:4000.",
    ], numbered=True)
    note(doc, "If port 4000 is already used, stop the other program or set PORT=4100 before starting. The "
              "address then becomes http://localhost:4100.")
    heading(doc, "2.3 Demo accounts", 2)
    body(doc, "The seed creates a demo school: several teachers, 347 students, fifteen classes and a term of assignments with mixed deadlines, dependencies, submissions and grades. You can sign in as one teacher and three students. All demo accounts use the password password123.")
    table(doc,
          ["Role", "Email", "What to look at"],
          [
              ["Teacher", "teacher@learnova.local", "Classes, assignments, submissions, reports, evaluation."],
              ["Student", "hope@learnova.local", "A full plan with a dependency chain and a crowded week."],
              ["Student", "emmanuel@learnova.local", "A second student for class comparisons."],
              ["Student", "amina@learnova.local", "A lighter workload with a different pattern."],
          ],
          widths=[2.4, 5.4, 7.8], align_right_from=99, font_size=9)
    caption(doc, "Table 1", "Demo accounts")
    note(doc, "The demo accounts are fictional and exist only on the local machine. Change the passwords "
              "before any real use.")
    page_break(doc)

    heading(doc, "3. The Student Workspace", 1)
    body(doc, "A student sees five links at the top of the page: Overview, Assignments, Calendar, Chat and "
              "Availability. A gear icon opens Settings, the name opens the Account page, and Tour replays "
              "the guided tour. The first page to open after school is Overview.")
    heading(doc, "3.1 Overview: what should I do now?", 2)
    body(doc, "The Overview page answers three questions in order: what to work on, why it is first, and "
              "what would change the advice. Every number is explained in plain words, and the scoring "
              "formula itself is never shown on screen.")
    body(doc, "What you should know opens the page with three cards: the task to start and a one-sentence "
              "reason built from real hours and the deadline (for example, \"It needs 2h 30m and there is "
              "about 5h 30m of spare study time before Mon 28 Dec, 15:04.\"), whether anything is overdue "
              "or looks tight, and the plan status: Everything fits, Fits but barely, or Doesn't fit yet.")
    body(doc, "How your plan is built explains the whole engine in four short cards: what is due and how "
              "much work is left, the free study time your weekly availability gives you, whether any "
              "crowded stretch has more work due than time available, and how deadlines and study slots "
              "are ordered. Prerequisites always come before the work that waits on them.")
    body(doc, "Prioritized tasks lists each task in order with a friendly risk label (On track, Comfortable, "
              "Watch, Tight, At risk, Won't fit or Overdue), an on-time chance badge from the what-if weeks, "
              "its due date, remaining hours and progress. Click any task to open its reasons on the right.")
    body(doc, "Why this priority? explains the selected task without using a formula:")
    bullets(doc, [
        "A one-sentence headline quoting real hours and the deadline, followed by a suggested next step.",
        "The priority score from 0 to 100 with a colour band and legend: the four checks are named in "
        "plain words (Deadline pressure, Amount of work, Unlocks other work, Crowded study time) and "
        "marked Strong, Moderate, Small or Not a factor.",
        "A time check showing free study time before the deadline, work still needed, and the spare time "
        "left — or how many hours short the task is.",
        "One sentence per check using the actual hours, dates and dependencies, a rank reason (for "
        "example, \"It falls in an earlier 24-hour deadline block than ...\"), and the prerequisite list.",
        "If things don't go to plan: the share of the 48 what-if replays in which the task still finished "
        "on time, the median and 9-in-10 finish times, and the average lateness. In those replays work "
        "sometimes takes longer and some study slots disappear.",
        "The risk label in a matching colour with its headline, advice, reasons and planned finish time.",
    ])
    body(doc, "What would change this plan? takes the top recommendation and the runner-up and shows how "
              "firm the lead is, which checks separate them, and the smallest changes that would swap "
              "the order — enough progress on the top task, an earlier deadline, or removing what waits "
              "on it. When the two are practically tied, the card says which rule breaks the tie.")
    body(doc, "When to study next lists the upcoming planned sessions in order. Crowded stretches either "
              "shows where work due is more than the free time before a deadline, with the hours short, "
              "or states that every task fits. At the bottom, What the numbers mean opens a glossary "
              "that defines every score, label, percentage and term used on the page.")
    bullets(doc, [
        "Work on the first task, or choose another row if its reasons do not fit your week.",
        "Update progress in Assignments; the remaining hours and the whole plan recalculate.",
        "Open Calendar to see the sessions and any deadline warnings.",
    ])

    heading(doc, "3.2 Assignments: progress and submission", 2)
    body(doc, "The Assignments page opens with a summary of assignments, turned-in work, overdue items and "
              "graded work. Below it, assignments are grouped by urgency and can be searched, filtered "
              "(All, To do, Turned in, Graded) and sorted by due date, title or class. Each card shows the "
              "class, due date and countdown, estimated hours, remaining hours, percent done and a status: "
              "Not started, In progress or Completed. Small information icons explain each number.")
    body(doc, "To update progress, choose Update progress, move the slider and Save; this sends one change "
              "and recalculates the plan. To submit, choose Turn in work, type a response or paste a link "
              "to a document, then press Turn in. The status changes to Turned in and the teacher can "
              "review it. A submission can be unsubmitted until it is graded. The teacher's feedback and "
              "grade appear on the same card when they are available.")
    body(doc, "Progress is separate from submission. A student might have finished the research and "
              "submitted a draft while the final report is still at 40 percent. Updating progress changes "
              "the remaining hours, which changes the plan. This is the main habit that makes the tool "
              "useful: update progress at the end of every study session.")

    heading(doc, "3.3 Calendar: the study plan", 2)
    body(doc, "The Calendar page shows the study sessions that the engine has scheduled, day by day. Each "
              "session names the task, the start and end time and the number of hours. Sessions respect "
              "prerequisites: a session for a draft never appears before the research session that "
              "unlocks it. Selecting a day lists its sessions and deadlines, with each deadline shown "
              "under its friendly risk label.")
    body(doc, "If the engine cannot fit a task before its deadline, the Calendar's warnings panel says so "
              "in plain words, names the task, the hours needed and the hours available, and suggests "
              "reducing the estimate, moving the deadline or adding study time. When everything fits, the "
              "panel says that every task has enough free study time before its deadline. This honesty is "
              "deliberate: a plan that hides a problem is worse than no plan.")

    heading(doc, "3.4 Availability: when can I study?", 2)
    body(doc, "The Availability page contains a weekly grid. A student marks the hours when study is "
              "realistic on each day, for example Monday to Friday from 18:00 to 20:00 and Saturday from "
              "09:00 to 12:00. The engine uses this grid for every schedule, so an honest grid produces a "
              "realistic plan. A grid that claims ten hours every evening produces a plan that nobody can "
              "follow. A short panel below the grid explains how the weekly total affects your plan, and "
              "saving re-checks every deadline and replans.")
    bullets(doc, [
        "Add a block by choosing the day, the start time and the end time.",
        "Remove a block with the delete button beside it.",
        "Save, then open Overview or Calendar to see the new plan.",
        "Update the grid when games, clubs or examinations change the week.",
    ], numbered=True)

    heading(doc, "3.5 Chat: the class stream", 2)
    body(doc, "Chat is a stream for each class the student belongs to. The class cards on the left show the "
              "teacher, the student count, the latest message and an unread badge. The same unread count "
              "appears beside Chat in the top bar and clears once the class is opened.")
    body(doc, "Pinned announcements from the teacher stay at the top of the stream. Under every post is a "
              "comment thread for questions and answers. A student can write a post, edit or delete their "
              "own post, comment on any post and delete their own comments. The teacher can pin or remove "
              "any post in the class and remove any comment. Students cannot pin posts or edit anyone "
              "else's writing. A short card on the right lists the next pieces of work for the class and "
              "explains these rules in plain language.")

    heading(doc, "3.6 Account and appearance", 2)
    body(doc, "The Account page shows the student's profile details, lets them change their password and "
              "summarises their workspace: classes, tasks, submitted work and average progress. Settings "
              "(the gear icon) controls the theme (light, dark or follow the computer), motion (full or "
              "reduced animation), the decorative page background and Show technical details. Technical "
              "details are off by default so the plan stays in plain language; turn them on if you want to "
              "see score numbers and rule details. The choices are stored in the browser and apply "
              "immediately to both workspaces.")

    heading(doc, "3.7 Helpful tools", 2)
    bullets(doc, [
        "Focus timer: pick a task, run a 15/25/45-minute block, and optionally subtract the finished time from the task's remaining work. The weekly goal and Mon-Sun strip show progress.",
        "Calendar export: use Export .ics on the Overview or Calendar page to open the plan in Outlook, Google Calendar or Apple Calendar (offline file).",
        "Quick search: press Ctrl+K (or Cmd+K on Mac) to jump to pages, assignments, classes or students.",
        "Data export: on the Account page, download your Learnova data as a JSON file.",
        "Install as app: on Settings, install Learnova as a standalone app when the browser offers it (or follow the manual steps shown).",
        "Keyboard shortcuts: press Ctrl+K (Cmd+K on Mac) to search pages, tasks, students and classes; press ? to see the full shortcut list; Esc closes dialogs.",
    ])
    page_break(doc)

    heading(doc, "4. The Teacher Workspace", 1)
    body(doc, "A teacher sees five links: Reports, Classes & Assignments, Submissions, Class chat and "
              "Evaluation. Settings, Account, Tour and Sign out sit on the right. Each page has one job.")
    heading(doc, "4.1 Reports: the class at a glance", 2)
    body(doc, "Reports opens with summary cards: the number of classes, students, assignments and "
              "submissions waiting for review. The completion matrix lists every student in the selected "
              "class against every assignment. A cell can show Not started, In progress, Submitted, Graded "
              "or Missing. The colours describe the work, not the student.")
    body(doc, "Below the matrix, the workload panel shows how many assignments fall in the same week and "
              "whether the class has more work than the available study time. The wording is deliberately "
              "neutral: \"Workload is high this week\" or \"Three assignments share a deadline\". The page "
              "does not produce a ranked list of weak students, because a missed deadline can have many "
              "causes and a label would discourage the conversation the teacher needs to have.")
    body(doc, "The student plans section lets a teacher open any student's ranked plan and see the reason "
              "for the top recommendation. This is useful in a one-to-one conversation: the teacher can "
              "ask about the estimate or the prerequisite instead of asking why the student is behind.")

    heading(doc, "4.2 Classes & Assignments: setting the work", 2)
    body(doc, "Create a class first. Give it a name, a subject and a short description. The class appears in "
              "the list with an enrollment code. Add students by their school email address; the seeded "
              "students are already enrolled in the demonstration class.")
    body(doc, "To create an assignment, choose the class, then enter a title, instructions, a due date, an "
              "estimated number of hours and an optional prerequisite. The estimate is the total time a "
              "typical student needs, not the time in class. A prerequisite means that the new assignment "
              "cannot be started until the earlier one is complete; use it for reports, projects and "
              "multi-step practicals.")
    bullets(doc, [
        "Keep the title short and start the instructions with the deliverable.",
        "Use consistent estimates: 1 hour for a short exercise, 3 hours for a report, 6 hours for a project.",
        "Set the due time, not only the date; the engine uses hours, not days.",
        "Add a prerequisite only when the work genuinely cannot start earlier.",
        "Use the trash icon next to a class (Classes panel) or in the Actions column of the Posted "
        "assignments table to delete it. A confirmation explains the impact: deleting an assignment removes "
        "its tasks, submissions, grades and focus logs from every student's plan; deleting a class also "
        "removes its enrolments, messages and all of its assignments. Affected plans refresh automatically.",
    ])
    body(doc, "In School mode, this page also handles school administration: review join requests, search the member "
              "directory, reset a forgotten password (a temporary password is shown once and recorded in the local outbox), "
              "and inspect the local mail outbox (search, status counts, CSV export, copy emails, download .eml).")

    heading(doc, "4.3 Submissions: feedback and grades", 2)
    body(doc, "The Submissions page lists work that students have submitted, newest first. Open a submission "
              "to read the text or follow the link. Write feedback that names what is good and what to do "
              "next, then record a grade if the school requires one. The student sees the feedback on the "
              "Assignments page. Marking a submission as reviewed removes it from the waiting count.")

    heading(doc, "4.4 Evaluation: the evidence page", 2)
    body(doc, "The Evaluation page runs the same benchmark that produced the results in the project report. "
              "It shows the on-time rate, blocked first recommendations, tardiness and analysis time for "
              "Learnova and for the earliest-deadline-first baseline, together with the p-values from a "
              "paired t-test.")
    body(doc, "The page also shows the six fixed scenarios as a bar chart, the weight-sensitivity table and "
              "the scalability table. The Export JSON button downloads the full result file so that a judge "
              "can inspect every run. The Run again button repeats the suite; because the seeds and the "
              "timestamp are fixed, the numbers should be identical.")
    note(doc, "The evaluation is a simulation of synthetic workloads. It measures the scheduling rule, not "
              "changes in real academic achievement. The report states this limitation explicitly.")

    heading(doc, "4.5 Class chat: announcements and questions", 2)
    body(doc, "The teacher's class chat lists only the classes the teacher manages, with a card for each class "
              "showing its unread count and latest message. Choosing a class opens its stream. The teacher's "
              "post box has a Pin announcement switch; a pinned post stays at the top of every student's "
              "stream for that class.")
    bullets(doc, [
        "Write a reminder or instruction, turn on Pin announcement when it should stay at the top, and post it.",
        "Open the actions on any post to pin or unpin it, or to delete it with confirmation.",
        "Use the comment thread under a post to answer a question publicly so the whole class can read it.",
        "Edit or delete your own posts; delete any comment that is off-topic or unkind.",
    ])
    body(doc, "Access is checked on the server for every action: a student or teacher who is not a member of the "
              "class can neither read nor write its stream, and students cannot pin, delete other people's "
              "posts or edit anyone but themselves.")
    page_break(doc)

    heading(doc, "5. A Ten-Minute Demonstration", 1)
    body(doc, "The following script is designed for a judge or a visitor. It moves from the problem to the "
              "evidence in ten minutes.")
    bullets(doc, [
        "Minute 1. Open the sign-in page and explain that everything runs locally: one computer, one "
        "database file, no cloud account.",
        "Minute 2. Sign in as the teacher and open Reports. Point out the completion matrix and the "
        "workload warning. Explain that the language describes the work, not the student.",
        "Minute 3. Open Classes & Assignments and show an assignment with a prerequisite. Explain that a "
        "deadline list would rank the final task first even though it cannot be started.",
        "Minute 4. Sign in as Hope and open Overview. Read the What you should know cards and the "
        "headline reason for the top task aloud.",
        "Minute 5. Walk through the four-step How your plan is built strip, then open the Time check and "
        "one check's sentence. Point out that the reason uses real hours and dates and never shows a "
        "formula.",
        "Minute 6. Open If things don't go to plan for the on-time chance, then What would change this "
        "plan? to show the smallest change that would swap the top two tasks.",
        "Minute 7. Open Assignments, move the progress slider on the top task and save; return to Overview "
        "or Calendar to show the plan change. This is the replanning loop.",
        "Minute 8. Open Calendar and show that no session starts before its prerequisite finishes, then "
        "open Class chat, pin an announcement and answer a student question in its comments.",
        "Minute 9. Sign back in as the teacher and open Evaluation. Run the suite and point out the "
        "headline: 0 percent blocked first recommendations against 47.7 percent for EDF.",
        "Minute 10. Open the comparison table and explain the honest result: on-time completion is "
        "comparable, so the contribution is decision quality, not a miracle. Close with the limitation and "
        "the next step: a term-long pilot in one class.",
    ], numbered=True)

    heading(doc, "6. Troubleshooting", 1)
    table(doc,
          ["Problem", "What to do"],
          [
              ["The browser says the site cannot be reached.",
               "Check that the black start window is still open. If it shows an error, read the last line."],
              ["Port 4000 is already in use.",
               "Close the other program or start with PORT=4100 and open http://localhost:4100."],
              ["The demo dates look old.",
               "Run npm run seed:reset. The seed calculates dates relative to today."],
              ["A student cannot see an assignment.",
               "Confirm that the student is enrolled in the class and that the assignment belongs to it."],
              ["The plan shows a conflict.",
               "Add availability, reduce the estimate or move the deadline. The conflict is real, not a bug."],
              ["The page loads but the plan is empty.",
               "The student may have no active tasks, or every task may be complete. Check Assignments."],
              ["The database was deleted.",
               "Run npm run seed:reset to recreate the demo data. Real data cannot be recovered without a "
               "backup."],
              ["The app returns me to sign in with a session-expired message.",
               "The local server was restarted or the session expired. Sign in again; saved work and the "
               "database are unchanged."],
              ["The browser asks for a password twice or shows two eye icons.",
               "Use the Learnova eye icon inside the password field; any browser-native reveal control is "
               "duplicate and can be ignored."],
              ["The Evaluation page is slow.",
               "The suite runs a few hundred scheduler passes. Wait for the progress message; it should "
               "finish in a few seconds."],
          ],
          widths=[6.0, 9.6], align_right_from=99, font_size=9)
    caption(doc, "Table 2", "Common problems and fixes")

    heading(doc, "7. Looking After the Data", 1)
    body(doc, "The database is the file data/learnova.db. The easiest weekly backup is the "
              "Download backup button on the teacher's Classes & Assignments page (Data backup card). It "
              "creates one consistent .db snapshot (using SQLite VACUUM INTO, so it is safe while the server is "
              "running), downloads it, and also keeps a timestamped copy in data/backups. Copy the downloaded "
              "file to the school's normal backup location. To restore, stop the server, replace "
              "data/learnova.db with the backup, and remove any learnova.db-wal and learnova.db-shm sidecar "
              "files before starting again.")
    body(doc, "An individual user can also download everything the app holds for their own account as JSON "
              "from Account -> Your data -> Download my data. This is useful for sharing one student's plan or "
              "for a personal archive; the database backup is the full school copy. To move the whole "
              "application to another computer, copy the project folder (including data/) and install Node.js "
              "on the new machine. The database does not depend on the computer's name.")
    body(doc, "Student names, emails, progress and submissions are personal data. Restrict access to the "
              "computer and the project folder, use strong passwords for teacher accounts and follow the "
              "school's data protection policy. The demo accounts should be removed or renamed before real "
              "use.")
    body(doc, "To start again with fresh demonstration data, stop the server and run npm run seed:reset. "
              "This deletes the existing database, so do not run it on a database that contains real work.")
    page_break(doc)

    heading(doc, "8. Quick Reference", 1)
    table(doc,
          ["Task", "Where"],
          [
              ["Start the server on Windows", "Double-click start.cmd"],
              ["Start the server on Linux or macOS", "npm start"],
              ["Reset the demonstration data", "npm run seed:reset"],
              ["Run all automated tests (engine, export and API flows)", "npm run test"],
              ["Check the code without running it", "npm run typecheck"],
              ["Rebuild the interface", "npm run build"],
              ["Regenerate the evaluation files", "npm run evaluate"],
              ["Open the application", "http://localhost:4000"],
              ["Back up the whole school database", "Classes & Assignments -> Data backup -> Download backup"],
              ["Export my own data as JSON", "Account -> Your data -> Download my data"],
              ["Quick search / keyboard help", "Ctrl+K to search; press ? for shortcuts"],
              ["Manage the server, tests and backups", ".\\manage.ps1 (or manage.cmd for the GUI)"],
              ["Read the project report", "ksef/01_project_report.pdf"],
              ["Read the evidence summary", "ksef/07_evaluation_data/evaluation_summary.md"],
              ["Quick search", "Ctrl+K (Cmd+K on Mac)"],
              ["Keyboard shortcuts help", "Press ? while not typing in a field"],
              ["Project explanation / presentation script", "ksef/08_project_explanation_and_presentation_script.docx"],
          ],
          widths=[7.0, 8.6], align_right_from=99, font_size=9)
    caption(doc, "Table 3", "Quick reference")
    body(doc, "The application, report, logbook, display board, slides and evaluation data are all included "
              "in the project package. The README in the ksef folder lists every file and the placeholders "
              "that must be replaced before submission.")

    out = BASE / "04_user_guide.docx"
    doc.save(out)
    print("wrote", out)


if __name__ == "__main__":
    build()
