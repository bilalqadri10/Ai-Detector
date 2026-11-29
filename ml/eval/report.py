"""Ablation report: each component vs fixed-weight ensemble vs learned combiner,
across in-distribution, held-out-generator and post-processed conditions.

  python ml/eval/report.py --modality text --combiner models/text-combiner/1.0.0/combiner.json \
      --scores ml/artifacts/scores/text_test_none.parquet ml/artifacts/scores/text_heldout_none.parquet \
               ml/artifacts/scores/text_attacked_none.parquet

Writes ml/artifacts/reports/<modality>.md and .json
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS, binary_metrics, write_json  # noqa: E402

FIXED = {"text": {"roberta_logit": 0.6, "bino_logit": 0.4}, "image": {"effnet_logit": 0.5, "univfd_logit": 0.5}}


def sig(x):
    import numpy as np

    return 1 / (1 + np.exp(-x))


def fmt(v):
    return "-" if v is None or (isinstance(v, float) and math.isnan(v)) else f"{v:.3f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--modality", choices=["text", "image"], required=True)
    ap.add_argument("--scores", nargs="+", required=True)
    ap.add_argument("--combiner", help="combiner.json (fitted on val)")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    import numpy as np
    import pandas as pd

    from detectkit.combiner import Combiner

    comb = Combiner.load(args.combiner) if args.combiner else None
    rows, per_gen = [], []
    for path in args.scores:
        df = pd.read_parquet(path)
        cond = f"{df['split'].iloc[0]}/{df['perturb'].iloc[0]}"
        y = df["label"].to_numpy()
        systems = {}
        for col in [c for c in df.columns if c.endswith("_logit")]:
            systems[col.replace("_logit", "")] = sig(df[col].to_numpy(dtype=float))
        weights = {k: w for k, w in FIXED[args.modality].items() if k in df}
        if len(weights) > 1:
            systems["fixed-weights"] = sum(w * sig(df[k].to_numpy(dtype=float)) for k, w in weights.items()) / sum(weights.values())
        if comb:
            systems["learned-combiner"] = np.array([comb.predict(r) for r in df.to_dict("records")])

        for name, p in systems.items():
            m = binary_metrics(y, p, 0.5)
            row = {"condition": cond, "system": name, "n": m["n"], "auc": m["auc"], "f1": m["f1"], "fpr": m["fpr"]}
            if name == "learned-combiner":
                decided = (p >= comb.high) | (p <= comb.low)
                op = binary_metrics(y[decided], p[decided], comb.high) if decided.any() else {}
                row.update(coverage=float(decided.mean()), f1_op=op.get("f1"), fpr_op=op.get("fpr"))
                for gen, g in df.assign(p=p).groupby("generator"):
                    if g["label"].nunique() == 2:
                        per_gen.append({"condition": cond, "generator": gen, "n": len(g), "auc": binary_metrics(g["label"], g["p"])["auc"]})
            rows.append(row)

    out = Path(args.out or ARTIFACTS / "reports" / f"{args.modality}.md")
    out.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        f"# {args.modality.title()} detection: ablation report",
        "",
        f"Combiner: `{args.combiner}` (low={comb.low}, high={comb.high})" if comb else "No combiner supplied.",
        "",
        "| Condition | System | n | AUC | F1@0.5 | FPR@0.5 | Coverage | F1@op | FPR@op |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for r in rows:
        lines.append(
            f"| {r['condition']} | {r['system']} | {r['n']} | {fmt(r['auc'])} | {fmt(r['f1'])} | {fmt(r['fpr'])} | "
            f"{fmt(r.get('coverage'))} | {fmt(r.get('f1_op'))} | {fmt(r.get('fpr_op'))} |"
        )
    if per_gen:
        lines += ["", "## Learned combiner AUC per generator", "", "| Condition | Generator | n | AUC |", "|---|---|---:|---:|"]
        lines += [f"| {g['condition']} | {g['generator']} | {g['n']} | {fmt(g['auc'])} |" for g in per_gen]
    lines += ["", "*op* = operating point: predictions inside the uncertain band are abstentions; Coverage = share of items decided."]
    out.write_text("\n".join(lines), encoding="utf-8")
    write_json(out.with_suffix(".json"), {"rows": rows, "per_generator": per_gen})
    print("\n".join(lines))
    print(f"\nwrote {out}")


if __name__ == "__main__":
    main()
