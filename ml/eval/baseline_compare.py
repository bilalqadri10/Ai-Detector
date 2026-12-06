"""Compare the stock pre-fine-tuning checkpoint against the fine-tuned one.

Reads the cached per-item scores written by ml/eval/score.py for both the
baseline (`*_basemodel.parquet`, scored with
openai-community/roberta-base-openai-detector straight off the hub) and the
fine-tuned run (`text_<split>_none.parquet`), and reports the same metrics the
ablation reports use, so the two columns are directly comparable.

    python ml/eval/baseline_compare.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS, binary_metrics  # noqa: E402

SCORES = Path(ARTIFACTS) / "scores"
SPLITS = ("test", "heldout", "attacked")


def sigmoid(x):
    import numpy as np

    return 1.0 / (1.0 + np.exp(-np.asarray(x, dtype=float)))


def row(df):
    return binary_metrics(df["label"], sigmoid(df["roberta_logit"]))


def main():
    out = []
    for split in SPLITS:
        base_f = SCORES / f"text_{split}_basemodel.parquet"
        tuned_f = SCORES / f"text_{split}_none.parquet"
        if not base_f.exists() or not tuned_f.exists():
            print(f"skip {split}: missing {base_f.name if not base_f.exists() else tuned_f.name}")
            continue
        base, tuned = pd.read_parquet(base_f), pd.read_parquet(tuned_f)
        # compare on the ids both runs scored, so the two columns see the same items
        common = sorted(set(base["id"]) & set(tuned["id"]))
        b = base[base["id"].isin(common)].sort_values("id")
        t = tuned[tuned["id"].isin(common)].sort_values("id")
        mb, mt = row(b), row(t)
        out.append((split, len(common), mb, mt))

    hdr = f"| {'split':9} | {'n':>5} | {'AUC base':>8} | {'AUC tuned':>9} | {'F1 base':>7} | {'F1 tuned':>8} | {'FPR base':>8} | {'FPR tuned':>9} | {'TPR base':>8} | {'TPR tuned':>9} |"
    print(hdr)
    print("|" + "|".join("-" * (len(c) + 2) for c in hdr.split("|")[1:-1]) + "|")
    for split, n, mb, mt in out:
        print(f"| {split:9} | {n:5d} | {mb['auc']:8.4f} | {mt['auc']:9.4f} | {mb['f1']:7.4f} | "
              f"{mt['f1']:8.4f} | {mb['fpr']:8.4f} | {mt['fpr']:9.4f} | {mb['tpr']:8.4f} | {mt['tpr']:9.4f} |")


if __name__ == "__main__":
    main()
