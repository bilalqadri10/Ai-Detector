# Dataset Report — Text and Image

Figures taken from the built manifests, not from source papers.
Text, English: `ml/artifacts/data/text.parquet` (177,095 rows).
Image: `ml/artifacts/data/image.parquet` (100,722 rows).
Text, French: `ml/artifacts/data/text_fr.parquet` (232,737 rows).

---

## 1. TEXT DATASET

### 1.1 What the data contains
- Human-written and AI-written prose, English, two public corpora.
- Source one: HC3, human and ChatGPT question-answer pairs.
- Source two: RAID, a large generated-text detection benchmark.
- Thirteen domains: reddit, wiki, news, medicine, finance, poetry, reviews.
- Also abstracts, books, recipes, open_qa, reddit_eli5, wiki_csai.
- Eleven AI generators: GPT-2, GPT-3, GPT-4, ChatGPT, Llama-chat.
- Also Mistral, Mistral-chat, Cohere, Cohere-chat, MPT, MPT-chat.
- Eleven adversarial attack types, plus unattacked original text.
- Attacks include paraphrase, homoglyph, synonym, zero-width-space, misspelling.

### 1.2 Quantity

The deployed English detector, `models/text-roberta/1.2.0`, trained on
`ml/artifacts/data/text_v2.parquet`. These are that file's figures. An earlier
build of 177,095 documents (`text.parquet`, train balanced to 80,744) trained
versions 1.0.0 and 1.1.0 and is superseded; it is kept only so those runs stay
reproducible.

- 208,404 documents in total after sampling and cleaning.
- Train split: 110,805 documents; 53,678 human and 57,127 AI, not forced even.
- Validation split: 18,056 documents; test split: 18,463 documents.
- Held-out unseen-generator split: 1,811 AI documents.
- Adversarial attacked split: 59,269 documents.
- HC3 contributed 91,550 rows; RAID contributed 116,854 rows.
- Overall balance: 91,300 human (43.8%), 117,104 AI documents.
- AI skew comes from RAID's many generator-attack combinations.
- Median length 139 words; mean 170; maximum 12,498; minimum 10.
- 36,569 distinct groups used as the anti-leakage unit.
- Two duplicate documents remain, both in train, both the same label.

### 1.2b What the splits share, and what they do not

Verified over the parquet itself, not asserted (`ml/eval/verify_dataset.py`):

- `train` shares **zero** groups and zero identical documents with `val`,
  `test`, `heldout` and `attacked`. No evaluation figure is inflated by a
  document the model trained on.
- `val` likewise shares nothing with the evaluation splits, so the combiner
  and the thresholds fitted on it saw none of the text they are judged on.
- The evaluation splits **do** share source prompts with each other: 392 groups
  between `test` and `heldout`, 1,962 between `test` and `attacked`, 392
  between `heldout` and `attacked`. No identical text in any pair.

That last point follows from how RAID is built: one human prompt receives a
continuation from each generator, and an attacked variant of each. Holding out
Cohere, Cohere-chat and MPT-chat therefore holds out *generators*, not prompts.
The consequence is that the test, held-out and attacked scores are not three
independent samples — but comparing them is precisely a controlled comparison,
the same prompts under a different generator, which is what the
test-versus-held-out gap is meant to measure.

### 1.3 How it was labelled
- Labels are source-derived, never human-annotated or crowdsourced.
- Human-written answers labelled 0; model outputs labelled 1.
- HC3 rule: human answer field zero, ChatGPT field one.
- RAID rule: model column not "human" implies label one.
- Generator, domain, attack stored as separate metadata columns.
- No manual annotation, so human label noise is negligible.
- Risk shifts instead to trusting each corpus's provenance.

### 1.4 Preprocessing steps
- Normalise line endings and literal escaped newline sequences.
- Strip RAID URL placeholder tokens and empty bracket pairs.
- Remove space before punctuation and inside English contractions.
- Collapse repeated spaces and three-or-more consecutive blank lines.
- Every rule applied to both classes, avoiding label bias.
- Drop any document shorter than twenty words.
- Split 70/15/15 by group, not by individual row.
- Same question or source document never crosses split boundaries.
- Balance training classes by sampling 40,372 rows each.

### 1.5 Feature vector construction
- Confusable fold maps homoglyph codepoints to ASCII first.
- Fold is length-preserving, so character offsets stay valid.
- RoBERTa tokenises text into 512 byte-level BPE tokens.
- Detector A emits one supervised RoBERTa AI logit.
- Detector B emits a Binoculars zero-shot perplexity-ratio score.
- Sentence-level burstiness computed as the third scalar feature.
- Final vector is three-dimensional: roberta_logit, bino_score, burstiness.
- Logistic combiner fitted on validation split only, preventing leakage.
- Coefficients folded back into raw feature space for serving.

### 1.6 Data quality BEFORE preprocessing
- HC3 human answers arrived pre-tokenised; AI answers did not.
- Space-before-period appeared in 85.9% human, 0.3% AI text.
- A single formatting rule alone reached 87.9% accuracy.
- A model could therefore win without reading content.
- This shortcut inflated early results to 0.99997 AUC.
- RAID text additionally carried URL placeholders and bracket artefacts.
- Very short fragments existed that carry no detectable signal.

### 1.7 Data quality AFTER preprocessing
- The same formatting rule now scores 50.0%, pure chance.
- All measured surface-cue gaps between classes fell near zero.
- Detection must now rely on wording, not punctuation style.
- Minimum-length filter removed fragments too short to score.
- Group splitting removed all question overlap between splits.
- Class balance enforced, so accuracy is directly interpretable.
- Honest held-out AUC is 0.999, with attacked text 0.988.

### 1.8 Remaining text limitations
- Labels assume each corpus's stated provenance is correct.
- Held-out split varies generator only, never domain.
- Training sees 512 tokens; inference averages eight chunks.

---

## 2. IMAGE DATASET

### 2.1 What the data contains
- Real photographs and AI-generated images, two public corpora.
- Source one: GenImage, ImageNet photos plus generator outputs.
- Source two: CIFAKE, CIFAR-10 photos and diffusion fakes.
- Five generators: SD v1.4, BigGAN, GLIDE, ADM, Midjourney.
- SD v1.4 used for training; remaining four strictly held out.
- Real images are ImageNet and CIFAR-10 natural photographs.
- GenImage resolution roughly 256 pixels and above.
- CIFAKE images are 32x32, later upscaled, low detail.
- Content is object-centric, following the ImageNet class distribution.

### 2.2 Quantity
- 148,975 images collected; 100,722 retained after deduplication.
- 48,253 duplicate or train-evaluation leaking files were removed.
- Train split: 45,935 images; validation split: 7,875 images.
- Test split: 7,923 images, same generator family as training.
- Held-out unseen-generator split: 38,989 images total.
- BigGAN 6,000 AI and 6,000 real, fully balanced.
- GLIDE, ADM, Midjourney each 3,000 AI, ~6,000 real.
- Overall balance: 54,994 real (54.6%), 45,728 AI.
- Training and validation splits are balanced far more tightly.

### 2.3 How it was labelled
- Labels derived from directory structure, never human annotation.
- GenImage folder "nature" labelled 0; folder "ai" labelled 1.
- CIFAKE folders REAL and FAKE map to the same convention.
- Generator name recorded from the source directory path.
- Every file SHA-256 hashed to detect exact duplicates.
- Verified on disk that labels match actual file locations.
- No manual annotation, so human label noise is negligible.

### 2.4 Preprocessing steps
- Decode bytes to RGB; verify each file opens cleanly.
- Unreadable or corrupt images skipped and counted, not substituted.
- Short side rescaled into a 224 to 512 pixel band.
- Long side capped at 1024 pixels to bound latency.
- Aspect ratio always preserved; never squashed to 224x224.
- Squashing would destroy the high-frequency artefacts detection depends on.
- Training augmentation takes a random 224 pixel crop.
- Random horizontal flip applied to training crops.
- Random JPEG re-encode, quality 60-100, at 50% probability.
- Gaussian blur applied to ten percent of training images.
- Evaluation path uses deterministic centre crop instead.
- Pixels normalised with standard ImageNet channel means and deviations.

### 2.5 Feature vector construction
- Detector A is EfficientNet-B4, fine-tuned end to end.
- EfficientNet-B4 emits one AI logit per input image.
- Detector B is UnivFD, a frozen CLIP ViT-L/14.
- CLIP backbone yields a 768-dimensional image embedding.
- Backbone stays frozen; only a linear probe trains.
- Linear probe reduces the 768 dimensions to one logit.
- Final vector is two-dimensional: effnet_logit and univfd_logit.
- Logistic combiner fitted on validation split only, preventing leakage.
- CLIP embeddings cached per split to avoid repeated extraction.

### 2.6 Data quality BEFORE preprocessing
- Raw shards contained duplicates spanning training and evaluation sets.
- Such overlap would have silently inflated reported accuracy.
- Held-out generators were badly imbalanced on first collection.
- Midjourney initially held only 64 AI against 5,993 real.
- That imbalance made its measured AUC statistically meaningless.
- CIFAKE images are upscaled 32x32, carrying little fine detail.
- Images arrive JPEG-compressed, already carrying encoder artefacts.

### 2.7 Data quality AFTER preprocessing
- SHA-256 deduplication removed 48,253 redundant or leaking files.
- No evaluation image now duplicates any training image.
- Midjourney AI count raised from 64 to 3,000.
- Every held-out generator now holds at least 3,000 AI.
- Held-out AUC is now statistically meaningful per generator.
- Original bytes written verbatim, avoiding a second JPEG re-encode.
- Resize policy preserves the artefacts forensic detection relies on.
- Classes near-balanced, so AUC and F1 stay interpretable.

### 2.8 Remaining image limitations
- CIFAKE upscaling still inflates in-distribution image scores.
- Only four of GenImage's eight generators were held out.
- Shard count capped by local disk and time budget.
- Resize-by-half remains the weakest evaluation condition tested.
- Real images come from ImageNet and CIFAR-10 only.
- In GenImage the real photographs are JPEG and the generated images PNG, so
  file format correlates with the label on disk. Format is never a model input,
  only decoded pixels are, and §2.4's random JPEG re-encode at quality 60-100
  with probability 0.5 exists to stop the detector reading compression
  artefacts as evidence. The JPEG-75 evaluation holding at 0.996 is what shows
  it worked; this is recorded because the correlation is visible in the files.

---

## 3. FRENCH TEXT DATASET

Built because an English detector does not abstain on French: it answers
confidently and wrongly. Built by `ml/data/build_text_fr.py`.

### 3.1 What the data contains
- Human-written and AI-written French prose, two public corpora.
- Source one: HC3-French, human and ChatGPT question-answer pairs.
- Source two: a multilingual machine-generated-text set, French portion.
- Six domains: news, reddit, finance, open, medicine, wiki.
- Three AI generators: ChatGPT, Command-R-Plus, Aya-23.
- Unlike the English corpus, it holds part-human part-AI documents.
- Those are human news articles an LLM rewrote in part, in place.
- No adversarial attack split: attacks were not generated for French.

### 3.2 Quantity
- 232,737 documents in total after cleaning and de-duplication.
- Train split: 186,191 documents; validation: 23,273; test: 23,273.
- 188,569 human (81.0%), 44,168 AI or part-AI documents (19.0%).
- By authorship: 188,569 human, 28,170 AI, 15,998 part-AI.
- The multilingual set contributed 158,164 rows; HC3-French 74,573.
- AI share by split: train 0.1895, validation 0.1918, test 0.1898.
- Part-AI documents: 12,811 train, 1,588 validation, 1,599 test.
- Median length 92 words; mean 132; maximum 8,034; minimum 20.
- 163,896 distinct groups used as the anti-leakage unit.

### 3.3 How it was labelled
- Labels are source-derived, never human-annotated or crowdsourced.
- HC3-French rule: human answer zero, ChatGPT answer one.
- Multilingual set: an untouched original is human, label zero.
- A partly rewritten document is label one, authorship "partial".
- A fully rewritten document is label one, authorship "ai".
- Rows marked unchanged by the source are discarded, not labelled.
- Labelling part-AI documents as AI is a deliberate choice.
- It teaches the detector that any machine passage counts.

### 3.4 Preprocessing steps
- The same normalisation rules as the English corpus, unchanged.
- Accented characters preserved: they carry the language signal.
- De-duplicate on SHA-256 of the normalised text; all 232,737 unique.
- Drop any document shorter than twenty words.
- Split 80/10/10 by group, not by individual row.
- HC3-French groups formed from a hash of the question text.
- Its entry_id column is only ever 0, 1 or 2, so it cannot group.
- Grouping on it would have collapsed the corpus to three groups.
- Split filling targets a row count per source, not a group count.
- HC3-French groups are far larger, so group counts skew the sizes.

### 3.5 Imbalance, and why it was not corrected
- The English training split is balanced by sampling; this one is not.
- Balancing the train split would discard 115,619 human documents.
- The alternative, padding with unrelated French text, was rejected.
- Unmatched human text reproduces the shortcut the English numbers show.
- See `docs/FINETUNING_METRICS.md` §10.1 for that effect measured.
- Instead the imbalance is kept and the combiner is refitted on it.
- Model selection uses F1, not accuracy, which 81% human would reward.

### 3.6 Remaining French limitations
- One language added, not two: Spanish was dropped for want of data.
- The best Spanish set found held about 52,000 documents, not 200,000.
- Three generators only, against eleven in the English corpus.
- No held-out-generator split, so cross-generator transfer is unmeasured.
- No adversarial split, so attack robustness is unmeasured in French.
- The news domain is 68% of the corpus; coverage is narrow.
- Part-AI documents are in the train split, so a good test score on
  them shows the labelling worked, not that a rule generalises.
