# AI Content Detection Platform

Multi-modal detection of AI-generated content with evidence for every verdict.
**Implemented so far:** text and image detection end to end (inference service, API + worker, web app, Chrome extension, training pipeline).
**Planned:** video.

**Accepts** pasted text, a URL, an image (JPEG/PNG/WebP/GIF/BMP/TIFF) or a
document (PDF, DOCX, ODT, RTF, Markdown, plain text). A document's text layer
is extracted and judged as text, so a PDF reports which of its sentences read
as machine-written. A scanned PDF with no text layer is rejected rather than
guessed at, and a legacy `.doc` is reported as needing conversion.

```
packages/schema/      unified response envelope (JSON Schema): the contract between all services
services/inference/   Python/Flask: detectkit (RoBERTa, Binoculars-style, EfficientNet-B4 + Grad-CAM, CLIP UnivFD, combiner)
services/api/         Node/Express REST API (src/index.js) + BullMQ worker (src/worker.js)
apps/web/             React + Vite + Tailwind web application
apps/extension/       Chrome extension (MV3): scores the page you are reading
ml/                   dataset builders, training, evaluation, ablation report  (see ml/README.md)
models/               model registry layout (artefacts are not in git, see models/README.md)
infra/                docker-compose, nginx
```

## Run locally without Docker ("lite mode")

Lite mode uses an in-memory MongoDB, an in-process job queue and local file storage, so you only need
Node 20+ and Python 3.10+. The first API start downloads a MongoDB binary (~600 MB, cached in
`~/.cache/mongodb-binaries`).

```bash
# 1. inference service (stub mode: deterministic fake results, no ML dependencies)
python -m venv ~/.venvs/aidetect
~/.venvs/aidetect/Scripts/pip install -r services/inference/requirements-dev.txt     # Windows path; bin/ on Linux/macOS
cd services/inference && ~/.venvs/aidetect/Scripts/python app.py                    # http://localhost:5000

# 2. API (+ in-process worker)
npm install
npm run dev:api                                                                     # http://localhost:4000

# 3. web app
npm run dev:web                                                                     # http://localhost:5173
```

Register at http://localhost:5173. The first account becomes the admin.

### Real models

```bash
~/.venvs/aidetect/Scripts/pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
~/.venvs/aidetect/Scripts/pip install -r services/inference/requirements-ml.txt
INFERENCE_MODE=real python app.py
```

With no trained models yet, text uses the public `roberta-base-openai-detector` plus the zero-shot
Binoculars-style score (about 2.5 GB of downloads on first start). Image needs either a trained model or
the UnivFD baseline weights (see `models/README.md`). Train your own with `ml/README.md`.

### More than one language

A detector fine-tuned on English does not abstain on French: it answers
confidently and wrongly. Setting a second detector turns on language routing,
which identifies the language and picks the matching detector:

```bash
export TEXT_ROBERTA_FR=models/text-roberta-fr/1.0.0
export TEXT_COMBINER_FR=models/text-combiner-fr/1.0.0/combiner.json
INFERENCE_MODE=real python app.py
```

`/health` then lists both under `text.per_language`, and every response carries
`evidence.language` saying which detector judged the document and how sure the
identifier was. Language is read from confusable-folded text, so homoglyph
substitution cannot be used to choose which model judges a document. The
zero-shot component is multilingual and shared between languages rather than
loaded twice. With nothing set, the text path is unchanged.

### Chrome extension

`apps/extension/` scores the page you are reading and reports it in a panel.
Load it unpacked, then connect it once:

```bash
# chrome://extensions -> Developer mode -> Load unpacked -> apps/extension
node apps/extension/test/connect.test.mjs    # or: npm run test:ext
```

On first install it opens its own options page, because an extension with no
API key cannot be configured from the page panel that reports the problem.
There, set the API base URL (`http://127.0.0.1:4000` or `http://localhost:4000`
-- the only two origins in `host_permissions`), press **Test connection**, then
sign in. That exchanges the password for a long-lived API key held in the
service worker, so there is no token to refresh and the page never sees the
credential. An existing key can be pasted instead of signing in.

The API must also allow the extension through CORS. Its service worker sends
`Origin: chrome-extension://<id>`, and an unpacked extension's id differs per
machine, so add the wildcard rather than an exact id:

```
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,chrome-extension://*
```

Without it the preflight answers 204 with no `Access-Control-Allow-Origin`,
Chrome drops the response, and the extension reports that it cannot reach an
API that is running perfectly well. Ordinary websites are still refused.

`npm run test:ext` drives the real service worker against a running API with a
stubbed `chrome` API, and skips if nothing is listening.

## Full stack (Docker)

```bash
docker compose -f infra/docker-compose.yml up --build            # http://localhost:8080
INFERENCE_MODE=real docker compose -f infra/docker-compose.yml up --build
```

## Tests

```bash
cd services/inference && python -m pytest          # detectkit + Flask app (no torch needed)
npm run test:api                                   # API: auth, detect, dedup, SSRF, keys, rate limits, admin
npm run build:web
npm run test:ext                                   # extension: needs the API running
```

## API summary

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/auth/register`, `/v1/auth/login`, `/v1/auth/refresh` | RS256 JWT access (1 h) + refresh (7 d) |
| GET | `/v1/auth/me` | |
| POST | `/v1/detect` | multipart `file` (image or document), or JSON `{text}` / `{url}`. 200 with the result when done within ~2.5 s, else 202 |
| POST | `/v1/lookup` | `{sha256}`: reuse a cached verdict (extension fast path) |
| GET | `/v1/jobs/:id` | polling status |
| GET / DELETE | `/v1/submissions`, `/v1/submissions/:id` | history (cursor pagination, filters) and full report |
| GET / POST / DELETE | `/v1/keys` | API keys (`X-API-Key` header) |
| GET / PATCH | `/v1/admin/settings`, GET `/v1/admin/stats` | admin only |
| GET | `/v1/files/*` | short-lived signed media / heatmap URLs |
| GET | `/health`, `/metrics` | Prometheus metrics |

Security measures: server-side MIME sniffing (a document's declared type is
never trusted), SSRF guard (private-IP blocking at connect time, redirect
re-validation, size and time caps), optional Google Safe Browsing check, bcrypt (cost 12), per-tier rate
limits, an audit log, media retention (MongoDB TTL + storage sweeper), and HMAC-signed file URLs.
