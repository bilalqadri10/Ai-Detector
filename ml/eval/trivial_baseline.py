"""How much of the headline accuracy a model with no understanding can get.

A detector that scores 0.999 AUC looks like it has learnt something about how
machines write. It may instead have learnt that this corpus's machine text uses
different words from its human text -- a property of the corpus, not of
generated text in general. The honest way to find out is to fit the dumbest
model that could exploit such a shortcut and see how far it gets.

Two baselines, both fitted on the train split and scored on the others:

* **length** -- one feature, the document's character count. Any gap here is
  the corpus telling you its two halves are different lengths.
* **tfidf** -- word and bigram counts into a logistic regression. No word
  order beyond bigrams, no pretraining, no notion of meaning. Whatever it
  scores is reachable by counting words.

A fine-tuned transformer beating these by a wide margin is evidence it learnt
something. Beating them by a hair means the benchmark is saturated and the
third decimal place of the headline figure is not worth reading.

    python ml/eval/trivial_baseline.py
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS  # noqa: E402


def fit_and_score(train: pd.DataFrame, evals: dict[str, pd.DataFrame], seed: int):
    """Returns {baseline: {split: auc}} plus the fitted tfidf scorer."""
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import roc_auc_score

    out: dict[str, dict[str, float]] = {}

    # length alone, in characters and in words
    for name, fn in (("chars", lambda s: s.str.len()),
                     ("words", lambda s: s.str.split().str.len())):
        f = fn(train["text"]).to_numpy().reshape(-1, 1)
        m = LogisticRegression(max_iter=1000).fit(f, train["label"])
        out[f"length ({name})"] = {
            split: roc_auc_score(d["label"],
                                 m.predict_proba(fn(d["text"]).to_numpy().reshape(-1, 1))[:, 1])
            for split, d in evals.items()}

    vec = TfidfVectorizer(ngram_range=(1, 2), min_df=3, max_features=200_000,
                          sublinear_tf=True, strip_accents="unicode")
    X = vec.fit_transform(train["text"])
    clf = LogisticRegression(max_iter=2000, C=4.0, random_state=seed).fit(X, train["label"])
    scorer = lambda texts: clf.predict_proba(vec.transform(texts))[:, 1]  # noqa: E731
    out["tfidf 1-2 grams + logistic"] = {
        split: roc_auc_score(d["label"], scorer(d["text"])) for split, d in evals.items()}
    return out, scorer, roc_auc_score


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(Path(ARTIFACTS) / "data" / "text.parquet"))
    ap.add_argument("--max-train", type=int, default=60000,
                    help="cap on training rows; the point is a weak model, not a tuned one")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    path = Path(args.data)
    if not path.exists():
        print(f"{path} not found -- run ml/data/build_text.py first")
        return 1

    d = pd.read_parquet(path)
    source = "source" if "source" in d.columns else None
    # keep the optional breakdown columns where the corpus has them
    cols = ["text", "label", "split"] + [c for c in ("source", "kind") if c in d.columns]
    d = d[cols].dropna(subset=["text"])

    train = d[d["split"] == "train"]
    if len(train) > args.max_train:
        train = train.sample(args.max_train, random_state=args.seed)
    # a split holding one class only (heldout is all-AI) has no AUC: drop it
    # rather than print nan, which reads as a bug
    evals = {}
    for s in ("val", "test", "heldout", "attacked"):
        part = d[d["split"] == s]
        if len(part) and part["label"].nunique() > 1:
            evals[s] = part
        elif len(part):
            print(f"skip {s}: single class ({len(part)} rows), AUC undefined")
    if not evals:
        print("no evaluation splits found")
        return 1

    print(f"train {len(train)} rows (AI share {train['label'].mean():.3f}); "
          f"eval " + ", ".join(f"{s} {len(x)}" for s, x in evals.items()))

    results, scorer, auc = fit_and_score(train, evals, args.seed)

    splits = list(evals)
    width = max(len(k) for k in results) + 2
    print(f"\n| {'baseline':{width}} | " + " | ".join(f"{s:>8}" for s in splits) + " |")
    print(f"|{'-' * (width + 2)}|" + "|".join("-" * 10 for _ in splits) + "|")
    for name, row in results.items():
        print(f"| {name:{width}} | " + " | ".join(f"{row[s]:8.4f}" for s in splits) + " |")

    test = evals.get("test")
    if source and test is not None:
        print("\ntfidf per source on test:")
        for src, g in test.groupby(source):
            if g["label"].nunique() < 2:
                print(f"  {src:24} {len(g):6d} rows  (single class, no AUC)")
                continue
            print(f"  {src:24} {len(g):6d} rows  AUC {auc(g['label'], scorer(g['text'])):.4f}")

    # Where a corpus distinguishes a fully generated document from a partly
    # rewritten one, the two are not equally hard, and the gap says whether the
    # corpus offers a vocabulary shortcut: a rewrite keeps the human text's
    # topic and words, so word frequency has far less to grip.
    if "kind" in d.columns and test is not None:
        human = test[test["kind"] == "human"]
        if len(human):
            print("\ntfidf per authorship on test (each kind against human text):")
            for kind in [k for k in ("ai", "partial") if k in set(test["kind"])]:
                g = test[test["kind"] == kind]
                pair = pd.concat([human, g])
                y = (pair["kind"] != "human").astype(int)
                print(f"  human vs {kind:10} {len(g):6d} rows  "
                      f"AUC {auc(y, scorer(pair['text'])):.4f}")

    print("\nCompare against the fine-tuned detector in docs/FINETUNING_METRICS.md §1.\n"
          "A small gap means the split is separable by word frequency, so in-distribution\n"
          "AUC says more about the corpus than about the model.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
