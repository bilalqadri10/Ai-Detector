"""Restate precision and F1 at the prevalence the corpus actually has.

ml/eval/score.py subsamples with `sample_per_group(df, "label", limit // 2)`,
which forces an equal number of rows per class. On the English corpus that is
nearly free -- its test split is 48.4% AI, so a 50/50 sample is the truth. On
the French corpus it is not: the real split is 19.0% AI, so a balanced sample
hands the detector 2.6 times as many positives as it will ever meet, and every
metric that depends on how common positives are comes out flattering.

Which metrics those are is worth being precise about:

* **AUC** ranks, so prevalence cannot touch it.
* **Recall / TPR** is computed over positives only. Unaffected.
* **FPR** is computed over negatives only. Unaffected -- which is why a
  threshold chosen at a target FPR on a balanced sample is still the right
  threshold.
* **Precision**, and therefore **F1**, depend entirely on prevalence. These are
  the numbers a balanced sample inflates.

No re-scoring is needed to fix it. With TPR and FPR measured, precision at any
prevalence follows exactly:

    precision = pi * TPR / (pi * TPR + (1 - pi) * FPR)

So the honest number is one line of arithmetic away, and reporting the
balanced-sample F1 for a corpus that is 81% human overstates the system.

    python ml/eval/prevalence.py --scores ml/artifacts/scores/text_fr_test.parquet \
        --combiner models/text-combiner-fr/1.0.0/combiner.json \
        --data ml/artifacts/data/text_fr.parquet --split test
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def precision_at(tpr: float, fpr: float, pi: float) -> float:
    hit = pi * tpr
    denom = hit + (1.0 - pi) * fpr
    return float(hit / denom) if denom > 0 else 0.0


def f1_from(precision: float, tpr: float) -> float:
    return float(2 * precision * tpr / (precision + tpr)) if (precision + tpr) > 0 else 0.0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--scores", required=True)
    ap.add_argument("--combiner", help="combiner.json; without it, --feature is scored directly")
    ap.add_argument("--feature", help="score this single feature instead of a combiner")
    ap.add_argument("--data", help="the corpus, to read the true prevalence from")
    ap.add_argument("--split", default="test")
    ap.add_argument("--prevalence", type=float, default=None,
                    help="true AI share; read from --data when omitted")
    ap.add_argument("--threshold", type=float, default=None,
                    help="decision threshold; the combiner's own 'high' when omitted")
    args = ap.parse_args()

    import numpy as np
    import pandas as pd
    from sklearn.metrics import roc_auc_score

    d = pd.read_parquet(args.scores)

    if args.combiner:
        c = json.loads(Path(args.combiner).read_text(encoding="utf-8"))
        feats, coef, b = c["features"], np.array(c["coef"], dtype=float), float(c["intercept"])
        missing = [f for f in feats if f not in d.columns]
        if missing:
            raise SystemExit(f"scores lack {missing}")
        d = d.replace([np.inf, -np.inf], np.nan).dropna(subset=feats)
        p = 1.0 / (1.0 + np.exp(-(d[feats].to_numpy(float) @ coef + b)))
        thr = args.threshold if args.threshold is not None else float(c.get("high", 0.5))
        label = f"combiner {c.get('version', '?')}"
    elif args.feature:
        d = d.replace([np.inf, -np.inf], np.nan).dropna(subset=[args.feature])
        p = 1.0 / (1.0 + np.exp(-d[args.feature].to_numpy(float)))
        thr = args.threshold if args.threshold is not None else 0.5
        label = args.feature
    else:
        raise SystemExit("give --combiner or --feature")

    y = d["label"].to_numpy(int)
    if len(set(y.tolist())) < 2:
        raise SystemExit("scores hold a single class; nothing to measure")

    pred = (p >= thr).astype(int)
    tp = int(((pred == 1) & (y == 1)).sum())
    tn = int(((pred == 0) & (y == 0)).sum())
    fp = int(((pred == 1) & (y == 0)).sum())
    fn = int(((pred == 0) & (y == 1)).sum())
    tpr = tp / max(1, tp + fn)
    fpr = fp / max(1, fp + tn)
    sampled = y.mean()

    pi = args.prevalence
    if pi is None and args.data:
        full = pd.read_parquet(args.data, columns=["label", "split"])
        part = full[full["split"] == args.split]
        if len(part):
            pi = float(part["label"].mean())
    if pi is None:
        raise SystemExit("give --prevalence or --data to read it from")

    print(f"{label} on {Path(args.scores).name}, threshold {thr:.4f}")
    print(f"  n {len(y)}   AUC {roc_auc_score(y, p):.4f}   "
          f"recall {tpr:.4f}   FPR {fpr:.4f}   (none of these move with prevalence)")
    print()
    rows = [(f"as sampled ({float(sampled):.1%})", float(sampled)),
            (f"as the corpus is ({pi:.1%})", pi)]
    w = max(len(r[0]) for r in rows) + 2
    print(f"{'AI share':>{w}} {'precision':>10} {'F1':>8}")
    for name, share in rows:
        prec = precision_at(tpr, fpr, share)
        print(f"{name:>{w}} {prec:>10.4f} {f1_from(prec, tpr):>8.4f}")

    if abs(sampled - pi) > 0.02:
        prec_s = precision_at(tpr, fpr, float(sampled))
        prec_t = precision_at(tpr, fpr, pi)
        print(f"\nThe sample holds {sampled:.1%} AI where the corpus holds {pi:.1%}, so the "
              f"balanced\nF1 overstates by {f1_from(prec_s, tpr) - f1_from(prec_t, tpr):+.4f}. "
              f"Report the second row.")
    else:
        print(f"\nSample and corpus agree within 2 points; the difference does not matter here.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
