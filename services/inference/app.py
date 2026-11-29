"""Internal inference service (not exposed publicly; only the worker calls it).

    POST /v1/infer/text    {"text": "..."}                 -> envelope
    POST /v1/infer/image   multipart "file" | raw bytes    -> envelope
    GET  /v1/models                                        -> loaded models
    GET  /health
"""
from __future__ import annotations

import logging
import os

from flask import Flask, jsonify, request

from detectkit.envelope import error_envelope
from detectkit.registry import Registry

MAX_TEXT_CHARS = int(os.getenv("MAX_TEXT_CHARS", "100000"))
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "25"))


def create_app(registry: Registry | None = None) -> Flask:
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024
    reg = registry or Registry.from_env()
    token = os.getenv("INTERNAL_TOKEN", "")
    app.logger.info("inference ready: %s", reg.describe())

    @app.before_request
    def check_token():
        if token and request.path != "/health" and request.headers.get("X-Internal-Token") != token:
            return jsonify(error_envelope("inference", "-", "unauthorized")), 401
        return None

    @app.get("/health")
    def health():
        return jsonify({"status": "ok", **reg.describe()})

    @app.get("/v1/models")
    def models():
        return jsonify(reg.describe())

    def run(ensemble, name: str, fn):
        if ensemble is None:
            msg = reg.errors.get(name) or f"{name} detector is not loaded"
            return jsonify(error_envelope(f"{name}-ensemble", "-", msg)), 503
        try:
            return jsonify(fn())
        except ValueError as exc:  # bad input
            return jsonify(error_envelope(ensemble.model_name, ensemble.version, str(exc))), 400
        except Exception as exc:  # noqa: BLE001
            app.logger.exception("%s inference failed", name)
            return jsonify(error_envelope(ensemble.model_name, ensemble.version, f"inference failed: {type(exc).__name__}")), 500

    @app.post("/v1/infer/text")
    def infer_text():
        body = request.get_json(silent=True) or {}
        text = body.get("text")
        if not isinstance(text, str):
            return jsonify(error_envelope("text-ensemble", "-", "body must be JSON with a string field 'text'")), 400
        if len(text) > MAX_TEXT_CHARS:
            return jsonify(error_envelope("text-ensemble", "-", f"text longer than {MAX_TEXT_CHARS} characters")), 413
        return run(reg.text, "text", lambda: reg.text.analyze(text))

    @app.post("/v1/infer/image")
    def infer_image():
        f = request.files.get("file")
        data = f.read() if f else request.get_data()
        if not data:
            return jsonify(error_envelope("image-ensemble", "-", "no image provided (multipart field 'file')")), 400
        return run(reg.image, "image", lambda: reg.image.analyze(data))

    @app.errorhandler(413)
    def too_large(_e):
        return jsonify(error_envelope("inference", "-", f"payload larger than {MAX_UPLOAD_MB} MB")), 413

    return app


if __name__ == "__main__":
    create_app().run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), threaded=True)
