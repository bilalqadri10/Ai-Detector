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

## Combiner versions, and why to use 1.2.0

| Version | Text | Image |
|---|---|---|
| 1.1.0 | free fit on validation | free fit on validation |
| **1.2.0** | **same fit, temperature 2** | **generalist-weighted prior, 2:1** |

Both 1.2.0 combiners are fitted on the validation split exactly as before. Each
corrects a fault that validation data could not reveal, and each was measured
against the held-out split once, after the change was decided.

**Text 1.2.0 — calibration.** 1.1.0 put 80% of its outputs beyond 0.99 or below
0.01, so it claimed near-certainty on almost every document. Dividing the
coefficients by 2 is temperature scaling: it cannot change the ranking, so AUC
and F1 are identical to four decimals on test, held-out and attacked, while
saturation falls from 80.0% to 0.1%. There is no accuracy cost and the
probabilities become honest.

**Image 1.2.0 — a prior favouring the generalist.** The image validation split
holds one generator family (SD v1.4), so a free fit gave EfficientNet 65% of the
weight. That is right on validation and wrong anywhere else: on generators held
out of training EfficientNet scores 0.408, worse than chance, while the
frozen-backbone UnivFD probe holds 0.874. 1.2.0 fixes the ratio at 2:1 in the
probe's favour and fits only the scale and intercept.

| Image combiner | test AUC | unseen-generator AUC | unseen-generator F1 |
|---|---:|---:|---:|
| 1.1.0, free fit | 0.9972 | 0.7056 | 0.4177 |
| **1.2.0, prior** | 0.9953 | **0.8422** | **0.6150** |

0.002 AUC on the easy split buys 0.137 on generators nobody trained on. The
ratio was chosen because EfficientNet's failure mode is known and measured and
the probe's is not — never by trying ratios against the held-out split, which
would have made that column meaningless.
