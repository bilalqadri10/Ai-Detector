"""Deterministic fake detectors for development and UI work (INFERENCE_MODE=stub).

Outputs are derived from a hash of the input so the same content always gets
the same result. Every envelope is clearly labelled as a stub.
"""
from __future__ import annotations

import hashlib
import random
import time

from .envelope import build_envelope
from .textutil import split_sentences, word_count

STUB_NOTE = "Stub mode: this is NOT a real prediction (INFERENCE_MODE=stub)."


def _rng(data: bytes) -> random.Random:
    return random.Random(int.from_bytes(hashlib.sha256(data).digest()[:8], "big"))


class StubText:
    model_name = "stub-text-ensemble"
    version = "0.0.0-stub"
    min_words = 30

    def describe(self) -> dict:
        return {"model_name": self.model_name, "version": self.version, "components": ["roberta", "binoculars"], "mode": "stub"}

    def analyze(self, text: str) -> dict:
        t0 = time.perf_counter()
        if not text or not text.strip():
            raise ValueError("text is empty")
        rng = _rng(text.encode("utf-8"))
        p = rng.random()
        comps = {"roberta": min(1, max(0, p + rng.uniform(-0.15, 0.15))), "binoculars": min(1, max(0, p + rng.uniform(-0.25, 0.25)))}
        spans = [{"start": s, "end": e, "score": round(min(1, max(0, p + rng.uniform(-0.3, 0.3))), 4)} for s, e in split_sentences(text)]
        wc = word_count(text)
        notes = [STUB_NOTE]
        if wc < self.min_words:
            notes.append(f"Text has {wc} words; at least {self.min_words} are needed for a reliable verdict.")
        return build_envelope(
            model_name=self.model_name,
            model_version=self.version,
            ai_probability=p,
            components=comps,
            evidence={"type": "text_spans", "spans": spans, "word_count": wc, "notes": notes},
            latency_ms=(time.perf_counter() - t0) * 1000 + 40,
            low=0.35,
            high=0.65,
            force_uncertain=wc < self.min_words,
        )


class StubImage:
    model_name = "stub-image-ensemble"
    version = "0.0.0-stub"

    def describe(self) -> dict:
        return {"model_name": self.model_name, "version": self.version, "components": ["effnet", "univfd"], "mode": "stub"}

    def analyze(self, data: bytes) -> dict:
        from .image.preprocess import ResizePolicy, load_image
        from .image.heatmap import cam_to_png_b64

        t0 = time.perf_counter()
        img = ResizePolicy()(load_image(data))
        rng = _rng(data)
        p = rng.random()
        comps = {"effnet": min(1, max(0, p + rng.uniform(-0.15, 0.15))), "univfd": min(1, max(0, p + rng.uniform(-0.25, 0.25)))}
        cam = _blob(img.width, img.height, rng)
        return build_envelope(
            model_name=self.model_name,
            model_version=self.version,
            ai_probability=p,
            components=comps,
            evidence={
                "type": "heatmap",
                "method": "grad-cam",
                "source_model": "stub",
                "heatmap_png_b64": cam_to_png_b64(cam),
                "width": img.width,
                "height": img.height,
                "notes": [STUB_NOTE],
            },
            latency_ms=(time.perf_counter() - t0) * 1000 + 60,
            low=0.35,
            high=0.65,
        )


def _blob(w: int, h: int, rng: random.Random):
    import numpy as np

    ys, xs = np.mgrid[0:h, 0:w].astype("float32")
    cam = np.zeros((h, w), dtype="float32")
    for _ in range(rng.randint(1, 3)):
        cx, cy = rng.uniform(0.2, 0.8) * w, rng.uniform(0.2, 0.8) * h
        sigma = rng.uniform(0.08, 0.2) * max(w, h)
        cam += np.exp(-((xs - cx) ** 2 + (ys - cy) ** 2) / (2 * sigma**2))
    return cam / cam.max()
