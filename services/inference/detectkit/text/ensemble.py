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


#: A document is reported as mixed when enough of its sentences score as AI and
#: at least one does so strongly. The document-level detector reads the whole
#: text at once, so a long human passage can dilute a short machine-written one
#: to nothing: on half-human/half-AI documents built from the test split it
#: cleared 8% of them outright as "real".
#:
#: Tuned on those documents (ml/eval/mixed_documents.py, n=240). These three
#: conditions flag every mixed document and every one the whole-document score
#: missed, at the cost of flagging 5% of wholly human documents. That trade is
#: deliberate: the flag downgrades a verdict to "uncertain" and points at the
#: sentences responsible, which is cheap, whereas clearing a document that
#: contains machine-written passages is the failure this system exists to stop.
MIXED_MIN_FRACTION = 0.25
MIXED_MIN_SENTENCES = 2
MIXED_MIN_PEAK = 0.75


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

    def _segment_summary(self, spans: list[dict]) -> dict:
        """Shape of the per-sentence evidence, and whether it contradicts the whole-document score."""
        scores = [s["score"] for s in spans]
        n = len(scores)
        hot = [s for s in scores if s >= self.combiner.high]
        peak = max(scores) if scores else 0.0
        return {
            "n_sentences": n,
            "n_ai_sentences": len(hot),
            "fraction_ai": round(len(hot) / n, 4) if n else 0.0,
            "max_sentence_score": round(peak, 4),
            "mixed": (
                n > 0
                and len(hot) >= MIXED_MIN_SENTENCES
                and len(hot) / n >= MIXED_MIN_FRACTION
                and peak >= MIXED_MIN_PEAK
            ),
        }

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
        text = (text or "").rstrip()   # match analyze(), so scoring and serving agree
        with self._lock:
            return self._features(text)[0]

    # ---- full analysis -----------------------------------------------------
    def analyze(self, text: str) -> dict:
        t0 = time.perf_counter()
        if not text or not text.strip():
            raise ValueError("text is empty")
        # Trailing whitespace is a token to the tokeniser, and on a document
        # near the decision threshold one trailing space moved the probability
        # from 0.329 to 0.532 and the verdict from uncertain to ai_generated.
        # The API trims before sending and a direct caller need not, so the
        # same document got two answers depending on the path. Only the tail is
        # stripped: span offsets all precede it, so they stay valid against the
        # caller's own string, which leading whitespace or CRLF folding would
        # silently shift and mis-highlight.
        text = text.rstrip()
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

        # The whole-document score reads all the text at once, so a long human
        # passage can bury a short machine-written one. When the sentences
        # disagree with that score, say so rather than clearing the document.
        seg = self._segment_summary(spans)
        mixed = seg["mixed"] and p <= self.combiner.low
        if mixed:
            notes.append(
                f"{seg['n_ai_sentences']} of {seg['n_sentences']} sentences score as AI-generated "
                f"even though the document as a whole does not. This looks like mixed authorship; "
                f"the highlighted sentences are where to look."
            )

        return build_envelope(
            model_name=self.model_name,
            model_version=self.version,
            ai_probability=p,
            components=comps,
            evidence={"type": "text_spans", "spans": spans, "word_count": wc,
                      "segments": seg, "notes": notes},
            latency_ms=(time.perf_counter() - t0) * 1000,
            low=self.combiner.low,
            high=self.combiner.high,
            force_uncertain=short or mixed,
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
