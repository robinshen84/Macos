from __future__ import annotations

import cv2
import numpy as np

try:  # optional contrib
    import cv2.xphoto as xphoto  # type: ignore
except Exception:  # pragma: no cover
    xphoto = None


def _feather_alpha(mask_gray: np.ndarray, feather: int) -> np.ndarray:
    if feather <= 0:
        return (mask_gray > 0).astype(np.float32)
    m = (mask_gray > 0).astype(np.uint8) * 255
    # 距离变换作为边缘权重，使边界更自然
    dist = cv2.distanceTransform(255 - m, distanceType=cv2.DIST_L2, maskSize=3)
    dist = dist / (dist.max() + 1e-6)
    blur = cv2.GaussianBlur(m, (0, 0), sigmaX=feather, sigmaY=feather)
    norm = np.maximum(blur.astype(np.float32) / 255.0, (1.0 - dist))
    return np.clip(norm, 0.0, 1.0)


def inpaint_image(
    bgr_src: np.ndarray,
    mask_gray: np.ndarray,
    radius: int = 3,
    method: str = "telea",
    dilate: int = 1,
    feather: int = 3,
) -> np.ndarray:
    """Inpaint with options and feathered blending to preserve style.

    method: "telea" | "ns" | "mixed". "mixed" runs both and chooses by local variance.
    dilate: morphology dilate iterations on mask to improve edge transition.
    feather: Gaussian sigma (px) to alpha-blend inpainted result with original.
    """
    mask_bin = (mask_gray > 0).astype(np.uint8)
    if dilate > 0:
        kernel = np.ones((3, 3), np.uint8)
        mask_bin = cv2.dilate(mask_bin, kernel, iterations=int(dilate))

    # xphoto FSR methods (if available)
    if method in ("fsr_fast", "fsr_best") and xphoto is not None:
        algo_flag = xphoto.INPAINT_FSR_FAST if method == "fsr_fast" else xphoto.INPAINT_FSR_BEST
        out_raw = xphoto.inpaint(bgr_src, (mask_bin * 255).astype(np.uint8), algo_flag)
    else:
        telea = cv2.inpaint(bgr_src, mask_bin, radius, cv2.INPAINT_TELEA)
        if method == "telea":
            out_raw = telea
        elif method == "ns":
            out_raw = cv2.inpaint(bgr_src, mask_bin, radius, cv2.INPAINT_NS)
        else:
            # mixed: choose per-image using a simple variance heuristic
            ns = cv2.inpaint(bgr_src, mask_bin, radius, cv2.INPAINT_NS)
            gray = cv2.cvtColor(bgr_src, cv2.COLOR_BGR2GRAY)
            var = cv2.Laplacian(gray, cv2.CV_32F).var()
            out_raw = ns if var > 50.0 else telea

    if feather <= 0:
        return out_raw

    alpha = _feather_alpha(mask_bin * 255, feather)  # 0..1
    alpha3 = np.dstack([alpha, alpha, alpha])
    blended = (out_raw * alpha3 + bgr_src * (1.0 - alpha3)).astype(np.uint8)
    # 引导滤波，抑制接缝/色带（OpenCV ximgproc 可替换；此处用简单双边滤波）
    try:
        blended = cv2.bilateralFilter(blended, d=5, sigmaColor=25, sigmaSpace=7)
    except Exception:
        pass
    return blended


