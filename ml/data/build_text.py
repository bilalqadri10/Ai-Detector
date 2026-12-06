"""Build the text dataset manifest (parquet) from HC3 + RAID (+ optional extra CSVs).

Output columns: id, text, label (0 human / 1 ai), generator, source, domain, group, attack, split

Splits
  train / val / test  70/15/15 by *group* (same HC3 question / same RAID source document
                      never crosses splits), only unattacked text from training generators
  heldout             AI text from --heldout-generators (never seen in training), test groups only;
                      --extra CSVs also go here (e.g. a TuringBench sample)
  attacked            RAID adversarial variants (paraphrase, homoglyph, ...) of test groups

Usage (Kaggle / Colab):
  python ml/data/build_text.py --raid-csv /kaggle/input/raid/train_none.csv \
      --out ml/artifacts/data/text.parquet
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import assign_group_splits, md5_short, sample_per_group, sha256_file, write_json  # noqa: E402

# Lowered from 20. The detector was trained almost entirely on long documents
# (median 148 words) and so predicted "human" for anything short -- the single
# most visible failure in the product, and fatal for the browser extension,
# which sees page paragraphs rather than essays.
MIN_WORDS = 10
_WS = re.compile(r"\n{3,}")
_SPACE_BEFORE_PUNCT = re.compile(r"[ \t]+([,.;:!?%)\]}])")
_SPACE_AFTER_OPEN = re.compile(r"([(\[{])[ \t]+")
_CONTRACTION = re.compile(r"[ \t]+(n't|'s|'re|'ve|'ll|'d|'m)\b", re.IGNORECASE)
_URL_TOKEN = re.compile(r"\bURL_\d+\b")
_EMPTY_BRACKETS = re.compile(r"[(\[][ \t]*[)\]]")
_MULTISPACE = re.compile(r"[ \t]{2,}")


def clean(t) -> str:
    """Normalise text so that *formatting* cannot stand in for detection.

    HC3's human answers arrive pre-tokenised -- space before punctuation, split
    contractions, `URL_n` placeholders -- while the model answers do not. On the
    train split that gap is 85.9% vs 0.3% for " ." alone, and the single rule
    "no space before comma => AI" scores 87.9% with no model at all.

    Every rule below is applied to both classes, so it removes the artefact
    without biasing either label.
    """
    s = str(t).replace("\r\n", "\n").replace("\\n", "\n")
    s = _URL_TOKEN.sub("", s)
    s = _EMPTY_BRACKETS.sub("", s)
    s = _CONTRACTION.sub(r"\1", s)
    s = _SPACE_BEFORE_PUNCT.sub(r"\1", s)
    s = _SPACE_AFTER_OPEN.sub(r"\1", s)
    s = _MULTISPACE.sub(" ", s)
    return _WS.sub("\n\n", s).strip()


def words(t: str) -> int:
    return len(t.split())


def load_hc3(max_per_label: int, seed: int):
    import pandas as pd
    from huggingface_hub import hf_hub_download

    path = hf_hub_download("Hello-SimpleAI/HC3", "all.jsonl", repo_type="dataset")
    rows = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            q = r.get("question", "")
            group = "hc3:" + md5_short(q, 12)
            domain = r.get("source") or "hc3"
            for a in r.get("human_answers") or []:
                rows.append({"text": clean(a), "label": 0, "generator": "human", "source": "hc3", "domain": domain, "group": group, "attack": "none"})
            for a in r.get("chatgpt_answers") or []:
                rows.append({"text": clean(a), "label": 1, "generator": "chatgpt", "source": "hc3", "domain": domain, "group": group, "attack": "none"})
    df = pd.DataFrame(rows)
    if max_per_label:
        df = sample_per_group(df, "label", max_per_label, seed)
    print(f"HC3: {len(df)} rows")
    return df


def load_raid(csv_path: str, max_per_bucket: int, human_multiplier: int, include_attacks: bool, seed: int, chunksize: int = 200_000):
    """Streams the RAID CSV in chunks, keeping at most N rows per (model, attack) bucket."""
    import pandas as pd

    header = pd.read_csv(csv_path, nrows=0).columns.tolist()
    want = [c for c in ("id", "source_id", "adv_source_id", "model", "attack", "domain", "generation") if c in header]
    if "generation" not in want or "model" not in want:
        raise SystemExit(f"RAID CSV must have 'generation' and 'model' columns; found {header}")
    counts: dict = defaultdict(int)
    keep = []
    for chunk in pd.read_csv(csv_path, usecols=want, chunksize=chunksize):
        if "attack" not in chunk:
            chunk["attack"] = "none"
        chunk["attack"] = chunk["attack"].fillna("none").astype(str)
        if not include_attacks:
            chunk = chunk[chunk["attack"] == "none"]
        chunk = chunk.sample(frac=1.0, random_state=seed)
        for (model, attack), part in chunk.groupby(["model", "attack"]):
            cap = max_per_bucket * (human_multiplier if model == "human" else 1)
            room = cap - counts[(model, attack)]
            if room > 0:
                part = part.head(room)
                counts[(model, attack)] += len(part)
                keep.append(part)
    raw = pd.concat(keep, ignore_index=True)
    ids = raw["id"].astype(str) if "id" in raw else raw.index.astype(str)
    group = ids.copy()
    for col in ("adv_source_id", "source_id"):
        if col in raw:
            group = raw[col].astype("string").fillna(group)
    df = pd.DataFrame(
        {
            "text": raw["generation"].map(clean),
            "label": (raw["model"] != "human").astype(int),
            "generator": raw["model"].astype(str),
            "source": "raid",
            "domain": raw["domain"].astype(str) if "domain" in raw else "raid",
            "group": "raid:" + group.astype(str),
            "attack": raw["attack"],
        }
    )
    print(f"RAID: {len(df)} rows from {len(counts)} (model, attack) buckets")
    return df


def load_extra(spec: str):
    """name=path.csv with columns text,label[,generator] -> all rows go to the held-out split."""
    import pandas as pd

    name, path = spec.split("=", 1)
    df = pd.read_csv(path)
    out = pd.DataFrame(
        {
            "text": df["text"].map(clean),
            "label": df["label"].astype(int),
            "generator": df["generator"].astype(str) if "generator" in df else name,
            "source": name,
            "domain": name,
            "group": f"{name}:" + df.index.astype(str),
            "attack": "none",
        }
    )
    out["split"] = "heldout"
    return out


SHORT_BAND = 40  # words; the band the detector was blind to
_SENT_SPLIT = re.compile(r"(?<=[.!?])\s+")


def short_excerpts(train, fraction: float, seed: int):
    """Duplicate a fraction of train rows as short excerpts, same label.

    The detector saw almost no short text (7.7% of rows under 40 words) and so
    answered "human" to anything brief. A truncated human paragraph is still
    human and a truncated model paragraph is still machine-written, so the
    label carries over unchanged; the excerpt simply teaches the model to judge
    one or two sentences instead of a whole essay.

    Excerpts inherit the parent's `group`, so they cannot leak across splits.
    """
    import numpy as np
    import pandas as pd

    if fraction <= 0:
        return train.iloc[0:0]
    rng = np.random.default_rng(seed)
    wc = train["text"].map(words)

    # Lowering MIN_WORDS pulled in many naturally short HUMAN answers (HC3),
    # leaving the short band 72% human. Training on that would teach exactly
    # the bug we are fixing -- "short means human". So the excerpts are
    # generated per class to level the short band, not sampled uniformly.
    natural = {lab: int(((train["label"] == lab) & (wc < SHORT_BAND)).sum())
               for lab in (0, 1)}
    budget = int(len(train) * fraction)
    target = max(max(natural.values()), (sum(natural.values()) + budget) // 2)
    print(f"short band (<{SHORT_BAND}w) before augmentation: {natural}; target {target}/class")

    frames = []
    for lab in (0, 1):
        need = max(0, target - natural[lab])
        if need == 0:
            continue
        pool = train[(train["label"] == lab) & (wc >= 45)]
        if pool.empty:
            continue
        rows, guard = [], 0
        # sample with replacement: a long document can yield several excerpts
        while len(rows) < need and guard < need * 12:
            r = pool.iloc[int(rng.integers(0, len(pool)))]
            guard += 1
            sents = [s for s in _SENT_SPLIT.split(r["text"].strip()) if s.strip()]
            if len(sents) < 2:
                continue
            take = int(rng.integers(1, min(3, len(sents)) + 1))
            start = int(rng.integers(0, max(1, len(sents) - take + 1)))
            frag = " ".join(sents[start:start + take]).strip()
            if not (MIN_WORDS <= words(frag) < SHORT_BAND):
                continue
            rows.append({**r.to_dict(), "text": frag})
        frames.append(pd.DataFrame(rows))

    out = pd.concat(frames, ignore_index=True) if frames else train.iloc[0:0]
    out = out.drop_duplicates("text")
    print(f"short-excerpt augmentation: +{len(out)} rows "
          f"(labels {dict(out['label'].value_counts()) if len(out) else {}})")
    return out


def main():
    import numpy as np
    import pandas as pd

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)  # noqa: E501
    ap.add_argument("--out", default="ml/artifacts/data/text.parquet")
    ap.add_argument("--no-hc3", action="store_true")
    ap.add_argument("--hc3-max-per-label", type=int, default=0, help="0 = all")
    ap.add_argument("--raid-csv", help="path to a RAID train CSV (train_none.csv is the smallest)")
    ap.add_argument("--raid-max-per-bucket", type=int, default=4000)
    ap.add_argument("--raid-human-multiplier", type=int, default=6, help="humans are one bucket vs ~11 AI models")
    ap.add_argument("--raid-attacks", action="store_true", help="also keep adversarial variants (needs the full train.csv)")
    ap.add_argument("--heldout-generators", nargs="*", default=["cohere", "cohere-chat", "mpt-chat"])
    ap.add_argument("--extra", action="append", default=[], help="name=path.csv (text,label[,generator]) -> held-out")
    ap.add_argument("--max-train", type=int, default=0)
    ap.add_argument("--no-balance", action="store_true",
                    help="keep every train row; trainer compensates with a weighted loss")
    ap.add_argument("--short-aug", type=float, default=0.0,
                    help="fraction of train rows to duplicate as a short excerpt (0 = off)")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    parts = []
    if not args.no_hc3:
        parts.append(load_hc3(args.hc3_max_per_label, args.seed))
    if args.raid_csv:
        parts.append(load_raid(args.raid_csv, args.raid_max_per_bucket, args.raid_human_multiplier, args.raid_attacks, args.seed))
    if not parts:
        raise SystemExit("no data sources selected")
    df = pd.concat(parts, ignore_index=True)
    df = df[df["text"].map(words) >= MIN_WORDS].drop_duplicates("text")

    split_of = assign_group_splits(df["group"].unique(), args.seed)
    df["split"] = df["group"].map(split_of)
    held = df["generator"].isin(args.heldout_generators)
    attacked = df["attack"] != "none"
    df.loc[held, "split"] = np.where(df.loc[held, "split"] == "test", "heldout", "drop")
    sel = attacked & ~held
    df.loc[sel, "split"] = np.where(df.loc[sel, "split"] == "test", "attacked", "drop")
    df.loc[attacked & held, "split"] = "drop"
    df = df[df["split"] != "drop"]

    for spec in args.extra:
        df = pd.concat([df, load_extra(spec)], ignore_index=True)

    train = df[df["split"] == "train"]
    if args.no_balance:
        # Keep every training row and let the trainer correct the class ratio
        # with a weighted loss, rather than discarding the majority class.
        print(f"train kept unbalanced: {dict(train['label'].value_counts())}")
    else:
        n = train["label"].value_counts().min()
        train = sample_per_group(train, "label", n, args.seed)
    if args.max_train and len(train) > args.max_train:
        train = train.sample(args.max_train, random_state=args.seed)
    if args.short_aug > 0:
        train = pd.concat([train, short_excerpts(train, args.short_aug, args.seed)],
                          ignore_index=True)
    df = pd.concat([train, df[df["split"] != "train"]], ignore_index=True)
    df["id"] = df["source"] + "-" + df["text"].map(lambda t: md5_short(t))
    df = df[["id", "text", "label", "generator", "source", "domain", "group", "attack", "split"]]

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(out, index=False)
    summary = {
        "rows": len(df),
        "by_split_label": {f"{s}/{l}": int(c) for (s, l), c in df.groupby(["split", "label"]).size().items()},
        "by_split_generator": {f"{s}/{g}": int(c) for (s, g), c in df.groupby(["split", "generator"]).size().items()},
        "sha256": sha256_file(out),
        "args": vars(args),
    }
    write_json(out.with_suffix(".manifest.json"), summary)
    print(json.dumps(summary["by_split_label"], indent=2))
    print(f"wrote {out} ({len(df)} rows)")


if __name__ == "__main__":
    main()
