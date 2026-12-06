"""Builds the text/image ensembles from environment variables.

INFERENCE_MODE        stub | real                         (default: stub)
DEVICE                auto | cpu | cuda                   (default: auto)
MODELS_DIR            base dir for relative model paths   (default: ./models)

TEXT_ROBERTA          local dir | HF id | off             (default: openai-community/roberta-base-openai-detector)
TEXT_BINO_OBSERVER    HF id | local dir | off             (default: Qwen/Qwen2.5-0.5B)
TEXT_BINO_PERFORMER   HF id | local dir                   (default: Qwen/Qwen2.5-0.5B-Instruct)
TEXT_BINO_THRESHOLD   float, fallback only               (default: 0.9)
TEXT_COMBINER         path to combiner.json               (optional)
TEXT_MIN_WORDS        int                                 (default: 30)
TEXT_ROBERTA_FR       French detector dir | HF id | off   (optional)
TEXT_COMBINER_FR      path to combiner.json               (optional)
TEXT_ROBERTA_ES       Spanish detector dir | HF id | off  (optional)
TEXT_COMBINER_ES      path to combiner.json               (optional)
TEXT_DEFAULT_LANG     language used when unsure           (default: en)

Setting a per-language detector turns on the language router: the document is
identified (after confusable folding) and sent to the matching detector, with
one shared zero-shot component. With none set the text ensemble is unchanged.

IMAGE_EFFNET          checkpoint dir | off                (default: models/image-effnet/current)
IMAGE_UNIVFD_PROBE    probe.pt path | off                 (default: models/image-univfd/current/probe.pt)
IMAGE_UNIVFD_ARCH     open_clip arch override             (optional)
IMAGE_COMBINER        path to combiner.json               (optional)
IMAGE_GRADCAM         1 | 0                               (default: 1)

A component that is switched off, missing, or fails to load is skipped and
reported in /health; an ensemble is created if at least one component loads.
"""
from __future__ import annotations

import logging
import os
import re
from pathlib import Path

from .combiner import Combiner

log = logging.getLogger(__name__)
_HF_ID = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


def _models_dir() -> Path:
    return Path(_env("MODELS_DIR", "models")).resolve()


def resolve_source(value: str, allow_hub: bool = True) -> str | None:
    """local path (absolute, cwd-relative or MODELS_DIR-relative) | HF hub id | None."""
    if not value or value.lower() in ("off", "none", "false", "0"):
        return None
    for candidate in (Path(value), _models_dir() / value, _models_dir().parent / value):
        if candidate.exists():
            return str(candidate.resolve())
    if allow_hub and _HF_ID.match(value) and not value.startswith("models/"):
        return value
    log.warning("model source %r not found; component disabled", value)
    return None


def _load_combiner(var: str) -> Combiner | None:
    src = resolve_source(_env(var), allow_hub=False)
    if not src:
        return None
    try:
        return Combiner.load(src)
    except Exception as exc:  # noqa: BLE001
        log.error("failed to load combiner %s: %s", src, exc)
        return None


class Registry:
    def __init__(self, mode: str, text=None, image=None, errors: dict | None = None):
        self.mode = mode
        self.text = text
        self.image = image
        self.errors = errors or {}

    @classmethod
    def from_env(cls) -> "Registry":
        mode = _env("INFERENCE_MODE", "stub").lower()
        if mode == "stub":
            from .stub import StubImage, StubText

            return cls("stub", StubText(), StubImage())
        if mode != "real":
            raise ValueError(f"INFERENCE_MODE must be 'stub' or 'real', got {mode!r}")
        errors: dict[str, str] = {}
        text = _build_text(errors)
        image = _build_image(errors)
        return cls("real", text, image, errors)

    def describe(self) -> dict:
        return {
            "mode": self.mode,
            "text": self.text.describe() if self.text else None,
            "image": self.image.describe() if self.image else None,
            "errors": self.errors,
        }


def _device():
    from .devices import pick_device

    return pick_device(_env("DEVICE", "auto"))


def _try(errors: dict, key: str, fn):
    try:
        return fn()
    except Exception as exc:  # noqa: BLE001
        log.exception("failed to load %s", key)
        errors[key] = f"{type(exc).__name__}: {exc}"
        return None


def build_text_components(errors: dict | None = None):
    errors = {} if errors is None else errors
    device = _device()
    roberta = bino = None
    src = resolve_source(_env("TEXT_ROBERTA", "openai-community/roberta-base-openai-detector"))
    if src:
        from .text.roberta import RobertaDetector

        roberta = _try(errors, "text.roberta", lambda: RobertaDetector(src, device))
    obs = resolve_source(_env("TEXT_BINO_OBSERVER", "Qwen/Qwen2.5-0.5B"))
    perf = resolve_source(_env("TEXT_BINO_PERFORMER", "Qwen/Qwen2.5-0.5B-Instruct"))
    if obs and perf:
        from .text.binoculars import BinocularsSmall

        thr = float(_env("TEXT_BINO_THRESHOLD", "0.9"))
        bino = _try(errors, "text.binoculars", lambda: BinocularsSmall(obs, perf, device, threshold=thr))
    return roberta, bino


def _build_text(errors: dict):
    roberta, bino = build_text_components(errors)
    if roberta is None and bino is None:
        errors.setdefault("text", "no text component could be loaded")
        return None
    from .text.ensemble import TextEnsemble

    min_words = int(_env("TEXT_MIN_WORDS", "30"))
    english = TextEnsemble(roberta, bino, _load_combiner("TEXT_COMBINER"), min_words=min_words)

    # A second language is optional. Binoculars is zero-shot and multilingual,
    # so it is shared rather than loaded twice -- on a 6 GB card a second copy
    # would not fit alongside the rest.
    extra: dict[str, object] = {}
    for lang, var, comb in (("fr", "TEXT_ROBERTA_FR", "TEXT_COMBINER_FR"),
                            ("es", "TEXT_ROBERTA_ES", "TEXT_COMBINER_ES")):
        src = resolve_source(_env(var))
        if not src:
            continue
        from .text.roberta import RobertaDetector

        det = _try(errors, f"text.roberta.{lang}", lambda s=src: RobertaDetector(s, _device()))
        if det is not None:
            extra[lang] = TextEnsemble(det, bino, _load_combiner(comb), min_words=min_words)

    if not extra:
        return english

    from .text.router import LanguageRoutedText

    return LanguageRoutedText({"en": english, **extra}, default=_env("TEXT_DEFAULT_LANG", "en"))


def build_image_components(errors: dict | None = None):
    errors = {} if errors is None else errors
    device = _device()
    effnet = univfd = None
    src = resolve_source(_env("IMAGE_EFFNET", "image-effnet/current"), allow_hub=False)
    if src:
        from .image.effnet import EffNetDetector

        effnet = _try(errors, "image.effnet", lambda: EffNetDetector(src, device))
    probe = resolve_source(_env("IMAGE_UNIVFD_PROBE", "image-univfd/current/probe.pt"), allow_hub=False)
    if probe:
        from .image.univfd import UnivFD

        arch = _env("IMAGE_UNIVFD_ARCH") or None
        univfd = _try(errors, "image.univfd", lambda: UnivFD(probe, device, arch=arch))
    return effnet, univfd


def _build_image(errors: dict):
    effnet, univfd = build_image_components(errors)
    if effnet is None and univfd is None:
        errors.setdefault("image", "no image component could be loaded (train one, or download the UnivFD fc_weights.pth)")
        return None
    from .image.ensemble import ImageEnsemble

    return ImageEnsemble(effnet, univfd, _load_combiner("IMAGE_COMBINER"), gradcam=_env("IMAGE_GRADCAM", "1") != "0")
