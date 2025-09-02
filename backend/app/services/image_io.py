from __future__ import annotations

from pathlib import Path
from typing import Tuple
import io
import base64

import cv2
import numpy as np
from PIL import Image


def load_image_bgr(path: Path) -> np.ndarray:
    img = cv2.imdecode(np.fromfile(str(path), dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f"Failed to read image: {path}")
    return img


def pil_open(path: Path) -> Image.Image:
    with path.open("rb") as f:
        return Image.open(f).convert("RGBA")


def save_png_from_bgr(path: Path, bgr: np.ndarray) -> None:
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    img = Image.fromarray(rgb)
    with path.open("wb") as f:
        img.save(f, format="PNG")


def decode_base64_image_to_gray(mask_base64: str) -> np.ndarray:
    if mask_base64.startswith("data:"):
        mask_base64 = mask_base64.split(",", 1)[1]
    data = base64.b64decode(mask_base64)
    pil_img = Image.open(io.BytesIO(data)).convert("L")
    mask = np.array(pil_img)
    return mask


def image_size(path: Path) -> Tuple[int, int]:
    img = Image.open(path)
    return img.width, img.height


