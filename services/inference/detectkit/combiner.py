"""Ensemble combiner.

Two modes:
* fitted  - logistic regression over raw component features, fitted on the
            validation split by ml/train/fit_combiner.py (coef/intercept are
            already folded back to raw feature space, so no scaler is needed);
* default - weighted average of sigmoid(feature) over the `*_logit` features,
            used before a combiner has been fitted, or when a component that
            the fitted model needs is unavailable at runtime.
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path

from .mathutil import is_finite, sigmoid


@dataclass
class Combiner:
    features: list[str]
    coef: list[float] | None = None
    intercept: float = 0.0
    weights: dict[str, float] | None = None
    low: float = 0.35
    high: float = 0.65
    version: str = "0.1.0"
    meta: dict = field(default_factory=dict)

    @property
    def fitted(self) -> bool:
        return self.coef is not None

    @classmethod
    def load(cls, path: str | Path) -> "Combiner":
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        known = {f for f in cls.__dataclass_fields__}
        return cls(**{k: v for k, v in data.items() if k in known})

    def save(self, path: str | Path) -> None:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(asdict(self), indent=2), encoding="utf-8")

    def _fallback_weights(self) -> dict[str, float]:
        if self.weights:
            return self.weights
        return {f: 1.0 for f in self.features if f.endswith("_logit")}

    def predict(self, feats: dict[str, float]) -> float:
        if self.fitted and all(f in feats and is_finite(feats[f]) for f in self.features):
            z = self.intercept + sum(c * float(feats[f]) for c, f in zip(self.coef, self.features))
            return sigmoid(z)
        weights = {f: w for f, w in self._fallback_weights().items() if f in feats and is_finite(feats[f])}
        if not weights:
            # last resort: any logit feature that is present
            weights = {f: 1.0 for f, v in feats.items() if f.endswith("_logit") and is_finite(v)}
        if not weights:
            raise ValueError("no component features available to combine")
        total = sum(weights.values())
        return sum(w * sigmoid(float(feats[f])) for f, w in weights.items()) / total

    def mode(self, feats: dict[str, float]) -> str:
        if self.fitted and all(f in feats and is_finite(feats[f]) for f in self.features):
            return "fitted"
        return "weighted-average"
