"""Score a split with every component detector and cache the raw features.

Uses the same detectkit classes as production inference. Output parquet has
id, label, generator, source, split, perturb and one column per feature:
  text:  roberta_logit, bino_logit, bino_score, burstiness
  image: effnet_logit, univfd_logit

  # text (val -> fit combiner; test / heldout / attacked -> report)
  python ml/eval/score.py --modality text --data ml/artifacts/data/text.parquet --split val \
      --roberta models/text-roberta/1.0.0
  # image with simulated platform post-processing
  python ml/eval/score.py --modality image --data ml/artifacts/data/image.parquet --split test --perturb jpeg75 \
      --effnet models/image-effnet/1.0.0 --univfd-probe models/image-univfd/1.0.0/probe.pt
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS, sample_per_group, select_split, set_seed  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--modality", choices=["text", "image"], required=True)
    ap.add_argument("--data", required=True)
    ap.add_argument("--split", choices=["val", "test", "heldout", "attacked"], required=True)
    ap.add_argument("--perturb", default="none", help="image only: none|jpeg75|jpeg50|resize05|crop50|blur1")
    ap.add_argument("--limit", type=int, default=0, help="stratified subsample size (0 = all)")
    ap.add_argument("--out", help="default: ml/artifacts/scores/<modality>_<split>_<perturb>.parquet")
    # component overrides (otherwise the same env vars as the inference service are used)
    ap.add_argument("--roberta")
    ap.add_argument("--bino-observer")
    ap.add_argument("--bino-performer")
    ap.add_argument("--effnet")
    ap.add_argument("--univfd-probe")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    for flag, var in (
        ("roberta", "TEXT_ROBERTA"),
        ("bino_observer", "TEXT_BINO_OBSERVER"),
        ("bino_performer", "TEXT_BINO_PERFORMER"),
        ("effnet", "IMAGE_EFFNET"),
        ("univfd_probe", "IMAGE_UNIVFD_PROBE"),
    ):
        if getattr(args, flag):
            os.environ[var] = getattr(args, flag)

    import pandas as pd
    from tqdm import tqdm

    from detectkit import registry

    set_seed(args.seed)
    df = select_split(pd.read_parquet(args.data), args.split)
    if args.limit and len(df) > args.limit:
        df = sample_per_group(df, "label", args.limit // 2, args.seed).reset_index(drop=True)
    print(f"{args.modality}/{args.split}/{args.perturb}: {len(df)} rows")

    errors: dict = {}
    if args.modality == "text":
        from detectkit.text.ensemble import TextEnsemble

        roberta, bino = registry.build_text_components(errors)
        ens = TextEnsemble(roberta, bino)

        def featurise(row):
            return ens.features(row["text"])
    else:
        from detectkit.image.ensemble import ImageEnsemble
        from detectkit.image.preprocess import open_image, perturb

        effnet, univfd = registry.build_image_components(errors)
        ens = ImageEnsemble(effnet, univfd, gradcam=False)

        def featurise(row):
            return ens.features(perturb(open_image(row["path"]), args.perturb))

    if errors:
        print("component load errors:", errors)

    records, t0 = [], time.time()
    for _, row in tqdm(df.iterrows(), total=len(df)):
        try:
            feats = featurise(row)
        except Exception as exc:  # noqa: BLE001
            print(f"skip {row['id']}: {exc}")
            continue
        records.append({"id": row["id"], "label": int(row["label"]), "generator": row["generator"], "source": row["source"], "split": args.split, "perturb": args.perturb, **feats})

    out = Path(args.out or ARTIFACTS / "scores" / f"{args.modality}_{args.split}_{args.perturb}.parquet")
    out.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(records).to_parquet(out, index=False)
    print(f"wrote {out} ({len(records)} rows, {(time.time() - t0) / max(1, len(records)) * 1000:.0f} ms/item)")


if __name__ == "__main__":
    main()
