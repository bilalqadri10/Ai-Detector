"""Torch-free result container for the Binoculars-style detector."""
from __future__ import annotations

import statistics
from dataclasses import dataclass

from ..mathutil import sigmoid


@dataclass
class BinocularsResult:
    score: float
    logit: float
    burstiness: float
    token_nll: list[float]
    offsets: list[tuple[int, int]]

    def sentence_nll(self, sentences: list[tuple[int, int]], min_tokens: int = 3) -> list[float | None]:
        out: list[float | None] = []
        for s, e in sentences:
            vals = [n for n, (ts, te) in zip(self.token_nll, self.offsets) if te > ts and s <= ts < e]
            out.append(sum(vals) / len(vals) if len(vals) >= min_tokens else None)
        return out

    def sentence_scores(self, sentences: list[tuple[int, int]]) -> list[float | None]:
        """Relative suspicion per sentence: lower NLL than the document average => higher score."""
        nll = self.sentence_nll(sentences)
        vals = [v for v in nll if v is not None]
        if len(vals) < 2:
            return [None] * len(sentences)
        mean = statistics.fmean(vals)
        std = statistics.pstdev(vals) or 1.0
        return [None if v is None else sigmoid((mean - v) / std) for v in nll]
