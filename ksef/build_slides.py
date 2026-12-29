"""Build the KSEF presentation (16:9 PPTX) with speaker notes."""
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"
SHOTS = ASSETS / "screenshots"

INK = RGBColor(0x10, 0x2A, 0x43)
MUTED = RGBColor(0x52, 0x60, 0x6D)
TEAL = RGBColor(0x0F, 0x76, 0x6E)
TEAL_DARK = RGBColor(0x0B, 0x4F, 0x4A)
TEAL_LIGHT = RGBColor(0xD9, 0xF3, 0xEF)
MINT = RGBColor(0x99, 0xF6, 0xE4)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
WASH = RGBColor(0xF4, 0xF8, 0xF9)
LINE = RGBColor(0xD9, 0xE2, 0xE8)
RED = RGBColor(0xB9, 0x1C, 0x1C)
RED_LIGHT = RGBColor(0xFE, 0xE2, 0xE2)
AMBER = RGBColor(0xB4, 0x53, 0x09)
BLUE = RGBColor(0x1D, 0x4E, 0xD8)

FONT = "Arial"
W, H = 13.333, 7.5


def new_slide(prs, background=WHITE):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = background
    return slide


def textbox(slide, x, y, w, h, text, size=18, color=INK, bold=False, italic=False,
            align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, font=FONT, line_spacing=1.05,
            margins=(0, 0, 0, 0)):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(margins[0])
    tf.margin_right = Inches(margins[1])
    tf.margin_top = Inches(margins[2])
    tf.margin_bottom = Inches(margins[3])
    tf.vertical_anchor = anchor
    lines = text.split("\n")
    for index, line in enumerate(lines):
        p = tf.paragraphs[0] if index == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line_spacing
        run = p.add_run()
        run.text = line
        run.font.name = font
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.italic = italic
        run.font.color.rgb = color
    return box


def rich_text(slide, x, y, w, h, runs, size=18, color=INK, anchor=MSO_ANCHOR.TOP,
              line_spacing=1.05, space_after=0):
    """runs: list of (text, bold) or (text, bold, colour)."""
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    p = tf.paragraphs[0]
    p.line_spacing = line_spacing
    p.space_after = Pt(space_after)
    for item in runs:
        text = item[0]
        bold = item[1] if len(item) > 1 else False
        colour = item[2] if len(item) > 2 else color
        run = p.add_run()
        run.text = text
        run.font.name = FONT
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.color.rgb = colour
    return box


def bullets(slide, x, y, w, h, items, size=18, color=INK, bullet_color=TEAL, gap=10):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    for index, item in enumerate(items):
        p = tf.paragraphs[0] if index == 0 else tf.add_paragraph()
        p.line_spacing = 1.15
        p.space_after = Pt(gap)
        marker = p.add_run()
        marker.text = "•  "
        marker.font.name = FONT
        marker.font.size = Pt(size)
        marker.font.color.rgb = bullet_color
        marker.font.bold = True
        run = p.add_run()
        run.text = item
        run.font.name = FONT
        run.font.size = Pt(size)
        run.font.color.rgb = color
    return box


def rect(slide, x, y, w, h, fill, line=None, radius=0.06, shape=MSO_SHAPE.ROUNDED_RECTANGLE):
    shp = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line
        shp.line.width = Pt(1)
    shp.shadow.inherit = False
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        try:
            shp.adjustments[0] = radius
        except Exception:
            pass
    return shp


def picture(slide, path, x, y, w=None, h=None, border=True):
    if border:
        rect(slide, x - 0.06, y - 0.06, (w or 0) + 0.12, (h or 0) + 0.12, LINE, radius=0.03)
    if w and h:
        return slide.shapes.add_picture(str(path), Inches(x), Inches(y), Inches(w), Inches(h))
    if w:
        return slide.shapes.add_picture(str(path), Inches(x), Inches(y), width=Inches(w))
    return slide.shapes.add_picture(str(path), Inches(x), Inches(y), height=Inches(h))


def slide_header(slide, kicker, title, subtitle=None):
    textbox(slide, 0.75, 0.42, 11.8, 0.3, kicker.upper(), size=11, color=TEAL, bold=True)
    textbox(slide, 0.75, 0.72, 11.8, 0.7, title, size=30, color=INK, bold=True)
    if subtitle:
        textbox(slide, 0.75, 1.35, 11.8, 0.4, subtitle, size=15, color=MUTED)
    rect(slide, 0.75, 1.85 if subtitle else 1.55, 11.83, 0.02, LINE, shape=MSO_SHAPE.RECTANGLE)


def footer(slide, number):
    rect(slide, 0.75, 7.12, 11.83, 0.012, LINE, shape=MSO_SHAPE.RECTANGLE)
    textbox(slide, 0.75, 7.19, 8.0, 0.22, "Learnova  ·  KSEF 2026  ·  Computer Science / Software Engineering",
            size=9, color=MUTED)
    textbox(slide, 11.4, 7.19, 1.2, 0.22, str(number), size=9, color=MUTED, align=PP_ALIGN.RIGHT)


def notes(slide, text):
    slide.notes_slide.notes_text_frame.text = text


def stat(slide, x, y, w, h, number, label, note, colour=TEAL, number_size=44):
    rect(slide, x, y, w, h, WASH, radius=0.08)
    rect(slide, x, y, w, 0.09, colour, radius=0, shape=MSO_SHAPE.RECTANGLE)
    textbox(slide, x + 0.22, y + 0.22, w - 0.3, 0.7, number, size=number_size, color=colour, bold=True)
    textbox(slide, x + 0.22, y + h - 0.72, w - 0.3, 0.3, label, size=14, color=INK, bold=True)
    textbox(slide, x + 0.22, y + h - 0.4, w - 0.3, 0.25, note, size=10, color=MUTED)


def arrow(slide, x, y, w, h, colour=TEAL):
    shp = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.fill.solid()
    shp.fill.fore_color.rgb = colour
    shp.line.fill.background()
    shp.shadow.inherit = False
    return shp


def build():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)

    # 1 ------------------------------------------------------------------ title
    slide = new_slide(prs, TEAL)
    rect(slide, 0, 0, 0.18, 7.5, MINT, shape=MSO_SHAPE.RECTANGLE)
    textbox(slide, 0.85, 0.7, 11.5, 0.3,
            "KENYA SCIENCE AND ENGINEERING FAIR 2026   ·   COMPUTER SCIENCE / SOFTWARE ENGINEERING",
            size=11.5, color=MINT, bold=True)
    textbox(slide, 0.85, 1.55, 8.6, 1.2, "LEARNOVA", size=64, color=WHITE, bold=True)
    textbox(slide, 0.85, 2.75, 8.4, 1.1,
            "An intelligent academic workload and\nassignment prioritisation system",
            size=24, color=TEAL_LIGHT, line_spacing=1.1)
    textbox(slide, 0.85, 4.35, 8.0, 0.4, "Hope Omuka and Emmanuel Kiptoo", size=18, color=WHITE, bold=True)
    textbox(slide, 0.85, 4.75, 8.0, 0.3, "Starehe Boys Centre  ·  Starehe  ·  Nairobi",
            size=12, color=TEAL_LIGHT)
    for i, label in enumerate(["LOCAL-FIRST", "EXPLAINABLE", "TESTED AGAINST EDF"]):
        x = 0.85 + i * 2.55
        shp = rect(slide, x, 5.65, 2.35, 0.42, TEAL_DARK, radius=0.25)
        textbox(slide, x, 5.71, 2.35, 0.3, label, size=9.5, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    # monogram
    rect(slide, 10.55, 1.5, 2.0, 2.0, TEAL_DARK, radius=0.12)
    textbox(slide, 10.55, 1.8, 2.0, 1.3, "L", size=88, color=MINT, bold=True, align=PP_ALIGN.CENTER)
    textbox(slide, 10.35, 3.7, 2.4, 0.6, "Plan the work.\nThen work the plan.", size=11,
            color=TEAL_LIGHT, align=PP_ALIGN.CENTER, line_spacing=1.2)
    textbox(slide, 0.85, 6.75, 11.6, 0.3, "Project report, logbook and evaluation data are included in the package.",
            size=9, color=TEAL_LIGHT)
    notes(slide, "Good morning. We are Hope and Emmanuel. Our project is Learnova, a local-first system that "
                 "turns a list of assignments into a plan a student can actually follow. The key question is "
                 "simple: when three assignments compete for two free hours, what should the student do first? "
                 "We built a scheduling engine and tested it against the standard earliest-deadline-first rule.")

    # 2 ------------------------------------------------------------------ problem
    slide = new_slide(prs)
    slide_header(slide, "01 · The problem", "Students have deadlines, not plans")
    bullets(slide, 0.75, 2.05, 5.6, 3.3, [
        "A due-date list ignores how much work remains.",
        "It ignores progress, effort and the study time actually available.",
        "It ignores the fact that one task may block another.",
    ], size=18, gap=16)
    rect(slide, 0.75, 4.85, 5.55, 1.55, TEAL_LIGHT, radius=0.06)
    textbox(slide, 0.98, 5.02, 5.1, 0.35, "The practical question", size=11, color=TEAL, bold=True)
    textbox(slide, 0.98, 5.35, 5.1, 0.8, "“What should I do first, tonight?”",
            size=22, color=TEAL_DARK, bold=True)

    # week card
    rect(slide, 7.0, 2.0, 5.55, 4.55, WASH, radius=0.05)
    textbox(slide, 7.3, 2.2, 5.0, 0.3, "THIS WEEK", size=11, color=TEAL, bold=True)
    textbox(slide, 7.3, 2.5, 5.0, 0.35, "3 assignments  ·  2 free hours", size=13, color=MUTED)
    tasks = [
        ("Biology practical report", "due Friday", "5 h remaining", TEAL_LIGHT, TEAL_DARK),
        ("Mathematics problem set", "due Thursday", "3 h remaining", TEAL_LIGHT, TEAL_DARK),
        ("Computer Science project", "due Wednesday", "6 h remaining", RED_LIGHT, RED),
    ]
    for i, (title, due, left, face, colour) in enumerate(tasks):
        y = 3.05 + i * 1.05
        rect(slide, 7.3, y, 4.95, 0.85, face, radius=0.05)
        textbox(slide, 7.5, y + 0.1, 3.5, 0.3, title, size=13, color=colour, bold=True)
        textbox(slide, 7.5, y + 0.43, 4.5, 0.25, f"{due}  ·  {left}", size=10, color=MUTED)
    textbox(slide, 7.3, 6.2, 5.0, 0.25, "The nearest deadline may not be the right task.",
            size=10, color=MUTED, italic=True)
    footer(slide, 2)
    notes(slide, "Every student knows this week. Three assignments, two free hours. A list sorted by date "
                 "tells you what is due, but not what to do. It does not know how many hours each task needs, "
                 "how much you have done, or whether one task depends on another.")

    # 3 ------------------------------------------------------------------ blind spot
    slide = new_slide(prs)
    slide_header(slide, "01 · The blind spot", "A deadline list can recommend the impossible")
    chain = [
        (0.95, "Research", "due Sunday", TEAL_LIGHT, TEAL_DARK),
        (4.55, "Draft", "due Saturday", TEAL_LIGHT, TEAL_DARK),
        (8.15, "Final report", "due Friday", RED_LIGHT, RED),
    ]
    for x, title, due, face, colour in chain:
        rect(slide, x, 2.45, 2.9, 1.55, face, radius=0.06)
        textbox(slide, x, 2.72, 2.9, 0.4, title, size=18, color=colour, bold=True, align=PP_ALIGN.CENTER)
        textbox(slide, x, 3.2, 2.9, 0.3, due, size=12, color=MUTED, align=PP_ALIGN.CENTER)
    arrow(slide, 3.85, 3.05, 0.7, 0.35, MUTED)
    arrow(slide, 7.45, 3.05, 0.7, 0.35, MUTED)
    flag = rect(slide, 8.45, 1.9, 2.3, 0.4, RED, radius=0.2)
    textbox(slide, 8.45, 1.97, 2.3, 0.3, "EDF RANKS THIS FIRST", size=9, color=WHITE,
            bold=True, align=PP_ALIGN.CENTER)

    textbox(slide, 0.75, 4.55, 6.0, 0.35, "What EDF sees", size=11, color=RED, bold=True)
    textbox(slide, 0.75, 4.9, 5.8, 1.2, "Nearest deadline → final report.", size=22, color=INK, bold=True)
    textbox(slide, 0.75, 5.55, 5.7, 1.0,
            "But the draft is unfinished, and the draft needs the research. The top recommendation cannot be started.",
            size=13, color=MUTED)
    rect(slide, 7.05, 4.75, 5.45, 1.65, WASH, radius=0.06)
    textbox(slide, 7.25, 4.95, 5.05, 0.3, "THE RESULT IN OUR EVALUATION", size=10, color=TEAL, bold=True)
    rich_text(slide, 7.25, 5.3, 5.0, 0.7, [("47.7%", True, RED), (" of EDF first picks were blocked", False, INK)], size=20)
    textbox(slide, 7.25, 5.88, 5.0, 0.3, "Learnova: 0% blocked. This is the gap we built for.",
            size=12, color=TEAL_DARK, bold=True)
    footer(slide, 3)
    notes(slide, "Here is the blind spot. The final report is due first, so a deadline-only rule puts it at the "
                 "top. But it cannot be started. In our evaluation, almost half of EDF's first recommendations "
                 "were blocked by an unfinished prerequisite. Learnova never made that mistake. That is the "
                 "problem the engine solves.")

    # 4 ------------------------------------------------------------------ objectives
    slide = new_slide(prs)
    slide_header(slide, "02 · Objectives", "What we set out to do")
    cards = [
        ("1", "Model", "deadlines, remaining effort, progress, availability and prerequisites"),
        ("2", "Score", "four factors, one transparent 0–100 priority"),
        ("3", "Schedule", "a chronological plan that respects prerequisites and limited time"),
        ("4", "Evaluate", "against EDF, with statistics, sensitivity and honest limits"),
    ]
    for i, (num, title, desc) in enumerate(cards):
        x = 0.75 + (i % 2) * 6.15
        y = 2.05 + (i // 2) * 2.05
        rect(slide, x, y, 5.7, 1.75, WASH, radius=0.06)
        textbox(slide, x + 0.25, y + 0.18, 0.5, 0.5, num, size=20, color=TEAL, bold=True)
        textbox(slide, x + 0.8, y + 0.2, 4.6, 0.4, title, size=19, color=INK, bold=True)
        textbox(slide, x + 0.8, y + 0.72, 4.6, 0.8, desc, size=12.5, color=MUTED)
    textbox(slide, 0.75, 6.35, 11.5, 0.5,
            "Research question: can a dependency-aware, explainable rule make assignment advice "
            "actionable without making deadlines worse?",
            size=13, color=TEAL_DARK, italic=True)
    footer(slide, 4)
    notes(slide, "We had four objectives: model the real workload, score it transparently, schedule it "
                 "realistically, and evaluate it against a credible baseline. Notice the research question: "
                 "we are not claiming that our rule finishes more work. We are testing whether it gives better "
                 "advice without hurting deadline performance.")

    # 5 ------------------------------------------------------------------ architecture
    slide = new_slide(prs)
    slide_header(slide, "03 · The system", "One local application, four layers")
    bullets(slide, 0.75, 2.1, 4.9, 4.2, [
        "React interface with separate student and teacher workspaces.",
        "Two modes: Personal (private) and School (admin setup + join approval).",
        "Pure TypeScript engine shared by the app and the evaluation script.",
        "Embedded SQLite database + optional local AI coach (Ollama) with rule-based fallback.",
        "Focus timer with weekly goal, offline .ics export, local mail outbox, data export and Ctrl+K search.",
    ], size=14.5, gap=10)
    rect(slide, 0.75, 5.55, 4.9, 1.15, TEAL_LIGHT, radius=0.06)
    textbox(slide, 0.95, 5.7, 4.5, 0.3, "LOCAL-FIRST BY DESIGN", size=10, color=TEAL, bold=True)
    textbox(slide, 0.95, 5.98, 4.5, 0.55, "Runs on one school computer. Learner data stays there.",
            size=13, color=TEAL_DARK, bold=True)
    picture(slide, ASSETS / "fig1_architecture.png", 6.15, 2.1, w=6.45, h=4.17)
    textbox(slide, 6.15, 6.4, 6.45, 0.3, "Figure: layered architecture of Learnova", size=9, color=MUTED,
            align=PP_ALIGN.CENTER)
    footer(slide, 5)
    notes(slide, "The architecture is deliberately simple. React on the front, Express in the middle, a pure "
                 "TypeScript engine that does the thinking, and SQLite as a single file. The engine has no "
                 "database code, so the exact same functions run in the app and in the evaluation script. That "
                 "is what makes the benchmark reproducible. Around the engine we added practical tools: a focus "
                 "timer with a weekly goal, calendar export, school member management with join approval, a "
                 "local mail outbox, personal data export, an installable app shell and a Ctrl+K search palette.")

    # 6 ------------------------------------------------------------------ score
    slide = new_slide(prs)
    slide_header(slide, "03 · The engine", "Four pressures, one explainable score")
    rect(slide, 0.75, 2.05, 11.83, 1.15, TEAL_LIGHT, radius=0.05)
    textbox(slide, 0.95, 2.3, 11.4, 0.7,
            "P = 100 × [ 0.35 U + 0.30 W + 0.20 D + 0.15 B ]",
            size=30, color=TEAL_DARK, bold=True, align=PP_ALIGN.CENTER)
    factors = [
        ("U", "Deadline urgency", "35%", "slack before the effective deadline"),
        ("W", "Remaining workload", "30%", "hours left, not just task size"),
        ("D", "Dependency impact", "20%", "how much later work is unlocked"),
        ("B", "Bottleneck pressure", "15%", "competition for the same study time"),
    ]
    for i, (letter, title, weight, desc) in enumerate(factors):
        x = 0.75 + i * 3.0
        rect(slide, x, 3.55, 2.8, 2.05, WASH, radius=0.06)
        textbox(slide, x + 0.2, 3.7, 0.5, 0.5, letter, size=22, color=TEAL, bold=True)
        textbox(slide, x + 0.7, 3.75, 1.9, 0.4, weight, size=18, color=TEAL, bold=True)
        textbox(slide, x + 0.2, 4.35, 2.4, 0.55, title, size=13, color=INK, bold=True)
        textbox(slide, x + 0.2, 4.95, 2.4, 0.55, desc, size=10.5, color=MUTED)
    textbox(slide, 0.75, 5.95, 11.5, 0.5,
            "The score is not a secret: the interface names each check in plain words with a strength label, explains it with real hours, and shows what would flip the order.",
            size=13, color=TEAL_DARK, italic=True)
    footer(slide, 6)
    notes(slide, "The score has four parts. Deadline pressure asks how much slack is left before the "
                 "deadline. Amount of work asks how much of the available time the task would consume. "
                 "Unlocks other work asks how many later tasks depend on it. Crowded study time asks whether "
                 "the period is already overloaded. The weights sum to one. In the interface each check is "
                 "named in ordinary words, given a strength label and explained with a sentence quoting real "
                 "hours and dates; the formula itself is kept for audit and never shown to the student.")

    # 7 ------------------------------------------------------------------ inheritance
    slide = new_slide(prs)
    slide_header(slide, "03 · The key mechanism", "Deadlines move backwards through a chain")
    textbox(slide, 0.75, 2.1, 5.3, 0.35, "THE RULE", size=10, color=TEAL, bold=True)
    rect(slide, 0.75, 2.45, 5.35, 1.1, WASH, radius=0.05)
    textbox(slide, 0.95, 2.62, 5.0, 0.8, "d'(i) = min( d(i),  min [ d'(j) − w(j) ] )",
            size=17, color=INK, bold=True)
    bullets(slide, 0.75, 3.85, 5.3, 2.5, [
        "A prerequisite must finish before its successor can start.",
        "The pass runs backwards through the dependency graph.",
        "It only shortens deadlines; it never hides a real one.",
    ], size=14.5, gap=12)
    textbox(slide, 0.75, 6.4, 5.3, 0.3, "d = own deadline   ·   w = remaining work", size=9, color=MUTED)

    boxes = [
        (7.15, "Research", "effective deadline\nWednesday 12:00", TEAL_LIGHT, TEAL_DARK),
        (9.1, "Draft", "effective deadline\nThursday 12:00", TEAL_LIGHT, TEAL_DARK),
        (11.05, "Final", "own deadline\nFriday 12:00", RED_LIGHT, RED),
    ]
    for x, title, due, face, colour in boxes:
        rect(slide, x, 2.35, 1.7, 1.55, face, radius=0.06)
        textbox(slide, x, 2.5, 1.7, 0.3, title, size=13, color=colour, bold=True, align=PP_ALIGN.CENTER)
        textbox(slide, x + 0.08, 2.9, 1.54, 0.7, due, size=8.5, color=MUTED, align=PP_ALIGN.CENTER)
    # backward arrows
    for x in (8.9, 10.85):
        shp = slide.shapes.add_shape(MSO_SHAPE.LEFT_ARROW, Inches(x), Inches(4.15), Inches(0.22), Inches(1.0))
        shp.fill.solid(); shp.fill.fore_color.rgb = RED; shp.line.fill.background(); shp.shadow.inherit = False
    textbox(slide, 7.15, 5.25, 5.6, 0.3, "PULLED EARLIER BY THE ENGINE", size=10, color=RED, bold=True,
            align=PP_ALIGN.CENTER)
    textbox(slide, 7.15, 5.6, 5.6, 0.8,
            "The final report is due Friday. To leave time for the draft, the research must start much earlier.",
            size=11.5, color=MUTED, align=PP_ALIGN.CENTER)
    footer(slide, 7)
    notes(slide, "This is the key mechanism. A dependency is not just a label; it changes the deadline. We walk "
                 "backwards from the final task and subtract the remaining work at each step. The research gets "
                 "an inherited deadline of Wednesday, the draft Thursday, so the chain can actually finish. The "
                 "rule only makes deadlines earlier, never later.")

    # 8 ------------------------------------------------------------------ scheduler
    slide = new_slide(prs)
    slide_header(slide, "03 · The scheduler", "The plan respects time and prerequisites")
    steps = [
        ("1", "Walk forward", "through the weekly availability, one interval at a time"),
        ("2", "Filter", "only tasks whose prerequisites are complete are eligible"),
        ("3", "Admit", "start a task only if the remaining time can finish it"),
        ("4", "Chunk", "sessions of at most 60 minutes, then re-rank"),
    ]
    for i, (num, title, desc) in enumerate(steps):
        x = 0.75 + i * 3.0
        rect(slide, x, 2.1, 2.8, 2.2, WASH, radius=0.06)
        textbox(slide, x + 0.2, 2.25, 0.5, 0.4, num, size=18, color=TEAL, bold=True)
        textbox(slide, x + 0.2, 2.75, 2.4, 0.4, title, size=15, color=INK, bold=True)
        textbox(slide, x + 0.2, 3.25, 2.4, 0.9, desc, size=10.5, color=MUTED)
    rect(slide, 0.75, 4.75, 5.7, 1.5, TEAL_LIGHT, radius=0.06)
    textbox(slide, 0.95, 4.92, 5.3, 0.3, "WHAT THIS PREVENTS", size=10, color=TEAL, bold=True)
    textbox(slide, 0.95, 5.22, 5.3, 0.9,
            "No session starts before its prerequisite finishes. No impossible task consumes time it cannot use.",
            size=13, color=TEAL_DARK, bold=True)
    rect(slide, 6.85, 4.75, 5.7, 1.5, RED_LIGHT, radius=0.06)
    textbox(slide, 7.05, 4.92, 5.3, 0.3, "WHEN THE PLAN IS INFEASIBLE", size=10, color=RED, bold=True)
    textbox(slide, 7.05, 5.22, 5.3, 0.9,
            "The app reports the shortfall in hours. It does not invent a session that cannot meet the deadline.",
            size=13, color=RED, bold=False)
    footer(slide, 8)
    notes(slide, "The scheduler is deliberately conservative. It moves forward in time, only considers tasks "
                 "whose prerequisites are done, and admits a task only if the remaining capacity can actually "
                 "finish it. When the plan is impossible, the app says how many hours are missing. That honesty "
                 "is a feature, not a failure.")

    # 9 ------------------------------------------------------------------ student
    slide = new_slide(prs)
    slide_header(slide, "04 · The product", "What the student sees")
    picture(slide, SHOTS / "student_priority.jpeg", 0.75, 1.95, w=7.35, h=5.15)
    cards = [
        ("What to do first", "The top task and one sentence saying why, with real hours and its deadline."),
        ("Why, in plain words", "Time check, four checks with strength labels, rank reason and on-time chance."),
        ("What would change it", "The smallest progress, deadline or unlock change that swaps the top two."),
    ]
    for i, (title, desc) in enumerate(cards):
        y = 2.05 + i * 1.55
        rect(slide, 8.45, y, 4.1, 1.35, WASH, radius=0.06)
        textbox(slide, 8.65, y + 0.15, 3.7, 0.3, title, size=13, color=TEAL, bold=True)
        textbox(slide, 8.65, y + 0.52, 3.7, 0.7, desc, size=10.5, color=MUTED)
    textbox(slide, 8.45, 6.75, 4.1, 0.3, "Screenshot from the demo database.", size=9, color=MUTED, italic=True)
    footer(slide, 9)
    notes(slide, "This is the real student overview from the demo database. What you should know gives the top "
                 "task and its reason, followed by the four-step How your plan is built strip. On the right, "
                 "the selected task is explained without a formula: a headline with real hours and the "
                 "deadline, a next step, a time check, the four checks marked Strong, Moderate, Small or Not a "
                 "factor, the rank reason, how often it finishes on time in 48 what-if weeks, the risk in "
                 "everyday words, and the What would change this plan card. The student can see the reason and "
                 "still decide to do something else.")

    # 10 ----------------------------------------------------------------- teacher
    slide = new_slide(prs)
    slide_header(slide, "04 · The product", "What the teacher sees")
    picture(slide, SHOTS / "teacher_reports.jpeg", 4.95, 1.95, w=7.6, h=5.32)
    bullets(slide, 0.75, 2.05, 3.85, 4.1, [
        "A completion matrix for the whole class.",
        "Workload signals: where assignments collide.",
        "Neutral language: “needs review”, “workload is high”.",
        "Student plans on demand, for a conversation.",
    ], size=13, gap=12)
    rect(slide, 0.75, 5.95, 3.85, 1.1, TEAL_LIGHT, radius=0.06)
    textbox(slide, 0.92, 6.08, 3.5, 0.3, "NO AUTOMATIC LABELS", size=9.5, color=TEAL, bold=True)
    textbox(slide, 0.92, 6.35, 3.5, 0.55, "Colour describes the work, not the person.",
            size=11.5, color=TEAL_DARK, bold=True)
    footer(slide, 10)
    notes(slide, "The teacher gets a class view, not a list of personal judgements. The completion matrix shows "
                 "where work is missing or submitted. The workload signals show when several assignments compete "
                 "for the same week. The language is deliberate: needs review, not failing; workload is high, "
                 "not lazy.")

    # 11 ----------------------------------------------------------------- evaluation design
    slide = new_slide(prs)
    slide_header(slide, "05 · Evaluation", "How we tested it")
    textbox(slide, 0.75, 2.05, 5.3, 0.3, "FORTY-SIX SCENARIOS", size=10, color=TEAL, bold=True)
    rows = [
        ("6", "fixed scenarios", "normal, congestion, dependency, limited time, change, large load"),
        ("24", "mixed randomised", "varied deadlines, sizes and dependencies"),
        ("16", "dependency chains", "four-step chains under tight evening capacity"),
    ]
    for i, (num, name, desc) in enumerate(rows):
        y = 2.45 + i * 1.35
        rect(slide, 0.75, y, 5.3, 1.15, WASH, radius=0.05)
        textbox(slide, 0.95, y + 0.14, 0.8, 0.45, num, size=20, color=TEAL, bold=True)
        textbox(slide, 1.7, y + 0.12, 4.1, 0.3, name, size=12.5, color=INK, bold=True)
        textbox(slide, 1.7, y + 0.45, 4.15, 0.6, desc, size=9.5, color=MUTED)
    textbox(slide, 0.75, 6.4, 5.3, 0.3, "Fixed seeds  ·  fixed clock  ·  44 paired runs", size=9.5, color=MUTED)

    textbox(slide, 6.6, 2.05, 5.9, 0.3, "CONTROLLED COMPARISON", size=10, color=TEAL, bold=True)
    bullets(slide, 6.6, 2.45, 5.95, 3.6, [
        "Both conditions use the same tasks, availability and scheduler.",
        "Only the ranking rule changes: Learnova versus earliest-deadline-first.",
        "Measured: on-time rate, blocked first pick, tardiness, dependency violations, latency.",
        "Two-tailed paired t-test on each run; sensitivity, scalability, calibration and a closed-loop term simulation.",
    ], size=12.5, gap=10)
    rect(slide, 6.6, 5.6, 5.95, 1.1, TEAL_LIGHT, radius=0.06)
    textbox(slide, 6.8, 5.72, 5.55, 0.3, "THE QUESTION", size=9.5, color=TEAL, bold=True)
    textbox(slide, 6.8, 5.98, 5.55, 0.6, "Does dependency-aware ranking improve decisions without hurting deadlines?",
            size=11.5, color=TEAL_DARK, bold=True)
    footer(slide, 11)
    notes(slide, "We used 46 scenarios: six hand-built cases, 24 mixed random workloads and 16 dependency chains. "
                 "Both conditions share the same tasks, the same availability and the same scheduler. The only "
                 "difference is the ranking rule. We measured on-time completion, whether the first pick can be "
                 "started, tardiness, dependency violations and latency, and tested the paired differences.")

    # 12 ----------------------------------------------------------------- results
    slide = new_slide(prs)
    slide_header(slide, "05 · Results", "Same deadlines, better decisions")
    stat(slide, 0.75, 1.95, 2.85, 1.9, "93.5%", "on-time completion", "EDF 92.7%  ·  p = 0.337", TEAL, 36)
    stat(slide, 3.75, 1.95, 2.85, 1.9, "0%", "blocked first picks", "EDF 47.7%  ·  p < 0.001", RED, 36)
    stat(slide, 6.75, 1.95, 2.85, 1.9, "75%", "dependency scenario", "EDF 50.0%", BLUE, 36)
    stat(slide, 9.75, 1.95, 2.85, 1.9, "3.3 ms", "analysis time", "45 ms at 160 tasks", AMBER, 32)
    picture(slide, ASSETS / "slide_headline.png", 0.9, 4.15, w=6.5)
    textbox(slide, 0.75, 6.4, 6.5, 0.4, "44 paired runs. The on-time difference is not significant.",
            size=11, color=MUTED)
    rect(slide, 7.55, 4.15, 5.0, 2.25, TEAL_LIGHT, radius=0.06)
    textbox(slide, 7.78, 4.32, 4.55, 0.3, "THE HONEST HEADLINE", size=10, color=TEAL, bold=True)
    textbox(slide, 7.78, 4.65, 4.55, 1.9,
            "Learnova matches EDF on raw punctuality, but it always recommends work that can actually be started. In a whole-term simulation the gain grows with the cost of a blocked start.",
            size=13, color=TEAL_DARK, bold=True)
    footer(slide, 12)
    notes(slide, "Here is the honest headline. On-time completion is 93.5 percent for Learnova and 92.7 for EDF, "
                 "and that difference is not statistically significant. But the blocked-first-pick rate goes from "
                 "47.7 percent to zero. In the fixed dependency scenario, Learnova finishes 75 percent of tasks on "
                 "time against 50 percent. The gain is decision quality, not a miracle.")

    # 13 ----------------------------------------------------------------- sensitivity
    slide = new_slide(prs)
    slide_header(slide, "05 · Robustness", "The weights are not fragile")
    picture(slide, ASSETS / "slide_sensitivity.png", 0.75, 2.0, w=6.4)
    picture(slide, ASSETS / "slide_scalability.png", 7.05, 2.0, w=5.55)
    textbox(slide, 0.75, 5.7, 6.4, 0.9,
            "Five weight profiles. On-time completion stays between 72.9% and 74.5% on congested workloads. "
            "The deadline window rule does most of the safety work.",
            size=11, color=MUTED)
    textbox(slide, 7.05, 5.7, 5.55, 0.9,
            "Analysis grows roughly linearly. Even 160 active tasks take 45 ms, far below a noticeable delay.",
            size=11, color=MUTED)
    footer(slide, 13)
    notes(slide, "We also checked whether the exact weights matter. Across five profiles, on-time completion "
                 "stays in a narrow band, from 72.9 to 74.5 percent. The dependency-heavy profile is slightly best, "
                 "which supports the design, but the safety comes mainly from the deadline window rule. The "
                 "scalability test shows the engine is fast enough for a school laptop.")

    # 14 ----------------------------------------------------------------- interpretation
    slide = new_slide(prs)
    slide_header(slide, "06 · Discussion", "What the results mean")
    columns = [
        ("WHAT WE CAN SAY", TEAL, [
            "A deadline list is a strong baseline for punctuality.",
            "Dependency-aware ranking removes blocked first recommendations.",
            "Inheritance protects the chain when the prerequisite is the bottleneck.",
        ]),
        ("WHAT WE CANNOT SAY", RED, [
            "That students would submit more work or earn better grades.",
            "That the plan reduces stress or improves learning.",
            "That these synthetic results transfer unchanged to every school.",
        ]),
    ]
    for i, (title, colour, items) in enumerate(columns):
        x = 0.75 + i * 6.1
        rect(slide, x, 2.0, 5.85, 0.45, colour, radius=0)
        textbox(slide, x + 0.2, 2.07, 5.4, 0.3, title, size=11, color=WHITE, bold=True)
        bullets(slide, x + 0.15, 2.7, 5.55, 2.8, items, size=13.5, gap=12, bullet_color=colour)
    rect(slide, 0.75, 5.6, 11.83, 1.1, WASH, radius=0.05)
    textbox(slide, 0.95, 5.72, 11.4, 0.3, "THE NEXT TEST", size=9.5, color=TEAL, bold=True)
    textbox(slide, 0.95, 5.98, 11.4, 0.6,
            "A term-long pilot with two classes: one using the plan, one using a normal deadline list.",
            size=13, color=INK, bold=True)
    footer(slide, 14)
    notes(slide, "We are careful about what the data supports. We can say that a deadline list is a strong "
                 "baseline, that our rule removes blocked recommendations, and that inheritance helps when the "
                 "chain is the bottleneck. We cannot say that students learn more or feel less stress. That needs "
                 "a term-long pilot with real classes, and that is the next test.")

    # 15 ----------------------------------------------------------------- close
    slide = new_slide(prs, TEAL)
    rect(slide, 0, 0, 0.18, 7.5, MINT, shape=MSO_SHAPE.RECTANGLE)
    textbox(slide, 0.9, 0.8, 11.5, 0.3, "THANK YOU", size=11, color=MINT, bold=True)
    textbox(slide, 0.9, 1.3, 10.0, 0.9, "Learnova", size=54, color=WHITE, bold=True)
    textbox(slide, 0.9, 2.3, 7.4, 0.9,
            "A plan a student can follow, and a reason they can question.",
            size=21, color=TEAL_LIGHT, line_spacing=1.15)
    textbox(slide, 0.9, 3.55, 6.8, 0.3, "TRY THE DEMO", size=10, color=MINT, bold=True)
    textbox(slide, 0.9, 3.9, 7.0, 0.9,
            "teacher@learnova.local  /  password123\nhope@learnova.local  /  password123",
            size=14, color=WHITE, line_spacing=1.5)
    textbox(slide, 0.9, 5.25, 7.4, 0.9,
            "Packaged with the full report, research logbook, user guide,\ndisplay board and evaluation data.",
            size=11.5, color=TEAL_LIGHT, line_spacing=1.35)
    rect(slide, 9.0, 1.4, 3.3, 3.3, TEAL_DARK, radius=0.1)
    textbox(slide, 9.0, 1.55, 3.3, 0.3, "PROJECT", size=9, color=MINT, bold=True, align=PP_ALIGN.CENTER)
    textbox(slide, 9.0, 1.95, 3.3, 2.4, "Local-first\nExplainable\nTested", size=22, color=WHITE,
            bold=True, align=PP_ALIGN.CENTER, line_spacing=1.35)
    textbox(slide, 0.9, 6.7, 11.6, 0.3,
            "Hope Omuka and Emmanuel Kiptoo  ·  KSEF 2026  ·  Computer Science / Software Engineering",
            size=9.5, color=TEAL_LIGHT)
    notes(slide, "Thank you. The full package contains the report, the logbook from the Term Three midpoint, the "
                 "user guide, the three-panel board and every evaluation file. You can try the demo with the "
                 "teacher or student account. We are happy to take questions on the engine, the statistics or the "
                 "design of the pilot.")

    out = BASE / "05_presentation.pptx"
    prs.save(out)
    print("wrote", out)


if __name__ == "__main__":
    build()
