"""Colour figures used only in the presentation slides."""
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

BASE = Path(__file__).resolve().parent
DATA = json.loads((BASE / "07_evaluation_data" / "evaluation_results.json").read_text())
OUT = BASE / "assets"
TEAL = "#0f766e"
GREY = "#cbd5e1"
INK = "#102a43"
MUTED = "#52606d"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 11,
    "axes.edgecolor": "#cbd5e1",
    "axes.labelcolor": INK,
    "text.color": INK,
    "xtick.color": INK,
    "ytick.color": INK,
})


def headline():
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2), dpi=220)
    metrics = [
        ("Work completed on time", 93.5, 92.7, "%"),
        ("First recommendation startable", 100.0, 52.3, "%"),
    ]
    for ax, (title, lv, edf, suffix) in zip(axes, metrics):
        bars = ax.bar(["Learnova", "EDF"], [lv, edf], color=[TEAL, GREY], width=0.55, zorder=3)
        for bar, value in zip(bars, [lv, edf]):
            ax.text(bar.get_x() + bar.get_width() / 2, value + 2, f"{value:.1f}{suffix}",
                    ha="center", va="bottom", fontsize=16, fontweight="bold",
                    color=TEAL if value == lv else MUTED)
        ax.set_title(title, fontsize=15, fontweight="bold", pad=14)
        ax.set_ylim(0, 112)
        ax.set_yticks([])
        ax.spines[["top", "right", "left"]].set_visible(False)
        ax.tick_params(axis="x", length=0, labelsize=13)
        ax.grid(axis="y", color="#e2e8f0", linewidth=0.8, zorder=0)
    fig.tight_layout(pad=1.2)
    fig.savefig(OUT / "slide_headline.png", transparent=True, bbox_inches="tight")
    plt.close(fig)


def scenarios():
    names = {
        "normal": "Normal week",
        "congestion": "Congestion",
        "dependency": "Dependency",
        "limited": "Limited time",
        "change": "Unexpected change",
        "large": "Large load",
    }
    rows = [r for r in DATA["results"] if r["scenario"]["id"] in names]
    labels = [names[r["scenario"]["id"]] for r in rows]
    lv = [r["learnova"]["onTimeRate"] * 100 for r in rows]
    edf = [r["edf"]["onTimeRate"] * 100 for r in rows]
    x = np.arange(len(labels))
    fig, ax = plt.subplots(figsize=(11, 4.4), dpi=220)
    width = 0.36
    ax.bar(x - width / 2, lv, width, color=TEAL, label="Learnova", zorder=3)
    ax.bar(x + width / 2, edf, width, color=GREY, label="EDF", zorder=3)
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontsize=11)
    ax.set_ylim(0, 112)
    ax.set_yticks([0, 25, 50, 75, 100])
    ax.set_ylabel("Tasks on time (%)", fontsize=11)
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(axis="y", color="#e2e8f0", linewidth=0.8, zorder=0)
    ax.legend(frameon=False, ncol=2, loc="upper right", fontsize=11)
    fig.tight_layout()
    fig.savefig(OUT / "slide_scenarios.png", transparent=True, bbox_inches="tight")
    plt.close(fig)


def sensitivity():
    lines = (BASE / "07_evaluation_data" / "weight_sensitivity.csv").read_text().strip().splitlines()[1:]
    labels, values = [], []
    for line in lines:
        parts = line.split(",")
        labels.append(parts[0].replace("_", " ").title())
        values.append(float(parts[5]) * 100)
    fig, ax = plt.subplots(figsize=(8.4, 3.6), dpi=220)
    y = np.arange(len(labels))[::-1]
    ax.barh(y, values, color=[TEAL if v == max(values) else "#94a3b8" for v in values], height=0.58, zorder=3)
    for yi, value in zip(y, values):
        ax.text(value + 0.15, yi, f"{value:.1f}%", va="center", fontsize=11, color=INK, fontweight="bold")
    ax.set_yticks(y)
    ax.set_yticklabels(labels, fontsize=10)
    ax.set_xlim(70, 76)
    ax.set_xlabel("On-time completion in congested workloads (%)", fontsize=10)
    ax.spines[["top", "right", "left"]].set_visible(False)
    ax.tick_params(axis="y", length=0)
    ax.grid(axis="x", color="#e2e8f0", linewidth=0.8, zorder=0)
    fig.tight_layout()
    fig.savefig(OUT / "slide_sensitivity.png", transparent=True, bbox_inches="tight")
    plt.close(fig)


def scalability():
    lines = (BASE / "07_evaluation_data" / "scalability.csv").read_text().strip().splitlines()[1:]
    tasks, lv, edf = [], [], []
    for line in lines:
        a, b, c = line.split(",")
        tasks.append(int(a)); lv.append(float(b)); edf.append(float(c))
    fig, ax = plt.subplots(figsize=(7.4, 3.8), dpi=220)
    ax.plot(tasks, lv, marker="o", color=TEAL, linewidth=2.5, markersize=6, label="Learnova")
    ax.plot(tasks, edf, marker="o", color="#94a3b8", linewidth=2.2, markersize=5, label="EDF")
    ax.set_xlabel("Active tasks", fontsize=11)
    ax.set_ylabel("Median analysis time (ms)", fontsize=11)
    ax.set_xticks(tasks)
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(color="#e2e8f0", linewidth=0.8)
    ax.legend(frameon=False, fontsize=11)
    fig.tight_layout()
    fig.savefig(OUT / "slide_scalability.png", transparent=True, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    headline()
    scenarios()
    sensitivity()
    scalability()
    print("wrote slide figures")
