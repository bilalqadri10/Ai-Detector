"""Text helpers. Offsets always refer to the exact string received (no normalisation),
so that span offsets returned to clients line up with the text they stored."""
from __future__ import annotations

import re

_BOUNDARY = re.compile(r"[.!?。]+[\"'”’)\]]*(?=\s|$)|\n\s*\n|\n(?=\s*(?:[-*•]|\d+[.)])\s)")
_WORD = re.compile(r"\w+", re.UNICODE)


def word_count(text: str) -> int:
    return len(_WORD.findall(text))


def split_sentences(text: str, min_words: int = 3) -> list[tuple[int, int]]:
    """Return (start, end) character spans of sentences.

    Very short fragments (e.g. produced by abbreviations such as "e.g.") are
    merged into the previous sentence.
    """
    raw: list[tuple[int, int]] = []
    start = 0
    for m in _BOUNDARY.finditer(text):
        raw.append((start, m.end()))
        start = m.end()
    if start < len(text):
        raw.append((start, len(text)))

    spans: list[tuple[int, int]] = []
    for s, e in raw:
        # trim whitespace
        while s < e and text[s].isspace():
            s += 1
        while e > s and text[e - 1].isspace():
            e -= 1
        if s >= e:
            continue
        if spans and word_count(text[s:e]) < min_words:
            ps, _ = spans[-1]
            spans[-1] = (ps, e)
        else:
            spans.append((s, e))
    # a short first fragment: merge forward
    if len(spans) > 1 and word_count(text[spans[0][0]:spans[0][1]]) < min_words:
        spans[1] = (spans[0][0], spans[1][1])
        spans.pop(0)
    return spans
