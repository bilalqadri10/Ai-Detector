"""Fit the ensemble combiner on VALIDATION scores (never on test).

Logistic regression on standardised features; coefficients are folded back to
raw feature space so inference needs no scaler. Decision thresholds are chosen
on validation: `high` = lowest threshold whose FPR <= --target-fpr, and
`low` = high - band (the band in between is reported as 'uncertain').

  python ml/train/fit_combiner.py --scores ml/artifacts/scores/text_val_none.parquet \
      --features roberta_logit bino_score burstiness --out models/text-combiner/1.0.0/combiner.json
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import binary_metrics  # noqa: E402

DEFAULT_WEIGHTS = {
    "text": {"roberta_logit": 0.6, "bino_logit": 0.4},
    "image": {"effnet_logit": 0.5, "univfd_logit": 0.5},
}


def choose_high(p, y, target_fpr: float) -> float:
    import numpy as np

    neg = np.sort(p[y == 0])
    if len(neg) == 0:
        return 0.5
    # smallest t such that mean(neg >= t) <= target_fpr
    k = int(np.floor(target_fpr * len(neg)))
    t = neg[len(neg) - k - 1] + 1e-6 if k < len(neg) else neg[0]
    return float(min(0.99, max(0.5, t)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scores", required=True, help="validation scores parquet from ml/eval/score.py")
    ap.add_argument("--features", nargs="+", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--version", default="1.0.0")
    ap.add_argument("--target-fpr", type=float, default=0.05, help="FPR budget at the 'AI' threshold (target overall < 8%%)")
    ap.add_argument("--band", type=float, default=0.30, help="width of the uncertain band below the AI threshold")
    ap.add_argument("--C", type=float, default=1.0)
    args = ap.parse_args()

    import numpy as np
    import pandas as pd
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler

    from detectkit.combiner import Combiner

    df = pd.read_parquet(args.scores)
    missing = [f for f in args.features if f not in df]
    if missing:
        raise SystemExit(f"features not in scores file: {missing}; available: {list(df.columns)}")
    df = df.replace([np.inf, -np.inf], np.nan).dropna(subset=args.features)
    x = df[args.features].to_numpy(dtype=float)
    y = df["label"].to_numpy(dtype=int)

    scaler = StandardScaler().fit(x)
    lr = LogisticRegression(C=args.C, max_iter=2000).fit(scaler.transform(x), y)
    coef = lr.coef_[0] / scaler.scale_
    intercept = float(lr.intercept_[0] - np.sum(lr.coef_[0] * scaler.mean_ / scaler.scale_))
    p = 1 / (1 + np.exp(-(x @ coef + intercept)))

    high = choose_high(p, y, args.target_fpr)
    low = float(max(0.01, min(0.5, high - args.band)))
    modality = "text" if any(f.startswith(("roberta", "bino")) for f in args.features) else "image"
    at_half = binary_metrics(y, p, 0.5)
    at_high = binary_metrics(y, p, high)
    decided = (p >= high) | (p <= low)
    meta = {
        "fitted_on": str(args.scores),
        "n": int(len(y)),
        "val_at_0.5": at_half,
        "val_at_high": at_high,
        "val_coverage": float(decided.mean()),
        "standardised_coef": dict(zip(args.features, lr.coef_[0].tolist())),
    }
    comb = Combiner(
        features=args.features,
        coef=coef.tolist(),
        intercept=intercept,
        weights=DEFAULT_WEIGHTS[modality],
        low=round(low, 4),
        high=round(high, 4),
        version=args.version,
        meta=meta,
    )
    comb.save(args.out)
    print(f"val AUC {at_half['auc']:.4f} | thresholds low={low:.3f} high={high:.3f} | FPR@high {at_high['fpr']:.3f} | coverage {decided.mean():.2%}")
    print(f"standardised coefficients: {meta['standardised_coef']}")
    print(f"saved {args.out}")


if __name__ == "__main__":
    main()
