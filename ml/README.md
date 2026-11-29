# ML: data, training, evaluation

Everything here imports `detectkit` from `services/inference`, so **training, evaluation and
production inference run the same model and preprocessing code**.

```
ml/
├── common.py              seeds, checksums, run manifests, metrics, group splits
├── data/build_text.py     HC3 + RAID (+ extra CSVs)  -> text.parquet
├── data/build_image.py    GenImage / CIFAKE / folders -> image.parquet   (config: configs/image_data.example.yaml)
├── train/text_roberta.py  Detector A, text
├── train/image_effnet.py  Detector A, image
├── train/image_univfd.py  Detector B, image (CLIP features + linear probe)
├── train/fit_combiner.py  logistic-regression ensemble + thresholds, fitted on VAL
├── eval/score.py          component features for a split (+ perturbations)
└── eval/report.py         ablation table: A vs B vs fixed weights vs learned combiner
```

Detector B for text (Binoculars-style score with Qwen2.5-0.5B / -Instruct) is zero-shot: nothing to train.

## Runbook (Kaggle, GPU T4 x2 or P100)

Create a notebook, turn on **Internet** and **GPU**, then:

```bash
!git clone <your-repo-url> ai-detect && cd ai-detect
!pip install -q -r ml/requirements.txt   # torch is preinstalled on Kaggle
```

### Step 0: smoke test (5 minutes, do this first)

```bash
python -m pytest ml/tests -q
```

This runs **every** training, scoring, combiner and report script on tiny random models and synthetic
data, then loads the results into the inference service. If it passes, the code works with the library
versions installed on that machine. If it fails, send the error before spending GPU hours.

Then do one **tiny real-data run** per model before the full run, e.g.
`python ml/train/text_roberta.py ... --max-train 500 --epochs 1`, to check dataset paths and GPU memory.

### Text

```bash
# 1. data (RAID: download train_none.csv from the RAID repo README and attach it as a Kaggle dataset)
python ml/data/build_text.py --raid-csv /kaggle/input/raid/train_none.csv --out ml/artifacts/data/text.parquet

# 2. detector A (~1.5-2 h on a T4)
python ml/train/text_roberta.py --data ml/artifacts/data/text.parquet --out models/text-roberta/1.0.0

# 3. score VAL with both components, then fit the combiner on VAL
python ml/eval/score.py --modality text --data ml/artifacts/data/text.parquet --split val --limit 4000 \
    --roberta models/text-roberta/1.0.0
python ml/train/fit_combiner.py --scores ml/artifacts/scores/text_val_none.parquet \
    --features roberta_logit bino_score burstiness --out models/text-combiner/1.0.0/combiner.json

# 4. score TEST / HELD-OUT generators / ATTACKED, then build the ablation table
for s in test heldout attacked; do
  python ml/eval/score.py --modality text --data ml/artifacts/data/text.parquet --split $s --limit 4000 \
      --roberta models/text-roberta/1.0.0
done
python ml/eval/report.py --modality text --combiner models/text-combiner/1.0.0/combiner.json \
    --scores ml/artifacts/scores/text_{test,heldout,attacked}_none.parquet
```

(`attacked` only exists if you built the data from the full RAID `train.csv` with `--raid-attacks`.)

### Image

```bash
cp ml/configs/image_data.example.yaml ml/configs/image_data.yaml   # edit the roots to your attached datasets
python ml/data/build_image.py --config ml/configs/image_data.yaml --out ml/artifacts/data/image.parquet --hash-files

python ml/train/image_effnet.py --data ml/artifacts/data/image.parquet --out models/image-effnet/1.0.0     # ~5-7 h
python ml/train/image_univfd.py --data ml/artifacts/data/image.parquet --out models/image-univfd/1.0.0     # ~2 h (extraction)

python ml/eval/score.py --modality image --data ml/artifacts/data/image.parquet --split val --limit 4000 \
    --effnet models/image-effnet/1.0.0 --univfd-probe models/image-univfd/1.0.0/probe.pt
python ml/train/fit_combiner.py --scores ml/artifacts/scores/image_val_none.parquet \
    --features effnet_logit univfd_logit --out models/image-combiner/1.0.0/combiner.json

for p in none jpeg75 jpeg50 resize05; do
  python ml/eval/score.py --modality image --data ml/artifacts/data/image.parquet --split test --perturb $p --limit 4000 \
      --effnet models/image-effnet/1.0.0 --univfd-probe models/image-univfd/1.0.0/probe.pt
done
python ml/eval/score.py --modality image --data ml/artifacts/data/image.parquet --split heldout --limit 6000 \
    --effnet models/image-effnet/1.0.0 --univfd-probe models/image-univfd/1.0.0/probe.pt
python ml/eval/report.py --modality image --combiner models/image-combiner/1.0.0/combiner.json \
    --scores ml/artifacts/scores/image_*.parquet
```

Kaggle sessions end after 12 h: write outputs to `/kaggle/working` and **save the notebook version** (or push
`models/` to a private Hugging Face repo) after each step.

### Getting models back into the platform

Download the `models/` folders into the repo's `models/` directory (see `models/README.md`), then:

```bash
INFERENCE_MODE=real TEXT_ROBERTA=text-roberta/1.0.0 TEXT_COMBINER=text-combiner/1.0.0/combiner.json \
IMAGE_EFFNET=image-effnet/1.0.0 IMAGE_UNIVFD_PROBE=image-univfd/1.0.0/probe.pt IMAGE_COMBINER=image-combiner/1.0.0/combiner.json \
python services/inference/app.py
```

## Rules

* Combiner and thresholds are fitted on **val** only. **test** and **heldout** are touched once, for the report.
* Held-out generators are chosen **before** splitting (`--heldout-generators`, `role: heldout`) and never trained on.
* Every model folder contains `manifest.json` (data checksums, git commit, config, metrics). Commit before training.
* Report every component next to the ensemble. That comparison is the research contribution.
