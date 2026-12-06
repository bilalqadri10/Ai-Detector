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


# --- mixed authorship ---------------------------------------------------
#
# The rule that catches a part-human part-AI document lives in
# TextEnsemble._segment_summary. It is tuned by measurement
# (ml/eval/mixed_documents.py) but measurement does not stop a later edit from
# quietly loosening it, so each of its three conditions is pinned here, along
# with the cost it knowingly accepts.

def _ens():
    return TextEnsemble(FakeRoberta(), FakeBino())


def _spans(*scores):
    return [{"start": 0, "end": 1, "score": s} for s in scores]


def test_two_strong_sentences_in_a_short_document_read_as_mixed():
    seg = _ens()._segment_summary(_spans(0.9, 0.85, 0.01, 0.02))
    assert seg["mixed"]
    assert seg["n_ai_sentences"] == 2
    assert seg["fraction_ai"] == 0.5
    assert seg["max_sentence_score"] == 0.9


def test_one_strong_sentence_is_not_enough():
    """A single hot sentence is the ordinary false positive, not mixed authorship."""
    assert not _ens()._segment_summary(_spans(0.99, 0.01, 0.01, 0.01))["mixed"]


def test_a_handful_of_hot_sentences_in_a_long_document_is_not_enough():
    """Two hot sentences out of forty is noise; the fraction condition rejects it."""
    seg = _ens()._segment_summary(_spans(*([0.9, 0.9] + [0.01] * 38)))
    assert seg["n_ai_sentences"] == 2
    assert not seg["mixed"]


def test_many_mildly_suspicious_sentences_are_not_enough():
    """Without a peak, a document that is uniformly borderline is not called mixed."""
    ens = _ens()
    just_over = ens.combiner.high + 0.01
    seg = ens._segment_summary(_spans(*([just_over] * 6)))
    assert seg["n_ai_sentences"] == 6 and seg["fraction_ai"] == 1.0
    assert just_over < 0.75
    assert not seg["mixed"]


def test_an_empty_document_is_not_mixed():
    seg = _ens()._segment_summary([])
    assert not seg["mixed"]
    assert seg["n_sentences"] == 0 and seg["fraction_ai"] == 0.0


def test_mixed_evidence_downgrades_a_clear_verdict_and_explains_why(monkeypatch):
    """The whole-document score says human; the sentences disagree; the user is told."""
    ens = _ens()
    monkeypatch.setattr(ens, "_spans", lambda text, bino, notes: _spans(0.95, 0.9, 0.01, 0.02))
    monkeypatch.setattr(ens.combiner, "predict", lambda feats: 0.01)

    env = ens.analyze("word " * 60)

    assert env["ai_probability"] == 0.01, "the probability is reported honestly, not nudged"
    assert env["verdict"] == "uncertain", "but the verdict does not clear the document"
    assert env["evidence"]["segments"]["mixed"]
    note = " ".join(env["evidence"]["notes"])
    assert "2 of 4 sentences" in note and "mixed authorship" in note


def test_a_document_already_called_ai_is_not_relabelled_uncertain(monkeypatch):
    """The rule only rescues documents the whole-document score would clear."""
    ens = _ens()
    monkeypatch.setattr(ens, "_spans", lambda text, bino, notes: _spans(0.95, 0.9, 0.01, 0.02))
    monkeypatch.setattr(ens.combiner, "predict", lambda feats: 0.99)

    env = ens.analyze("word " * 60)

    assert env["verdict"] == "ai_generated"
    assert env["evidence"]["segments"]["mixed"], "the evidence still records what the sentences said"
    assert not any("mixed authorship" in n for n in env["evidence"]["notes"])


def test_trailing_whitespace_cannot_change_the_verdict():
    """One trailing space moved a real document from uncertain to ai_generated.

    The tokeniser treats trailing whitespace as a token, and near the decision
    threshold that was enough to flip the answer. The API trims before sending
    and a direct caller need not, so the same document got two verdicts
    depending on which path it arrived by.
    """
    ens = _ens()
    text = "The committee reviewed the quarterly submission. " * 8
    bare = ens.analyze(text.rstrip())
    padded = ens.analyze(text + "   \n\t ")
    assert bare["ai_probability"] == padded["ai_probability"]
    assert bare["verdict"] == padded["verdict"]
    assert ens.features(text.rstrip()) == ens.features(text + "  ")


def test_span_offsets_stay_valid_against_the_caller_s_own_string():
    """Only the tail is stripped, so offsets still index the text as sent."""
    ens = _ens()
    sent = "Machines write this sentence. " * 6 + "   "
    env = ens.analyze(sent)
    for s in env["evidence"]["spans"]:
        assert 0 <= s["start"] < s["end"] <= len(sent)
        assert sent[s["start"]:s["end"]].strip(), "a span must cover real characters"
