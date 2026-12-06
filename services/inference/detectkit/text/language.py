"""Which language is this text in, so it can be sent to the right detector.

A detector fine-tuned on English scores French text as confidently as it
scores English, and is wrong while doing it, so the language has to be decided
before the detector runs.

The method is deliberately small and explainable rather than a dependency: it
counts closed-class function words (articles, pronouns, prepositions,
auxiliaries). Those carry almost no topic information, so unlike content words
they identify the language without also identifying the subject matter, and
they are frequent enough that a couple of sentences is plenty. A French
diacritic signal is added, since English almost never uses them and French
cannot avoid them.

Accuracy is measured, not assumed -- see ml/eval/language_id.py.
"""
from __future__ import annotations

import re
import unicodedata

#: Closed-class words, roughly the most frequent in each language. Overlapping
#: words ("a", "on", "en", "son", "point") are excluded: they appear in both
#: and only add noise.
MARKERS: dict[str, frozenset[str]] = {
    "en": frozenset("""
        the of and to in is it that was for with as his he be not by but they
        this have from had she which you were their been has would there what
        when who will more if out so about into than them can could should its
        our your any because such only other these those over after also
    """.split()),
    "fr": frozenset("""
        le la les des du une un et est que qui dans pour pas sur par plus au
        aux ce cette ces se sa ses nous vous ils elles leur leurs mais ou donc
        avec sans sous entre chez tout tous toute toutes meme etre avoir fait
        etait sont ont peut doit alors ainsi cela dont lorsque parce quand
    """.split()),
    "es": frozenset("""
        el la los las de del y que en un una es por para con no se su sus al
        lo como mas pero sus le ya o este esta estos estas cuando muy sin
        sobre tambien me hasta hay donde quien desde todo nos durante todos
        uno les ni contra otros ese eso ante ellos
    """.split()),
}

#: Letters that English essentially never uses and French/Spanish cannot avoid.
ACCENTS = {
    "fr": frozenset("éèêëàâçùûîïôœ"),
    "es": frozenset("áéíóúñü¿¡"),
}

WORD = re.compile(r"[^\W\d_]+", re.UNICODE)

#: Below this many recognised words the sample is too small to call.
MIN_WORDS = 8
#: The leader must hold this share of the marker hits to win outright.
MIN_SHARE = 0.45
#: …and be this far ahead of the runner-up.
MIN_MARGIN = 0.12


def _words(text: str) -> list[str]:
    return [w.lower() for w in WORD.findall(text)]


def scores(text: str, languages: tuple[str, ...] = ("en", "fr")) -> dict[str, float]:
    """Share of marker hits per language, plus an accent bonus. Sums to <= 1."""
    words = _words(text)
    if not words:
        return {lang: 0.0 for lang in languages}

    hits = {lang: sum(w in MARKERS[lang] for w in words) for lang in languages
            if lang in MARKERS}
    # accented letters are strong evidence, but only a nudge: a single borrowed
    # word ("café") must not outvote a page of function words
    lowered = text.lower()
    for lang, letters in ACCENTS.items():
        if lang in hits and any(c in letters for c in lowered):
            share = sum(c in letters for c in lowered) / max(len(lowered), 1)
            hits[lang] += min(share * len(words) * 3.0, len(words) * 0.15)

    total = sum(hits.values())
    if total <= 0:
        return {lang: 0.0 for lang in hits}
    return {lang: v / total for lang, v in hits.items()}


def identify(text: str, languages: tuple[str, ...] = ("en", "fr"),
             default: str = "en") -> tuple[str, float]:
    """Return ``(language, confidence)``.

    Falls back to ``default`` when the text is too short or the languages are
    too close to separate, so a caller always receives a usable language and
    can decide what to do with a low confidence.
    """
    text = unicodedata.normalize("NFC", text or "")
    words = _words(text)
    s = scores(text, languages)
    if not s:
        return default, 0.0
    ranked = sorted(s.items(), key=lambda kv: kv[1], reverse=True)
    top, top_score = ranked[0]
    runner = ranked[1][1] if len(ranked) > 1 else 0.0

    if len(words) < MIN_WORDS:
        return default, 0.0
    if top_score < MIN_SHARE or (top_score - runner) < MIN_MARGIN:
        return default, round(float(top_score), 4)
    return top, round(float(top_score), 4)
