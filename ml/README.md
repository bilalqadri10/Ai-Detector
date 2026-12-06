# ML: data, training, evaluation

Everything here imports `detectkit` from `services/inference`, so **training, evaluation and
production inference run the same model and preprocessing code**.

```
ml/
├── common.py              seeds, checksums, run manifests, metrics, group splits
├── data/build_text.py     HC3 + RAID (+ extra CSVs)  -> text.parquet
├── data/build_text_fr.py  HC3-French + multilingual MGT -> text_fr.parquet
├── data/build_image.py    GenImage / CIFAKE / folders -> image.parquet   (config: configs/image_data.example.yaml)
├── train/text_roberta.py  Detector A, text (also used for French, --init a French base model)
├── train/image_effnet.py  Detector A, image
├── train/image_univfd.py  Detector B, image (CLIP features + linear probe)
├── train/fit_combiner.py  logistic-regression ensemble + thresholds, fitted on VAL
├── eval/score.py          component features for a split (+ perturbations)
├── eval/report.py         ablation table: A vs B vs fixed weights vs learned combiner
├── eval/baseline_compare.py  stock checkpoint vs fine-tuned, same metrics
├── eval/trivial_baseline.py  how far length and word counts alone get: is the split saturated?
├── eval/fit_diagnosis.py  overfitting / underfitting verdict; every trainer runs it
├── eval/mixed_documents.py   part-human part-AI documents, synthetic or real
├── eval/language_id.py       the language router, which caps French accuracy
├── eval/verify_dataset.py    row counts, split leakage and de-duplication, re-derived
└── pipeline_fr.sh         the French steps below, in one command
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

### French

A detector fine-tuned on English answers confidently and wrongly on French, so
a second language means a second detector, not a bigger English one. The same
training script is used with a French base model.

```bash
# 1. data (both sources download from the hub; no manual attachment needed)
python ml/data/build_text_fr.py --out ml/artifacts/data/text_fr.parquet

# 2. detector A, French (~4 h on a 6 GB card; faster on a T4)
python ml/train/text_roberta.py --data ml/artifacts/data/text_fr.parquet \
    --out models/text-roberta-fr/1.0.0 --init almanach/camembert-base \
    --epochs 3 --bs 8 --grad-accum 4 --max-len 512 --max-val 8000 --patience 2

# 3. everything after training: score val and test, fit the combiner on val,
#    write the ablation report, check the language router
bash ml/pipeline_fr.sh
```

`pipeline_fr.sh` names its score files `text_fr_<split>.parquet` rather than the
default, because the default is what the English run already wrote and
overwriting it would silently invalidate every English number in
`docs/FINETUNING_METRICS.md`.

There is no held-out-generator or attacked split for French: neither was
generated for that corpus, so cross-generator and attack robustness are
unmeasured there. `docs/DATASET.md` §3.6 lists what else the corpus cannot
show.

To serve both languages, set the French pair alongside the English one; the
zero-shot component is multilingual and is shared rather than loaded twice.

```bash
export TEXT_ROBERTA_FR=models/text-roberta-fr/1.0.0
export TEXT_COMBINER_FR=models/text-combiner-fr/1.0.0/combiner.json
```

### Over- and underfitting

Every trainer runs `ml/eval/fit_diagnosis.py` when it finishes and writes
`fit_diagnosis.json` beside the model, so no run has to be asked about. To
re-check an existing model:

```bash
python ml/eval/fit_diagnosis.py models/text-roberta-fr/1.0.0
```

It reads the loss curves, the train/validation gap, the absolute level, and the
drop from the test split to generators held out of training -- the last being
the check the others cannot make. The image EfficientNet scores 0.996 on test
and 0.408 on unseen generators, and only that comparison sees it.

A drop between 0.08 and 0.20 is reported as distribution shift rather than
overfitting: the frozen-backbone image probe drops 0.105 and has almost no
capacity to memorise. And a "healthy" verdict means the run is sound, not that
the result is strong -- for that, the next section.

### Correcting a combiner that validation data cannot judge

`fit_combiner.py --prior` fixes the ratio between components and fits only the
scale and intercept; `--temperature` divides the fitted coefficients, which
leaves AUC untouched and spreads out saturated probabilities. Both exist
because the image and text combiners each had a fault their own validation
split could not reveal (`docs/FINETUNING_METRICS.md` §11):

```bash
# text: same fit, honest probabilities (80% saturated -> 0.1%, AUC unchanged)
python ml/train/fit_combiner.py --scores ml/artifacts/scores/text_val_none.parquet \
    --features roberta_logit bino_score burstiness --temperature 2 \
    --out models/text-combiner/1.2.0/combiner.json --version 1.2.0

# image: val holds one generator family, so do not let it choose the component
python ml/train/fit_combiner.py --scores ml/artifacts/scores/image_val_none.parquet \
    --features effnet_logit univfd_logit --prior univfd_logit=2,effnet_logit=1 \
    --out models/image-combiner/1.2.0/combiner.json --version 1.2.0
```

Choose a prior from what is known about each component's failure mode. Choosing
it by trying ratios against the held-out split turns that split into training
data and the number it reports stops meaning anything.

### Checking the corpora, and handing them over

```bash
python ml/eval/verify_dataset.py --root .          # the working data
python scripts/export-dataset.py                  # a folder for someone to inspect
```

`verify_dataset.py` re-derives every published row count from the parquet
files, then checks what the splits share. It exits non-zero only when a
**fitted** split (`train` or `val`) shares a source document with another
split; two evaluation splits sharing one is expected and is reported as such,
because RAID gives a single human prompt a continuation from every generator
and an attacked variant of each. Holding out Cohere, Cohere-chat and MPT-chat
therefore holds out generators, not prompts: `test` and `heldout` share 392
groups and no identical text. See `docs/DATASET.md` §1.2b.

`export-dataset.py` writes a self-contained folder -- the three parquet files,
per-split CSV samples that open in Excel, counts, checksums, example images and
the reports -- to the Desktop, or to a path given as its one argument.

### Is the benchmark actually hard?

```bash
python ml/eval/trivial_baseline.py                                        # English
python ml/eval/trivial_baseline.py --data ml/artifacts/data/text_fr.parquet
```

Fits length-only and TF-IDF baselines on train and scores them on the other
splits. A fine-tuned transformer that barely beats word counting is reporting a
property of the corpus, not of itself. Run this before quoting any
in-distribution AUC: on the English split TF-IDF reaches 0.9939 against the
detector's 0.9987. See `docs/FINETUNING_METRICS.md` §10.1.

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
* A combiner can be worse than its own best component out of distribution. The
  image one was: 0.706 against the probe's 0.874 on unseen generators. Always
  check the ensemble against each part on the hardest split, not just the test
  split, or the ensemble gets credit for a number it is not earning.
* Report `eval/trivial_baseline.py` next to any in-distribution AUC. Without it,
  a near-perfect score cannot be told apart from a corpus that counting words
  would separate anyway.
* One figure per language hides more than it shows. The French corpus spans
  0.88 to 0.99 for the same baseline depending only on how each portion was
  built (`docs/FINETUNING_METRICS.md` §10.1b), so break results down by source
  and, where the corpus records it, by authorship.
