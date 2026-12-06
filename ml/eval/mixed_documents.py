"""Measure how the text verdict behaves on part-human, part-AI documents.

The English corpus contains only documents that are wholly human or wholly
machine written, so the detector was never evaluated on the case a user is most
likely to bring it: a human draft with some paragraphs pasted in from a chatbot.

Two ways to get that case, and they test different things:

* **synthetic** (default) -- concatenate a human and a machine document from
  the test split. The seam is abrupt and the halves are on different topics,
  so this measures the mechanism, generously.
* **real** (`--kind-column kind`) -- documents that genuinely are part human
  and part machine. The French corpus carries 15,998, where an LLM rewrote
  part of a human text in place: same topic, same voice, no seam. This is the
  honest test, and the one a rule tuned on synthetic documents can fail.

Read the two results differently, because the detectors behind them differ.
12,811 of those French partial documents are in the TRAIN split, labelled AI,
so the French detector was taught this case. The split is group-wise, so a
number measured on the 1,599 test partials is real generalisation -- but it is
not comparable to the English figure, where no partial document was ever seen
in training and the segment rule is doing all the work. A good French score
therefore says the labelling worked; it does not say the segment rule
generalises. Only the English column can say that.

Either way the controls (pure human, pure AI) are scored alongside, so the
false-positive cost of any rule derived from the numbers is measurable rather
than assumed.

    python ml/eval/mixed_documents.py --n 100
    python ml/eval/mixed_documents.py --data ml/artifacts/data/text_fr.parquet         --kind-column kind --n 100
"""
from __future__ import annotations

import argparse
import json
import random
import sys
import urllib.error
import urllib.request
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS  # noqa: E402

URL = "http://127.0.0.1:5000/v1/infer/text"


def score(text: str, url: str, timeout: float = 180.0) -> dict | None:
    req = urllib.request.Request(
        url, data=json.dumps({"text": text}).encode("utf-8"),
        headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read())
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        print(f"  request failed: {e}")
        return None


def summarise(res: dict, high: float) -> dict:
    """Document verdict plus the shape of the per-sentence evidence."""
    spans = [s["score"] for s in (res.get("evidence") or {}).get("spans", [])]
    n = len(spans)
    hot = [s for s in spans if s >= high]
    return {
        "p": res.get("ai_probability"),
        "verdict": res.get("verdict"),
        "n_sentences": n,
        "n_hot": len(hot),
        "frac_hot": (len(hot) / n) if n else 0.0,
        "max_span": max(spans) if spans else 0.0,
        "mean_span": (sum(spans) / n) if n else 0.0,
    }


def trim(text: str, max_chars: int) -> str:
    return text if len(text) <= max_chars else text[:max_chars].rsplit(" ", 1)[0]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(Path(ARTIFACTS) / "data" / "text.parquet"))
    ap.add_argument("--split", default="test")
    ap.add_argument("--n", type=int, default=100, help="documents per group")
    ap.add_argument("--high", type=float, default=0.5, help="span threshold counted as AI")
    ap.add_argument("--kind-column", default=None,
                    help="column naming each document's authorship (e.g. 'kind' in the French "
                         "corpus). Given, real part-AI documents are used instead of synthetic "
                         "concatenations.")
    ap.add_argument("--half-chars", type=int, default=1200,
                    help="characters taken from each half of a mixed document")
    ap.add_argument("--url", default=URL)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", default=str(Path(ARTIFACTS) / "reports" / "mixed_documents.json"))
    args = ap.parse_args()

    d = pd.read_parquet(args.data)
    d = d[d.split == args.split]
    if "attack" in d.columns:
        d = d[d.attack == "none"]
    rng = random.Random(args.seed)
    whole = 2 * args.half_chars

    def take(frame, n, chars):
        texts = frame.text.tolist()
        rng.shuffle(texts)
        return [trim(t, chars) for t in texts[:n]]

    if args.kind_column:
        if args.kind_column not in d.columns:
            print(f"{args.data} has no {args.kind_column!r} column")
            return 1
        kinds = d[args.kind_column]
        partial = d[kinds == "partial"]
        if partial.empty:
            print(f"no documents with {args.kind_column} == 'partial' in the {args.split} split")
            return 1
        groups: dict[str, list[str]] = {
            # the real thing: an LLM rewrote part of a human text in place
            "real_partial": take(partial, args.n, whole),
            "pure_human": take(d[kinds == "human"], args.n, whole),
            "pure_ai": take(d[kinds == "ai"], args.n, whole),
        }
    else:
        human = d[d.label == 0].text.tolist()
        ai = d[d.label == 1].text.tolist()
        rng.shuffle(human)
        rng.shuffle(ai)
        if len(human) < 3 * args.n or len(ai) < 3 * args.n:
            print("not enough documents in the split for this --n")
            return 1
        # a blank line, not a literal backslash-n: the join has to look like a
        # paragraph break to the sentence splitter, or the seam itself becomes
        # the signal being measured
        groups = {
            # the case under test: a human document with an AI passage inside it
            "mixed_human_then_ai": [
                trim(human[i], args.half_chars) + "\n\n" + trim(ai[i], args.half_chars)
                for i in range(args.n)],
            "mixed_ai_then_human": [
                trim(ai[i + args.n], args.half_chars) + "\n\n" + trim(human[i + args.n], args.half_chars)
                for i in range(args.n)],
            # controls, so any rule's cost is measurable
            "pure_human": [trim(t, whole) for t in human[2 * args.n: 3 * args.n]],
            "pure_ai": [trim(t, whole) for t in ai[2 * args.n: 3 * args.n]],
        }
    groups = {k: v for k, v in groups.items() if v}

    out: dict[str, list[dict]] = {}
    for name, docs in groups.items():
        print(f"{name}: scoring {len(docs)}")
        rows = []
        for i, t in enumerate(docs, 1):
            r = score(t, args.url)
            if r is None or r.get("error"):
                continue
            rows.append(summarise(r, args.high))
            if i % 25 == 0:
                print(f"  {i}/{len(docs)}")
        out[name] = rows

    p = Path(args.out)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps({"config": vars(args), "groups": out}, indent=1), encoding="utf-8")

    print(f"\nwrote {p}\n")
    hdr = f"| {'group':22} | {'n':>4} | {'called AI':>9} | {'uncertain':>9} | {'called real':>11} | {'mean frac_hot':>13} |"
    print(hdr)
    print("|" + "|".join("-" * (len(c) + 2) for c in hdr.split("|")[1:-1]) + "|")
    for name, rows in out.items():
        if not rows:
            continue
        n = len(rows)
        ai_ = sum(r["verdict"] == "ai_generated" for r in rows) / n
        un = sum(r["verdict"] == "uncertain" for r in rows) / n
        re_ = sum(r["verdict"] == "real" for r in rows) / n
        fh = sum(r["frac_hot"] for r in rows) / n
        print(f"| {name:22} | {n:4d} | {ai_:9.2%} | {un:9.2%} | {re_:11.2%} | {fh:13.3f} |")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
