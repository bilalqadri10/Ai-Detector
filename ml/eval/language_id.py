"""Measure the language identifier against the two corpora it has to separate.

The French detector is only reached if the router recognises French, so the
router's accuracy is a hard ceiling on the French detector's accuracy. This
measures it on real documents from both corpora rather than on examples
chosen to work.

    python ml/eval/language_id.py
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "services" / "inference"))
from common import ARTIFACTS  # noqa: E402
from detectkit.text.language import identify  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--en", default=str(Path(ARTIFACTS) / "data" / "text.parquet"))
    ap.add_argument("--fr", default=str(Path(ARTIFACTS) / "data" / "text_fr.parquet"))
    ap.add_argument("--n", type=int, default=4000)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    rows = []
    for lang, path in (("en", args.en), ("fr", args.fr)):
        p = Path(path)
        if not p.exists():
            print(f"skip {lang}: {p} not found")
            continue
        d = pd.read_parquet(p, columns=["text"])
        d = d.sample(min(args.n, len(d)), random_state=args.seed)
        rows.append((lang, d["text"].tolist()))

    if len(rows) < 2:
        print("need both corpora to measure separation")
        return 1

    print(f"| {'true':4} | {'n':>5} | {'correct':>7} | {'as en':>6} | {'as fr':>6} | {'mean conf':>9} |")
    print("|------|-------|---------|--------|--------|-----------|")
    overall_right = overall_n = 0
    wrong_examples = []
    for lang, texts in rows:
        got = [identify(t) for t in texts]
        n = len(got)
        right = sum(g == lang for g, _ in got)
        conf = sum(c for _, c in got) / n
        print(f"| {lang:4} | {n:5d} | {right / n:6.2%} | "
              f"{sum(g == 'en' for g, _ in got) / n:5.1%} | "
              f"{sum(g == 'fr' for g, _ in got) / n:5.1%} | {conf:9.3f} |")
        overall_right += right
        overall_n += n
        for t, (g, c) in zip(texts, got):
            if g != lang and len(wrong_examples) < 5:
                wrong_examples.append((lang, g, c, " ".join(t.split())[:110]))

    print(f"\noverall {overall_right / overall_n:.2%} on {overall_n} documents")
    if wrong_examples:
        print("\nmisrouted examples:")
        enc = sys.stdout.encoding or "utf-8"
        for true, got, conf, snippet in wrong_examples:
            # some documents are homoglyph-attacked, so the console encoding
            # cannot necessarily print them: never let that mask the result
            safe = snippet.encode(enc, errors="replace").decode(enc, errors="replace")
            print(f"  {true} read as {got} (conf {conf:.2f}): {safe}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
