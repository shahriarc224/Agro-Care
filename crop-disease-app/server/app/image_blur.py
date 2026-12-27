"""Blur detection using the variance of a grayscale Laplacian."""

import numpy as np
from PIL import Image

MIN_LAPLACIAN_VARIANCE = 80
ANALYSIS_MAX_SIDE = 640


def is_blurry(image: Image.Image) -> bool:
    gray = image.convert("L")
    gray.thumbnail((ANALYSIS_MAX_SIDE, ANALYSIS_MAX_SIDE), Image.Resampling.LANCZOS)
    if min(gray.size) < 3:
        return True
    pixels = np.asarray(gray, dtype=np.float32)
    laplacian = (
        pixels[:-2, 1:-1] + pixels[2:, 1:-1]
        + pixels[1:-1, :-2] + pixels[1:-1, 2:]
        - 4 * pixels[1:-1, 1:-1]
    )
    return float(laplacian.var()) < MIN_LAPLACIAN_VARIANCE
