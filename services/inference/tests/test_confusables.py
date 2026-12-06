"""The confusable fold must repair homoglyph attacks without touching real text."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from detectkit.text.confusables import fold, fold_count


def test_repairs_cyrillic_homoglyphs():
    # Cyrillic T, ie, byelorussian-i, es, o substituted for Latin lookalikes
    attacked = "\u0422h\u0435 qu\u0456\u0441k br\u043ewn f\u043ex"
    assert fold(attacked) == "The quick brown fox"


def test_repairs_greek_homoglyphs():
    assert fold("\u039dASA \u0391ND \u039fPEC") == "NASA AND OPEC"


def test_is_length_preserving():
    """Offsets into the folded text must stay valid for the original, because
    textutil promises clients that returned spans match the text they stored."""
    for s in ("\u0422h\u0435 qu\u0456\u0441k", "\uff28\uff45\uff4c\uff4c\uff4f",
              "\U0001d407\U0001d41e\U0001d425\U0001d425\U0001d428", "a\u00a0b",
              "plain ascii", "caf\u00e9 \u2014 na\u00efve"):
        assert len(fold(s)) == len(s), s


def test_noop_on_genuine_text():
    """Accented Latin, dashes, curly quotes, Greek maths and CJK occur in real
    human text and are not ASCII lookalikes: rewriting them would create skew."""
    for s in ("The quick brown fox.",
              "caf\u00e9 na\u00efve \u00fcber r\u00e9sum\u00e9",
              "an em\u2014dash and \u201ccurly quotes\u201d\u2026",
              "\u03b1 = 0.05, \u03b2 \u2248 1.2",
              "\u7684\u5206 CJK text"):
        assert fold(s) == s, s


def test_fullwidth_and_math_alphanumerics():
    assert fold("\uff28\uff45\uff4c\uff4c\uff4f") == "Hello"
    assert fold("\U0001d407\U0001d41e\U0001d425\U0001d425\U0001d428") == "Hello"
    assert fold("\U0001d7ce\U0001d7cf") == "01"


def test_unicode_spaces_become_plain_space():
    assert fold("a\u00a0b\u2009c") == "a b c"


def test_ascii_fast_path_returns_input():
    s = "nothing to do here"
    assert fold(s) is s


def test_fold_count_reports_rewrites():
    assert fold_count("\u0422h\u0435") == 2
    assert fold_count("The") == 0
