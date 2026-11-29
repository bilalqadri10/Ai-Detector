import pytest

from app import create_app
from detectkit.registry import Registry
from detectkit.stub import StubImage, StubText


@pytest.fixture()
def client():
    app = create_app(Registry("stub", StubText(), StubImage()))
    return app.test_client()


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200 and r.json["mode"] == "stub"


def test_text(client, validate_envelope, sample_text):
    r = client.post("/v1/infer/text", json={"text": sample_text})
    assert r.status_code == 200
    validate_envelope(r.json)
    # deterministic
    assert client.post("/v1/infer/text", json={"text": sample_text}).json["ai_probability"] == r.json["ai_probability"]


def test_text_bad_request(client, validate_envelope):
    r = client.post("/v1/infer/text", json={"nope": 1})
    assert r.status_code == 400
    validate_envelope(r.json)


def test_image(client, validate_envelope, png_bytes):
    import io

    r = client.post("/v1/infer/image", data={"file": (io.BytesIO(png_bytes), "x.png")}, content_type="multipart/form-data")
    assert r.status_code == 200
    validate_envelope(r.json)
    assert r.json["evidence"]["heatmap_png_b64"]


def test_image_garbage(client):
    import io

    r = client.post("/v1/infer/image", data={"file": (io.BytesIO(b"garbage"), "x.png")}, content_type="multipart/form-data")
    assert r.status_code == 400 and "decode" in r.json["error"]


def test_unloaded_modality():
    app = create_app(Registry("real", None, None, {"text": "no model"}))
    r = app.test_client().post("/v1/infer/text", json={"text": "hello"})
    assert r.status_code == 503 and r.json["error"] == "no model"


def test_internal_token(monkeypatch, sample_text):
    monkeypatch.setenv("INTERNAL_TOKEN", "s3cret")
    c = create_app(Registry("stub", StubText(), StubImage())).test_client()
    assert c.post("/v1/infer/text", json={"text": sample_text}).status_code == 401
    assert c.post("/v1/infer/text", json={"text": sample_text}, headers={"X-Internal-Token": "s3cret"}).status_code == 200
    assert c.get("/health").status_code == 200
