"""Build the display-board pages as a PowerPoint file (default 16:9, ten pages).

Each page covers one topic of the board in a few short lines, so the pages can
be projected, printed and stuck onto the foundation.
Output: 06_display_board_pages.pptx
"""
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Cm, Pt

BASE = Path(__file__).resolve().parent

INK = RGBColor(0x10, 0x2A, 0x43)
MUTED = RGBColor(0x52, 0x60, 0x6D)
TEAL = RGBColor(0x0F, 0x76, 0x6E)
TEAL_DARK = RGBColor(0x0B, 0x4F, 0x4A)
TEAL_LIGHT = RGBColor(0xD9, 0xF3, 0xEF)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
WASH = RGBColor(0xF4, 0xF8, 0xF9)
LINE = RGBColor(0xD9, 0xE2, 0xE8)
RED = RGBColor(0xB9, 0x1C, 0x1C)
AMBER = RGBColor(0xB4, 0x53, 0x09)
BLUE = RGBColor(0x1D, 0x4E, 0xD8)

FONT = "Arial"
# The PowerPoint default: 13.333 x 7.5 in (16:9).
PAGE_W, PAGE_H = 33.867, 19.05
MARGIN = 1.5
CONTENT_W = PAGE_W - 2 * MARGIN
COL = (CONTENT_W - 1.0) / 2  # two equal columns with a 1 cm gutter
PAGES = 10


def new_slide(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = WHITE
    return slide


def rect(slide, x, y, w, h, color, line=None):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Cm(x), Cm(y), Cm(w), Cm(h))
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    if line is None:
        shape.line.fill.background()
    else:
        shape.line.color.rgb = line
        shape.line.width = Pt(0.75)
    shape.shadow.inherit = False
    return shape


def text(slide, x, y, w, h, value, size=16, color=INK, bold=False, italic=False,
         align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, spacing=1.05):
    box = slide.shapes.add_textbox(Cm(x), Cm(y), Cm(w), Cm(h))
    frame = box.text_frame
    frame.word_wrap = True
    frame.margin_left = 0
    frame.margin_right = 0
    frame.margin_top = 0
    frame.margin_bottom = 0
    frame.vertical_anchor = anchor
    for index, line in enumerate(value.split("\n")):
        paragraph = frame.paragraphs[0] if index == 0 else frame.add_paragraph()
        paragraph.alignment = align
        paragraph.line_spacing = spacing
        run = paragraph.add_run()
        run.text = line
        run.font.name = FONT
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.italic = italic
        run.font.color.rgb = color
    return box


def header(slide, number, title):
    rect(slide, 0, 0, PAGE_W, 2.6, TEAL)
    text(slide, MARGIN, 0.42, CONTENT_W, 0.6, number, size=10.5, color=TEAL_LIGHT, bold=True)
    text(slide, MARGIN, 0.98, CONTENT_W, 1.4, title, size=20, color=WHITE, bold=True)


def footer(slide, page):
    rect(slide, MARGIN, 18.15, CONTENT_W, 0.03, LINE)
    text(slide, MARGIN, 18.35, 14, 0.5, "Learnova  ·  KSEF 2026", size=8.5, color=MUTED)
    text(slide, PAGE_W - MARGIN - 4, 18.35, 4, 0.5, f"Page {page} of {PAGES}", size=8.5, color=MUTED,
         align=PP_ALIGN.RIGHT)


def label(slide, x, y, value, color=TEAL, size=12.5):
    text(slide, x, y, 14, 0.6, value, size=size, color=color, bold=True)


def bullets(slide, x, y, w, items, size=15, color=INK, gap=1.4):
    for item in items:
        text(slide, x, y, w, 0.8, "•  " + item, size=size, color=color)
        y += gap
    return y


# --------------------------------------------------------------------------- pages
def title_page(slide):
    rect(slide, 0, 0, PAGE_W, 10.4, TEAL)
    text(slide, MARGIN, 1.3, CONTENT_W, 0.6, "KENYA SCIENCE AND ENGINEERING FAIR 2026",
         size=11.5, color=TEAL_LIGHT, bold=True)
    text(slide, MARGIN, 1.95, CONTENT_W, 0.6, "COMPUTER SCIENCE / SOFTWARE ENGINEERING",
         size=11.5, color=TEAL_LIGHT, bold=True)
    text(slide, MARGIN, 3.5, CONTENT_W, 2.6, "LEARNOVA", size=48, color=WHITE, bold=True)
    text(slide, MARGIN, 6.6, 26, 1.6,
         "An intelligent academic workload and assignment prioritisation system",
         size=17, color=TEAL_LIGHT, bold=True)

    text(slide, MARGIN, 12.0, CONTENT_W, 0.9, "Hope Omuka and Emmanuel Kiptoo", size=18, color=INK, bold=True)
    text(slide, MARGIN, 13.2, CONTENT_W, 0.7, "Starehe Boys Centre  ·  Starehe  ·  Nairobi",
         size=12, color=MUTED)
    text(slide, MARGIN, 14.0, CONTENT_W, 0.7, "Level: Grade 10 (Senior School)", size=12, color=MUTED)

    rect(slide, MARGIN, 16.0, CONTENT_W, 0.03, LINE)
    text(slide, MARGIN, 16.5, CONTENT_W, 1.0,
         "Display-board pages  ·  ten printable pages  ·  no internet needed",
         size=10.5, color=MUTED)
    footer(slide, 1)


def abstract_page(slide):
    header(slide, "01  ·  INTRODUCTION", "Abstract")
    text(slide, MARGIN, 4.2, CONTENT_W, 5.0,
         "Students juggle many assignments, and some tasks depend on others. Normal tools list "
         "deadlines but never say what to do first, or show that the nearest deadline belongs to "
         "work that cannot start yet.",
         size=19, color=INK, spacing=1.2)
    text(slide, MARGIN, 8.8, CONTENT_W, 5.5,
         "Learnova turns deadlines, effort, progress, prerequisites and available study time into "
         "a ranked, explained plan. It never recommends blocked work, and it shows how confident "
         "the plan is under effort overruns and lost study time.",
         size=19, color=INK, spacing=1.2)
    footer(slide, 2)


def question_page(slide):
    header(slide, "02  ·  INTRODUCTION", "Research question")
    rect(slide, MARGIN, 4.6, CONTENT_W, 8.6, TEAL_LIGHT)
    text(slide, MARGIN + 1.5, 4.6, CONTENT_W - 3.0, 8.6,
         "Can an explainable priority rule that understands prerequisites and limited study "
         "time give a student a plan they can start, without losing punctuality against a "
         "deadline-only list?",
         size=24, color=TEAL_DARK, bold=True, spacing=1.15, anchor=MSO_ANCHOR.MIDDLE)
    text(slide, MARGIN, 14.6, CONTENT_W, 2.0,
         "Tested against earliest-deadline-first on the same workloads, availability and scheduler.",
         size=13, color=MUTED)
    footer(slide, 3)


def hypothesis_page(slide):
    header(slide, "03  ·  INTRODUCTION", "Hypothesis")
    rect(slide, MARGIN, 4.6, CONTENT_W, 8.6, WASH)
    text(slide, MARGIN + 1.5, 4.6, CONTENT_W - 3.0, 8.6,
         "A dependency-aware, deadline-inheriting rule will keep at least as much work on time "
         "as earliest-deadline-first, and will never rank blocked work first.",
         size=24, color=INK, bold=True, spacing=1.15, anchor=MSO_ANCHOR.MIDDLE)
    text(slide, MARGIN, 14.6, CONTENT_W, 2.0,
         "Both rules share the same scheduler; only the ranking changes, so any difference comes from the rule.",
         size=13, color=MUTED)
    footer(slide, 4)


def background_page(slide):
    header(slide, "04  ·  INTRODUCTION", "Background research")
    bullets(slide, MARGIN, 4.4, CONTENT_W, [
        "CBC asks students to plan independently, but a list of due dates is not a plan.",
        "Earliest-deadline-first is optimal for lateness without prerequisites, and blind to them.",
        "Cloud tools assume connectivity; a school computer needs local-first software.",
        "Explaining a recommendation matters as much as making it.",
    ], size=19, gap=2.7)
    footer(slide, 5)


def materials_page(slide):
    header(slide, "05  ·  METHOD", "Materials (technologies)")
    items = [
        ("Node.js 22 + Express 5", "API and server"),
        ("React 19 + Vite", "student and teacher interface"),
        ("TypeScript", "shared engine and tests"),
        ("SQLite (node:sqlite)", "one local database file"),
    ]
    width = (CONTENT_W - 1.0) / 2
    for index, (name, note) in enumerate(items):
        col, row = index % 2, index // 2
        x = MARGIN + col * (width + 1.0)
        y = 5.0 + row * 5.4
        rect(slide, x, y, width, 4.4, WASH)
        rect(slide, x, y, 0.16, 4.4, TEAL)
        text(slide, x + 1.2, y + 0.9, width - 2.0, 0.9, name, size=19, color=INK, bold=True)
        text(slide, x + 1.2, y + 2.2, width - 2.0, 1.0, note, size=13, color=MUTED)
    text(slide, MARGIN, 16.2, CONTENT_W, 1.0,
         "All open-source, all running on one school computer with no internet connection.",
         size=13, color=MUTED)
    footer(slide, 6)


def procedure_page(slide):
    header(slide, "06  ·  METHOD", "Procedure")
    steps = [
        ("1", "Ingest", "tasks, progress and availability"),
        ("2", "Inherit", "deadlines pulled backwards along dependency chains"),
        ("3", "Score", "urgency, workload, dependency; named in plain words in the app"),
        ("4", "Rank", "deadline windows first, then the score"),
        ("5", "Schedule", "chunked, admission-controlled study sessions"),
        ("6", "Explain", "plain reasons with real hours, confidence and what would flip the advice"),
    ]
    for index, (number, name, note) in enumerate(steps):
        y = 4.4 + index * 2.15
        rect(slide, MARGIN, y, 1.0, 1.0, TEAL)
        text(slide, MARGIN, y + 0.18, 1.0, 0.7, number, size=12, color=WHITE, bold=True,
             align=PP_ALIGN.CENTER)
        text(slide, MARGIN + 1.5, y + 0.05, 6.0, 0.8, name, size=16, color=INK, bold=True)
        text(slide, MARGIN + 7.8, y + 0.12, CONTENT_W - 7.8, 0.8, note, size=13, color=MUTED)
    footer(slide, 7)


def results_page(slide):
    header(slide, "07  ·  EVIDENCE", "Results")
    stats = [
        ("93.5%", "on-time completion", "EDF 92.7%  ·  p = 0.337", TEAL),
        ("0%", "blocked first picks", "EDF 47.7%  ·  p < 0.001", RED),
        ("75%", "dependency case", "EDF 50.0%  ·  fixed scenario", BLUE),
        ("3.3 ms", "analysis time", "45 ms with 160 tasks", AMBER),
    ]
    width = (CONTENT_W - 3 * 0.5) / 4
    for index, (number, name, note, colour) in enumerate(stats):
        x = MARGIN + index * (width + 0.5)
        rect(slide, x, 4.8, width, 6.8, WASH)
        rect(slide, x, 4.8, width, 0.16, colour)
        text(slide, x + 0.7, 5.5, width - 1.4, 1.8, number, size=31, color=colour, bold=True)
        text(slide, x + 0.7, 7.9, width - 1.4, 0.9, name, size=12.5, color=INK, bold=True)
        text(slide, x + 0.7, 10.4, width - 1.4, 0.9, note, size=9.5, color=MUTED)

    label(slide, MARGIN, 13.0, "WHAT IT MEANS")
    text(slide, MARGIN, 13.9, CONTENT_W, 3.0,
         "A deadline list is a strong baseline for raw punctuality. The real gain is decision "
         "quality: the first recommendation can always be started, and the more a blocked start "
         "costs, the more that matters.",
         size=15, color=INK, spacing=1.2)
    footer(slide, 8)


def conclusion_page(slide):
    header(slide, "08  ·  CONCLUSION", "Conclusion")
    bullets(slide, MARGIN, 4.4, CONTENT_W, [
        "A deadline list is a strong baseline for raw punctuality; we say so honestly.",
        "Learnova never ranks blocked work first: 0% against 47.7% for EDF (p < 0.001).",
        "Inheriting deadlines protects a dependency chain at its bottleneck: 75% against 50%.",
        "In the term simulation the on-time advantage grows with the cost of a blocked start.",
    ], size=19, gap=2.7)
    footer(slide, 9)


def next_steps_page(slide):
    header(slide, "09  ·  CONCLUSION", "Limitations & future directions")

    label(slide, MARGIN, 3.8, "LIMITATIONS")
    bullets(slide, MARGIN, 4.8, COL, [
        "Synthetic workloads and simulated students, not a classroom trial.",
        "No formal usability study yet; clarity claims are design arguments.",
        "The scheduler is a greedy heuristic, not an optimal solver.",
    ], size=13.5, gap=2.2)

    x = MARGIN + COL + 1.0
    label(slide, x, 3.8, "FUTURE DIRECTIONS")
    bullets(slide, x, 4.8, COL, [
        "A term-long pilot with two real classes and consent.",
        "Real overrun data to calibrate the confidence model.",
        "A phone-friendly interface and timetable import.",
        "A schedule that also weighs stress and balance.",
    ], size=13.5, gap=2.2)

    rect(slide, MARGIN, 14.8, CONTENT_W, 1.8, TEAL_LIGHT)
    text(slide, MARGIN, 15.35, CONTENT_W, 0.8,
         "A list tells you what is due. A plan tells you what to do next.",
         size=15, color=TEAL_DARK, bold=True, align=PP_ALIGN.CENTER)
    footer(slide, 10)


def build():
    prs = Presentation()
    prs.slide_width = Cm(PAGE_W)
    prs.slide_height = Cm(PAGE_H)

    pages = (
        title_page, abstract_page, question_page, hypothesis_page, background_page,
        materials_page, procedure_page, results_page, conclusion_page, next_steps_page,
    )
    for page in pages:
        slide = new_slide(prs)
        page(slide)

    out = BASE / "06_display_board_pages.pptx"
    prs.save(out)
    print("wrote", out)


if __name__ == "__main__":
    build()
