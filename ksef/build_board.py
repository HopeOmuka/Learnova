"""Build the three-panel KSEF display board (40 + 80 + 40 cm, 100 cm high).

The layout follows the classic science-fair trifold:

    left panel      centre panel                    right panel
    abstract        project title                   conclusion
    question        materials / procedure           future directions
    hypothesis      results
    background

Each panel is one page of 06_display_board.pdf, ready to print and mount.
"""
import json
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages

from board_helpers import (
    AMBER, BLUE, INK, MUTED, PAPER, RED, TEAL, TEAL_DARK, TEAL_LIGHT, WASH,
    badge, box, bullets, footer, new_panel, rect, screenshot_frame, text, wrap_text,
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


# --------------------------------------------------------------------------- shared
def panel_header(ax, width, kicker, title, band=13, title_size=28):
    rect(ax, 0, H - band, width, band, TEAL)
    text(ax, 2.2, H - 4.3, kicker, size=17, color=TEAL_LIGHT, weight="bold")
    text(ax, 2.2, H - 9.4, title, size=title_size, color="white", weight="bold")


def section(ax, x, y, label, size=18):
    text(ax, x, y, label, size=size, color=TEAL, weight="bold")


def stat_mini(ax, x, y, w, h, number, label, note, colour, number_size=38):
    box(ax, x, y, w, h, face=WASH, edge="none", radius=0.8)
    rect(ax, x, y + h - 0.5, w, 0.5, colour, z=2)
    text(ax, x + 1.2, y + h - 2.2, number, size=number_size, color=colour, weight="bold", va="top")
    text(ax, x + 1.2, y + h - 8.8, label, size=14.5, color=INK, weight="bold", va="top")
    text(ax, x + 1.2, y + 1.1, note, size=11.6, color=MUTED, va="bottom")


def comparison_rows(ax, x, y_top, width, rows, step=5.6):
    """Draw labelled paired bars with large type."""
    y = y_top
    bar_x = x + 12.6
    bar_w = width - 12.6 - 3.4
    for label, lv, edf in rows:
        text(ax, x, y + 0.15, label, size=13.2, color=INK, weight="bold")
        rect(ax, bar_x, y + 0.35, bar_w, 0.9, "#e2e8f0", z=1)
        rect(ax, bar_x, y + 0.35, bar_w * lv / 100, 0.9, TEAL, z=2)
        rect(ax, bar_x, y - 0.8, bar_w, 0.7, "#e2e8f0", z=1)
        rect(ax, bar_x, y - 0.8, bar_w * edf / 100, 0.7, "#94a3b8", z=2)
        text(ax, bar_x + bar_w + 0.5, y + 0.45, f"{lv:.0f}%", size=13.0, color=TEAL,
             weight="bold", va="bottom")
        text(ax, bar_x + bar_w + 0.5, y - 0.8, f"{edf:.0f}%", size=11.8, color=MUTED, va="bottom")
        y -= step
    return y


# --------------------------------------------------------------------------- panel 1
def panel_one():
    fig, ax = new_panel(W1, H)
    panel_header(ax, W1, "01  ·  INTRODUCTION", "The problem & the question")
    x, w = 2.2, 35.6

    section(ax, x, 82.0, "ABSTRACT")
    wrap_text(
        ax, x, 77.8, w,
        "Grade 10 students in Kenya's CBC juggle several assignments at once, and some tasks "
        "depend on others. Usual tools list deadlines but never say what to do first, or show "
        "that the nearest deadline belongs to work that cannot start yet. Learnova turns "
        "deadlines, effort, progress, prerequisites and available study time into a ranked, "
        "explained plan that a student can actually follow.",
        size=16.2, color=INK,
    )

    section(ax, x, 67.6, "RESEARCH QUESTION")
    box(ax, x, 55.0, w, 10.6, face=WASH, edge="none", radius=0.7)
    wrap_text(
        ax, x + 1.3, 63.2, w - 2.6,
        "Can an explainable priority rule that understands prerequisites and limited study "
        "time give a student a plan they can start, without losing punctuality against a "
        "deadline-only list?",
        size=15.6, color=INK,
    )

    section(ax, x, 50.6, "HYPOTHESIS")
    box(ax, x, 38.6, w, 10.4, face=TEAL_LIGHT, edge="none", radius=0.7)
    wrap_text(
        ax, x + 1.3, 46.6, w - 2.6,
        "A dependency-aware, deadline-inheriting rule will keep at least as much work on time "
        "as earliest-deadline-first, and will never rank blocked work first.",
        size=15.6, color=TEAL_DARK,
    )

    section(ax, x, 34.2, "BACKGROUND RESEARCH")
    bullets(
        ax, x, 29.6, w,
        [
            "CBC asks students to plan independently, but a list of due dates is not a plan.",
            "Earliest-deadline-first is optimal for lateness without prerequisites, and blind to them.",
            "Cloud tools assume connectivity; a school computer needs local-first software.",
            "Explaining a recommendation matters as much as making it.",
            "Two modes: Personal (private) and School (admin setup + join approval).",
        ],
        size=14.6, gap=0.55,
    )

    section(ax, x, 14.8, "WHY IT MATTERS")
    bullets(
        ax, x, 10.6, w,
        [
            "Work is missed even when the student is trying.",
            "Teachers see the result, not the collision that caused it.",
        ],
        size=14.6, gap=0.55,
    )

    footer(ax, W1, "Learnova  ·  Hope Omuka & Emmanuel Kiptoo", "PANEL 1 OF 3")
    return fig


# --------------------------------------------------------------------------- panel 2
def panel_two():
    fig, ax = new_panel(W2, H)
    rect(ax, 0, H - 18, W2, 18, WASH)
    rect(ax, 0, H - 18.35, W2, 0.35, TEAL)
    text(ax, 3.0, H - 2.6,
         "KENYA SCIENCE AND ENGINEERING FAIR 2026   ·   COMPUTER SCIENCE / SOFTWARE ENGINEERING",
         size=11.5, color=TEAL, weight="bold")
    text(ax, 3.0, H - 6.8, "LEARNOVA", size=42, color=INK, weight="bold")
    text(ax, 3.2, H - 11.6, "An intelligent academic workload and assignment prioritisation system",
         size=16.5, color=TEAL_DARK, weight="bold")
    text(ax, 3.2, H - 15.6, "Hope Omuka and Emmanuel Kiptoo   ·   Starehe Boys Centre, Starehe, Nairobi",
         size=12.0, color=MUTED)
    badge(ax, 59.5, H - 4.2, "LOCAL-FIRST  ·  NO CLOUD", face=TEAL_LIGHT, color=TEAL_DARK, size=10.5)

    rect(ax, 39.9, 5.0, 0.06, 74.5, "#e2e8f0", z=1)

    # Left column: materials and procedure -----------------------------------
    lx, lw = 3.0, 35.0
    section(ax, lx, 75.0, "MATERIALS (TECHNOLOGIES)")
    bullets(
        ax, lx, 70.6, lw,
        [
            "Node.js 22 + Express 5 for the API",
            "React 19 + Vite for the interface",
            "TypeScript for the shared engine",
            "SQLite (node:sqlite) in one local file",
        ],
        size=13.6, gap=0.25,
    )

    section(ax, lx, 61.4, "PROCEDURE")
    steps = [
        ("1", "Ingest", "tasks, progress,\navailability"),
        ("2", "Inherit", "deadlines pulled\nbackwards"),
        ("3", "Score", "urgency, workload,\ndependency, bottleneck"),
        ("4", "Rank", "deadline windows,\nthen score"),
        ("5", "Schedule", "chunked, admission-\ncontrolled sessions"),
        ("6", "Explain", "plain reasons, confidence,\nwhat would flip it"),
    ]
    for i, (num, name, desc) in enumerate(steps):
        col = i % 2
        row = i // 2
        x = lx + col * 17.6
        yb = 52.2 - row * 8.8
        box(ax, x, yb, 16.4, 7.2, face=WASH, edge="none", radius=0.6)
        text(ax, x + 0.8, yb + 6.1, num, size=12.0, color=TEAL, weight="bold")
        text(ax, x + 2.2, yb + 6.0, name, size=15.0, color=INK, weight="bold")
        text(ax, x + 0.9, yb + 3.9, desc, size=10.8, color=MUTED, linespacing=1.2)

    section(ax, lx, 28.6, "THE PRIORITY SCORE")
    box(ax, lx, 18.2, lw, 9.2, face=TEAL_LIGHT, edge="none", radius=0.8)
    text(ax, lx + lw / 2, 24.2, "P = 100 x [0.35U + 0.30W + 0.20D + 0.15B]",
         size=14.6, color=TEAL_DARK, weight="bold", ha="center")
    text(ax, lx + lw / 2, 20.7, "urgency · workload · dependency · bottleneck",
         size=11.2, color=TEAL_DARK, ha="center")
    text(ax, lx, 14.6, "In the app each check is explained in plain words with real hours.",
         size=11.6, color=MUTED)

    # Right column: results --------------------------------------------------
    rx, rw = 42.4, 34.8
    section(ax, rx, 75.0, "RESULTS")
    stat_mini(ax, rx, 62.6, 16.8, 11.0, "93.5%", "on-time completion", "EDF 92.7%  ·  p = 0.337", TEAL)
    stat_mini(ax, rx + 18.0, 62.6, 16.8, 11.0, "0%", "blocked first picks", "EDF 47.7%  ·  p < 0.001", RED)
    stat_mini(ax, rx, 50.6, 16.8, 11.0, "75%", "dependency case", "EDF 50.0%  ·  fixed scenario", BLUE)
    stat_mini(ax, rx + 18.0, 50.6, 16.8, 11.0, "3.3 ms", "analysis time", "45 ms with 160 tasks", AMBER, number_size=30)

    section(ax, rx, 46.8, "THE COMPARISON")
    rect(ax, rx + 21.6, 46.4, 1.1, 1.1, TEAL, z=2)
    text(ax, rx + 23.1, 46.4, "Learnova", size=10.4, color=INK)
    rect(ax, rx + 28.8, 46.4, 1.1, 1.1, "#94a3b8", z=2)
    text(ax, rx + 30.3, 46.4, "EDF", size=10.4, color=INK)
    comparison_rows(ax, rx, 42.0, rw, [
        ("On-time completion", 93.5, 92.7),
        ("Startable first pick", 100.0, 52.3),
        ("Dependency scenario", 75.0, 50.0),
    ], step=5.6)

    screenshot_frame(ax, rx, 5.0, rw, 22.0, SHOTS / "student_priority.jpeg")

    footer(ax, W2,
           "Learnova  ·  KSEF 2026  ·  demo: teacher@learnova.local / password123",
           "PANEL 2 OF 3")
    return fig


# --------------------------------------------------------------------------- panel 3
def panel_three():
    fig, ax = new_panel(W3, H)
    panel_header(ax, W3, "03  ·  CONCLUSION", "What the evidence says")
    x, w = 2.2, 35.6

    section(ax, x, 82.0, "CONCLUSION")
    bullets(
        ax, x, 77.6, w,
        [
            "A deadline list is a strong baseline for raw punctuality; we say so.",
            "The real gain is decision quality: Learnova never ranks blocked work first (0% vs 47.7%, p < 0.001).",
            "Inheriting deadlines protects a chain when its prerequisite is the bottleneck (75% vs 50%).",
            "A closed-loop term simulation showed the on-time advantage growing with the cost of a blocked start.",
        ],
        size=15.2, gap=0.65,
    )

    section(ax, x, 58.0, "LIMITATIONS")
    bullets(
        ax, x, 53.8, w,
        [
            "Synthetic workloads and simulated students, not a classroom trial.",
            "No formal usability study yet; clarity claims are design arguments.",
            "The scheduler is a greedy heuristic, not an optimal solver.",
        ],
        size=14.6, gap=0.5,
    )

    section(ax, x, 40.0, "FUTURE DIRECTIONS")
    bullets(
        ax, x, 35.8, w,
        [
            "A term-long pilot with two real classes and consent.",
            "Collecting real overrun data to calibrate the confidence model.",
            "A phone-friendly interface and timetable import.",
            "A multi-objective schedule that also considers stress and balance.",
        ],
        size=14.6, gap=0.5,
    )

    box(ax, x, 12.4, w, 12.0, face=TEAL_LIGHT, edge="none", radius=0.8)
    text(ax, x + w / 2, 20.6, "A list tells you what is due.", size=18.0,
         color=TEAL_DARK, weight="bold", ha="center")
    text(ax, x + w / 2, 15.8, "A plan tells you what to do next.", size=18.0,
         color=TEAL_DARK, weight="bold", ha="center")

    text(ax, x, 8.6, "Synthetic evaluation · fixed seeds · paired t-tests",
         size=10.6, color=MUTED)
    text(ax, x, 5.6, "Full report, logbook and data in the project package.",
         size=10.6, color=MUTED, style="italic")

    footer(ax, W3, "Learnova  ·  Hope Omuka & Emmanuel Kiptoo", "PANEL 3 OF 3")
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
