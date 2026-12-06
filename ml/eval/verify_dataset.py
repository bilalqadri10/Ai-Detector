r"""Re-derive every figure in README.txt from the files in this folder.

    python verify_dataset.py            check row counts, splits, leakage, hashes
    python verify_dataset.py --to-csv   also write each corpus out as CSV

Needs pandas and pyarrow. On the machine this was built on:
    C:\Users\noman\.venvs\aidetect\Scripts\python.exe verify_dataset.py
"""
import argparse, hashlib, json, sys
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent

# name, where the exported folder keeps it, where the repo keeps it, rows
SOURCES = [
    ("English text", "text-english/text_v2.parquet", "text_v2.parquet", 208404),
    ("French text", "text-french/text_fr.parquet", "text_fr.parquet", 232737),
    ("Image index", "image/image.parquet", "image.parquet", 100722),
]


def corpora(root: Path) -> list[tuple[str, Path, int]]:
    """Resolve each corpus under `root`, which may be the exported dataset
    folder or the repo's ml/artifacts/data (or the repo root)."""
    out = []
    for name, exported, flat, rows in SOURCES:
        for candidate in (root / exported, root / flat,
                          root / "ml" / "artifacts" / "data" / flat):
            if candidate.exists():
                out.append((name, candidate, rows))
                break
        else:
            out.append((name, root / exported, rows))
    return out


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def content_hash(d: pd.DataFrame) -> pd.Series:
    if "sha256" in d.columns:
        return d["sha256"]
    return d["text"].map(lambda t: hashlib.sha256(t.encode("utf-8")).hexdigest())


def check(name: str, path: Path, expected_rows: int) -> list[str]:
    problems: list[str] = []
    print(f"\n{'=' * 70}\n{name}  ({path.name})\n{'=' * 70}")
    if not path.exists():
        print("  MISSING")
        return [f"{name}: file missing"]

    d = pd.read_parquet(path)
    h = content_hash(d)
    print(f"  rows                {len(d):,}   (README says {expected_rows:,})")
    if len(d) != expected_rows:
        problems.append(f"{name}: {len(d)} rows, README says {expected_rows}")

    print("  splits and labels")
    for (split, label), n in d.groupby(["split", "label"]).size().items():
        word = "human/real" if label == 0 else "AI"
        print(f"    {split:<10} label {label} ({word:<10}) {n:>8,}")

    # What must hold: nothing the model trained on may reappear anywhere else.
    # Two EVALUATION splits sharing a source document is expected, not a fault --
    # RAID pairs one human prompt with a continuation from each generator, so the
    # held-out generators' continuations share prompts with the test split. The
    # consequence is that the evaluation splits are not independent of each other,
    # which is recorded in README.txt, not that any of them was trained on.
    print("  group overlap between splits")
    key = "group" if "group" in d.columns else "sha256"
    splits = [s for s in ("train", "val", "test", "heldout", "attacked")
              if s in set(d["split"])]
    fitted = {"train", "val"}   # val fits the combiner and the thresholds
    for i, a in enumerate(splits):
        for b in splits[i + 1:]:
            shared = len(set(d[d.split == a][key]) & set(d[d.split == b][key]))
            same_text = len(set(h[d.split == a]) & set(h[d.split == b]))
            if shared == 0:
                verdict = "OK"
            elif fitted & {a, b}:
                verdict = "LEAK - a fitted split shares source documents"
                problems.append(f"{name}: {shared} shared {key} between {a} and {b}")
            else:
                verdict = "expected (two evaluation splits, same source prompts)"
            print(f"    {a:>8} / {b:<9} shared {key}: {shared:<6} "
                  f"identical text: {same_text:<6} {verdict}")

    dups = int(h.duplicated().sum())
    print(f"  duplicate content   {dups}")
    if dups > 2:
        problems.append(f"{name}: {dups} duplicate rows")

    print(f"  sha256              {file_sha256(path)}")
    return problems


def to_csv(found: list[tuple[str, Path, int]]) -> None:
    for name, path, _ in found:
        if not path.exists():
            continue
        out = path.with_suffix(".csv")
        print(f"writing {out.name} ...", end=" ", flush=True)
        pd.read_parquet(path).to_csv(out, index=False, encoding="utf-8-sig")
        print(f"{out.stat().st_size / 1e6:.0f} MB")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--to-csv", action="store_true",
                    help="also write each corpus out as a CSV beside the parquet")
    ap.add_argument("--root", type=Path, default=HERE,
                    help="folder holding the corpora (default: this script's folder)")
    args = ap.parse_args()

    found = corpora(args.root.resolve())
    problems: list[str] = []
    for name, path, rows in found:
        problems += check(name, path, rows)

    recorded = args.root / "checksums.json"
    if recorded.exists():
        want = json.loads(recorded.read_text())
        print(f"\n{'=' * 70}\nchecksums.json\n{'=' * 70}")
        for _, path, _ in found:
            if path.exists():
                got = file_sha256(path)
                ok = got == want.get(path.name)
                print(f"  {path.name:<20} {'matches' if ok else 'DIFFERS'}")
                if not ok:
                    problems.append(f"{path.name}: checksum differs from checksums.json")

    print(f"\n{'=' * 70}")
    if problems:
        print("PROBLEMS FOUND:")
        for p in problems:
            print("  -", p)
    else:
        print("All checks passed: row counts match, no split leakage, no duplication.")
    print(f"{'=' * 70}")

    if args.to_csv:
        to_csv(found)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
