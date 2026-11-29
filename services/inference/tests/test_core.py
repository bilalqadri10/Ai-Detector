import json
import math

from detectkit.combiner import Combiner
from detectkit.envelope import build_envelope, decide, error_envelope
from detectkit.mathutil import sigmoid
from detectkit.textutil import split_sentences, word_count


def test_decide_bands():
    assert decide(0.9, 0.35, 0.65) == "ai_generated"
    assert decide(0.1, 0.35, 0.65) == "real"
    assert decide(0.5, 0.35, 0.65) == "uncertain"
    assert decide(0.9, 0.35, 0.65, positive="manipulated") == "manipulated"


def test_envelope_valid(validate_envelope):
    env = build_envelope(
        model_name="m", model_version="1.0.0", ai_probability=0.2, components={"a": 0.1},
        evidence={"type": "none", "notes": []}, latency_ms=12.4, low=0.35, high=0.65,
    )
    validate_envelope(env)
    assert env["verdict"] == "real" and math.isclose(env["confidence"], 0.8)
    validate_envelope(error_envelope("m", "-", "boom"))


def test_force_uncertain():
    env = build_envelope(model_name="m", model_version="1", ai_probability=0.99, components={}, evidence={"type": "none"},
                         latency_ms=1, low=0.35, high=0.65, force_uncertain=True)
    assert env["verdict"] == "uncertain"


def test_combiner_fitted_and_fallback(tmp_path):
    c = Combiner(features=["a_logit", "b"], coef=[1.0, 2.0], intercept=-1.0, low=0.3, high=0.7, version="1.2.0")
    assert math.isclose(c.predict({"a_logit": 1.0, "b": 0.5}), sigmoid(1.0))
    # missing fitted feature -> falls back to average of available logits
    assert math.isclose(c.predict({"a_logit": 2.0}), sigmoid(2.0))
    path = tmp_path / "combiner.json"
    c.save(path)
    c2 = Combiner.load(path)
    assert c2.fitted and c2.version == "1.2.0" and json.loads(path.read_text())["high"] == 0.7


def test_combiner_weights():
    c = Combiner(features=["x_logit", "y_logit"], weights={"x_logit": 0.6, "y_logit": 0.4})
    p = c.predict({"x_logit": 0.0, "y_logit": 100.0})
    assert math.isclose(p, 0.6 * 0.5 + 0.4 * 1.0, rel_tol=1e-6)


def test_split_sentences_offsets(sample_text):
    spans = split_sentences(sample_text)
    assert len(spans) == 5
    for s, e in spans:
        seg = sample_text[s:e]
        assert seg == seg.strip() and seg
    assert sample_text[spans[0][0]:spans[0][1]].startswith("The industrial")


def test_split_sentences_merges_fragments():
    text = "This is e.g. a test sentence with an abbreviation. Ok. Another full sentence follows here."
    spans = split_sentences(text)
    assert all(word_count(text[s:e]) >= 3 for s, e in spans)
    assert spans[-1][1] == len(text)
