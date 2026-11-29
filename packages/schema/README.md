# Response envelope (shared contract)

`envelope.schema.json` is the single contract between the inference service, the API/worker and every client.
Change it only through a PR approved by all three members.

| Field | Meaning |
|---|---|
| `verdict` | `real` \| `ai_generated` \| `manipulated` \| `uncertain` |
| `ai_probability` | Calibrated P(AI-generated). The main score. |
| `confidence` | Probability of the stated verdict. |
| `thresholds` | `{low, high}`: `p <= low` → real, `p >= high` → AI, otherwise uncertain. Tuned on the validation split. |
| `components` | P(AI) from each individual detector (shows what the ensemble adds). |
| `evidence` | `text_spans` (sentence offsets + scores), `heatmap` (Grad-CAM PNG), `frame_timeline` (video), or `none`. |
| `model_name` / `model_version` | Ensemble identifier and semantic version, recorded with every verdict. |
| `latency_ms` | Inference time. |
| `error` | `null` on success. |

Heatmap lifecycle: inference returns `heatmap_png_b64` → the worker stores it and replaces it with `heatmap_key` → the API adds a short-lived signed `heatmap_url` when serving.

`fixtures/` holds example envelopes used by tests and UI development.
