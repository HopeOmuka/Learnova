"""Build the KSEF project report (DOCX)."""
import json
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.shared import Cm, Pt

from docx_helpers import (
    body, bullets, caption, configure_styles, figure, footer_page_numbers, heading,
    note, page_break, page_borders, plain, reference, set_update_fields, signature, table,
)

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"
DATA = json.loads((BASE / "07_evaluation_data" / "evaluation_results.json").read_text())
AGG = DATA["aggregate"]
CMP = {c["key"]: c for c in DATA["comparison"]}

TITLE = ("LEARNOVA: DESIGN AND DEVELOPMENT OF AN INTELLIGENT ACADEMIC WORKLOAD "
         "ANALYSIS AND ASSIGNMENT PRIORITIZATION SYSTEM")

ABSTRACT_TEXT = (
    "Students in Kenya's Competency-Based Curriculum manage many assignments with competing "
    "deadlines, yet most digital tools only record tasks and send reminders. They do not help a "
    "student decide what to do first, and they rarely show that one task must be finished before "
    "another can begin. This project designed and developed Learnova, a local-first academic workload "
    "analysis and assignment prioritisation system. Its engine combines deadline urgency, remaining "
    "workload and task dependencies into an explainable priority score, inherits deadlines backwards "
    "along dependency chains, and turns the ranking into a chronological study plan. The rule was "
    "compared with a deadline-only baseline on fixed and randomised workloads using paired statistical "
    "tests. Two layers address a single estimate's limits: Monte Carlo re-planning under effort overruns "
    "and lost evenings reports on-time probabilities and worst-case tardiness, while a counterfactual "
    "search finds the smallest change that would flip the top recommendation. An explanation layer turns "
    "the score, deadlines and confidence into plain-language sentences and a glossary, so students act on "
    "the reasons without reading a formula. Teachers receive class "
    "reports without automatic labelling of students. The system was implemented as a Node.js and React "
    "application with an embedded SQLite database on one school computer. Against an "
    "earliest-deadline-first baseline on six fixed and forty randomised workloads, on-time completion "
    "was comparable (93.5% versus 92.7%), while Learnova eliminated blocked first recommendations (0% "
    "versus 47.7%, p < 0.001). A closed-loop term simulation with 36 students showed that this "
    "decision-quality gain grows as a blocked recommendation costs more time, and that a "
    "deadline-only rule remains a strong baseline for raw punctuality, which we report honestly. "
    "Analysis took about 3 ms for typical workloads and under 50 ms for 160 tasks. The project "
    "demonstrates transparent algorithms, honest measurement and local-first design for "
    "low-connectivity schools."
)


def pct(value, digits=1):
    return f"{value * 100:.{digits}f}%"


def pval(value):
    return "< 0.001" if value < 0.001 else f"{value:.3f}"


def cover(doc):
    plain(doc, "", space_after=6)
    plain(doc, "KENYA SCIENCE AND ENGINEERING FAIR", align=WD_ALIGN_PARAGRAPH.CENTER, size=15, bold=True)
    plain(doc, "2026 Edition", align=WD_ALIGN_PARAGRAPH.CENTER, size=12, space_after=18)
    plain(doc, "Category: Computer Science / Software Engineering", align=WD_ALIGN_PARAGRAPH.CENTER,
          size=12, bold=True, space_after=30)
    plain(doc, TITLE, align=WD_ALIGN_PARAGRAPH.CENTER, size=16, bold=True, space_after=30)
    plain(doc, "Presented by", align=WD_ALIGN_PARAGRAPH.CENTER, size=11, italic=True, space_after=4)
    plain(doc, "Hope Omuka and Emmanuel Kiptoo", align=WD_ALIGN_PARAGRAPH.CENTER, size=13, bold=True,
          space_after=24)
    for label, value in (
        ("School", "Starehe Boys Centre"),
        ("Sub-County", "Starehe"),
        ("Region", "Nairobi"),
        ("Level", "Grade 10 (Senior School)"),
        ("Patron", "[Patron Name]"),
        ("Venue", "[Venue]"),
        ("Year of Presentation", "2026"),
    ):
        p = plain(doc, "", align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
        run = p.add_run(f"{label}: ")
        run.bold = True
        p.add_run(value)
    plain(doc, "", space_after=24)
    plain(doc, "A project report submitted for assessment at the Kenya Science and Engineering Fair.",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=10, italic=True)
    page_break(doc)


def front_matter(doc):
    heading(doc, "STUDENT DECLARATION", 1)
    body(doc, "We, Hope Omuka and Emmanuel Kiptoo, declare that this project report and the accompanying "
              "software are our original work. The project has not been submitted for assessment in any "
              "other competition, school or institution. All sources of information, code libraries and "
              "ideas that are not our own have been acknowledged in the text and listed in the references. "
              "The evaluation data presented in Chapter Four was produced by the evaluation program included "
              "in the project package, and we have not altered the results.")
    body(doc, "We understand that the Kenya Science and Engineering Fair expects honesty, safety and respect "
              "for other people's work. We are willing to answer questions about the design, the code and the "
              "results before the judges.")
    plain(doc, "", space_after=12)
    signature(doc, "Hope Omuka (Student Researcher)")
    signature(doc, "Emmanuel Kiptoo (Student Researcher)")
    page_break(doc)

    heading(doc, "PATRON'S DECLARATION", 1)
    body(doc, "I confirm that I supervised the development of this project by Hope Omuka and Emmanuel Kiptoo. "
              "I have seen the working software, the source code and the evaluation results, and I believe the "
              "work is the students' own. The project was carried out with reasonable care for safety, privacy "
              "and the ethical use of data. I grant permission for the project to be presented at the Kenya "
              "Science and Engineering Fair.")
    plain(doc, "", space_after=18)
    signature(doc, "[Patron Name] (Project Patron)")
    page_break(doc)

    heading(doc, "PRINCIPAL'S DECLARATION", 1)
    body(doc, "I confirm that this project was carried out at Starehe Boys Centre by the students named above. "
              "The school has approved the project's participation in the Kenya Science and Engineering Fair "
              "and has supported the students with time, facilities and supervision. The project is presented "
              "with the school's permission.")
    plain(doc, "", space_after=18)
    signature(doc, "Fred Okono (Principal)")
    page_break(doc)

    heading(doc, "PLAGIARISM PLEDGE", 1)
    body(doc, "We pledge that every section of this report is our own writing. Where we used ideas, data or "
              "words from books, websites, documentation or other software, we cited the source. We did not "
              "copy code from another student or from the internet without attribution, and we did not ask "
              "another person to complete the work for us. We understand that plagiarism is a serious academic "
              "offence and that it would disqualify the project.")
    body(doc, "We also pledge that the evaluation results in this report were generated by the program we "
              "wrote, using the scenarios and seeds described in Chapter Three. We did not invent, delete or "
              "smooth over results that did not support our design.")
    plain(doc, "", space_after=18)
    signature(doc, "Hope Omuka")
    signature(doc, "Emmanuel Kiptoo")
    page_break(doc)

    heading(doc, "ABSTRACT", 1)
    abstract_text = ABSTRACT_TEXT
    p = plain(doc, abstract_text, align=WD_ALIGN_PARAGRAPH.JUSTIFY, size=12, spacing=1.0)
    p.paragraph_format.space_after = Pt(10)
    p = plain(doc, "Keywords: ", size=11, spacing=1.0)
    p.add_run("intelligent scheduling, workload analysis, assignment prioritisation, earliest-deadline-first, "
              "dependency-aware planning, local-first software, educational technology.").italic = True
    plain(doc, "", space_after=6)
    plain(doc, f"Word count: {len(ABSTRACT_TEXT.split())} (excluding keywords).", size=10, italic=True)
    page_break(doc)

    heading(doc, "ACKNOWLEDGEMENT", 1)
    body(doc, "We thank our patron, [Patron Name], for guidance, honest criticism and for reminding us to test "
              "the idea instead of only describing it. We thank the principal and teachers of Starehe Boys Centre for "
              "allowing us to use the computer laboratory and for answering our questions about how assignments "
              "are actually planned. We thank our classmates who looked at early versions of the screens and "
              "told us when a label or a number was confusing.")
    body(doc, "We are grateful to the Kenya Science and Engineering Fair organisers, judges and volunteers for "
              "creating a space where students can present technical work and receive serious feedback. We also "
              "acknowledge the open-source communities behind Node.js, React, SQLite, Vite and the other "
              "libraries listed in the appendices; their documentation made a two-person project possible.")
    body(doc, "Finally, we thank our families for their patience during the many evenings and weekends that "
              "this project required.")
    page_break(doc)

    heading(doc, "TABLE OF CONTENTS", 1)
    from docx_helpers import add_toc
    add_toc(doc)
    page_break(doc)

    heading(doc, "LIST OF TABLES", 1)
    for line in (
        "Table 3.1 Functional and non-functional requirements",
        "Table 3.2 Main database tables",
        "Table 3.3 Development technologies",
        "Table 3.4 Evaluation variables",
        "Table 3.5 Scenario families",
        "Table 4.1 Results for the fixed scenarios",
        "Table 4.2 Paired comparison across 44 runs",
        "Table 4.3 Closed-loop comparison under three blocked-recommendation costs",
        "Table 4.4 Calibration of on-time probabilities under a harsher reality",
        "Table 5.1 Objectives and evidence of achievement",
    ):
        plain(doc, line, size=11, space_after=4)

    heading(doc, "LIST OF FIGURES", 1)
    for line in (
        "Figure 3.1 Layered architecture of Learnova",
        "Figure 3.2 The six stages of the workload intelligence engine",
        "Figure 4.1 On-time completion in the fixed scenarios",
        "Figure 4.2 On-time work and startable first recommendations",
    ):
        plain(doc, line, size=11, space_after=4)

    heading(doc, "ABBREVIATIONS AND ACRONYMS", 1)
    table(doc,
          ["Abbreviation", "Meaning"],
          [
              ["API", "Application Programming Interface"],
              ["CBC", "Competency-Based Curriculum"],
              ["CS", "Computer Science"],
              ["CSV", "Comma-Separated Values"],
              ["DB", "Database"],
              ["EDF", "Earliest-Deadline-First"],
              ["JSON", "JavaScript Object Notation"],
              ["KSEF", "Kenya Science and Engineering Fair"],
              ["LMS", "Learning Management System"],
              ["REST", "Representational State Transfer"],
              ["SDG", "Sustainable Development Goal"],
              ["SQL", "Structured Query Language"],
              ["UI", "User Interface"],
          ],
          widths=[4.0, 11.0], align_right_from=99)
    page_break(doc)


from report_chapters import chapter_one, chapter_two, chapter_three, chapter_four, chapter_five


def references(doc):
    heading(doc, "REFERENCES", 1)
    for ref in [
        "Baker, R. S., & Inventado, P. S. (2014). Educational data mining and learning analytics. In J. A. "
        "Larusson & B. White (Eds.), Learning analytics: From research to practice (pp. 61–75). Springer.",
        "Field, A. (2018). Discovering statistics using IBM SPSS Statistics (5th ed.). SAGE Publications.",
        "Google. (2024). Google Classroom help: Create an assignment. "
        "https://support.google.com/edu/classroom/",
        "Hevner, A. R., March, S. T., Park, J., & Ram, S. (2004). Design science in information systems "
        "research. MIS Quarterly, 28(1), 75–105.",
        "Kaliisa, R., Palmer, E., & Miller, J. (2019). Mobile learning in higher education: A comparative "
        "analysis of developed and developing country contexts. British Journal of Educational Technology, "
        "50(2), 546–561.",
        "Kelley, J. E., & Walker, M. R. (1959). Critical-path planning and scheduling. Proceedings of the "
        "Eastern Joint Computer Conference, 160–173.",
        "Kenya Institute of Curriculum Development. (2023). Grade 10 curriculum designs. KICD.",
        "Kleppmann, M. (2017). Designing data-intensive applications. O'Reilly Media.",
        "Kleppmann, M., Wiggins, A., van Hardenberg, P., & McGranaghan, M. (2019). Local-first software: You "
        "own your data, in spite of the cloud. Proceedings of the ACM SIGPLAN International Symposium on New "
        "Ideas, New Paradigms, and Reflections on Programming and Software, 154–178.",
        "Miller, T. (2019). Explanation in artificial intelligence: Insights from the social sciences. "
        "Artificial Intelligence, 267, 1–38.",
        "Moodle. (2024). Moodle documentation: Assignments. https://docs.moodle.org/",
        "Nielsen, J. (1994). Usability engineering. Morgan Kaufmann.",
        "Pinedo, M. L. (2016). Scheduling: Theory, algorithms, and systems (5th ed.). Springer.",
        "Shute, V. J. (2008). Focus on formative feedback. Review of Educational Research, 78(1), 153–189.",
        "Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. Cognitive Science, "
        "12(2), 257–285.",
        "UNESCO. (2015). Education 2030: Incheon Declaration and Framework for Action for the implementation "
        "of Sustainable Development Goal 4. UNESCO.",
        "Wiggins, G., & McTighe, J. (2005). Understanding by design (2nd ed.). Association for Supervision "
        "and Curriculum Development.",
        "Zimmerman, B. J. (2002). Becoming a self-regulated learner: An overview. Theory Into Practice, 41(2), "
        "64–70.",
    ]:
        reference(doc, ref)
    page_break(doc)


def appendices(doc):
    heading(doc, "APPENDICES", 1)
    heading(doc, "Appendix A: Standalone Abstract", 2)
    body(doc, "The abstract on the following page is identical to the one in the front matter and is also "
              "provided as a separate document for the display board and submission portal.")
    page_break(doc)
    # Standalone abstract page
    plain(doc, "KENYA SCIENCE AND ENGINEERING FAIR 2026", align=WD_ALIGN_PARAGRAPH.CENTER, size=12, bold=True)
    plain(doc, "Category: Computer Science / Software Engineering", align=WD_ALIGN_PARAGRAPH.CENTER,
          size=11, space_after=18)
    plain(doc, TITLE, align=WD_ALIGN_PARAGRAPH.CENTER, size=14, bold=True, space_after=12)
    plain(doc, "Hope Omuka and Emmanuel Kiptoo", align=WD_ALIGN_PARAGRAPH.CENTER, size=12, bold=True,
          space_after=10)
    plain(doc, "Abstract", align=WD_ALIGN_PARAGRAPH.CENTER, size=12, bold=True, space_after=6)
    abstract_again = ABSTRACT_TEXT
    p = plain(doc, abstract_again, align=WD_ALIGN_PARAGRAPH.JUSTIFY, size=12, spacing=1.0)
    p.paragraph_format.space_after = Pt(10)
    plain(doc, "Keywords: intelligent scheduling, workload analysis, assignment prioritisation, "
              "earliest-deadline-first, local-first software.", size=10, italic=True, spacing=1.0)

    page_break(doc)
    heading(doc, "Appendix B: Research Logbook", 2)
    body(doc, "The full research logbook is provided as a separate document. It begins on Monday 21 September "
              "2026, the midpoint of Term Three of the 2026 school year, and records weekly activities, "
              "observations, challenges and next steps through the final document audit. The table "
              "below summarises the phases.")
    table(doc,
          ["Weeks", "Focus"],
          [
              ["21 Sep – 2 Oct 2026", "Requirements, reference documents, environment setup, system skeleton."],
              ["5 – 16 Oct 2026", "Database, authentication, class and assignment management, student tasks."],
              ["19 – 30 Oct 2026", "Priority engine, scheduler, initial evaluation, redesign of deadlines."],
              ["2 – 13 Nov 2026", "Dependency inheritance, Monte Carlo evaluation, statistics and reports."],
              ["16 – 20 Nov 2026", "Evaluation page, final testing, documentation and packaging."],
              ["23 Nov – 18 Dec 2026", "Report, logbook, board, slides and user guide; final audit and rebuild."],
          ],
          widths=[5.0, 10.6], align_right_from=99, font_size=9)
    caption(doc, "Table B.1", "Logbook phases")

    heading(doc, "Appendix C: Evaluation Data Files", 2)
    body(doc, "The evaluation data is supplied in the folder 07_evaluation_data. The files are:")
    bullets(doc, [
        "evaluation_results.json – the complete suite, including every scenario, run, metric and note.",
        "evaluation_results.csv – the same results in tidy form, one row per scenario and method.",
        "weight_sensitivity.csv – five weight profiles on the congested scenarios.",
        "scalability.csv – median analysis time at five workload sizes.",
        "evaluation_summary.md – a readable summary of the main tables.",
    ], numbered=True)
    body(doc, "A variable dictionary is provided in the README of the evaluation folder. The results can be "
              "regenerated with the command npm run evaluate, using the fixed seed base and timestamp "
              "described in Chapter Three.")

    heading(doc, "Appendix D: User Guide Summary", 2)
    body(doc, "The complete user guide is supplied as a separate document. The quick-start steps are:")
    bullets(doc, [
        "Install Node.js 22 or later, open a terminal in the project folder and run npm install.",
        "Run npm run seed:reset to create the demo database, then npm start.",
        "Open http://localhost:4000 in a browser.",
        "Sign in as the teacher (teacher@learnova.local / password123) to see classes, assignments, "
        "submissions and reports.",
        "Sign in as a student (hope@learnova.local / password123) to see the ranked plan, update progress, "
        "submit work and edit availability.",
    ], numbered=True)

    heading(doc, "Appendix E: Project Structure", 2)
    body(doc, "The source code is organised into shared, server, src and scripts folders. The shared/engine "
              "folder contains the pure scheduling code; server contains the API, authentication and database; "
              "src contains the React interface; scripts contains the seed and evaluation programs; tests "
              "contains the automated engine tests; and ksef contains this report, the logbook, the display "
              "board, the slides and the evaluation data.")
    table(doc,
          ["Folder", "Contents"],
          [
              ["shared/engine", "Types, time utilities, workload summary, bottleneck detection, deadline "
                                "inheritance, priority scoring, scheduler and comparison suite."],
              ["server", "Express API, session authentication, SQLite schema and analysis persistence."],
              ["src", "React application, role-based routes, student pages, teacher pages and components."],
              ["scripts", "Database seed and evaluation runner."],
              ["tests", "Automated engine tests."],
              ["ksef", "Report, abstract, logbook, board, slides, evaluation data and figures."],
          ],
          widths=[4.2, 11.4], align_right_from=99, font_size=9)
    caption(doc, "Table E.1", "Project structure")

    heading(doc, "Appendix F: Demo Accounts and Test Script", 2)
    body(doc, "All demo accounts use the password password123. The accounts are fictional and are intended "
              "only for demonstration on a local machine.")
    table(doc,
          ["Role", "Email", "Purpose"],
          [
              ["Teacher", "teacher@learnova.local", "Create classes and assignments, review submissions."],
              ["Student", "hope@learnova.local", "Primary student demo with a full plan."],
              ["Student", "emmanuel@learnova.local", "Second student for class comparisons."],
              ["Student", "amina@learnova.local", "Third student with a different workload."],
          ],
          widths=[2.6, 5.6, 7.4], align_right_from=99, font_size=9)
    caption(doc, "Table F.1", "Demo accounts")
    body(doc, "Suggested demonstration: sign in as the teacher, open Reports and point out the completion "
              "matrix; open Classes & Assignments and show that assignments can have prerequisites; sign in "
              "as Hope, open the plan and read one explanation aloud; update progress and show the plan "
              "change; open Evaluation and run the benchmark live.")

    heading(doc, "Appendix G: Feature, API and Quality Inventory", 2)
    body(doc, "This appendix gives judges and maintainers a single index of what the finished system contains. "
              "Every item listed here is implemented in the submitted code and was exercised in the development "
              "screenshots (Appendix D of the logbook).")
    table(doc,
          ["Area", "Implemented features"],
          [
              ["Modes and access", "Personal mode (private homework space) and School mode; school setup; student/teacher join requests with in-app approval; session cookies; role-based and school-scoped authorisation; rate-limited login."],
              ["Student planning", "Ranked task list with plain-language reasons, time check, risk and confidence; what-if counterfactuals; dependency-aware scheduling; crowded-stretch detection; plan history timeline; manual refresh."],
              ["Tasks and submissions", "Progress updates, submit/unsubmit, personal task add/edit/delete, assignment search and filters, prerequisite handling."],
              ["Calendar and focus", "Month calendar with sessions and deadlines, due-in-7-days panel, offline .ics export, 15/25/45-minute focus timer, weekly goal with Monday-Sunday strip, focus minutes applied to remaining work."],
              ["Coach", "Local Nova coach grounded in real plan data; optional local Ollama model with rule-based fallback; teacher feedback suggestion from submission context."],
              ["Teacher workspace", "Reports and completion matrix, workload signals, student plan inspection, classes/enrolment/assignments, submission review and grading, CSV export, class chat with pins/comments/unread badges."],
              ["School administration", "Join-request queue, searchable member directory with class counts and join dates, one-time password reset with session invalidation, local mail outbox with search/status filters/CSV/copy/.eml download."],
              ["Data and portability", "One-click JSON account export for students and teachers; SQLite single-file database; local outbox .eml files; optional SMTP only when configured."],
              ["Interface quality", "Responsive desktop/tablet/phone layouts with bottom navigation, Ctrl/Cmd+K quick search, ? keyboard-shortcuts overlay, dark/light/system theme, reduced-motion mode, bundled fonts/icons/artwork, same-origin CSP, installable PWA manifest and pass-through service worker, error boundary, 404 page, scroll restoration."],
          ],
          widths=[3.4, 12.2], align_right_from=99, font_size=8.5)
    caption(doc, "Table G.1", "Feature inventory of the finished application")

    table(doc,
          ["Method and path", "Purpose (all under /api)"],
          [
              ["POST /auth/login · /auth/logout · GET /auth/me", "Session login, logout and current user."],
              ["POST /auth/register · /setup/personal · /setup/school", "Personal registration and first-run mode/school setup."],
              ["POST /school/join-request", "Public school join request (rate limited)."],
              ["GET /school/join-requests · POST /school/join-requests/:id/resolve", "List and approve/reject join requests (teacher)."],
              ["GET /school/info · POST /school/members/:id/reset-password", "School profile/members and one-time password reset."],
              ["GET /school/outbox · GET /school/outbox/:id/eml", "Local mail outbox list and original .eml download."],
              ["GET /school/backup", "One-click consistent SQLite snapshot download (VACUUM INTO) for whole-school data backup."],
              ["GET /student/bootstrap · POST /student/analysis/refresh", "Student dashboard data and plan recalculation."],
              ["GET/PUT /student/availability", "Weekly study availability slots."],
              ["POST/PATCH/DELETE /student/tasks/:id", "Task progress, submit/unsubmit and removal."],
              ["POST/PATCH/DELETE /student/personal-tasks/:id", "Personal-mode task creation, editing and deletion."],
              ["GET /student/focus · POST /student/focus-sessions", "Focus summary (today/week/daily strip) and logging."],
              ["GET /student/history · POST /student/coach", "Plan-change history and local coach answers."],
              ["GET /teacher/bootstrap", "Teacher classes, assignments, students, submissions and report."],
              ["POST /teacher/classes · /classes/:id/enroll · /assignments", "Class, enrolment and assignment management."],
              ["GET /teacher/student/:id/analysis", "A selected student's plan for supportive review."],
              ["PATCH /teacher/submissions/:id/review · POST .../suggest-feedback", "Grading/feedback and AI-assisted feedback draft."],
              ["GET /chat/summary · /classes/:id/messages · POST/PATCH/DELETE messages", "Class chat streams, posts, comments and read state."],
              ["GET /account/export", "Full JSON export of the signed-in user's data."],
              ["GET /evaluation · /evaluation/deep · /health", "Reproducible benchmark results, deep simulation and health check."],
          ],
          widths=[5.6, 10.0], align_right_from=99, font_size=8.5)
    caption(doc, "Table G.2", "Main HTTP API surface (authorisation and school scoping enforced server-side)")

    body(doc, "Quality checks before submission: 35 automated Vitest tests pass (23 engine/explanation/ICS tests plus 12 end-to-end API flow tests against a temporary database); the TypeScript compiler and the "
              "production Vite build complete without errors; the API was exercised with scripted requests including "
              "authorisation failures (401/403/404); and the interface was walked through in a headless browser on "
              "desktop and at a 390-pixel phone viewport with zero console errors and no horizontal overflow.")


def build():
    doc = Document()
    configure_styles(doc, line_spacing=WD_LINE_SPACING.ONE_POINT_FIVE)
    page_borders(doc)
    footer_page_numbers(doc)
    set_update_fields(doc)

    cover(doc)
    front_matter(doc)
    chapter_one(doc)
    chapter_two(doc)
    chapter_three(doc)
    chapter_four(doc)
    chapter_five(doc)
    references(doc)
    appendices(doc)

    out = BASE / "01_project_report.docx"
    doc.save(out)
    print("wrote", out)


if __name__ == "__main__":
    build()
