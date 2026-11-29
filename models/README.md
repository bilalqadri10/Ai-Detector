# Model registry

Trained artefacts are **not committed to git**. Store them in a private Hugging Face repo or a shared
drive, and copy them here. Layout (one folder per model, one sub-folder per semantic version):

```
models/
├── text-roberta/1.0.0/        HF save_pretrained() output + detector.json + manifest.json + metrics.json
├── text-combiner/1.0.0/       combiner.json
├── image-effnet/1.0.0/        model.pt + detector.json + manifest.json + metrics.json
├── image-univfd/1.0.0/        probe.pt + detector.json + manifest.json + metrics.json
└── image-combiner/1.0.0/      combiner.json
```

The inference service selects versions with environment variables (paths are relative to `MODELS_DIR`):

| Variable | Example | Default |
|---|---|---|
| `TEXT_ROBERTA` | `text-roberta/1.0.0` | `openai-community/roberta-base-openai-detector` (HF, untuned baseline) |
| `TEXT_BINO_OBSERVER` / `TEXT_BINO_PERFORMER` | `Qwen/Qwen2.5-0.5B` / `Qwen/Qwen2.5-0.5B-Instruct` | same |
| `TEXT_COMBINER` | `text-combiner/1.0.0/combiner.json` | fixed 0.6 / 0.4 weights |
| `IMAGE_EFFNET` | `image-effnet/1.0.0` | `image-effnet/current` (disabled if missing) |
| `IMAGE_UNIVFD_PROBE` | `image-univfd/1.0.0/probe.pt` | `image-univfd/current/probe.pt` (disabled if missing) |
| `IMAGE_COMBINER` | `image-combiner/1.0.0/combiner.json` | fixed 0.5 / 0.5 weights |

**Image baseline before you train anything:** download `fc_weights.pth` from the UniversalFakeDetect
repository (`pretrained_weights/` folder, Ojha et al., CVPR 2023), save it as
`models/image-univfd/0.0.1-ojha/probe.pt`, and set `IMAGE_UNIVFD_PROBE=image-univfd/0.0.1-ojha/probe.pt`.
It uses CLIP ViT-L/14 (`open_clip` `ViT-L-14` / `openai`, about 1.7 GB, downloaded on first start).

Every verdict records `model_name` + `model_version` (the combiner's `version`), so bump the version
whenever any component changes.
