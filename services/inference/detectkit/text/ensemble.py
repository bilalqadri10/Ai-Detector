"""Text ensemble: RoBERTa (supervised) + Binoculars-style (zero-shot), fused by a Combiner.

Evidence: one score per sentence. Each sentence is scored by RoBERTa on a
3-sentence window centred on it (more context than the sentence alone), blended
with the relative token-likelihood signal from the Binoculars observer.
"""
from __future__ import annotations

import threading
import time

from ..combiner import Combiner
from ..envelope import build_envelope
from ..mathutil import sigmoid
from ..textutil import split_sentences, word_count

DEFAULT_TEXT_COMBINER = Combiner(
    features=["roberta_logit", "bino_logit"],
    weights={"roberta_logit": 0.6, "bino_logit": 0.4},
    version="0.1.0",
)


class TextEnsemble:
    model_name = "text-ensemble"

    def __init__(self, roberta=None, binoculars=None, combiner: Combiner | None = None, min_words: int = 30, max_span_sentences: int = 40):
        if roberta is None and binoculars is None:
            raise ValueError("text ensemble needs at least one component")
        self.roberta = roberta
        self.binoculars = binoculars
        self.combiner = combiner or DEFAULT_TEXT_COMBINER
        self.min_words = min_words
        self.max_span_sentences = max_span_sentences
        self.version = self.combiner.version
        self._lock = threading.Lock()

    def describe(self) -> dict:
        return {
            "model_name": self.model_name,
            "version": self.version,
            "combiner": "fitted" if self.combiner.fitted else "default-weights",
            "thresholds": {"low": self.combiner.low, "high": self.combiner.high},
            "components": [c.describe() for c in (self.roberta, self.binoculars) if c is not None],
        }

    # ---- features only (used by ml/eval/score.py) -------------------------
    def _features(self, text: str):
        feats: dict[str, float] = {}
        comps: dict[str, float] = {}
        bino = None
        if self.roberta is not None:
            lg = self.roberta.score_document(text)
            feats["roberta_logit"] = lg
            comps["roberta"] = sigmoid(lg)
        if self.binoculars is not None:
            bino = self.binoculars.analyze(text)
            if bino is not None:
                feats.update(bino_score=bino.score, bino_logit=bino.logit, burstiness=bino.burstiness)
                comps["binoculars"] = sigmoid(bino.logit)
        return feats, comps, bino

    def features(self, text: str) -> dict[str, float]:
        with self._lock:
            return self._features(text)[0]

    # ---- full analysis -----------------------------------------------------
    def analyze(self, text: str) -> dict:
        t0 = time.perf_counter()
        if not text or not text.strip():
            raise ValueError("text is empty")
        notes: list[str] = []
        with self._lock:
            feats, comps, bino = self._features(text)
            if self.binoculars is not None and bino is None:
                notes.append("Zero-shot detector skipped: text too short.")
            p = self.combiner.predict(feats)
            spans = self._spans(text, bino, notes)
        wc = word_count(text)
        short = wc < self.min_words
        if short:
            notes.append(f"Text has {wc} words; at least {self.min_words} are needed for a reliable verdict.")
        return build_envelope(
            model_name=self.model_name,
            model_version=self.version,
            ai_probability=p,
            components=comps,
            evidence={"type": "text_spans", "spans": spans, "word_count": wc, "notes": notes},
            latency_ms=(time.perf_counter() - t0) * 1000,
            low=self.combiner.low,
            high=self.combiner.high,
            force_uncertain=short,
        )

    def _spans(self, text: str, bino, notes: list[str]) -> list[dict]:
        sents = split_sentences(text)
        if not sents:
            return []
        if len(sents) > self.max_span_sentences:
            notes.append(f"Sentence-level evidence covers the first {self.max_span_sentences} of {len(sents)} sentences.")
            sents = sents[: self.max_span_sentences]

        rob: list[float | None] = [None] * len(sents)
        if self.roberta is not None:
            last = len(sents) - 1
            windows = [text[sents[max(0, i - 1)][0] : sents[min(last, i + 1)][1]] for i in range(len(sents))]
            rob = [sigmoid(v) for v in self.roberta.logits(windows)]
        rel = bino.sentence_scores(sents) if bino is not None else [None] * len(sents)

        spans = []
        for (s, e), r, b in zip(sents, rob, rel):
            if r is not None and b is not None:
                score = 0.7 * r + 0.3 * b
            elif r is not None:
                score = r
            elif b is not None:
                score = b
            else:
                continue
            spans.append({"start": s, "end": e, "score": round(float(score), 4)})
        return spans
