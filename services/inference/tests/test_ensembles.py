"""Ensemble logic tested with fake components (no torch / model downloads needed)."""
import numpy as np

from detectkit.image.ensemble import ImageEnsemble
from detectkit.text.result import BinocularsResult
from detectkit.text.ensemble import TextEnsemble
from detectkit.textutil import split_sentences


class FakeRoberta:
    name = "roberta"

    def describe(self):
        return {"name": self.name}

    def score_document(self, text):
        return 2.0

    def logits(self, texts):
        return [1.0 if "machines" in t else -1.0 for t in texts]


class FakeBino:
    name = "binoculars"

    def describe(self):
        return {"name": self.name}

    def analyze(self, text):
        # one token per word, with offsets
        offsets, nll, pos = [], [], 0
        for i, word in enumerate(text.split(" ")):
            offsets.append((pos, pos + len(word)))
            nll.append(1.0 + (i % 5) * 0.3)
            pos += len(word) + 1
        return BinocularsResult(score=0.8, logit=2.0, burstiness=0.1, token_nll=nll, offsets=offsets)


def test_text_ensemble(validate_envelope, sample_text):
    ens = TextEnsemble(FakeRoberta(), FakeBino())
    env = ens.analyze(sample_text)
    validate_envelope(env)
    assert env["verdict"] == "ai_generated"
    assert set(env["components"]) == {"roberta", "binoculars"}
    spans = env["evidence"]["spans"]
    assert len(spans) == len(split_sentences(sample_text))
    assert all(0 <= s["start"] < s["end"] <= len(sample_text) for s in spans)
    # the window containing "machines" scores higher
    assert max(spans, key=lambda s: s["score"])["start"] > 0


def test_text_ensemble_short_text_is_uncertain(validate_envelope):
    env = TextEnsemble(FakeRoberta()).analyze("Too short to judge.")
    validate_envelope(env)
    assert env["verdict"] == "uncertain"
    assert any("words" in n for n in env["evidence"]["notes"])


def test_text_features_only():
    feats = TextEnsemble(FakeRoberta(), FakeBino()).features("some text here that is long enough")
    assert set(feats) == {"roberta_logit", "bino_score", "bino_logit", "burstiness"}


class FakeEffNet:
    name = "effnet"

    def describe(self):
        return {"name": self.name}

    def logit(self, img):
        return -3.0

    def logit_and_cam(self, img):
        cam = np.zeros((img.height, img.width), dtype=np.float32)
        cam[10:50, 10:50] = 1.0
        return -3.0, cam


class FakeUnivFD:
    name = "univfd"

    def describe(self):
        return {"name": self.name}

    def logit(self, img):
        return -1.0


def test_image_ensemble(validate_envelope, png_bytes):
    env = ImageEnsemble(FakeEffNet(), FakeUnivFD()).analyze(png_bytes)
    validate_envelope(env)
    assert env["verdict"] == "real"
    ev = env["evidence"]
    assert ev["heatmap_png_b64"] and ev["width"] == 320 and ev["height"] == 240


def test_image_ensemble_without_effnet_has_no_heatmap(validate_envelope, png_bytes):
    env = ImageEnsemble(None, FakeUnivFD()).analyze(png_bytes)
    validate_envelope(env)
    assert env["evidence"]["heatmap_png_b64"] is None and env["evidence"]["notes"]


def test_image_bad_bytes():
    import pytest

    with pytest.raises(ValueError):
        ImageEnsemble(FakeEffNet()).analyze(b"not an image")
