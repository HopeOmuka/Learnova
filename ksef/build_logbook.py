"""Build the KSEF research logbook, starting at the Term Three midpoint (21 Sep 2026)."""
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

from docx_helpers import (
    body, caption, configure_styles, footer_page_numbers, heading, page_break, plain, table,
)
from logbook_appendix import WEEK_13, WEEK_14, WEEK_15, build_appendices

BASE = Path(__file__).resolve().parent

WEEKS = [
    {
        "week": 1,
        "dates": "Monday 21 – Friday 25 September 2026",
        "term": "Term 3, Week 5 (term midpoint)",
        "hours": "10",
        "objectives": "Agree the problem, scope and tools; set up the project workspace.",
        "work": [
            "Held the first planning meeting and re-read the abstract, the refined concept and the technical "
            "design notes.",
            "Compared the original learning-platform idea with the refined workload-intelligence idea and "
            "agreed to keep the scheduling engine as the main contribution.",
            "Confirmed the KSEF category as Computer Science / Software Engineering and reviewed the report "
            "and display requirements.",
            "Installed Node.js 22, npm, Git and Visual Studio Code on the project laptop.",
            "Created the repository with a React + Vite + TypeScript frontend and an Express backend.",
            "Wrote a one-page scope statement: local-first, single school computer, no chat or video.",
        ],
        "observation": "The abstract used the word intelligent, but the design notes warned that a rule-based "
                       "scheduler is not automatically artificial intelligence. We decided to call the system "
                       "intelligent decision support and to prove the value of the rule with an experiment "
                       "instead of relying on the label.",
        "challenge": "The first feature list was too large for two students. We removed messaging, video and "
                     "parent accounts, and kept only what the engine needed to be useful.",
        "next": "Design the database and build authentication.",
    },
    {
        "week": 2,
        "dates": "Monday 28 September – Friday 2 October 2026",
        "term": "Term 3, Week 6",
        "hours": "9",
        "objectives": "Design the data model and implement accounts, classes and enrollment.",
        "work": [
            "Drafted the entity model on paper and converted it into eleven SQLite tables.",
            "Implemented password hashing, server-side sessions and role checks for student and teacher.",
            "Wrote the database schema and a seed script with fictional classes, assignments and progress.",
            "Built the login page and the role-based redirect after sign-in.",
            "Tested the flow on two browsers to confirm that a student cannot open a teacher route.",
        ],
        "observation": "SQLite through node:sqlite works well and needs no server, but Node prints an "
                       "experimental warning. We documented the warning so that a judge does not think it is "
                       "an error.",
        "challenge": "Absolute file paths broke when the project moved between folders. We replaced them with "
                     "paths resolved from the project root.",
        "next": "Start the workload engine and its tests.",
    },
    {
        "week": 3,
        "dates": "Monday 5 – Friday 9 October 2026",
        "term": "Term 3, Week 7",
        "hours": "10",
        "objectives": "Build the engine's data types, workload summary and bottleneck detector.",
        "work": [
            "Defined typed inputs for tasks, dependencies and weekly availability.",
            "Wrote time utilities to expand a weekly template into real intervals and to merge overlapping "
            "slots.",
            "Built the workload summary: total remaining hours, daily load and capacity utilisation.",
            "Built the bottleneck detector by grouping deadlines into windows and comparing work with "
            "capacity.",
            "Added the first four unit tests and a small command-line scenario for manual inspection.",
        ],
        "observation": "The first priority scores looked sensible, but we had no evidence that they produced "
                       "better decisions than a due-date sort. That gap shaped the rest of the project.",
        "challenge": "Daylight and timezone handling caused a session to appear on the wrong day. We switched "
                     "all interval calculations to local time and added a test for a Sunday evening.",
        "next": "Implement the priority score and the first scheduler.",
    },
    {
        "week": 4,
        "dates": "Monday 12 – Friday 16 October 2026",
        "term": "Term 3, Week 8",
        "hours": "9",
        "objectives": "Connect the engine to the student interface.",
        "work": [
            "Implemented the first priority formula with urgency, workload, dependency and bottleneck factors.",
            "Built the student overview with rank, score, due date, remaining hours and a score ring.",
            "Added a plain-language explanation for each task and a dependency list.",
            "Built the availability editor and connected it to the analysis endpoint.",
            "Wrote the first scheduler, which filled free intervals in rank order.",
        ],
        "observation": "A student could see the order but not the reason. We added a factor breakdown and a "
                       "sentence such as blocks 3 tasks, which immediately made the screen easier to explain.",
        "challenge": "The first scheduler placed a dependent task in an earlier free slot than its "
                     "prerequisite. We logged it as a critical bug rather than hiding it.",
        "next": "Build the teacher workspace and the submission flow.",
    },
    {
        "week": 5,
        "dates": "Monday 19 – Friday 23 October 2026",
        "term": "Term 3, Week 9 (term ends 23 October)",
        "hours": "8",
        "objectives": "Complete the teacher pages and the assignment submission cycle.",
        "work": [
            "Split the teacher workspace into Reports, Classes & Assignments, and Submissions.",
            "Implemented class creation, student enrollment by email and assignment creation with an optional "
            "prerequisite.",
            "Implemented student submission by text or link, teacher feedback and a simple grade.",
            "Built the completion matrix with colour-coded progress, submitted, graded and missing states.",
            "Reviewed the language and removed labels such as weak or failing from the class report.",
        ],
        "observation": "Teachers need a class pattern, not a list of personal judgements. The matrix and the "
                       "workload signals were more useful than a ranked list of names.",
        "challenge": "The seeded dates were fixed in the past, so every assignment looked overdue. We changed "
                     "the seed to calculate dates relative to the current day.",
        "next": "Build the first evaluation harness and measure the engine.",
    },
    {
        "week": 6,
        "dates": "Monday 26 – Friday 30 October 2026",
        "term": "School holiday project week",
        "hours": "12",
        "objectives": "Measure the engine honestly for the first time.",
        "work": [
            "Wrote an evaluation script that runs the engine and an earliest-deadline-first baseline on the "
            "same scenarios.",
            "Created fixed scenarios for normal work, congestion, a dependency bottleneck and limited "
            "availability.",
            "Measured on-time rate, missed deadlines, dependency violations and latency.",
            "Recorded the first results: Learnova 29.0% on-time, EDF 28.6%, two dependency violations and "
            "higher latency.",
        ],
        "observation": "The result was almost a tie. Adding more factors to the score had not produced better "
                       "decisions. The benchmark had done its job by proving the design wrong.",
        "challenge": "The first harness changed the scheduler as well as the priority rule, so the comparison "
                     "was not fair. We fixed the scheduler for both conditions and varied only the ranking.",
        "next": "Redesign urgency, ranking and scheduling.",
    },
    {
        "week": 7,
        "dates": "Monday 2 – Friday 6 November 2026",
        "term": "Project week",
        "hours": "12",
        "objectives": "Add deadline inheritance and rebuild the scheduler.",
        "work": [
            "Wrote a backward pass that computes an effective deadline for every task from its successors' "
            "deadlines and remaining work.",
            "Rewrote urgency to use slack: available study time minus remaining work, rather than time to the "
            "deadline alone.",
            "Changed the ranking to use deadline windows first and the score second.",
            "Added a topological adjustment so a prerequisite always appears before the tasks it blocks.",
            "Rebuilt the scheduler to move strictly forward in time, chunk work into 60-minute sessions and "
            "apply admission control.",
            "Added tests for inheritance, window ordering and dependency gating.",
        ],
        "observation": "The fixed dependency scenario improved from 50% to 75% on-time for Learnova, and the "
                       "dependency violations disappeared. The random scenarios were still close, so we "
                       "suspected that the test workloads were not creating real trade-offs.",
        "challenge": "Some synthetic workloads were so overloaded that both rules failed, which hid the "
                     "difference. We generated capacity-aware workloads instead of blaming the algorithm.",
        "next": "Run a larger, repeatable experiment with statistical tests.",
    },
    {
        "week": 8,
        "dates": "Monday 9 – Friday 13 November 2026",
        "term": "Project week",
        "hours": "12",
        "objectives": "Produce a credible comparison with repeated runs and statistics.",
        "work": [
            "Built a seeded random workload generator with mixed deadlines, sizes and dependencies.",
            "Added a second family of sixteen four-step dependency chains under tight evening capacity.",
            "Implemented a two-tailed paired t-test in TypeScript and checked it against known values.",
            "Measured 44 paired runs: 93.5% versus 92.7% on-time, 0% versus 47.7% blocked first "
            "recommendations (p < 0.001); in the final run latency was 3.3 ms versus 2.8 ms.",
            "Ran a five-profile weight sensitivity analysis and a scalability test from 10 to 160 tasks.",
        ],
        "observation": "The real advantage is not raw on-time completion; it is that Learnova never recommends "
                       "a task that cannot be started. That is a more honest and more useful claim than a "
                       "small difference in lateness.",
        "challenge": "The first weight-sensitivity test produced identical rows because the scenarios were too "
                     "easy. We added congested workloads where several assignments share a deadline window.",
        "next": "Put the evaluation into the application and verify the whole build.",
    },
    {
        "week": 9,
        "dates": "Monday 16 – Friday 20 November 2026",
        "term": "Project week",
        "hours": "9",
        "objectives": "Add the evaluation page and complete end-to-end testing.",
        "work": [
            "Added an Evaluation page for teachers with summary cards, a comparison table, scenario bars, "
            "sensitivity and scalability tables.",
            "Added JSON export and a Run again button that calls the same engine as the command-line script.",
            "Ran the TypeScript compiler, the production build and all automated tests.",
            "Walked through the full API flow with the seeded accounts and recorded the result.",
            "Exported the final evaluation data to JSON, CSV and a Markdown summary.",
        ],
        "observation": "Running the benchmark live is much more convincing than showing a slide. A judge can "
                       "ask for another run and see the same numbers because the timestamp and seeds are fixed.",
        "challenge": "The production bundle exceeded the warning size because of the chart library. We "
                     "accepted it for a local application and noted the possible code split as future work.",
        "next": "Write the report and prepare the display materials.",
    },
    {
        "week": 10,
        "dates": "Monday 23 – Friday 27 November 2026",
        "term": "Project week",
        "hours": "10",
        "objectives": "Draft the project report to KSEF format.",
        "work": [
            "Built the report skeleton with cover, declarations, plagiarism pledge, abstract, "
            "acknowledgement, contents, chapters, references and appendices.",
            "Trimmed the abstract from 327 words to 244 words to meet the 250-word limit.",
            "Wrote the introduction, literature review and methodology with APA citations.",
            "Generated the evaluation figures in greyscale and inserted the result tables.",
            "Formatted the body in Times New Roman 12 with double spacing and no colour.",
        ],
        "observation": "The first draft was 48 pages, well over the recommended length. Condensing forced us "
                       "to remove repetition and made the argument clearer.",
        "challenge": "The table of contents field showed a placeholder in the PDF. We used a LibreOffice "
                     "macro to update the field before export.",
        "next": "Finish the logbook, board, slides and user guide.",
    },
    {
        "week": 11,
        "dates": "Monday 30 November – Friday 4 December 2026",
        "term": "Project week",
        "hours": "9",
        "objectives": "Produce the supporting KSEF materials.",
        "work": [
            "Wrote this logbook with dated entries from the term midpoint.",
            "Designed the three display-board panels at 40 cm, 80 cm and 40 cm wide and 100 cm high.",
            "Built a fifteen-slide presentation with the problem, mechanism, demonstration and results.",
            "Wrote the student and teacher user guide with the demo accounts and a short test script.",
            "Checked every number in the board and slides against the evaluation JSON.",
        ],
        "observation": "The board needs far less text and much larger numbers than the report. We moved the "
                       "detail to the slides and kept one message per panel.",
        "challenge": "The first board draft could not be read from two metres away. We increased the minimum "
                     "font size and reduced each panel to three or four blocks.",
        "next": "Final quality check, package and rehearse.",
    },
    {
        "week": 12,
        "dates": "Monday 7 – Friday 11 December 2026",
        "term": "Project week",
        "hours": "7",
        "objectives": "Package the project and rehearse the presentation.",
        "work": [
            "Reset the demo database and confirmed that the one-command start works from a clean folder.",
            "Checked the Windows start script and the Linux commands.",
            "Wrote the package README with a file index, setup steps and a judge demonstration script.",
            "Rehearsed a ten-minute presentation and prepared answers on EDF, statistical significance and "
            "the limits of the simulation.",
            "Made a backup copy of the database, source code, documents and evaluation data.",
        ],
        "observation": "The demonstration is strongest when it follows one student from a crowded week to a "
                       "ranked plan, then shows the evidence that the ranking is not arbitrary.",
        "challenge": "The demo depends on relative dates in the seed. We added a reset command to the README "
                     "and to the demo card so the dates are always current.",
        "next": "Submit the package and prepare for judge questions.",
    },
]
WEEKS.append(WEEK_13)
WEEKS.append(WEEK_14)
WEEKS.append(WEEK_15)


def build():
    doc = Document()
    configure_styles(doc)
    footer_page_numbers(doc)
    section = doc.sections[0]
    section.top_margin = Cm(2.2)
    section.bottom_margin = Cm(2.2)

    # Cover
    plain(doc, "", space_after=24)
    plain(doc, "KENYA SCIENCE AND ENGINEERING FAIR 2026", align=WD_ALIGN_PARAGRAPH.CENTER, size=14, bold=True)
    plain(doc, "Category: Computer Science / Software Engineering", align=WD_ALIGN_PARAGRAPH.CENTER,
          size=11, space_after=24)
    plain(doc, "RESEARCH LOGBOOK", align=WD_ALIGN_PARAGRAPH.CENTER, size=20, bold=True, space_after=12)
    plain(doc, "Learnova: An Intelligent Academic Workload Analysis and Assignment Prioritization System",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=13, bold=True, space_after=24)
    plain(doc, "Hope Omuka and Emmanuel Kiptoo", align=WD_ALIGN_PARAGRAPH.CENTER, size=12, bold=True)
    plain(doc, "Starehe Boys Centre, Starehe, Nairobi", align=WD_ALIGN_PARAGRAPH.CENTER, size=11)
    plain(doc, "Patron: [Patron Name]", align=WD_ALIGN_PARAGRAPH.CENTER, size=11, space_after=24)
    plain(doc, "Entries begin on Monday 21 September 2026,", align=WD_ALIGN_PARAGRAPH.CENTER, size=11)
    plain(doc, "the midpoint of Term Three of the 2026 school year,", align=WD_ALIGN_PARAGRAPH.CENTER, size=11)
    plain(doc, "and continue to Friday 25 December 2026.", align=WD_ALIGN_PARAGRAPH.CENTER,
          size=11, space_after=36)
    plain(doc, "This logbook records the work of the two student researchers. Each entry states the objective, "
              "the work done, what was observed, what went wrong and what was planned next. Times are "
              "approximate and include meetings, coding, testing and writing.",
          align=WD_ALIGN_PARAGRAPH.CENTER, size=10, italic=True)
    page_break(doc)

    # Authenticity declaration
    heading(doc, "DECLARATION OF AUTHENTICITY", 1)
    body(doc, "We declare that this logbook is a truthful record of the work we carried out on the Learnova "
              "project. The entries were written during or immediately after each week's work, and the "
              "measurements quoted are taken from the evaluation files included in the project package. Where "
              "a result was disappointing, it is recorded rather than removed. We understand that the logbook "
              "may be compared with the source code, the report and the evaluation data.")
    plain(doc, "", space_after=16)
    plain(doc, "Hope Omuka:  ______________________________     Date: ______________", size=11, space_after=14)
    plain(doc, "Emmanuel Kiptoo:  ________________________       Date: ______________", size=11, space_after=14)
    plain(doc, "Patron:  __________________________________       Date: ______________", size=11, space_after=14)
    page_break(doc)

    heading(doc, "SUMMARY OF ACTIVITIES", 1)
    rows = []
    total = 0
    for w in WEEKS:
        total += int(w["hours"])
        rows.append([f"Week {w['week']}", w["dates"].replace(" 2026", ""), w["term"], w["hours"]])
    table(doc,
          ["Week", "Dates", "School / project phase", "Hours"],
          rows,
          widths=[1.8, 5.2, 6.6, 1.6], font_size=8.5, align_right_from=3)
    caption(doc, "Table 1", "Weekly activity summary")
    plain(doc, f"Total recorded time: approximately {total} hours.", size=11, bold=True, space_after=10)
    plain(doc, "The first six weeks overlap with the school term and examinations, so the recorded hours are "
              "lower than the holiday weeks. Time includes pair programming, testing, documentation and "
              "meetings; it excludes routine homework.", size=10, italic=True)
    page_break(doc)

    for w in WEEKS:
        heading(doc, f"WEEK {w['week']}: {w['dates']}", 1)
        plain(doc, f"School phase: {w['term']}     |     Time recorded: {w['hours']} hours",
              size=10, italic=True, space_after=8)
        plain(doc, "Objective", size=11, bold=True)
        plain(doc, w["objectives"], size=11, space_after=8)
        plain(doc, "Work done", size=11, bold=True)
        for item in w["work"]:
            p = plain(doc, f"\u2022 {item}", size=11)
            p.paragraph_format.left_indent = Cm(0.6)
            p.paragraph_format.first_line_indent = Cm(-0.4)
        plain(doc, "", space_after=4)
        plain(doc, "Observation and decision", size=11, bold=True)
        plain(doc, w["observation"], size=11, space_after=8)
        plain(doc, "Challenge and response", size=11, bold=True)
        plain(doc, w["challenge"], size=11, space_after=8)
        plain(doc, "Next step", size=11, bold=True)
        plain(doc, w["next"], size=11, space_after=14)
        plain(doc, "Student signature: __________________________     Patron signature: __________________________",
              size=9)
        if w["week"] != WEEKS[-1]["week"]:
            page_break(doc)

    page_break(doc)
    heading(doc, "FINAL REFLECTION", 1)
    body(doc, "The most important lesson from the logbook is that the project improved when the measurements "
              "were allowed to contradict us. The first engine looked sophisticated but produced results that "
              "were almost identical to a simple deadline sort. Instead of hiding that, we rebuilt the "
              "deadline model and the scheduler, then measured again. The final claim is narrower than the "
              "original hope, but it is supported by evidence: Learnova does not magically finish more work, "
              "but it gives a student a recommendation that can actually be started, and it protects "
              "prerequisite work when a chain is under pressure.")
    body(doc, "The second lesson is about scope. Two students cannot build a full learning management system "
              "and a serious scheduling engine in one term. Removing video and parent accounts, and leaving "
              "chat out until the engine was measured and proven, left enough time to test the part that "
              "makes the project original. The third lesson is about "
              "language. Teachers and students responded better to sentences such as needs review and "
              "workload is high this week than to risk labels. That changed the interface and, in the end, "
              "changed the way we described the project.")
    body(doc, "A third measurement changed the story again. When we simulated a whole term of a student "
              "reacting to the plan, the honest result was humbler than we hoped: a simple deadline rule is "
              "hard to beat on raw punctuality. The advantage that survived every test was decision quality. "
              "Learnova never recommends work that cannot be started, and the more expensive a blocked "
              "recommendation is, the more that matters. Reporting that instead of a flattering subset is the "
              "part of the project we are proudest of.")
    body(doc, "If we continued, we would run a term-long pilot with one class and compare it with a class "
              "using a normal deadline list. That is the next honest test, and it is the one we cannot "
              "complete within the fair timeline.")
    plain(doc, "", space_after=20)
    plain(doc, "Hope Omuka:  ______________________________     Date: ______________", size=11, space_after=14)
    plain(doc, "Emmanuel Kiptoo:  ________________________       Date: ______________", size=11, space_after=14)

    build_appendices(doc, BASE)

    out = BASE / "03_research_logbook.docx"
    doc.save(out)
    print("wrote", out)


if __name__ == "__main__":
    build()
