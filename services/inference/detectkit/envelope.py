"""Builds the unified response envelope (packages/schema/envelope.schema.json)."""
from __future__ import annotations

VERDICTS = ("real", "ai_generated", "manipulated", "uncertain")


def _clip01(p: float) -> float:
    return min(1.0, max(0.0, float(p)))


def decide(p: float, low: float, high: float, positive: str = "ai_generated") -> str:
    if p >= high:
        return positive
    if p <= low:
        return "real"
    return "uncertain"


def confidence_for(verdict: str, p: float) -> float:
    if verdict == "real":
        return 1.0 - p
    if verdict in ("ai_generated", "manipulated"):
        return p
    return max(p, 1.0 - p)


def build_envelope(
    *,
    model_name: str,
    model_version: str,
    ai_probability: float,
    components: dict[str, float],
    evidence: dict,
    latency_ms: float,
    low: float,
    high: float,
    positive: str = "ai_generated",
    force_uncertain: bool = False,
    error: str | None = None,
) -> dict:
    p = _clip01(ai_probability)
    verdict = "uncertain" if force_uncertain else decide(p, low, high, positive)
    return {
        "verdict": verdict,
        "confidence": round(confidence_for(verdict, p), 4),
        "ai_probability": round(p, 4),
        "thresholds": {"low": round(float(low), 4), "high": round(float(high), 4)},
        "components": {k: round(_clip01(v), 4) for k, v in components.items()},
        "evidence": evidence,
        "model_name": model_name,
        "model_version": model_version,
        "latency_ms": max(0, int(round(latency_ms))),
        "error": error,
    }


def error_envelope(model_name: str, model_version: str, message: str, latency_ms: float = 0) -> dict:
    return {
        "verdict": "uncertain",
        "confidence": 0.0,
        "ai_probability": 0.5,
        "thresholds": {"low": 0.35, "high": 0.65},
        "components": {},
        "evidence": {"type": "none", "notes": [message]},
        "model_name": model_name,
        "model_version": model_version,
        "latency_ms": max(0, int(round(latency_ms))),
        "error": message,
    }
