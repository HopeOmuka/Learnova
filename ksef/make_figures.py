"""Generate monochrome figures for the KSEF report, board and slides."""
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

BASE = Path(__file__).resolve().parent
DATA = json.loads((BASE / "07_evaluation_data" / "evaluation_results.json").read_text())
OUT = BASE / "assets"
OUT.mkdir(exist_ok=True)

plt.rcParams.update({
    "font.family": "serif",
    "font.serif": ["Liberation Serif", "Times New Roman", "DejaVu Serif"],
    "font.size": 10,
    "axes.edgecolor": "#333333",
    "axes.labelcolor": "#111111",
    "text.color": "#111111",
    "xtick.color": "#111111",
    "ytick.color": "#111111",
    "figure.dpi": 200,
})


def save(fig, name: str):
    fig.savefig(OUT / name, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    print("wrote", name)


# --------------------------------------------------------------------------
# Architecture
# --------------------------------------------------------------------------
def architecture():
    fig, ax = plt.subplots(figsize=(7.2, 4.6))
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")

    layers = [
        (78, "Presentation layer", "Student workspace · Teacher reports · Plan explanations"),
        (58, "Application layer", "Authentication · Classes · Assignments · Submissions · API validation"),
        (36, "Workload intelligence engine", "Deadline inheritance · Priority scoring · Scheduler · Risk & replanning"),
        (16, "Data layer", "SQLite: users, classes, tasks, dependencies, availability, runs, history"),
    ]
    for y, title, sub in layers:
        box = FancyBboxPatch((6, y), 88, 15, boxstyle="round,pad=0.3,rounding_size=1.2",
                             linewidth=1.2, edgecolor="#222222", facecolor="#f2f2f2")
        ax.add_patch(box)
        ax.text(50, y + 9.6, title, ha="center", va="center", fontsize=12, fontweight="bold")
        ax.text(50, y + 4.3, sub, ha="center", va="center", fontsize=8.6)

    for y in (73.5, 53.5, 31.3):
        arrow = FancyArrowPatch((50, y), (50, y - 4.2), arrowstyle="-|>", mutation_scale=12,
                                linewidth=1.1, color="#222222")
        ax.add_patch(arrow)
    ax.text(52, 75.2, "HTTPS / REST", fontsize=7.5, ha="left")
    ax.text(52, 55.2, "validated workload data", fontsize=7.5, ha="left")
    ax.text(52, 33.0, "schedule + explanations", fontsize=7.5, ha="left")

    ax.text(6, 94, "Layered modular monolith", fontsize=12, fontweight="bold", ha="left")
    ax.text(6, 7.8, "Security, validation, logging, error handling and automated tests apply across all layers.",
            fontsize=7.8, style="italic")
    save(fig, "fig1_architecture.png")


# --------------------------------------------------------------------------
# Engine pipeline
# --------------------------------------------------------------------------
def pipeline():
    fig, ax = plt.subplots(figsize=(7.4, 2.1))
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 30)
    ax.axis("off")
    steps = [
        ("1. Ingest", "tasks, progress,\ndeadlines, availability"),
        ("2. Inherit", "effective deadlines\nfor prerequisites"),
        ("3. Score", "urgency, workload,\ndependency, bottleneck"),
        ("4. Rank", "deadline window,\nscore, topology"),
        ("5. Schedule", "chunked, admission-\ncontrolled sessions"),
        ("6. Explain", "reasons, risks,\nreplanning diff"),
    ]
    width = 14.2
    gap = 2.6
    for i, (title, sub) in enumerate(steps):
        x = 2 + i * (width + gap)
        box = FancyBboxPatch((x, 7), width, 15, boxstyle="round,pad=0.25,rounding_size=0.8",
                             linewidth=1.0, edgecolor="#222222", facecolor="#f4f4f4")
        ax.add_patch(box)
        ax.text(x + width / 2, 18.4, title, ha="center", va="center", fontsize=8.6, fontweight="bold")
        ax.text(x + width / 2, 12.2, sub, ha="center", va="center", fontsize=6.7)
        if i < len(steps) - 1:
            ax.annotate("", xy=(x + width + gap - 0.4, 14.5), xytext=(x + width + 0.4, 14.5),
                        arrowprops=dict(arrowstyle="-|>", color="#222222", lw=1.0, mutation_scale=9))
    save(fig, "fig2_pipeline.png")


# --------------------------------------------------------------------------
# Fixed scenario comparison
# --------------------------------------------------------------------------
def fixed_scenarios():
    results = DATA["results"]
    names = [r["scenario"]["name"].replace(" ", "\n", 1) for r in results]
    learnova = [r["learnova"]["onTimeRate"] * 100 for r in results]
    edf = [r["edf"]["onTimeRate"] * 100 for r in results]
    y = range(len(names))
    height = 0.36
    fig, ax = plt.subplots(figsize=(6.8, 3.6))
    ax.barh([i + height / 2 for i in y], learnova, height, label="Learnova",
            color="#3a3a3a", edgecolor="#111111")
    ax.barh([i - height / 2 for i in y], edf, height, label="EDF baseline",
            color="#d0d0d0", edgecolor="#111111", hatch="//")
    ax.set_yticks(list(y))
    ax.set_yticklabels(names, fontsize=8.4)
    ax.set_xlim(0, 108)
    ax.set_xlabel("Tasks completed before their own deadline (%)")
    ax.legend(frameon=False, loc="lower right", fontsize=8.4)
    ax.grid(axis="x", color="#dddddd", linewidth=0.6)
    ax.set_axisbelow(True)
    for spine in ("top", "right"):
        ax.spines[spine].set_visible(False)
    for i, value in enumerate(learnova):
        ax.text(value + 1.5, i + height / 2, f"{value:.0f}", va="center", fontsize=7.6)
    for i, value in enumerate(edf):
        ax.text(value + 1.5, i - height / 2, f"{value:.0f}", va="center", fontsize=7.6)
    save(fig, "fig3_fixed_scenarios.png")


# --------------------------------------------------------------------------
# Main comparison: on-time vs startable recommendation
# --------------------------------------------------------------------------
def main_metrics():
    agg = DATA["aggregate"]
    fig, axes = plt.subplots(1, 2, figsize=(6.8, 3.2))
    labels = ["Learnova", "EDF"]
    colors = ["#3a3a3a", "#d0d0d0"]

    ax = axes[0]
    values = [agg["learnovaOnTimeRate"] * 100, agg["edfOnTimeRate"] * 100]
    bars = ax.bar(labels, values, color=colors, edgecolor="#111111", width=0.55)
    ax.set_ylim(0, 108)
    ax.set_ylabel("On-time rate (%)")
    ax.set_title("(a) Work completed on time", fontsize=9.6)
    for bar, value in zip(bars, values):
        ax.text(bar.get_x() + bar.get_width() / 2, value + 1.8, f"{value:.1f}%", ha="center", fontsize=8.4)

    ax = axes[1]
    values = [(1 - agg["learnovaBlockedRate"]) * 100, (1 - agg["edfBlockedRate"]) * 100]
    bars = ax.bar(labels, values, color=colors, edgecolor="#111111", width=0.55)
    ax.set_ylim(0, 108)
    ax.set_ylabel("Startable first pick (%)")
    ax.set_title("(b) First recommendation can be started", fontsize=9.6)
    for bar, value in zip(bars, values):
        ax.text(bar.get_x() + bar.get_width() / 2, value + 1.8, f"{value:.1f}%", ha="center", fontsize=8.4)

    for ax in axes:
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        ax.grid(axis="y", color="#dddddd", linewidth=0.6)
        ax.set_axisbelow(True)
    fig.tight_layout()
    save(fig, "fig4_main_metrics.png")


# --------------------------------------------------------------------------
# Scalability
# --------------------------------------------------------------------------
def scalability():
    # The JSON suite does not include scalability; read the CSV next to it.
    rows = []
    csv_path = BASE / "07_evaluation_data" / "scalability.csv"
    for line in csv_path.read_text().strip().splitlines()[1:]:
        tasks, learnova, edf = line.split(",")
        rows.append((int(tasks), float(learnova), float(edf)))
    fig, ax = plt.subplots(figsize=(5.6, 3.2))
    ax.plot([r[0] for r in rows], [r[1] for r in rows], marker="o", color="#222222",
            linewidth=1.6, label="Learnova")
    ax.plot([r[0] for r in rows], [r[2] for r in rows], marker="s", color="#888888",
            linewidth=1.3, linestyle="--", label="EDF baseline")
    ax.set_xlabel("Number of active tasks")
    ax.set_ylabel("Median analysis time (ms)")
    ax.set_xscale("log")
    ax.set_xticks([r[0] for r in rows])
    ax.set_xticklabels([str(r[0]) for r in rows])
    ax.grid(color="#dddddd", linewidth=0.6)
    ax.legend(frameon=False, fontsize=8.4)
    for spine in ("top", "right"):
        ax.spines[spine].set_visible(False)
    save(fig, "fig5_scalability.png")


# --------------------------------------------------------------------------
# Weight sensitivity
# --------------------------------------------------------------------------
def sensitivity():
    rows = []
    csv_path = BASE / "07_evaluation_data" / "weight_sensitivity.csv"
    lines = csv_path.read_text().strip().splitlines()
    for line in lines[1:]:
        parts = line.split(",")
        rows.append((parts[0], float(parts[5]) * 100))
    fig, ax = plt.subplots(figsize=(6.4, 2.9))
    names = [r[0] for r in rows]
    values = [r[1] for r in rows]
    bars = ax.bar(range(len(rows)), values, color=["#3a3a3a" if "Balanced" in n else "#bdbdbd" for n in names],
                  edgecolor="#111111", width=0.6)
    ax.set_xticks(range(len(rows)))
    ax.set_xticklabels(names, rotation=18, ha="right", fontsize=8)
    ax.set_ylim(60, 80)
    ax.set_ylabel("On-time rate (%)")
    for bar, value in zip(bars, values):
        ax.text(bar.get_x() + bar.get_width() / 2, value + 0.35, f"{value:.1f}", ha="center", fontsize=8)
    ax.grid(axis="y", color="#dddddd", linewidth=0.6)
    ax.set_axisbelow(True)
    for spine in ("top", "right"):
        ax.spines[spine].set_visible(False)
    save(fig, "fig6_sensitivity.png")


if __name__ == "__main__":
    architecture()
    pipeline()
    fixed_scenarios()
    main_metrics()
    scalability()
    sensitivity()
