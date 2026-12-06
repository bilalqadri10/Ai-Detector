"""Send a document to the detector trained on its language.

A detector fine-tuned on English does not abstain on French -- it answers
confidently and wrongly. Once there is more than one text detector, choosing
between them is part of the pipeline, so it is measured like the rest of it
(ml/eval/language_id.py: 99.85% on 8,000 documents from the two corpora).

Two details matter more than they look:

* **The fold comes first.** Language is identified from the confusable-folded
  text, never the raw text. Every English document the identifier got wrong in
  evaluation was homoglyph-attacked; routing on raw text would hand an attacker
  a way to pick which model judges their document, which is a cheaper attack
  than fooling either model.
* **Binoculars is shared.** It is zero-shot and multilingual, and it is the
  largest thing in memory. One instance serves every language; only the
  supervised detector and the combiner are per-language.
"""
from __future__ import annotations

import threading

from .confusables import fold
from .language import identify


class LanguageRoutedText:
    """Holds one TextEnsemble per language and picks between them."""

    model_name = "text-ensemble"

    def __init__(self, ensembles: dict[str, object], default: str = "en"):
        if not ensembles:
            raise ValueError("language router needs at least one ensemble")
        if default not in ensembles:
            default = next(iter(ensembles))
        self.ensembles = ensembles
        self.default = default
        self.languages = tuple(ensembles)
        self.version = getattr(ensembles[default], "version", "0.0.0")
        # the ensembles share one Binoculars, so only one may run at a time
        self._lock = threading.Lock()

    def route(self, text: str) -> tuple[str, float]:
        """Which language this text will be scored as, and how sure we are."""
        lang, conf = identify(fold(text or ""), self.languages, self.default)
        return (lang if lang in self.ensembles else self.default), conf

    def describe(self) -> dict:
        return {
            "model_name": self.model_name,
            "version": self.version,
            "routing": {
                "languages": list(self.languages),
                "default": self.default,
                "method": "function-word frequency over confusable-folded text",
            },
            "per_language": {lang: e.describe() for lang, e in self.ensembles.items()},
        }

    def features(self, text: str) -> dict[str, float]:
        lang, _ = self.route(text)
        return self.ensembles[lang].features(text)

    def analyze(self, text: str) -> dict:
        lang, conf = self.route(text)
        with self._lock:
            env = self.ensembles[lang].analyze(text)

        ev = env.setdefault("evidence", {})
        ev["language"] = {"detected": lang, "confidence": conf,
                          "routed_to": self.ensembles[lang].version}
        if conf == 0.0 and len(self.ensembles) > 1:
            ev.setdefault("notes", []).append(
                f"Language could not be determined confidently; scored with the "
                f"{self.default} detector. A short or mixed-language passage may "
                f"be judged by the wrong model.")
        return env
