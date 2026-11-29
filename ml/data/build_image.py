"""Build the image dataset manifest (parquet) from folder-structured datasets.

Sources are declared in a YAML config (see ml/configs/image_data.example.yaml):
  layout: genimage   <root>/train/{ai,nature}/*  and  <root>/val/{ai,nature}/*
  layout: cifake     <root>/train/{FAKE,REAL}/*  and  <root>/test/{FAKE,REAL}/*
  layout: folder     <root>/{ai|fake}/*  and  <root>/{nature|real}/*
  role: train        train-dir -> train/val (val_fraction); eval-dir -> test
  role: heldout      eval-dir only -> heldout (generators never seen in training)

Output columns: id, path, label (0 real / 1 ai), generator, source, split
GenImage's official protocol = train on SD v1.4, test on all 8 generators.

  python ml/data/build_image.py --config ml/configs/image_data.yaml --out ml/artifacts/data/image.parquet [--hash-files]
"""
from __future__ import annotations

import argparse
import json
import random
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import md5_short, sha256_file, write_json  # noqa: E402

IMG_EXT = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".jpeg"}
LAYOUTS = {
    "genimage": {"train": "train", "eval": "val", "ai": ["ai"], "real": ["nature"]},
    "cifake": {"train": "train", "eval": "test", "ai": ["FAKE", "fake"], "real": ["REAL", "real"]},
    "folder": {"train": ".", "eval": ".", "ai": ["ai", "fake", "AI", "FAKE"], "real": ["nature", "real", "REAL"]},
}


def list_images(d: Path) -> list[Path]:
    if not d.exists():
        return []
    return sorted(p for p in d.rglob("*") if p.suffix.lower() in IMG_EXT)


def class_dirs(base: Path, names: list[str]) -> list[Path]:
    return [base / n for n in names if (base / n).exists()]


def collect(base: Path, layout: dict, label_key: str) -> list[Path]:
    out = []
    for d in class_dirs(base, layout[label_key]):
        out.extend(list_images(d))
    return out


def take(paths: list[Path], n: int, rng: random.Random) -> list[Path]:
    return rng.sample(paths, n) if n and len(paths) > n else paths


def main():
    import pandas as pd
    import yaml

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", required=True)
    ap.add_argument("--out", default="ml/artifacts/data/image.parquet")
    ap.add_argument("--hash-files", action="store_true", help="sha256 every file and drop eval images duplicated in train")
    args = ap.parse_args()

    cfg = yaml.safe_load(Path(args.config).read_text(encoding="utf-8"))
    seed = int(cfg.get("seed", 42))
    val_fraction = float(cfg.get("val_fraction", 0.15))
    rows = []
    for src in cfg["sources"]:
        rng = random.Random(f"{seed}:{src['name']}")
        layout = LAYOUTS[src.get("layout", "genimage")]
        root = Path(src["root"])
        if not root.exists():
            raise SystemExit(f"[{src['name']}] root does not exist: {root}")
        role = src.get("role", "train")
        cap = int(src.get("max_per_class", 0))
        eval_cap = int(src.get("max_eval_per_class", max(1, cap // 5) if cap else 0))
        for label, key in ((1, "ai"), (0, "real")):
            if role == "train":
                train_paths = take(collect(root / layout["train"], layout, key), cap, rng)
                for p in train_paths:
                    split = "val" if int(md5_short(str(p), 8), 16) / 0xFFFFFFFF < val_fraction else "train"
                    rows.append((p, label, src, split))
                if layout["eval"] != layout["train"]:
                    for p in take(collect(root / layout["eval"], layout, key), eval_cap, rng):
                        rows.append((p, label, src, "test"))
            elif role == "heldout":
                for p in take(collect(root / layout["eval"], layout, key), cap, rng):
                    rows.append((p, label, src, "heldout"))
            else:
                raise SystemExit(f"unknown role {role!r}")
        print(f"[{src['name']}] collected; running total {len(rows)}")

    df = pd.DataFrame(
        {
            "path": [str(p.resolve()) for p, *_ in rows],
            "label": [lab for _, lab, _, _ in rows],
            "generator": [s.get("generator", s["name"]) for _, _, s, _ in rows],
            "source": [s["name"] for _, _, s, _ in rows],
            "split": [sp for *_, sp in rows],
        }
    )
    df["id"] = df["source"] + "-" + df["path"].map(lambda s: md5_short(s))

    if args.hash_files:
        with ThreadPoolExecutor(16) as pool:
            df["sha256"] = list(pool.map(sha256_file, df["path"]))
        train_hashes = set(df.loc[df["split"].isin(["train", "val"]), "sha256"])
        leak = (~df["split"].isin(["train", "val"])) & df["sha256"].isin(train_hashes)
        print(f"dropping {int(leak.sum())} eval images that also appear in train/val")
        df = df[~leak]
        df = df.drop_duplicates("sha256")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(out, index=False)
    summary = {
        "rows": len(df),
        "by_split_label": {f"{s}/{l}": int(c) for (s, l), c in df.groupby(["split", "label"]).size().items()},
        "by_split_generator": {f"{s}/{g}": int(c) for (s, g), c in df.groupby(["split", "generator"]).size().items()},
        "sha256": sha256_file(out),
        "config": cfg,
    }
    write_json(out.with_suffix(".manifest.json"), summary)
    print(json.dumps(summary["by_split_label"], indent=2))
    print(f"wrote {out} ({len(df)} rows)")


if __name__ == "__main__":
    main()
