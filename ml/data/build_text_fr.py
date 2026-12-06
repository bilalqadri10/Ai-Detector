"""Build the French text corpus from the two public sources that carry labels.

    python ml/data/build_text_fr.py --out ml/artifacts/data/text_fr.parquet

Sources, both domain-matched so the detector cannot win by recognising a
domain instead of recognising machine writing:

  * **HC3-French** (``almanach/hc3_french_ood``) -- a human answer and a
    ChatGPT answer to the *same question*, so the pair differs only in who
    wrote it.
  * **Multilingual MGT, FRA split** (``kanwal-mehreen18/Multilingual_Machine_
    Generated_Text_Detection``) -- an original passage and the same passage
    after an LLM rewrote or continued it. Rows typed ``Partial`` carry a
    ``Split Location``: the character offset where the human text stops and
    the machine text begins. Those are kept as a separate ``partial`` label so
    the mixed-authorship rule can be evaluated on real documents rather than
    on concatenations we built ourselves.

Splitting is group-wise on the source item: an original and every version
derived from it land in the same split, so no near-duplicate of a training
document can appear in validation or test. This is the single most important
thing the builder does -- without it the reported numbers measure
memorisation. See docs/FINETUNING_METRICS.md.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import tarfile
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS, set_seed  # noqa: E402

HC3_REPO = "almanach/hc3_french_ood"
MGT_REPO = "kanwal-mehreen18/Multilingual_Machine_Generated_Text_Detection"
MGT_FILE = "FRA-v0-3.csv"

MIN_CHARS = 120          # below this a verdict is not meaningful
MIN_WORDS = 20


def cache_dir() -> Path:
    d = Path(ARTIFACTS) / "raw" / "fr"
    d.mkdir(parents=True, exist_ok=True)
    return d


def fetch(repo: str, filename: str) -> Path:
    from huggingface_hub import hf_hub_download
    print(f"  fetching {repo}/{filename}")
    return Path(hf_hub_download(repo, filename, repo_type="dataset"))


def norm(s) -> str:
    """Normalise whitespace. Nothing else: the detector must see real text."""
    if s is None or (isinstance(s, float) and pd.isna(s)):
        return ""
    return re.sub(r"\s+", " ", str(s)).strip()


def long_enough(t: str) -> bool:
    return len(t) >= MIN_CHARS and len(t.split()) >= MIN_WORDS


def read_jsonl(p: Path) -> list[dict]:
    out = []
    with p.open(encoding="utf-8", errors="replace") as fh:
        for line in fh:
            line = line.strip()
            if line:
                try:
                    out.append(json.loads(line))
                except json.JSONDecodeError:
                    continue
    return out


# ----------------------------------------------------------------- HC3-French
def load_hc3(rows: list[dict]) -> None:
    """Human and ChatGPT answers to the same question, grouped by question."""
    tgz = fetch(HC3_REPO, "data.tar.gz")
    dest = cache_dir() / "hc3_fr"
    if not dest.exists():
        print("  extracting hc3_french_ood")
        with tarfile.open(tgz) as tf:
            # the archive is from a known dataset repo, but still refuse paths
            # that escape the destination
            safe = [m for m in tf.getmembers()
                    if not (m.name.startswith("/") or ".." in Path(m.name).parts)]
            tf.extractall(dest, members=safe)

    n = 0
    for part in ("train", "val", "test"):
        f = dest / "data" / "hc3_fr" / f"{part}_qa_examples.json"
        if not f.exists():
            print(f"  warning: {f.name} missing, skipped")
            continue
        for r in read_jsonl(f):
            text = norm(r.get("answer"))
            if not long_enough(text):
                continue
            human = bool(r.get("is_human"))
            # `entry_id` is only ever 0, 1 or 2 in this release -- it is not a
            # question identifier. The question text is, so group on it: the
            # human answer and the ChatGPT answer to one question must not end
            # up on opposite sides of the train/test line.
            q = norm(r.get("question"))
            key = hashlib.sha1(q.encode("utf-8")).hexdigest()[:16] if q else f"row{n}"
            rows.append({
                "text": text,
                "label": 0 if human else 1,
                "kind": "human" if human else "ai",
                "generator": "human" if human else "chatgpt",
                "source": "hc3_fr",
                "domain": str(r.get("source") or "unknown"),
                "group": f"hc3:{key}",
            })
            n += 1
    print(f"  hc3_fr: {n} documents")


# ------------------------------------------------------- Multilingual MGT (FR)
def load_mgt(rows: list[dict]) -> None:
    """Original vs LLM-modified versions of the same passage."""
    csv = fetch(MGT_REPO, MGT_FILE)
    d = pd.read_csv(csv)
    print(f"  mgt FRA: {len(d)} rows")
    # the column names contain spaces, which itertuples would rename to _0, _1…
    d = d.rename(columns={"Original text": "original", "Modified text": "modified",
                          "LLM used": "llm", "Type": "type"})
    for need in ("original", "modified", "llm", "type"):
        if need not in d.columns:
            raise SystemExit(f"{MGT_FILE} has no '{need}' column; got {list(d.columns)}")

    n_h = n_a = n_p = 0
    for i, r in enumerate(d.itertuples(index=False)):
        orig, mod = norm(r.original), norm(r.modified)
        typ, llm = str(r.type or ""), str(r.llm or "")
        group = f"mgt:{i}"

        # the original passage is human in every row
        if long_enough(orig):
            rows.append({"text": orig, "label": 0, "kind": "human", "generator": "human",
                         "source": "mgt_fra", "domain": "news", "group": group})
            n_h += 1

        # `Unchanged` means the model returned the text as it was: not a new document
        if not long_enough(mod) or mod == orig or typ == "Unchanged":
            continue

        if typ == "Partial":
            # part human, part machine -- the case the whole-document score misses
            rows.append({"text": mod, "label": 1, "kind": "partial", "generator": llm or "unknown",
                         "source": "mgt_fra", "domain": "news", "group": group})
            n_p += 1
        else:  # Rewritten
            rows.append({"text": mod, "label": 1, "kind": "ai", "generator": llm or "unknown",
                         "source": "mgt_fra", "domain": "news", "group": group})
            n_a += 1
    print(f"  mgt_fra: {n_h} human, {n_a} rewritten, {n_p} partial")


# ------------------------------------------------------------------- splitting
def assign_splits(d: pd.DataFrame, seed: int, val: float, test: float) -> pd.DataFrame:
    """Group-wise splits that are also the right size and the right mix.

    Every row sharing a group goes to one split, so no near-duplicate of a
    training document can reach validation or test.

    Groups are not the same size -- one HC3 question can carry a dozen answers
    while an MGT row carries two -- so taking 10% of *groups* does not give 10%
    of *rows*. Groups are therefore filled against a target row count, and the
    whole thing is done per source, so each split keeps the same mix of HC3 and
    MGT. Without that the two sources' very different AI shares (36% against
    11%) make each split's class balance an accident of the shuffle.
    """
    sizes = d.groupby("group").size()
    which: dict[str, str] = {}

    for source, part in d.groupby("source"):
        groups = sorted(part["group"].unique())
        order = pd.Series(groups).sample(frac=1.0, random_state=seed).tolist()
        total = len(part)
        want = {"val": total * val, "test": total * test}
        got = {"val": 0, "test": 0}
        for g in order:
            n = int(sizes[g])
            target = next((s for s in ("val", "test") if got[s] + n <= want[s]), None)
            if target is None:
                which[g] = "train"
            else:
                which[g] = target
                got[target] += n
        print(f"    {source}: val {got['val']}, test {got['test']}, "
              f"train {total - got['val'] - got['test']}")

    d = d.copy()
    d["split"] = d["group"].map(which)
    return d


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path(ARTIFACTS) / "data" / "text_fr.parquet"))
    ap.add_argument("--val", type=float, default=0.10)
    ap.add_argument("--test", type=float, default=0.10)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    set_seed(args.seed)

    rows: list[dict] = []
    print("sources")
    load_hc3(rows)
    load_mgt(rows)

    d = pd.DataFrame(rows)
    print(f"\ncollected {len(d)} documents")

    # de-duplicate on the text itself: the English corpus lost 48,253 images to
    # duplicates that spanned the train/test line, and text is no safer
    d["sha256"] = [hashlib.sha256(t.encode("utf-8")).hexdigest() for t in d["text"]]
    before = len(d)
    d = d.drop_duplicates(subset="sha256", keep="first").reset_index(drop=True)
    print(f"de-duplicated: {before - len(d)} removed, {len(d)} remain")

    d["id"] = d["sha256"].str[:16]
    d = assign_splits(d, args.seed, args.val, args.test)

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    d.to_parquet(out, index=False)

    print(f"\nwrote {out}")
    print(f"  total        {len(d)}")
    print(f"  label        {d['label'].value_counts().to_dict()}  (AI share {d['label'].mean():.3f})")
    print(f"  kind         {d['kind'].value_counts().to_dict()}")
    print(f"  source       {d['source'].value_counts().to_dict()}")
    print(f"  split        {d['split'].value_counts().to_dict()}")
    for s in ("train", "val", "test"):
        part = d[d.split == s]
        if len(part):
            print(f"    {s:<6} n={len(part):<7} AI share {part['label'].mean():.3f}")
    # the split must not leak: no group may appear in two splits
    leak = d.groupby("group")["split"].nunique()
    assert leak.max() == 1, f"{(leak > 1).sum()} groups span more than one split"
    print("  group-wise split verified: no group spans two splits")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
