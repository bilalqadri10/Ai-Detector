"""Image ensemble: EfficientNet-B4 (supervised) + UnivFD (CLIP, generator-agnostic)."""
from __future__ import annotations

import threading
import time

from ..combiner import Combiner
from ..envelope import build_envelope
from ..mathutil import sigmoid
from .heatmap import cam_to_png_b64
from .preprocess import load_image

DEFAULT_IMAGE_COMBINER = Combiner(
    features=["effnet_logit", "univfd_logit"],
    weights={"effnet_logit": 0.5, "univfd_logit": 0.5},
    version="0.1.0",
)


class ImageEnsemble:
    model_name = "image-ensemble"

    def __init__(self, effnet=None, univfd=None, combiner: Combiner | None = None, gradcam: bool = True):
        if effnet is None and univfd is None:
            raise ValueError("image ensemble needs at least one component")
        self.effnet = effnet
        self.univfd = univfd
        self.combiner = combiner or DEFAULT_IMAGE_COMBINER
        self.gradcam = gradcam
        self.version = self.combiner.version
        # Grad-CAM uses hooks + backward on shared modules: serialise requests.
        self._lock = threading.Lock()

    def describe(self) -> dict:
        return {
            "model_name": self.model_name,
            "version": self.version,
            "combiner": "fitted" if self.combiner.fitted else "default-weights",
            "thresholds": {"low": self.combiner.low, "high": self.combiner.high},
            "components": [c.describe() for c in (self.effnet, self.univfd) if c is not None],
        }

    def features(self, img) -> dict[str, float]:
        """Raw component features for a PIL image (used by ml/eval/score.py)."""
        feats = {}
        with self._lock:
            if self.effnet is not None:
                feats["effnet_logit"] = self.effnet.logit(img)
            if self.univfd is not None:
                feats["univfd_logit"] = self.univfd.logit(img)
        return feats

    def analyze(self, data: bytes) -> dict:
        t0 = time.perf_counter()
        img = load_image(data)
        feats: dict[str, float] = {}
        comps: dict[str, float] = {}
        notes: list[str] = []
        evidence = {"type": "heatmap", "method": "grad-cam", "source_model": None, "heatmap_png_b64": None, "notes": notes}
        with self._lock:
            if self.effnet is not None:
                if self.gradcam:
                    lg, cam = self.effnet.logit_and_cam(img)
                    evidence.update(source_model="effnet", heatmap_png_b64=cam_to_png_b64(cam), height=int(cam.shape[0]), width=int(cam.shape[1]))
                else:
                    lg = self.effnet.logit(img)
                feats["effnet_logit"] = lg
                comps["effnet"] = sigmoid(lg)
            else:
                notes.append("No heatmap: the EfficientNet detector is not loaded.")
            if self.univfd is not None:
                lg = self.univfd.logit(img)
                feats["univfd_logit"] = lg
                comps["univfd"] = sigmoid(lg)
            p = self.combiner.predict(feats)
        return build_envelope(
            model_name=self.model_name,
            model_version=self.version,
            ai_probability=p,
            components=comps,
            evidence=evidence,
            latency_ms=(time.perf_counter() - t0) * 1000,
            low=self.combiner.low,
            high=self.combiner.high,
        )
