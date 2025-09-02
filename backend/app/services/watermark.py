from __future__ import annotations

from typing import Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont


def _hex_to_rgb(color_hex: str) -> Tuple[int, int, int]:
    color_hex = color_hex.strip().lstrip('#')
    if len(color_hex) == 3:
        color_hex = ''.join([c * 2 for c in color_hex])
    if len(color_hex) != 6:
        return (255, 255, 255)
    r = int(color_hex[0:2], 16)
    g = int(color_hex[2:4], 16)
    b = int(color_hex[4:6], 16)
    return (r, g, b)


def apply_text_watermark(
    bgr_src: np.ndarray,
    text: str,
    x: int,
    y: int,
    font_path: str,
    font_size: int = 48,
    color_hex: str = "#FFFFFF",
    opacity: float = 0.6,
) -> np.ndarray:
    rgba = cv2.cvtColor(bgr_src, cv2.COLOR_BGR2RGBA)
    base = Image.fromarray(rgba)
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    try:
        font = ImageFont.truetype(font_path, font_size)
    except Exception:
        font = ImageFont.load_default()
    r, g, b = _hex_to_rgb(color_hex)
    a = max(0, min(255, int(255 * opacity)))
    draw.text((x, y), text, font=font, fill=(r, g, b, a))
    merged = Image.alpha_composite(base, overlay)
    out = cv2.cvtColor(np.array(merged), cv2.COLOR_RGBA2BGR)
    return out


