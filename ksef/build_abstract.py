"""Build the standalone KSEF abstract (one page)."""
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

from docx_helpers import configure_styles, plain

BASE = Path(__file__).resolve().parent

TITLE = ("LEARNOVA: DESIGN AND DEVELOPMENT OF AN INTELLIGENT ACADEMIC WORKLOAD "
         "ANALYSIS AND ASSIGNMENT PRIORITIZATION SYSTEM")

ABSTRACT = (
    "Students in Kenya's Competency-Based Curriculum manage many assignments with competing "
    "deadlines, yet most digital tools only record tasks and send reminders. They do not help a "
    "student decide what to do first, and they rarely show that one task must be finished before "
    "another can begin. This project designed and developed Learnova, a local-first academic workload "
    "analysis and assignment prioritisation system. Its engine combines deadline urgency, remaining "
    "workload and task dependencies into an explainable priority score, inherits deadlines backwards "
    "along dependency chains, and turns the ranking into a chronological study plan. The rule was "
    "compared with a deadline-only baseline on fixed and randomised workloads using paired statistical "
    "tests. Two layers "
    "address a single estimate's limits: Monte Carlo re-planning under effort overruns and lost "
    "evenings reports on-time probabilities and worst-case tardiness, while a counterfactual search "
    "finds the smallest change that would flip the top recommendation. An explanation layer turns the "
    "score, deadlines and confidence into plain-language sentences and a glossary, so students act on "
    "the reasons without reading a formula. Teachers receive class reports "
    "without automatic labelling of students. The system was implemented as a Node.js and React "
    "application with an embedded SQLite database on one school computer. Against an "
    "earliest-deadline-first baseline on six fixed and forty randomised workloads, on-time completion "
    "was comparable (93.5% versus 92.7%), while Learnova eliminated blocked first recommendations (0% "
    "versus 47.7%, p < 0.001). A closed-loop term simulation with 36 students showed that this "
    "decision-quality gain grows as a blocked recommendation costs more time, and that a "
    "deadline-only rule remains a strong baseline for raw punctuality, which we report honestly. "
    "Analysis took about 3 ms for typical workloads and under 50 ms for 160 tasks. The project demonstrates "
    "transparent algorithms, honest measurement and local-first design for low-connectivity schools."
)


def build():
    doc = Document()
    configure_styles(doc)
    section = doc.sections[0]
    section.top_margin = Cm(2.2)
    section.bottom_margin = Cm(2.2)
    section.left_margin = Cm(2.4)
    section.right_margin = Cm(2.4)

    plain(doc, "KENYA SCIENCE AND ENGINEERING FAIR 2026", align=WD_ALIGN_PARAGRAPH.CENTER, size=13, bold=True)
    plain(doc, "Category: Computer Science / Software Engineering", align=WD_ALIGN_PARAGRAPH.CENTER,
          size=11, space_after=16)
    plain(doc, TITLE, align=WD_ALIGN_PARAGRAPH.CENTER, size=14, bold=True, space_after=10)
    plain(doc, "Hope Omuka and Emmanuel Kiptoo", align=WD_ALIGN_PARAGRAPH.CENTER, size=12, bold=True)
    plain(doc, "Starehe Boys Centre, Starehe, Nairobi", align=WD_ALIGN_PARAGRAPH.CENTER, size=11,
          space_after=16)

    plain(doc, "ABSTRACT", align=WD_ALIGN_PARAGRAPH.CENTER, size=12, bold=True, space_after=6)
    p = plain(doc, ABSTRACT, align=WD_ALIGN_PARAGRAPH.JUSTIFY, size=12, spacing=1.0)
    p.paragraph_format.space_after = Pt(10)
    plain(doc, "Keywords: intelligent scheduling, workload analysis, assignment prioritisation, "
              "earliest-deadline-first, dependency-aware planning, local-first software.",
          size=10, italic=True, spacing=1.0)
    plain(doc, "", space_after=18)
    plain(doc, f"Word count: {len(ABSTRACT.split())} (excluding title, authors and keywords).", size=9, italic=True)

    out = BASE / "02_abstract.docx"
    doc.save(out)
    print("wrote", out)


if __name__ == "__main__":
    build()
