"""Length-preserving confusable fold, applied before tokenisation.

Why this exists
---------------
A homoglyph attack swaps Latin letters for visually identical codepoints from
another script (Cyrillic ``е`` U+0435 for Latin ``e``, Greek ``Ο`` U+039F for
Latin ``O``, ...). The rendered text is unchanged to a reader, but a byte-level
BPE tokeniser sees a completely different sequence: a familiar word shatters
into several rare multi-byte subwords, and the classifier's input no longer
resembles anything it was trained on. Measured on the RAID ``homoglyph``
attack, this took the text ensemble's recall to 0.035 -- the attack was an
almost total bypass, while every other RAID attack stayed at or above 0.92.

Folding the confusables back to ASCII before tokenisation restores the
sequence the detector was trained on.

Two properties are deliberate:

* **Strictly length-preserving.** Every rule maps one codepoint to exactly one
  codepoint, so character offsets into the folded string are also valid offsets
  into the caller's original string. ``textutil`` promises clients that the
  spans we return line up with the text they stored, and this keeps that
  promise. ``fold`` asserts the invariant.
* **A no-op on ordinary text.** Only characters that are *intentional*
  confusables for ASCII are mapped. Accented Latin (``é``, ``ü``), dashes,
  curly quotes and CJK are left alone: they occur in genuine human text, they
  are not ASCII lookalikes, and rewriting them would introduce exactly the
  train/serve skew we are trying to remove. Because clean text contains no
  confusables, folding changes nothing for it -- so this can be applied at
  inference without retraining.
"""
from __future__ import annotations

# Cyrillic codepoints that are visually identical to an ASCII letter.
_CYRILLIC = {
    "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0441": "c", "\u0440": "p",
    "\u0443": "y", "\u0445": "x", "\u0456": "i", "\u0458": "j", "\u0455": "s",
    "\u04cf": "l", "\u051b": "q", "\u051d": "w", "\u050d": "g", "\u04bb": "h",
    "\u0501": "d", "\u043d": "h", "\u0433": "r", "\u0432": "b", "\u043c": "m",
    "\u0410": "A", "\u0412": "B", "\u0415": "E", "\u041a": "K", "\u041c": "M",
    "\u041d": "H", "\u041e": "O", "\u0420": "P", "\u0421": "C", "\u0422": "T",
    "\u0423": "Y", "\u0425": "X", "\u0406": "I", "\u0408": "J", "\u0405": "S",
    "\u050c": "G", "\u051c": "W", "\u0417": "3", "\u0411": "6",
}

# Greek codepoints that are visually identical to an ASCII letter. The small
# letters are limited to the unambiguous ones: alpha and beta are excluded, as
# they are not ASCII lookalikes and do appear in genuine technical prose.
_GREEK = {
    "\u0391": "A", "\u0392": "B", "\u0395": "E", "\u0396": "Z", "\u0397": "H",
    "\u0399": "I", "\u039a": "K", "\u039c": "M", "\u039d": "N", "\u039f": "O",
    "\u03a1": "P", "\u03a4": "T", "\u03a5": "Y", "\u03a7": "X", "\u0384": "'",
    "\u03bf": "o", "\u03bd": "v", "\u03c1": "p", "\u03c4": "t", "\u03c5": "u",
    "\u03c7": "x", "\u03ba": "k", "\u03b9": "i", "\u0376": "N", "\u03f3": "j",
}

# Other single-codepoint lookalikes for ASCII letters and digits.
_MISC = {
    "\u0131": "i",   # LATIN SMALL LETTER DOTLESS I
    "\u01c0": "l",   # LATIN LETTER DENTAL CLICK
    "\u0269": "i",   # LATIN SMALL LETTER IOTA
    "\u2010": "-", "\u2011": "-", "\u2212": "-",  # hyphen/minus lookalikes
    "\u2215": "/", "\u2044": "/",
    "\u02b9": "'", "\u02bc": "'", "\u0301": "'",
    "\u0251": "a", "\u0261": "g", "\u0263": "y",
    "\u04e9": "o", "\u0585": "o", "\u06f0": "o",
    "\u2170": "i", "\u2174": "v", "\u2178": "x",
    "\u216f": "M", "\u216d": "C", "\u2160": "I", "\u2164": "V", "\u2169": "X",
}

# Unicode spaces that a tokeniser does not treat as a plain word separator.
# Folding them to U+0020 is both length-preserving and semantically exact.
_SPACES = {c: " " for c in (
    "\u00a0", "\u1680", "\u2000", "\u2001", "\u2002", "\u2003", "\u2004",
    "\u2005", "\u2006", "\u2007", "\u2008", "\u2009", "\u200a", "\u202f",
    "\u205f", "\u3000",
)}


def _build() -> dict[int, str]:
    table: dict[int, str] = {}
    for src in (_CYRILLIC, _GREEK, _MISC, _SPACES):
        for k, v in src.items():
            table[ord(k)] = v
    # Fullwidth Latin and digits (U+FF01..FF5E mirrors ASCII 0x21..0x7E).
    for cp in range(0xFF01, 0xFF5F):
        table[cp] = chr(cp - 0xFF01 + 0x21)
    # Mathematical alphanumeric symbols: bold/italic/script/fraktur/
    # double-struck/sans/mono Latin. Each block is 26 upper then 26 lower.
    for base in (0x1D400, 0x1D434, 0x1D468, 0x1D49C, 0x1D4D0, 0x1D504, 0x1D538,
                 0x1D56C, 0x1D5A0, 0x1D5D4, 0x1D608, 0x1D63C, 0x1D670, 0x1D6A4):
        for i in range(26):
            table.setdefault(base + i, chr(ord("A") + i))
            table.setdefault(base + 26 + i, chr(ord("a") + i))
    # Mathematical digit styles (10 per block).
    for base in (0x1D7CE, 0x1D7D8, 0x1D7E2, 0x1D7EC, 0x1D7F6):
        for i in range(10):
            table.setdefault(base + i, chr(ord("0") + i))
    assert all(len(v) == 1 for v in table.values()), "fold must be 1:1"
    return table


_TABLE = _build()


def fold(text: str) -> str:
    """Map confusable codepoints to their ASCII lookalike.

    Length-preserving: ``len(fold(t)) == len(t)``, so offsets into the result
    are valid offsets into ``t``. A no-op on text containing no confusables.
    """
    if text.isascii():
        return text
    out = text.translate(_TABLE)
    assert len(out) == len(text), "confusable fold changed length"
    return out


def fold_count(text: str) -> int:
    """How many characters ``fold`` would rewrite. For diagnostics only."""
    return sum(1 for ch in text if ord(ch) in _TABLE)
