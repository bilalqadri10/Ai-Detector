"""Turns a [0,1] activation map into a transparent RGBA PNG overlay (base64)."""
from __future__ import annotations

import base64
import io

import numpy as np
from PIL import Image


def cam_to_rgba(cam: np.ndarray) -> np.ndarray:
    t = np.clip(cam.astype(np.float32), 0.0, 1.0)
    rgba = np.zeros((*t.shape, 4), dtype=np.uint8)
    # yellow (low) -> red (high); transparent where activation is weak
    rgba[..., 0] = 255 - (25 * t).astype(np.uint8)
    rgba[..., 1] = (220 * (1 - t)).astype(np.uint8)
    rgba[..., 2] = 0
    rgba[..., 3] = (210 * np.power(t, 1.5)).astype(np.uint8)
    return rgba


def cam_to_png_b64(cam: np.ndarray) -> str:
    buf = io.BytesIO()
    Image.fromarray(cam_to_rgba(cam), "RGBA").save(buf, "PNG", optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii")
