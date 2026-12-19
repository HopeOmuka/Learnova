# Learnova Term Pilot Plan

A plan for testing Learnova in real classes for one school term, after the
synthetic evaluation. The goal is to learn whether the decision-quality gains in
the benchmark show up in ordinary use, without harming students or teachers.

Status: draft for the patron and school to review. Nothing here has been run yet.

## 1. Purpose and questions

The benchmark showed that Learnova never recommends a task that cannot be
started (0% versus 47.7% for a deadline-only rule) and that the advantage grows
with the cost of a blocked recommendation. A pilot asks the next question: does
that matter to real students and teachers?

Primary question:

- Does using Learnova for a term increase the share of assignments submitted
  on time compared with a normal deadline list?

Secondary questions:

- Does it reduce how often the first recommended task is blocked?
- Does it reduce self-reported workload pressure or planning anxiety?
- Is it usable for students and teachers (SUS score, weekly use)?
- Does it help the teacher time assignments better (fewer collision weeks)?

## 2. Design

- Quasi-experimental, two comparable Grade 10 classes in one school, one term
  (about 14 weeks).
- Class A uses Learnova for planning in addition to the usual class tools.
  Class B keeps its normal deadline list (Google Classroom, a planner, or the
  board). Both receive the same assignments and teaching.
- The same teacher teaches both classes, so the scheme of work, assignments
  and deadlines are held constant.
- Classes are matched on the previous term's submission rate and class size,
  then the treatment class is chosen by a coin flip.
- The unit of analysis is the student-week; the primary comparison is at the
  class level with the student as the repeated measure.
- The primary outcome and analysis are written down before the pilot starts
  (this document), so the result cannot be chosen afterwards.

## 3. Participants and consent

- About 60-80 students in two Grade 10 classes, plus 1-2 teachers.
- Consent: school approval, parental/guardian consent for minors, and student
  assent. Students may opt out at any time with no effect on their marks.
- Only the data needed for the questions is collected: submission timestamps,
  task status, plan interactions, short surveys and optional interviews.
- Students are never named in the analysis; each is a pseudonymous ID.

## 4. What the intervention looks like

For students (about 10 minutes a week):

1. Check the plan at the start of every week and after each new assignment.
2. Update progress and remaining hours at the end of a study session.
3. Adjust availability when games, clubs or exams change the week.
4. Keep using the normal submission tool; Learnova plans, it does not replace
   the class workflow.

For the teacher (about 30 minutes a week):

1. Post assignments with a due time, an effort estimate and a prerequisite
   where one genuinely exists.
2. Read the class report once a week and note collision weeks.
3. Adjust the timing of one or two assignments when the report shows a pile-up.

Training: one 30-minute session each for students and the teacher, plus the
built-in tour. A one-page quick card is handed out.

## 5. Timeline

| Period | Weeks | Work |
| --- | --- | --- |
| Preparation | 2 weeks before term | Approvals, consent forms, baseline survey, training, database set up |
| Settling in | Term weeks 1-2 | Students install the habit; teacher posts all work; support visits |
| Main pilot | Weeks 3-10 | Weekly use, weekly check-in, data collection, one interview round |
| Close | Week 11 | Post survey, final interviews, export data |
| Analysis | Weeks 12-13 | Clean data, analysis, write the pilot report |
| Hand back | Week 14 | Results to the school and the participants |

## 6. Measures

Primary:

- On-time submission rate: submitted before the due time, from class records
  and Learnova's task data.

Secondary:

- Blocked first recommendation rate: days when the first ranked task had an
  unfinished prerequisite (from Learnova logs; for the control class, from the
  top item on the normal list).
- Mean lateness of submissions, in hours.
- Number of study sessions planned and completed.
- Self-reported measures before and after: workload pressure (one short
  validated scale), planning confidence (3 items), usability (System Usability
  Scale).
- Teacher measures: minutes per week spent, collision weeks noticed, assignments
  retimed.

Process data:

- Weekly 2-minute check-in (what helped, what got in the way).
- 6-8 semi-structured interviews at the end (students and the teacher).
- Server logs, kept only as counts and timestamps.

## 7. Analysis plan

- Intention-to-treat: every consented student counts, whether or not they used
  the app.
- Primary comparison: on-time rate for the treatment class versus the control
  class, adjusted for the previous term's rate. Report the difference, a 95%
  confidence interval and an effect size, not only a p-value.
- Secondary continuous measures: paired or mixed-effects models with the
  student as a random effect; report all comparisons, including those that do
  not favour Learnova.
- Usability: mean SUS with its band (below 51 poor, 51-68 okay, above 68 good,
  above 80 excellent).
- Interviews: thematic coding by two coders, disagreements discussed.
- Keep the raw, anonymised data and the analysis script in the project so the
  numbers can be checked.

## 8. Ethics and data protection

- Approval from the school and the patron; consent from guardians; assent from
  students; opt-out without penalty.
- The Learnova database stays on a school computer and is backed up with the
  manager script. Access is limited to the teacher and the two student
  researchers.
- No automatic labels of students, no use of the data for grading, and no
  sharing outside the school without a new consent.
- Follow the Kenya Data Protection Act (2019): minimum data, clear purpose,
  deletion at the end of the pilot.
- If a student becomes distressed, the teacher follows the school's normal
  support procedure; the app is not a counselling tool.

## 9. Success criteria (go / iterate / stop)

At the end of the term, the team decides with the school:

- Go: SUS 68 or more, at least 70% of students still active in week 10, no
  harm in grades or stress, and a plausible on-time gain or a clear
  decision-quality gain.
- Iterate: usable but weak adoption, or mixed evidence. Fix one thing and run a
  shorter second pilot.
- Stop: no use after week 4, or any sign of harm or burden to students.

## 10. Risks and mitigation

| Risk | Mitigation |
| --- | --- |
| The two classes are not comparable | Match on prior rates, adjust in the analysis, report the limitation |
| Novelty effect | A full term and a normal-tools control class |
| Students do not have devices | School computer lab sessions; paper plan printed from the app |
| Teacher burden | One weekly 30-minute routine, with the student researchers preparing summaries |
| Data loss | Weekly database backup using `manage.ps1` |
| Classes talk to each other | Explain why the comparison matters; analyse by original class |
| Exams and holidays interrupt use | Use weekly rates, not raw counts, and note the weeks |

## 11. Roles

- Student researchers: setup, training, weekly support, data collection,
  analysis, report.
- Patron/teacher: classroom access, supervision, assignment posting.
- School administration: approval, computer laboratory, timetable.

## 12. Resources

- One school computer with the project installed (no internet needed at run
  time), a printer for quick cards and surveys, and the existing display board.
- Cost is essentially time and printing; there is no cloud service or licence.

## 13. Deliverables

- The approved pilot protocol (this plan plus the consent forms).
- Baseline and end surveys; interview guide; weekly check-in sheet.
- An anonymised dataset and the analysis script.
- A short pilot report for the school, with the good and the bad results.
- A decision: go, iterate or stop.

## Appendix A: Consent form outline

Purpose, what will be collected, how long it is kept, who sees it, the right to
withdraw, contact details of the patron, and a signature line for the guardian
and a separate assent line for the student.

## Appendix B: Weekly check-in questions

1. How many minutes did you spend with the plan this week?
2. Did the top recommendation make sense? (1-5)
3. Did you start it? If not, why?
4. What got in the way this week?
5. One thing you would change.

## Appendix C: Data dictionary (pilot files)

| Field | Meaning |
| --- | --- |
| student_id | Pseudonymous ID, never the name |
| class_arm | treatment or control |
| week | Term week number |
| submitted_at, due_at | Timestamps from the class records |
| blocked_first | 1 if the first recommendation was blocked that day |
| plan_views, progress_updates | Counts from the server log |
| sus_score, pressure_score | Survey scores |
