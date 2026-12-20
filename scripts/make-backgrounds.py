"""Derive the dark-mode page backgrounds from the Learnova wave artwork.

The light artwork is mostly white paper with soft blue shapes. For dark mode we
read its luminance as a mask: white becomes the dark background, the drawn
shapes glow in the brand cyan, and the warm shapes glow coral.

Run from the project root:
    python scripts/make-backgrounds.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

BASE = Path(__file__).resolve().parent.parent
BRAND = BASE / "src" / "assets" / "brand"

BASE_COLOUR = np.array([11, 18, 32], dtype=np.float32)      # #0B1220
CYAN = np.array([5, 191, 219], dtype=np.float32)             # #05BFDB
CORAL = np.array([255, 107, 74], dtype=np.float32)           # #FF6B4A
TOP_GLOW = np.array([10, 77, 104], dtype=np.float32)         # #0A4D68


def darken(source: Path, target: Path) -> None:
    image = Image.open(source).convert("RGB")
    pixels = np.asarray(image).astype(np.float32) / 255.0
    height, width, _ = pixels.shape

    luminance = pixels @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    ink = np.clip(1.0 - luminance, 0.0, 1.0)
    warm = (pixels[..., 0] - pixels[..., 2]) > 0.08
    accent = np.where(warm[..., None], CORAL, CYAN)

    # A soft vertical glow from the top so the page is not flat.
    glow = np.linspace(0.22, 0.0, height, dtype=np.float32)[:, None, None] * (TOP_GLOW - BASE_COLOUR)

    strength = np.clip(ink * 2.4, 0.0, 1.0)[..., None] * 0.45
    out = BASE_COLOUR + glow + (accent - BASE_COLOUR) * strength
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(target, optimize=True)
    print("wrote", target.relative_to(BASE))


if __name__ == "__main__":
    darken(BRAND / "learnova-bg-landscape.png", BRAND / "learnova-bg-landscape-dark.png")
    darken(BRAND / "learnova-bg-portrait.png", BRAND / "learnova-bg-portrait-dark.png")
