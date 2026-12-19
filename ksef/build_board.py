"""Build the three-panel KSEF display board (40 cm + 80 cm + 40 cm, 100 cm high)."""
import json
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.patches import Rectangle

from board_helpers import (
    AMBER, AMBER_LIGHT, BLUE, INK, LINE, MUTED, PAPER, RED, RED_LIGHT, TEAL,
    TEAL_DARK, TEAL_LIGHT, WASH, arrow, badge, box, bullets, footer, new_panel,
    rect, save, screenshot_frame, text, wrap_text,
)

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"
SHOTS = ASSETS / "screenshots"
DATA = json.loads((BASE / "07_evaluation_data" / "evaluation_results.json").read_text())
CMP = {c["key"]: c for c in DATA["comparison"]}
CLOSED = {run["blockedCostMinutes"]: run for run in DATA.get("deep", {}).get("closedLoop", [])}


def pct1(value: float) -> str:
    return f"{value * 100:.1f}%"

W1, W2, W3, H = 40, 80, 40, 100


# --------------------------------------------------------------------------- panel 1
def panel_one():
    fig, ax = new_panel(W1, H)
    rect(ax, 0, H - 13, W1, 13, TEAL)
    text(ax, 2.2, H - 4.3, "01  ·  THE PROBLEM", size=17, color=TEAL_LIGHT, weight="bold")
    text(ax, 2.2, H - 9.4, "Deadlines are not a plan", size=33, color="white", weight="bold")

    text(ax, 2.2, 83.2, "Three assignments. Two free hours.", size=25, color=INK, weight="bold")
    text(ax, 2.2, 78.8, "What should you do first?", size=42, color=TEAL, weight="bold")
    wrap_text(
        ax, 2.2, 71.6, 35.4,
        "A due-date list says: start with the nearest deadline. But the nearest deadline may belong "
        "to work that cannot begin yet.",
        size=20.0, color=MUTED,
    )

    text(ax, 2.2, 62.0, "THE BLIND SPOT", size=18, color=RED, weight="bold")
    chain = [
        (2.2, "Research", "due Sunday", TEAL_LIGHT, TEAL_DARK),
        (14.5, "Draft", "due Saturday", TEAL_LIGHT, TEAL_DARK),
        (26.8, "Final report", "due Friday", RED_LIGHT, RED),
    ]
    for x, title, due, face, colour in chain:
        box(ax, x, 50.4, 10.8, 8.6, face=face, edge="none", radius=0.7)
        text(ax, x + 5.4, 56.6, title, size=17.5, color=colour, weight="bold", ha="center")
        text(ax, x + 5.4, 52.8, due, size=13.5, color=MUTED, ha="center")
    arrow(ax, 13.1, 54.7, 14.4, 54.7, color=MUTED, lw=1.8, ms=13)
    arrow(ax, 25.4, 54.7, 26.7, 54.7, color=MUTED, lw=1.8, ms=13)
    badge(ax, 27.0, 59.6, "EDF starts here", face=RED_LIGHT, color=RED, size=11.5)
    wrap_text(
        ax, 2.2, 47.0, 35.4,
        "The final report is ranked first, but it is blocked by the draft, which is blocked by the "
        "research. The list recommends the impossible and never mentions the prerequisite.",
        size=17.0, color=INK,
    )

    rect(ax, 2.2, 42.0, 35.4, 0.06, "#dbe3ea", z=1)
    text(ax, 2.2, 38.6, "OUR AIM", size=18, color=TEAL, weight="bold")
    wrap_text(
        ax, 2.2, 34.8, 35.4,
        "Build a local-first system that turns deadlines, effort, progress and dependencies into a "
        "plan a student can follow, then test it against a deadline-only baseline.",
        size=18.0, color=INK,
    )

    rect(ax, 2.2, 29.2, 35.4, 0.06, "#dbe3ea", z=1)
    text(ax, 2.2, 25.4, "WHY IT MATTERS", size=18, color=TEAL, weight="bold")
    bullets(
        ax, 2.2, 21.4, 35.4,
        [
            "Work is missed even when the student is trying.",
            "Teachers see the result, not the collision that caused it.",
            "A label is easier to give than a better-timed assignment.",
        ],
        size=17.0, gap=0.55,
    )

    box(ax, 0, 4.4, W1, 8.2, face=TEAL_LIGHT, edge="none", radius=0)
    text(ax, W1 / 2, 8.8, "A list tells you what is due.", size=16.5, color=TEAL_DARK,
         weight="bold", ha="center")
    text(ax, W1 / 2, 6.1, "A plan tells you what to do next.", size=16.5, color=TEAL_DARK,
         weight="bold", ha="center")
    footer(ax, W1, "Learnova  ·  Hope Omuka & Emmanuel Kiptoo", "PANEL 1 OF 3")
    return fig


# --------------------------------------------------------------------------- panel 2
def panel_two():
    fig, ax = new_panel(W2, H)
    rect(ax, 0, H - 18.5, W2, 18.5, WASH)
    rect(ax, 0, H - 18.85, W2, 0.35, TEAL)
    text(ax, 3.0, H - 2.7, "KENYA SCIENCE AND ENGINEERING FAIR 2026   ·   COMPUTER SCIENCE / SOFTWARE DEVELOPMENT",
         size=12.5, color=TEAL, weight="bold")
    text(ax, 3.0, H - 7.2, "LEARNOVA", size=46, color=INK, weight="bold")
    text(ax, 3.2, H - 12.1, "An intelligent academic workload and assignment prioritisation system",
         size=18.5, color=TEAL_DARK, weight="bold")
    text(ax, 3.2, H - 16.1, "Hope Omuka and Emmanuel Kiptoo   ·   [School Name], [District], [Region]",
         size=13.5, color=MUTED)
    badge(ax, 60.5, H - 4.4, "LOCAL-FIRST  ·  NO CLOUD", face=TEAL_LIGHT, color=TEAL_DARK, size=11.5)

    # Divider
    rect(ax, 39.9, 5.0, 0.06, 75.0, "#e2e8f0", z=1)

    # Left column ---------------------------------------------------------
    lx, lw = 3.0, 35.0
    text(ax, lx, 78.0, "THE IDEA", size=15.5, color=TEAL, weight="bold")
    wrap_text(
        ax, lx, 74.6, lw,
        "Students are given deadlines, not plans. Learnova reads the assignments in a student's "
        "classes and turns them into a ranked, explainable study plan that respects limited time "
        "and prerequisite work. It also shows how sure it is, and what would change the advice.",
        size=17.0, color=INK,
    )
    badge(ax, lx, 67.6, "ONE SCHOOL COMPUTER  ·  NO CLOUD  ·  SQLITE FILE",
          face=TEAL_LIGHT, color=TEAL_DARK, size=9.5)

    text(ax, lx, 63.4, "FOUR PRESSURES, ONE SCORE", size=15.5, color=TEAL, weight="bold")
    factors = [
        ("Deadline urgency", "35%", "slack before the effective deadline", 0.35, TEAL),
        ("Remaining workload", "30%", "hours of work left, not just task size", 0.30, BLUE),
        ("Dependency impact", "20%", "how much later work is unlocked", 0.20, AMBER),
        ("Bottleneck pressure", "15%", "competition for the same study time", 0.15, "#7c3aed"),
    ]
    y = 58.8
    for label, weight, note, value, colour in factors:
        text(ax, lx, y, label, size=15, color=INK, weight="bold")
        text(ax, lx + lw, y, weight, size=15, color=colour, weight="bold", ha="right")
        rect(ax, lx, y - 1.65, lw, 0.7, "#e2e8f0", z=2)
        rect(ax, lx, y - 1.65, lw * (value / 0.35), 0.7, colour, z=3)
        text(ax, lx, y - 2.65, note, size=12.0, color=MUTED)
        y -= 4.6

    text(ax, lx, 38.4, "HOW THE PLAN IS BUILT", size=15.5, color=TEAL, weight="bold")
    steps = [
        ("1", "Ingest", "tasks, progress,\navailability"),
        ("2", "Inherit", "deadlines pulled\nbackwards"),
        ("3", "Score", "urgency, workload,\ndependency, bottleneck"),
        ("4", "Rank", "deadline windows,\nthen score"),
        ("5", "Schedule", "chunked, admission-\ncontrolled sessions"),
        ("6", "Explain", "reasons, confidence,\nwhat would flip it"),
    ]
    for i, (num, name, desc) in enumerate(steps):
        col = i % 3
        row = i // 3
        x = lx + col * 11.75
        yb = 31.0 - row * 6.8
        box(ax, x, yb, 10.9, 5.8, face=WASH, edge="none", radius=0.7)
        text(ax, x + 0.9, yb + 4.9, num, size=12, color=TEAL, weight="bold")
        text(ax, x + 2.2, yb + 4.7, name, size=14.5, color=INK, weight="bold")
        text(ax, x + 1.0, yb + 2.9, desc, size=10.6, color=MUTED, linespacing=1.25)

    text(ax, lx, 17.0, "WHY IT IS DIFFERENT", size=15.5, color=TEAL, weight="bold")
    bullets(
        ax, lx, 13.4, lw,
        [
            "Prerequisites move earlier when later work would otherwise be late.",
            "Impossible work is reported, not hidden inside a pretty plan.",
            "Every recommendation shows its factors, its confidence and what would change it.",
        ],
        size=14.2, gap=0.35,
    )

    # Right column --------------------------------------------------------
    rx, rw = 42.4, 34.8
    screenshot_frame(ax, rx, 55.6, 34.8, 23.2, SHOTS / "student_priority.jpeg",
                     "The student plan: rank, score and the reason behind it.")
    text(ax, rx, 51.4, "THE PRIORITY SCORE", size=15.5, color=TEAL, weight="bold")
    box(ax, rx, 40.6, rw, 9.2, face=TEAL_LIGHT, edge="none", radius=0.8)
    text(ax, rx + rw / 2, 46.5, "P = 100 × [0.35U + 0.30W + 0.20D + 0.15B]",
         size=16.0, color=TEAL_DARK, weight="bold", ha="center")
    text(ax, rx + rw / 2, 42.8, "0–100  ·  every factor shown  ·  every reason written out",
         size=10.6, color=TEAL_DARK, ha="center")

    text(ax, rx, 37.2, "WHAT THE STUDENT SEES", size=15.5, color=TEAL, weight="bold")
    bullets(
        ax, rx, 33.6, rw,
        [
            "The next task, its score and its deadline.",
            "The factor that pushed it up, in points and in words.",
            "A warning when the plan is infeasible, instead of a false promise.",
        ],
        size=14.4, gap=0.35,
    )

    box(ax, rx, 14.4, rw, 9.8, face=WASH, edge="none", radius=0.8)
    text(ax, rx + 1.5, 21.8, "THE EVIDENCE, IN ONE LINE", size=11.5, color=TEAL, weight="bold")
    text(ax, rx + 1.5, 18.6, "Same on-time rate.", size=15.5, color=INK, weight="bold")
    text(ax, rx + 1.5, 15.9, "No blocked first recommendations.  0% vs 47.7%.",
         size=13.3, color=RED, weight="bold")
    text(ax, rx + rw - 1.4, 15.0, "Panel 3 →", size=10.5, color=MUTED, ha="right")

    footer(ax, W2,
           "Learnova  ·  KSEF 2026  ·  demo: teacher@learnova.local / password123",
           "PANEL 2 OF 3")
    return fig


# --------------------------------------------------------------------------- panel 3
def comparison_rows(ax, x, y_top, width, rows):
    """Draw three labelled paired bars with large type."""
    y = y_top
    bar_x = x + 13.0
    bar_w = width - 13.0 - 3.4
    for label, lv, edf in rows:
        text(ax, x, y + 0.2, label, size=14.5, color=INK, weight="bold")
        rect(ax, bar_x, y + 0.5, bar_w, 1.0, "#e2e8f0", z=1)
        rect(ax, bar_x, y + 0.5, bar_w * lv / 100, 1.0, TEAL, z=2)
        rect(ax, bar_x, y - 0.85, bar_w, 0.8, "#e2e8f0", z=1)
        rect(ax, bar_x, y - 0.85, bar_w * edf / 100, 0.8, "#94a3b8", z=2)
        text(ax, bar_x + bar_w + 0.6, y + 0.55, f"{lv:.0f}%", size=13.5, color=TEAL,
             weight="bold", va="bottom")
        text(ax, bar_x + bar_w + 0.6, y - 0.85, f"{edf:.0f}%", size=12.5, color=MUTED, va="bottom")
        y -= 7.2
    return y


def panel_three():
    fig, ax = new_panel(W3, H)
    rect(ax, 0, H - 13, W3, 13, TEAL)
    text(ax, 2.2, H - 4.3, "03  ·  THE EVIDENCE", size=17, color=TEAL_LIGHT, weight="bold")
    text(ax, 2.2, H - 9.4, "It works, and we measured it", size=29, color="white", weight="bold")

    cards = [
        (2.2, 73.4, "93.5%", "on-time completion", "EDF 92.7%  ·  p = 0.337", TEAL),
        (20.8, 73.4, "0%", "blocked first picks", "EDF 47.7%  ·  p < 0.001", RED),
        (2.2, 59.8, "75%", "in the dependency case", "EDF 50.0%  ·  fixed scenario", BLUE),
        (20.8, 59.8, "3.3 ms", "to analyse a plan", "45 ms with 160 tasks", AMBER),
    ]
    for x, y, number, label, note, colour in cards:
        box(ax, x, y, 17.0, 11.4, face=WASH, edge="none", radius=0.9)
        rect(ax, x, y + 10.85, 17.0, 0.55, colour, z=2)
        text(ax, x + 1.3, y + 9.4, number, size=44, color=colour, weight="bold", va="top")
        text(ax, x + 1.3, y + 5.9, label, size=15.2, color=INK, weight="bold", va="top")
        text(ax, x + 1.3, y + 1.3, note, size=12.0, color=MUTED, va="top")

    text(ax, 2.2, 54.6, "WHAT IT MEANS", size=15.5, color=TEAL, weight="bold")
    bullets(
        ax, 2.2, 50.8, 35.6,
        [
            "A deadline list is a strong baseline for raw punctuality. We say so.",
            "The real gain is decision quality: the first recommendation can always be started.",
            "Inheritance protects the chain when the prerequisite is the bottleneck.",
        ],
        size=14.4, gap=0.35,
    )

    text(ax, 2.2, 37.4, "THE COMPARISON", size=15.5, color=TEAL, weight="bold")
    # legend
    rect(ax, 24.0, 37.0, 1.2, 1.2, TEAL, z=2)
    text(ax, 25.7, 37.0, "Learnova", size=10.5, color=INK)
    rect(ax, 31.8, 37.0, 1.2, 1.2, "#94a3b8", z=2)
    text(ax, 33.5, 37.0, "EDF", size=10.5, color=INK)

    comparison_rows(ax, 2.2, 31.8, 35.6, [
        ("On-time completion", 93.5, 92.7),
        ("Startable first recommendation", 100.0, 52.3),
        ("Dependency scenario", 75.0, 50.0),
    ])
    text(ax, 2.2, 12.0, "Synthetic workloads · fixed seeds · 44 paired runs · paired t-tests",
         size=10.8, color=MUTED)
    if 0 in CLOSED and 60 in CLOSED:
        zero, sixty = CLOSED[0], CLOSED[60]
        text(ax, 2.2, 9.2,
             f"Term simulation: {pct1(zero['onTimeLearnova'])} vs {pct1(zero['onTimeEdf'])} on time with no blocked cost,",
             size=10.8, color=MUTED)
        text(ax, 2.2, 6.6,
             f"{pct1(sixty['onTimeLearnova'])} vs {pct1(sixty['onTimeEdf'])} when a blocked start costs an hour.",
             size=10.8, color=MUTED)
    text(ax, 2.2, 4.2, "The evaluation measures the scheduling rule, not changes in real grades.",
         size=10.8, color=MUTED, style="italic")

    footer(ax, W3,
           "Full report, logbook and data in the project package",
           "PANEL 3 OF 3")
    return fig


def build():
    figs = [panel_one(), panel_two(), panel_three()]

    pdf_path = BASE / "06_display_board.pdf"
    with PdfPages(pdf_path) as pdf:
        for fig in figs:
            pdf.savefig(fig, facecolor=PAPER)
            plt.close(fig)
    print("wrote", pdf_path)

    preview_dir = Path("/tmp/opencode/board_preview")
    preview_dir.mkdir(parents=True, exist_ok=True)
    for index, name in enumerate(("panel1", "panel2", "panel3"), start=1):
        fig = [panel_one, panel_two, panel_three][index - 1]()
        fig.savefig(preview_dir / f"{name}.png", dpi=55, facecolor=PAPER)
        plt.close(fig)
    print("previews in", preview_dir)


if __name__ == "__main__":
    build()
