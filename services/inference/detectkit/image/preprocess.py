"""Image loading, resize policy, augmentations and evaluation perturbations.

Resize policy: generation artefacts live in high frequencies, so images are
NOT squashed to 224x224. The short side is only brought into [min_short,
max_short] (upscaling tiny images such as CIFAKE's 32x32, downscaling huge
photos for latency). Training takes random 224 crops of the result; inference
runs the fully-convolutional EfficientNet on the whole resized image, which
also gives a Grad-CAM map aligned with the full picture.
"""
from __future__ import annotations

import io
import random

import numpy as np
from PIL import Image, ImageFilter, ImageOps

Image.MAX_IMAGE_PIXELS = 64_000_000  # decompression-bomb guard

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def to_rgb(img: Image.Image) -> Image.Image:
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[-1])
        return bg
    return img.convert("RGB")


def load_image(data: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(data))
        img.seek(0)  # first frame of animated images
        img = ImageOps.exif_transpose(img)
        return to_rgb(img)
    except Exception as exc:  # PIL raises many types
        raise ValueError(f"could not decode image: {exc}") from exc


def open_image(path: str) -> Image.Image:
    with Image.open(path) as img:
        img.seek(0)
        return to_rgb(ImageOps.exif_transpose(img))


class ResizePolicy:
    def __init__(self, min_short: int = 224, max_short: int = 512, max_long: int = 1024):
        self.min_short, self.max_short, self.max_long = min_short, max_short, max_long

    def __call__(self, img: Image.Image) -> Image.Image:
        w, h = img.size
        short, long = min(w, h), max(w, h)
        scale = 1.0
        if short < self.min_short:
            scale = self.min_short / short
        elif short > self.max_short:
            scale = self.max_short / short
        if long * scale > self.max_long:
            scale = min(scale, self.max_long / long)
        if abs(scale - 1.0) < 1e-3:
            return img
        return img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.BICUBIC)


class RandomJPEG:
    """Re-encode as JPEG with random quality (robustness to platform recompression)."""

    def __init__(self, p: float = 0.5, quality: tuple[int, int] = (60, 100)):
        self.p, self.quality = p, quality

    def __call__(self, img: Image.Image) -> Image.Image:
        if random.random() >= self.p:
            return img
        return jpeg(img, random.randint(*self.quality))


def jpeg(img: Image.Image, quality: int) -> Image.Image:
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


def to_tensor(img: Image.Image):
    """PIL -> normalised CHW float tensor (same maths as torchvision ToTensor+Normalize)."""
    import torch

    arr = (np.asarray(img, dtype=np.float32) / 255.0 - IMAGENET_MEAN) / IMAGENET_STD
    return torch.from_numpy(arr.transpose(2, 0, 1).copy())


PERTURBATIONS = ("none", "jpeg75", "jpeg50", "resize05", "crop50", "blur1")


def perturb(img: Image.Image, name: str) -> Image.Image:
    """Simulated platform post-processing for the robustness evaluation."""
    if name == "none":
        return img
    if name == "jpeg75":
        return jpeg(img, 75)
    if name == "jpeg50":
        return jpeg(img, 50)
    if name == "resize05":
        return img.resize((max(1, img.width // 2), max(1, img.height // 2)), Image.BICUBIC)
    if name == "crop50":
        w, h = img.size
        return img.crop((w // 4, h // 4, w // 4 + w // 2, h // 4 + h // 2))
    if name == "blur1":
        return img.filter(ImageFilter.GaussianBlur(1.0))
    raise ValueError(f"unknown perturbation {name!r}; choose from {PERTURBATIONS}")
