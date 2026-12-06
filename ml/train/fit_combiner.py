"""Fit the ensemble combiner on VALIDATION scores (never on test).

Logistic regression on standardised features; coefficients are folded back to
raw feature space so inference needs no scaler. Decision thresholds are chosen
on validation: `high` = lowest threshold whose FPR <= --target-fpr, and
`low` = high - band (the band in between is reported as 'uncertain').

  python ml/train/fit_combiner.py --scores ml/artifacts/scores/text_val_none.parquet \
      --features roberta_logit bino_score burstiness --out models/text-combiner/1.0.0/combiner.json

Two options exist because a free fit on validation data went wrong in ways that
validation data cannot show:

``--prior`` fixes the ratio between the components and fits only the scale and
intercept. Use it when the validation split cannot represent what the detectors
will meet. The image combiner is the case in point: its validation split holds
one generator family, so a free fit gave EfficientNet 65% of the weight
(standardised 4.56 against UnivFD's 2.42), which is correct there and wrong
everywhere else -- on generators held out of training EfficientNet scores
0.408, worse than chance, while the frozen-backbone UnivFD probe holds 0.874.
A prior favouring the generalist is a statement about which failure mode is
known. It must be chosen on that reasoning, never tuned against the held-out
split, which would turn a held-out number into a fitted one.

  --prior univfd_logit=2,effnet_logit=1

``--temperature`` divides the fitted coefficients. That is temperature scaling:
it leaves the ranking, and so the AUC, untouched while spreading the
probabilities out. The text combiner needs it -- 80% of its outputs land beyond
0.99 or below 0.01, so it claims near-certainty on almost everything, and T=2
removes that without moving AUC in four decimals. Thresholds are re-chosen
afterwards at the same FPR budget, since the probabilities have moved.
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
    ap.add_argument("--prior", default=None,
                    help="fix the component ratio instead of fitting it, e.g. "
                         "'univfd_logit=2,effnet_logit=1'. Only the scale and intercept are "
                         "then fitted. Choose the ratio on reasoning, never by testing it "
                         "against the held-out split.")
    ap.add_argument("--temperature", type=float, default=1.0,
                    help="divide the fitted coefficients by this. Leaves AUC unchanged and "
                         "spreads out saturated probabilities; thresholds are re-chosen after.")
    args = ap.parse_args()
    if args.temperature <= 0:
        raise SystemExit("--temperature must be positive")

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
    z = scaler.transform(x)

    if args.prior:
        # One direction in standardised space, fixed by the prior; only its
        # scale and the intercept are fitted. Validation data then decides how
        # confident to be, but not which component to believe.
        try:
            wanted = dict(kv.split("=", 1) for kv in args.prior.split(","))
            w = np.array([float(wanted[f]) for f in args.features], dtype=float)
        except (ValueError, KeyError) as exc:
            raise SystemExit(f"--prior needs a weight for every feature: {exc}") from exc
        if not np.any(w):
            raise SystemExit("--prior cannot be all zeros")
        w = w / np.abs(w).sum()
        lr = LogisticRegression(C=args.C, max_iter=2000).fit((z @ w).reshape(-1, 1), y)
        std_coef = float(lr.coef_[0][0]) * w
    else:
        lr = LogisticRegression(C=args.C, max_iter=2000).fit(z, y)
        std_coef = lr.coef_[0]
    intercept_std = float(lr.intercept_[0])

    # Temperature scaling is a division in logit space, so it happens here,
    # before the coefficients are folded back to raw feature space.
    std_coef = std_coef / args.temperature
    intercept_std = intercept_std / args.temperature

    coef = std_coef / scaler.scale_
    intercept = float(intercept_std - np.sum(std_coef * scaler.mean_ / scaler.scale_))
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
        "standardised_coef": dict(zip(args.features, std_coef.tolist())),
        "prior": args.prior,
        "temperature": args.temperature,
        "saturated_share": float(((p < 0.01) | (p > 0.99)).mean()),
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
