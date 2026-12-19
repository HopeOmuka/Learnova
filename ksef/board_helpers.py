"""Drawing helpers for the KSEF display board (coordinates in centimetres)."""
import textwrap
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Rectangle, Polygon, FancyArrowPatch

INK = "#102a43"
MUTED = "#52606d"
TEAL = "#0f766e"
TEAL_DARK = "#0b4f4a"
TEAL_LIGHT = "#d9f3ef"
BLUE = "#1d4ed8"
AMBER = "#b45309"
AMBER_LIGHT = "#fef3c7"
RED = "#b91c1c"
RED_LIGHT = "#fee2e2"
PAPER = "#ffffff"
WASH = "#f4f8f9"
LINE = "#cbd5e1"


def new_panel(width_cm, height_cm):
    fig = plt.figure(figsize=(width_cm / 2.54, height_cm / 2.54), dpi=100)
    fig.patch.set_facecolor(PAPER)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, width_cm)
    ax.set_ylim(0, height_cm)
    ax.axis("off")
    return fig, ax


def box(ax, x, y, w, h, face=PAPER, edge="none", lw=0.6, radius=0.7, z=1, alpha=1.0):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle=f"round,pad=0,rounding_size={radius}",
        linewidth=lw, edgecolor=edge, facecolor=face, zorder=z, alpha=alpha,
    )
    ax.add_patch(patch)
    return patch


def rect(ax, x, y, w, h, face, edge="none", lw=0.6, z=1, alpha=1.0):
    ax.add_patch(Rectangle((x, y), w, h, facecolor=face, edgecolor=edge,
                           linewidth=lw, zorder=z, alpha=alpha))


def text(ax, x, y, s, size=24, color=INK, weight="normal", ha="left", va="top",
         style="normal", z=5, rotation=0, linespacing=1.25, family="DejaVu Sans"):
    return ax.text(x, y, s, fontsize=size, color=color, fontweight=weight, ha=ha, va=va,
                   style=style, zorder=z, rotation=rotation, linespacing=linespacing,
                   family=family)


def wrap_text(ax, x, y_top, width_cm, s, size=22, color=INK, weight="normal",
              line_factor=0.50, line_height=1.38, ha="left", style="normal", z=5):
    """Wrap by an estimated character width and draw a multi-line block."""
    chars = max(12, int(width_cm * 28.35 / (size * line_factor)))
    lines = []
    for paragraph in s.split("\n"):
        if not paragraph:
            lines.append("")
            continue
        lines.extend(textwrap.wrap(paragraph, width=chars) or [""])
    step_cm = size * line_height / 28.35
    for i, line in enumerate(lines):
        text(ax, x, y_top - i * step_cm, line, size=size, color=color, weight=weight,
             ha=ha, va="top", style=style, z=z)
    return y_top - len(lines) * step_cm


def bullets(ax, x, y_top, width_cm, items, size=22, gap=0.55, marker="•",
            color=INK, marker_color=TEAL, weight="normal", line_factor=0.50):
    y = y_top
    for item in items:
        text(ax, x, y, marker, size=size, color=marker_color, weight="bold", va="top")
        y = wrap_text(ax, x + 1.0, y, width_cm - 1.0, item, size=size, color=color,
                      weight=weight, line_factor=line_factor)
        y -= gap
    return y


def arrow(ax, x1, y1, x2, y2, color=TEAL, lw=2.0, style="-|>", ms=18, z=4, connectionstyle="arc3"):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle=style, mutation_scale=ms,
                                 linewidth=lw, color=color, zorder=z,
                                 connectionstyle=connectionstyle))


def header(ax, width, height, kicker, title, color=TEAL, band=13):
    rect(ax, 0, height - band, width, band, color, z=1)
    text(ax, 2.2, height - band / 2, kicker, size=20, color=color, weight="bold", va="center")
    text(ax, 2.2, height - band / 2 - 3.4, title, size=38, color="white", weight="bold", va="center")


def footer(ax, width, left, right=""):
    rect(ax, 0, 0, width, 3.2, TEAL_DARK, z=1)
    text(ax, 2.0, 1.6, left, size=13, color="white", va="center")
    if right:
        text(ax, width - 2.0, 1.6, right, size=13, color="white", va="center", ha="right")


def stat_card(ax, x, y, w, h, number, label, note="", accent=TEAL, number_size=64):
    box(ax, x, y, w, h, face=WASH, edge="none", radius=0.9)
    rect(ax, x, y + h - 0.55, w, 0.55, accent, z=2)
    text(ax, x + 1.5, y + h - 3.2, number, size=number_size, color=accent, weight="bold", va="top")
    text(ax, x + 1.5, y + h - 3.2 - number_size / 28.35 * 1.25, label,
         size=17, color=INK, weight="bold", va="top")
    if note:
        text(ax, x + 1.5, y + 1.2, note, size=13, color=MUTED, va="bottom")


def badge(ax, x, y, s, face=TEAL_LIGHT, color=TEAL_DARK, size=15):
    w = len(s) * size * 0.62 / 28.35 + 2.0
    box(ax, x, y, w, 1.6, face=face, edge="none", radius=0.5)
    text(ax, x + w / 2, y + 0.8, s, size=size, color=color, weight="bold", ha="center", va="center")


def screenshot_frame(ax, x, y, w, h, path, caption_text=""):
    box(ax, x - 0.5, y - 0.5, w + 1.0, h + 1.0, face="#e2e8f0", edge="none", radius=0.6)
    img = plt.imread(str(path))
    ax.imshow(img, extent=(x, x + w, y, y + h), zorder=3, aspect="auto")
    if caption_text:
        text(ax, x, y - 1.2, caption_text, size=13, color=MUTED, va="top")


def save(fig, path):
    fig.savefig(path, format="pdf", facecolor=PAPER)
    plt.close(fig)
