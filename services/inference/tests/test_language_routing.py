"""The language identifier and the router that uses it."""
from __future__ import annotations

import pytest

from detectkit.text.language import identify
from detectkit.text.router import LanguageRoutedText

EN = ("The committee reviewed the quarterly submission in detail and agreed that the "
      "proposed schedule was workable, although several members asked for more "
      "information about the budget before the next meeting.")
FR = ("Le comité a examiné la soumission trimestrielle en détail et a convenu que le "
      "calendrier proposé était réalisable, même si plusieurs membres ont demandé des "
      "précisions sur le budget avant la prochaine réunion.")


class FakeEnsemble:
    """Records what it was asked to score, so routing can be asserted."""

    def __init__(self, tag: str):
        self.tag = tag
        self.version = f"{tag}-1.0.0"
        self.seen: list[str] = []

    def describe(self):
        return {"model_name": "text-ensemble", "version": self.version}

    def features(self, text):
        self.seen.append(text)
        return {"roberta_logit": 0.0}

    def analyze(self, text):
        self.seen.append(text)
        return {"ai_probability": 0.5, "verdict": "uncertain",
                "evidence": {"type": "text_spans", "spans": [], "notes": []},
                "model_version": self.version}


def router():
    return LanguageRoutedText({"en": FakeEnsemble("en"), "fr": FakeEnsemble("fr")}, default="en")


def test_identifies_each_language():
    assert identify(EN)[0] == "en"
    assert identify(FR)[0] == "fr"


def test_short_text_falls_back_to_the_default_rather_than_guessing():
    lang, conf = identify("Bonjour.", default="en")
    assert lang == "en"
    assert conf == 0.0


def test_routes_each_language_to_its_own_detector():
    r = router()
    r.analyze(EN)
    r.analyze(FR)
    assert len(r.ensembles["en"].seen) == 1
    assert len(r.ensembles["fr"].seen) == 1


def test_reports_which_language_it_chose():
    env = router().analyze(FR)
    assert env["evidence"]["language"]["detected"] == "fr"
    assert env["evidence"]["language"]["confidence"] > 0.5


def test_says_so_when_it_cannot_tell():
    env = router().analyze("ok fine sure")
    lang = env["evidence"]["language"]
    assert lang["detected"] == "en" and lang["confidence"] == 0.0
    assert any("could not be determined" in n for n in env["evidence"]["notes"])


def test_homoglyph_text_cannot_be_used_to_pick_the_model():
    """Routing reads folded text, so Cyrillic lookalikes do not redirect it."""
    attacked = EN.replace("o", "ο").replace("e", "е").replace("a", "а")
    assert attacked != EN
    assert router().route(attacked)[0] == "en"


def test_falls_back_when_the_requested_default_is_not_loaded():
    r = LanguageRoutedText({"fr": FakeEnsemble("fr")}, default="en")
    assert r.default == "fr"
    assert r.analyze(EN)["evidence"]["language"]["detected"] == "fr"


def test_needs_at_least_one_ensemble():
    with pytest.raises(ValueError):
        LanguageRoutedText({})
