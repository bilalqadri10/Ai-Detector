# Fine-tuning: metrics before and after

Measured results for the AI Content Detection Platform, comparing each
detector **before** any training by this project against the **same detector
after** it, plus the reasoning behind the approach.

Every number here was produced by running this project's own code on its own
hardware. Nothing is quoted from a paper or estimated. Where a measurement was
not taken, this document says so instead of filling the gap.

- **Hardware** — single 6 GB GPU (batch size 8, gradient accumulation 4)
- **Data** — 177,095 text documents; 100,722 images (148,975 collected, 48,253
  exact duplicates removed)
- **Splits** — group-wise, so documents sharing a source article and images
  sharing a source scene never straddle a split boundary
- **Sources** — `ml/artifacts/reports/` (`text.md`, `image.md`,
  `cross_generator.md`, `homoglyph_defence.md`) and the baseline run described
  in §1

---

## Summary

| | Before | After | Change |
|---|---:|---:|---:|
| Text AUC, in-distribution test | 0.8406 | **0.9987** | +0.158 |
| Text AUC, unseen generators | 0.6473 | **0.9987** | +0.351 |
| Text AUC, adversarial attacks | 0.6953 | **0.9857** | +0.290 |
| Text F1, in-distribution test | 0.7834 | **0.9935** | +0.210 |
| Text false-positive rate | 0.1025 | **0.0125** | −9.0 pp |
| Homoglyph attack recall | 0.035 | **1.000** | +0.965 |
| Image AUC, in-distribution test | — not measurable, see §3 | 0.997 | — |
| Image AUC, unseen generators | 0.874 (probe only) | 0.706 (full ensemble) | **−0.168** |

Read these alongside §10, which shows that a bag-of-words baseline reaches
0.9939 on the same test split, and that the abstention band fires on 0.1% of
documents.

The last row is not a typo. Fine-tuning improved every in-distribution figure
and made cross-generator performance **worse**. That result is explained in §3
and §4 and it drove the deployment recommendation in §7.

---

## 1. Text — before and after fine-tuning

### What "before" and "after" mean

**Before** is `openai-community/roberta-base-openai-detector` taken straight
from the Hugging Face hub with no training by this project. It is a published
detector in its own right, trained on GPT-2 output, which makes it a fair
baseline rather than a straw man: the question is what *our* fine-tuning added
on top of an existing detector.

**After** is `models/text-roberta/1.1.0`, that same checkpoint fine-tuned on
this project's training split.

Both were scored by the same script (`ml/eval/score.py`), on the same splits,
with the same 4,000-item limit and the same seed (42), then compared
item-for-item on the ids both runs saw. The stock checkpoint orders its classes
the opposite way round (`Fake` at index 0, where our fine-tune uses
`{0: human, 1: ai}`); the AI class index is resolved from each checkpoint's own
`id2label`, so the baseline is scored the right way up and not inverted.

### Results

| Split | n | AUC before | AUC after | F1 before | F1 after | FPR before | FPR after | Recall before | Recall after |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| test (in-distribution) | 4000 | 0.8406 | **0.9987** | 0.7834 | **0.9935** | 0.1025 | **0.0125** | 0.7100 | **0.9995** |
| heldout (unseen generators) | 3810 | 0.6473 | **0.9987** | 0.5140 | **0.9898** | 0.1025 | **0.0125** | 0.3851 | **0.9934** |
| attacked (11 attack types) | 4000 | 0.6953 | **0.9857** | 0.6234 | **0.9265** | 0.2365 | **0.1495** | 0.5600 | **0.9920** |

Three things are worth drawing out.

**The baseline misses most AI text.** Recall of 0.7100 in distribution means
roughly three in ten machine-written documents went undetected, and on
generators it had not seen, recall of 0.3851 means it missed **nearly two
thirds**. The published checkpoint was trained on GPT-2; modern instruction-tuned
models do not look like GPT-2.

**The baseline accuses humans.** A false-positive rate of 0.1025 means about one
human document in ten was labelled AI-generated. For the setting this system is
built for, that alone disqualifies it. Fine-tuning cut it to 0.0125.

**The gain is largest where it matters most.** The improvement on unseen
generators (+0.351 AUC) is more than double the in-distribution gain (+0.158).
Fine-tuning on eleven generators rather than one did not merely sharpen the
model on familiar data — it broadened what the model recognises.

---

## 2. Text — how much each component contributes

Fine-tuning one model is only part of the design. This is every text component
measured on the same splits (`ml/artifacts/reports/text.md`).

| Split | System | n | AUC | F1@0.5 | FPR@0.5 |
|---|---|---:|---:|---:|---:|
| test | Stock checkpoint (no training) | 4000 | 0.841 | 0.783 | 0.103 |
| test | Binoculars (zero-shot, never trained) | 4000 | 0.872 | 0.823 | 0.043 |
| test | RoBERTa (fine-tuned) | 4000 | 0.999 | 0.994 | 0.013 |
| test | Fixed-weight blend | 4000 | 0.996 | 0.994 | 0.013 |
| test | **Learned combiner (shipped)** | 4000 | **1.000** | **0.994** | **0.011** |
| heldout | Binoculars (zero-shot) | 3810 | 0.893 | 0.834 | 0.043 |
| heldout | RoBERTa (fine-tuned) | 3810 | 0.999 | 0.990 | 0.013 |
| heldout | **Learned combiner** | 3810 | **0.999** | **0.990** | **0.011** |
| attacked | Binoculars (zero-shot) | 4000 | 0.786 | 0.733 | 0.093 |
| attacked | RoBERTa (fine-tuned) | 4000 | 0.986 | 0.926 | 0.149 |
| attacked | Fixed-weight blend | 4000 | 0.946 | 0.928 | 0.147 |
| attacked | **Learned combiner** | 4000 | **0.988** | **0.937** | **0.117** |

Observations:

- **Zero-shot Binoculars (0.872) beats the untrained supervised baseline
  (0.841)** in distribution, and beats it far more convincingly on unseen
  generators (0.893 against 0.647). A method that never sees a label cannot
  overfit to a generator.
- **The learned combiner earns its place mainly through the false-positive
  rate**, not through AUC. On the attacked split it cuts FPR from 0.149 to
  0.117 while *raising* F1 from 0.926 to 0.937 — it is not simply trading
  recall for precision.
- **A fixed-weight blend is not good enough.** On the attacked split it scores
  0.946 AUC, *below* the fine-tuned RoBERTa alone at 0.986. Averaging a strong
  detector with a weaker one damages the strong one. The weights have to be
  learned.

At the shipped operating point (abstention band 0.2–0.5) the combiner decides
99.9% of in-distribution items and 98.4% of attacked items, with F1 0.994 and
0.940 on the items it decides.

---

## 3. Image — why there is no "before fine-tuning" number

For images, a pre-fine-tuning measurement is **not meaningful and was not
taken**, and it is worth being precise about why rather than publishing a
placeholder.

EfficientNet-B4 arrives pre-trained on ImageNet with a 1,000-class object
classifier on top. There is no "real against AI-generated" head to evaluate;
attaching a randomly initialised two-class head and measuring it would report
chance (AUC ≈ 0.5) and would be a statement about random numbers, not about the
backbone.

The informative comparison for images is therefore **how much training**, not
training against none:

| Detector | Trainable parameters | Backbone |
|---|---:|---|
| UnivFD (CLIP probe) | 769 | CLIP ViT-L/14, **frozen** |
| EfficientNet-B4 | ~19,000,000 | fully fine-tuned |

| Split | Detector | n | AUC | F1@0.5 | FPR@0.5 |
|---|---|---:|---:|---:|---:|
| test (in-distribution) | UnivFD — 769 trainable weights | 4000 | 0.979 | 0.926 | 0.065 |
| test | EfficientNet-B4 — fully fine-tuned | 4000 | **0.996** | **0.971** | 0.034 |
| test | **Learned combiner** | 4000 | **0.997** | **0.973** | **0.023** |
| heldout (4 unseen generators) | UnivFD — 769 weights | 16000 | **0.874** | **0.746** | 0.104 |
| heldout | EfficientNet-B4 — fully fine-tuned | 16000 | 0.408 | 0.388 | 0.071 |
| heldout | Learned combiner | 16000 | 0.706 | 0.418 | **0.030** |

**In distribution, 19 million trained parameters beat 769 of them by 0.017 AUC.
On unseen generators, those same 769 weights beat the fine-tuned network by
0.466.** This is the single most important measurement in the project.

### Fine-tuning did not just fail out of distribution — it inverted

A detector that is merely confused produces uncertain scores. EfficientNet
produced confidently *wrong* ones. Mean logit by class, per generator:

| Generator | EffNet, AI images | EffNet, real images | UnivFD, AI images | UnivFD, real images |
|---|---:|---:|---:|---:|
| adm | −2.49 | −1.55 | −1.72 | −4.70 |
| biggan | −3.09 | −1.57 | 1.69 | −4.76 |
| glide | −1.69 | −1.52 | 1.66 | −4.62 |
| midjourney | 1.17 | −1.57 | 2.23 | −4.71 |

On BigGAN, ADM and GLIDE the fine-tuned network assigns AI images a *lower* AI
score than real images. This was checked against the files on disk to rule out
a label-ordering mistake. UnivFD separates the classes correctly on all four.

### The failure is architecture-family-specific

| Generator | Family | EffNet AUC | UnivFD AUC |
|---|---|---:|---:|
| midjourney | latent diffusion (close to SD v1.4) | 0.961 | 0.903 |
| glide | diffusion | 0.438 | 0.904 |
| adm | diffusion | 0.292 | 0.712 |
| biggan | **GAN** | 0.181 | 0.927 |

EfficientNet transfers fine to Midjourney — another latent diffusion model, much
like its training generator — and collapses on BigGAN, a GAN. It learned Stable
Diffusion v1.4's low-level fingerprint, not a general property of synthetic
images.

### The combiner inherits the problem

Standardised combiner weights:

| Fitted on | EffNet weight | UnivFD weight |
|---|---:|---:|
| Validation (in-distribution) | 4.56 | 2.42 |
| A shifted generator (glide) | **−0.59** | 2.67 |

Fitted on in-distribution validation data, the combiner weights the
generator-bound detector nearly twice as heavily as the one that generalises,
and so scores 0.706 on unseen generators — **worse than UnivFD's 0.874 alone**.
Refitted under shift it drives EffNet's weight *negative*: it learns to subtract
that signal, recovering 0.882. But that costs in-distribution accuracy
(0.997 → 0.740).

| Fit | In-distribution | Unseen generators |
|---|---:|---:|
| Validation-fit (shipped) | **0.997** | 0.706 |
| Shift-fit | 0.740 | **0.882** |

No single linear combiner wins both regimes.

---

## 4. Robustness — before and after the confusable fold

This is a second before/after pair, and it is a defence rather than a training
change: no retraining was involved.

Substituting Latin letters with visually identical Cyrillic and Greek
codepoints leaves text unchanged to a reader but cut AI recall to **0.035**.

| Attack | n (AI) | Recall before | Recall after | AUC before | AUC after |
|---|---:|---:|---:|---:|---:|
| **homoglyph** | 228 | **0.035** | **1.000** | **0.686** | **0.996** |
| zero_width_space | 238 | 0.920 | 0.920 | 0.947 | 0.947 |
| paraphrase | 238 | 0.975 | 0.975 | 0.987 | 0.987 |
| insert_paragraphs | 242 | 0.992 | 0.992 | 0.990 | 0.990 |
| upper_lower | 224 | 0.996 | 0.996 | 0.993 | 0.993 |
| article_deletion | 234 | 0.996 | 0.996 | 0.996 | 0.996 |
| number | 69 | 1.000 | 1.000 | 0.995 | 0.995 |
| alternative_spelling | 170 | 1.000 | 1.000 | 0.995 | 0.995 |
| synonym | 219 | 1.000 | 1.000 | 0.994 | 0.994 |
| perplexity_misspelling | 117 | 1.000 | 1.000 | 0.995 | 0.995 |
| whitespace | 21 | 1.000 | 1.000 | 0.996 | 0.996 |

Split-level effect:

| Split | AUC before | AUC after | F1 before | F1 after | Clean-data cost |
|---|---:|---:|---:|---:|---|
| attacked | 0.9525 | **0.9878** | 0.8788 | **0.9372** | — |
| test | 0.9995 | 0.9995 | 0.9933 | 0.9938 | none |
| heldout | 0.9991 | 0.9991 | 0.9901 | 0.9901 | none |

The fix costs nothing on clean text — the AUC is identical to four decimal
places — because the fold is a no-op on text containing no confusables.

**The mechanism was tokenisation, not semantics.** The substitution inflated
tokens-per-character by **3.88×**, shattering words into rare multi-byte
subwords and pushing roughly three quarters of each document outside the
512-token window. The model was not fooled; it never saw most of the document.

---

## 5. Image robustness to common degradation

| Condition | EffNet | UnivFD | Combiner | Combiner F1 |
|---|---:|---:|---:|---:|
| None | 0.996 | 0.979 | 0.997 | 0.973 |
| JPEG quality 75 | 0.996 | 0.979 | 0.997 | 0.973 |
| JPEG quality 50 | 0.989 | 0.952 | 0.991 | 0.955 |
| Downscale 0.5× | 0.873 | 0.875 | 0.928 | **0.292** |

Halving the resolution holds AUC at 0.928 while F1 collapses to 0.292: the
**ranking survives but the 0.5 threshold does not**. Reporting AUC alone would
have hidden this completely, which is why AUC, F1 and FPR are reported together
throughout this document.

---

## 6. The approach

### Two detectors per modality, chosen to fail differently

| Modality | Detector A | Detector B |
|---|---|---|
| Text | RoBERTa, supervised fine-tune | Binoculars, zero-shot perplexity ratio |
| Image | EfficientNet-B4, supervised fine-tune | UnivFD, linear probe on frozen CLIP |

In each pair, A is trained on labels and B is not. Ensembling only pays when
members make *different* mistakes; two fine-tuned CNNs would fail on the same
inputs for the same reason and average to roughly one CNN. §2 and §3 show the
pairs diverging exactly as intended — Binoculars holds 0.893 on unseen
generators where the untrained supervised baseline falls to 0.647, and UnivFD
holds 0.874 where EffNet falls to 0.408.

### A learned combiner, fitted on validation only

Detector scores are combined by logistic regression fitted on the **validation
split alone** — never on test or held-out data — and its coefficients are then
folded back into raw feature space so inference needs no scaler. §2 shows why a
fixed-weight average was rejected: it scored 0.946 on the attacked split against
0.986 for the fine-tuned detector by itself.

### Fine-tuning choices

- **Started from a detector, not from scratch.** `roberta-base-openai-detector`
  already encodes detection-relevant features; §1 measures what our training
  added to it. Training a transformer from scratch on 6 GB of GPU memory is not
  feasible, and would be worse if it were.
- **Froze the CLIP backbone for UnivFD.** 769 trainable weights against 19
  million. §3 shows this is the reason it generalises: there are not enough
  parameters to memorise a generator's fingerprint.
- **Class-weighted loss, not majority-class downsampling.** Downsampling
  discards real data; weighting keeps all of it.
- **Group-wise splits.** Documents sharing a source article, and images sharing
  a source scene, never straddle a split boundary — otherwise near-duplicates
  leak across and inflate every number in this document.
- **Aspect-preserving resize.** The routine squash to 224×224 destroys the
  high-frequency artefacts image detection depends on.

### Evaluation choices

- **Three regimes, never averaged**: in-distribution, unseen generators,
  adversarial. A single headline number would have hidden both the
  cross-generator collapse and the homoglyph bypass.
- **AUC, F1 and FPR together.** §5 is the case in point: AUC 0.928 with F1
  0.292.
- **Abstention instead of a forced choice.** Probabilities inside the 0.2–0.5
  band return `uncertain`. A false accusation is the costliest error this system
  can make, so the honest answer inside the uncertainty band is "I don't know".
- **An adversarial split from the start.** The homoglyph bypass is invisible to
  any evaluation that only uses clean text; §4 would never have been found.

---

## 7. What follows for deployment

1. **Text: ship the ensemble.** It is the best system in all three regimes.
2. **Images against known generators: ship the ensemble** (0.997).
3. **Images against unknown generators: ship UnivFD alone.** At 0.979
   in-distribution and 0.874 unseen it is strong in both, with no regime to
   detect. The full ensemble scores 0.706 — the extra detector is a liability
   here.
4. **The proper fix (FYP-II): a calibration generator** held out of both
   training and the final test set, so the combiner can be fitted under
   distribution shift without leaking test information. The shift-fit result
   (0.882) shows the headroom; it is not a usable number by itself because its
   glide column is in-sample.

---

## 8. Reproducing these numbers

```bash
# Baseline: the stock checkpoint, no training by this project (§1)
python ml/eval/score.py --modality text --data ml/artifacts/data/text.parquet \
    --split test --limit 4000 \
    --roberta openai-community/roberta-base-openai-detector \
    --out ml/artifacts/scores/text_test_basemodel.parquet
# (repeat for --split heldout and --split attacked)

python ml/eval/baseline_compare.py        # the before/after table in §1

python ml/run_pipeline.py                 # train and score both modalities (§2, §3, §5)
python ml/run_genimage.py                 # held-out generator protocol (§3)
python ml/run_crossgen_final.py           # cross-generator comparison and refit (§3)
python ml/run_homoglyph_rescore.py        # adversarial rescore (§4)
```

Reports are written to `ml/artifacts/reports/`.

---

## 10. Two things these numbers hide

Both were found by probing the running service rather than by reading the
tables above, and both change how the earlier sections should be read.

### 10.1 The task is easier than 0.999 suggests

A TF-IDF bag-of-words model with a logistic regression on top — no neural
network, no pretraining, seconds to fit on 60,000 documents — reaches **0.9939
AUC on the same test split** the fine-tuned RoBERTa scores 0.9987 on.

| Model | val | test | attacked |
|---|---:|---:|---:|
| Document length in characters | 0.6831 | 0.6838 | 0.4052 |
| Document length in words | 0.6486 | 0.6486 | 0.3258 |
| TF-IDF (1–2 grams) + logistic regression | 0.9938 | **0.9939** | 0.9243 |
| RoBERTa, fine-tuned (§1) | — | **0.9987** | **0.9857** |

TF-IDF per source on test: 0.9961 on HC3, 0.9877 on RAID.

So the corpus is very nearly separable by word frequency alone, and **0.999 on
the test split is mostly the benchmark being easy rather than the model being
deep.** Any reading of §1 or §2 that treats the third decimal place as
meaningful is reading too much into it.

The fine-tune is still worth what §1 measures, and the attacked column is where
that shows: the word-counting model falls to 0.9243 there while the fine-tuned
detector holds 0.9857, and on unseen generators §1's 0.647 → 0.999 is
generalisation TF-IDF has no mechanism for — it has only the training
vocabulary. Length is worth noting for a different reason: below 0.5 on
attacked, it is actively anti-correlated, because the attacks lengthen text.

The deployment-relevant numbers are therefore the held-out and attacked
columns, not the test column, plus the mixed-document result below.

Reproduce: `python ml/eval/trivial_baseline.py`. The held-out split is all-AI,
so it has no AUC for a single-score baseline and the script skips it.

### 10.1b The French corpus is not saturated, and that is instructive

The same baseline run on the French corpus (`--data
ml/artifacts/data/text_fr.parquet`) behaves quite differently:

| | English | French |
|---|---:|---:|
| Length in words | 0.6486 | 0.7995 |
| TF-IDF + logistic | 0.9939 | 0.9521 |
| Fine-tuned detector | 0.9987 | 0.999 (epoch 1) |
| **Gap, model over TF-IDF** | **0.005** | **0.047** |

The gap is roughly ten times wider, so the French detector is doing work the
word-counting model cannot. Breaking the French result down shows where that
comes from:

| TF-IDF on the French test split | rows | AUC |
|---|---:|---:|
| `hc3_fr` source | 7,457 | 0.9906 |
| `mgt_fra` source | 15,816 | 0.8956 |
| human vs **fully** AI-generated | 2,819 | 0.9928 |
| human vs **partly** rewritten | 1,599 | **0.8803** |

HC3-French is as saturated as English HC3 — unsurprising, since it is built
the same way: a human answer and a chatbot answer written independently about
the same question, so the two halves differ in topic vocabulary as well as in
authorship. A bag of words separates them almost perfectly.

The part-human documents are the opposite case. An LLM rewrote part of a human
article in place, so the machine text inherits the human's subject, named
entities and register. The vocabulary shortcut is largely gone and TF-IDF falls
to 0.8803, eleven points below its score on wholly generated text.

Two consequences:

1. **This is the measurement that justifies refusing to pad the French corpus
   to 200,000 documents with unmatched human text** (`docs/DATASET.md` §3.5).
   Padding with, say, French Wikipedia would have added human documents whose
   topics no machine document shares, manufacturing exactly the separability
   that makes the English figure uninformative. The corpus was left at 232,737
   instead, and the harder number is the more honest one.
2. **Difficulty is a property of how a corpus was built, not of the language.**
   Independently written pairs are easy whatever the language; in-place
   rewrites are hard. Reporting one figure per language hides a spread wider
   than the difference between the languages.

### 10.2 The abstention band almost never fires

The service documents a band of 0.2 – 0.5 in which it answers "uncertain"
rather than guessing. In practice it is close to dead code:

| Split | n | In the 0.2–0.5 band | RoBERTa saturated (p<0.01 or >0.99) |
|---|---:|---:|---:|
| val | 4,000 | 0.025% | 99.8% |
| test | 4,000 | 0.100% | 99.5% |
| heldout | 3,810 | 0.105% | 99.5% |
| attacked | 4,000 | 1.650% | 96.7% |

The detector emits 0.0 or 1.0 and almost nothing between, and it dominates the
combiner (standardised coefficient 6.01, against 0.41 for Binoculars and 0.48
for burstiness), so the combined probability rarely lands in the band. The
threshold is implemented correctly; the probability distribution makes it
meaningless.

**This had a user-visible consequence.** A document that is part human and part
machine was cleared outright:

| Document | p | Verdict | Sentences scoring as AI |
|---|---:|---|---|
| Wholly human | 0.0002 | real | 0 of 4 |
| Wholly AI | 0.9760 | ai_generated | 2 of 4 |
| Half human, half AI | 0.0003 | **real** | 2 of 8 (peaks 0.87, 0.91) |

The whole-document score reads all the text at once, so a human passage
dilutes a machine-written one to nothing — while the service's own
per-sentence evidence said otherwise and nothing consulted it.

Measured over 240 documents built from the test split, scored through the
running service (`ml/eval/mixed_documents.py --n 60 --half-chars 550`), with
the segment rule of this section in place:

| Group | n | Called AI | Uncertain | Called real | Mean AI-sentence fraction |
|---|---:|---:|---:|---:|---:|
| Mixed, human then AI | 60 | 90.0% | 10.0% | **0.0%** | 0.602 |
| Mixed, AI then human | 60 | 93.3% | 6.7% | **0.0%** | 0.589 |
| Pure human | 60 | 3.3% | 13.3% | 83.3% | 0.073 |
| Pure AI | 60 | 100.0% | 0.0% | 0.0% | 0.990 |

**No mixed document is cleared as real any more**, against 10% and 6.7% before
the rule, and the abstention band now fires at all — it was 0.00% across all
240 documents.

The cost is **13.3% of wholly human documents returning "uncertain"** instead
of "real". An earlier tuning pass put that figure at 5%; that pass used the
faulty joiner described below and underestimated it. 13.3% is the measured
cost of the rule as deployed. The trade is still deliberate — "uncertain" asks
the reader to look, while clearing a document that contains machine-written
passages is the failure this system exists to prevent — but it is a larger
trade than first reported, and it is the one to argue about.

> **A fault in the first measurement.** The generator joined the two halves
> with a literal `

` — the four-character string, not a paragraph break — so
> every synthetic document carried a visible seam. Fixed in
> `ml/eval/mixed_documents.py`; the table above is from the repaired run. The
> direction of the result did not change, the human-document cost did.

### 10.3 The same rule against real part-AI documents

Synthetic concatenations are generous: the seam is abrupt and the halves are on
different topics. The French corpus holds 15,998 documents that genuinely are
part human and part machine, where an LLM rewrote part of a human article in
place — same topic, same voice, no seam — and §10.1b shows these are the
hardest material in either corpus, with a bag-of-words baseline reaching only
0.8803 on them against 0.9928 on wholly generated text.

Scored with the French detector and combiner
(`mixed_documents.py --data ml/artifacts/data/text_fr.parquet --kind-column kind`):

| Group | n | Called AI | Uncertain | Called real | Mean AI-sentence fraction |
|---|---:|---:|---:|---:|---:|
| Real part-AI, rewritten in place | 60 | **98.3%** | 0.0% | 1.7% | 0.827 |
| Pure human | 60 | 0.0% | 1.7% | 98.3% | 0.000 |
| Pure AI | 60 | 100.0% | 0.0% | 0.0% | 0.738 |

98.3% caught, and almost no cost on human documents.

**This number is not comparable with §10.2, and it is not evidence that the
segment rule generalises.** 12,811 of the French corpus's part-AI documents sit
in its *training* split, labelled AI, so the detector was taught this case
directly. The split is group-wise, so measuring on the 1,599 held-out ones is
real generalisation — but of the labelling, not of the rule. The rule in fact
never fired here: the whole-document score already catches these documents, so
0.0% needed downgrading to "uncertain". Only §10.2, where no part-AI document
was ever trained on, speaks to the rule.

Read together, the two sections say something more useful than either alone.
**Where a corpus contains part-AI documents, label them and the detector learns
the case; where it does not, a per-sentence rule is needed to cover it, and
that rule costs 13.3% of human documents an "uncertain" verdict.** The English
corpus is the second situation, which is why the rule exists. Building an
English corpus with real part-AI documents would be the better fix, and is
work for FYP-II rather than a tuning change.


---

## 11. Two faults the validation split could not show

Both were found by asking whether the models were overfitted. One was, one was
not, and neither answer was visible in the metric the training run printed.

### 11.1 The text detector is not overfitted; it is overconfident

Leave-one-generator-out inside the validation split — fit on seven of its eight
AI generators, score the eighth, repeat — gives **0.997 to 0.999** at every
regularisation strength, worst single generator (mpt) 0.988. That agrees with
the held-out column in §2: 0.999 on generators never trained on. The text model
generalises.

What it does instead is claim near-certainty about everything. 80% of its
outputs sit beyond 0.99 or below 0.01. Dividing the combiner's coefficients by
2 is temperature scaling, which cannot reorder anything:

| Split | AUC before → after | F1 before → after | Saturated before → after |
|---|---|---|---|
| test | 0.9995 → 0.9995 | 0.9938 → 0.9938 | 80.0% → **0.1%** |
| heldout | 0.9991 → 0.9991 | 0.9901 → 0.9901 | 80.3% → **0.1%** |
| attacked | 0.9878 → 0.9878 | 0.9372 → 0.9372 | 64.8% → **0.1%** |

Identical accuracy, honest probabilities, no cost. `text-combiner` 1.2.0.

This does **not** revive the abstention band of §10.2. No temperature does:
band occupancy goes from 0.9% at T=4 to 49.5% at T=8, because the logits are
bimodal with a wide gap and the corpus holds almost no genuinely ambiguous
documents. That is why the per-sentence rule, not a threshold change, was the
right fix — threshold tuning could not have worked.

### 11.2 The image combiner was fitted on one generator

The image EfficientNet **is** overfitted, and §3 already reports it: 0.996 on
test, 0.408 on generators held out of training, worse than chance.

The part not previously noticed is what that did to the ensemble. The image
validation split contains exactly one generator family — `sd-v1.4` and
`sd-v1.4-cifake` are the same generator from two collections — so the combiner
never saw a second generator and could not learn that EfficientNet's confidence
is generator-specific. A free fit gave it 65% of the standardised weight (4.56
against the probe's 2.42). Correct on validation; wrong everywhere else. The
result was a combiner **worse than its own best component** on unseen
generators:

| On unseen generators | AUC |
|---|---:|
| UnivFD probe alone | 0.874 |
| Fixed 50/50 weights | 0.800 |
| Learned combiner 1.1.0 | **0.706** |

The fix fixes the ratio at 2:1 in favour of the probe and fits only the scale
and intercept on validation. The ratio was chosen on the reasoning that
EfficientNet's failure mode is known and measured while a frozen CLIP backbone
with a linear head has little capacity to memorise — **not** by trying ratios
against the held-out split, which would have converted that column from a
measurement into a fit. The held-out split was touched once, after the ratio
was decided:

| Image combiner | test AUC | test F1 | unseen-gen AUC | unseen-gen F1 |
|---|---:|---:|---:|---:|
| 1.1.0, free fit | 0.9972 | 0.9726 | 0.7056 | 0.4177 |
| **1.2.0, prior** | 0.9953 | 0.9669 | **0.8422** | **0.6150** |

0.002 AUC on the easy split buys **0.137 AUC and 0.197 F1** where it matters.
1.2.0 still trails the probe alone on unseen generators (0.842 against 0.874)
while beating it comfortably on test (0.995 against 0.979), which is the point
of an ensemble: most of the generalist's robustness, and the supervised
model's precision where it is trustworthy.

### 11.3 What this changes about reading §1 to §3

A single in-distribution number cannot distinguish a model that learnt the task
from one that learnt its training generators; §3's image row and §2's text row
look similar and mean opposite things. `ml/eval/fit_diagnosis.py` now runs at
the end of every training run and writes `fit_diagnosis.json` beside the model,
checking the loss curves, the train/validation gap, and the drop from test to
held-out generators, which is the check that catches what the others miss.

Its first live use found that the French run overfitted in its third epoch
(validation loss 0.0255 at epoch 2, 0.0539 at epoch 3) and that the best
checkpoint was restored, so the saved weights are the good ones and the cost
was 80 minutes of wasted GPU time. Two epochs is the right number for that
corpus.

---

## 9. Limitations

1. **The image "before" column does not exist** (§3). An ImageNet classifier has
   no AI-versus-real head, so there is nothing honest to measure. The
   probe-against-fine-tune comparison is given in its place.
2. **Image results are in-distribution unless labelled held-out.** 0.874 is the
   deployment-relevant figure, not 0.997.
3. **CIFAKE is 32×32 upscaled and single-generator**, which inflates the
   in-distribution image numbers. GenImage carries the honest result.
4. **Four of GenImage's eight held-out generators were evaluated**; shards were
   capped to fit local disk and time.
5. **Training sees the first 512 tokens; inference averages up to eight
   512-token chunks.** The effect of this mismatch is untested.
6. **The text held-out split holds unseen generators, not unseen domains.**
   Cross-domain generalization is unmeasured.
7. **`text-combiner` 1.1.0 is paired with `text-roberta` 1.2.0 in the running
   service.** The combiner has not been refitted against the newer detector. The
   §1 "after" column uses 1.1.0 throughout, so that comparison is internally
   consistent; the §2 combiner rows are 1.1.0 as well.
8. **The test split is nearly separable by word frequency** (§10.1). A TF-IDF
   baseline reaches 0.9939 there, so in-distribution AUC is a weak signal of
   model quality on this corpus.
9. **The abstention band is close to inert** (§10.2). It fires on 0.1% of test
   documents because the detector is saturated. The mixed-document rule now
   covers the case that mattered, but the band itself remains unusable until
   the detector is calibrated.
10. **The mixed-document rule costs 13.3% of wholly human documents an
   "uncertain" verdict** (§10.2). It is tuned on 240 synthetic concatenations,
   which are generous: an abrupt seam between two topics. The real part-AI
   documents it was validated against (§10.3) sit in the French corpus, whose
   detector was trained on that case, so they cannot show whether the rule
   generalises — only that labelling works where a corpus has such documents.
   An English corpus containing real part-AI documents is the proper fix.
11. **`text-combiner` 1.2.0 and `image-combiner` 1.2.0 are measured but are not
   the deployed default** (§11). The service must be started with them
   explicitly; see `models/README.md`.
12. **The image fix is a prior, not a cure.** EfficientNet still scores 0.408
   on unseen generators (§11.2). The combiner routes around that rather than
   repairing it, which would need training on more generator families.
