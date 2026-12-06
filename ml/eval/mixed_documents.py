"""Measure how the text verdict behaves on part-human, part-AI documents.

The corpus contains only documents that are wholly human or wholly machine
written, so the detector was never evaluated on the case a user is most likely
to bring it: a human draft with some paragraphs pasted in from a chatbot. This
script builds that case from the test split, scores it through the running
inference service, and reports both the document verdict and the distribution
of per-sentence scores the service already returns.

    python ml/eval/mixed_documents.py --n 100 --out ml/artifacts/reports/mixed.json

Controls (pure human, pure AI) are scored alongside, so the false-positive cost
of any rule derived from these numbers is measurable rather than assumed.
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
    ap.add_argument("--half-chars", type=int, default=1200,
                    help="characters taken from each half of a mixed document")
    ap.add_argument("--url", default=URL)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", default=str(Path(ARTIFACTS) / "reports" / "mixed_documents.json"))
    args = ap.parse_args()

    d = pd.read_parquet(args.data)
    d = d[(d.split == args.split) & (d.attack == "none")]
    human = d[d.label == 0].text.tolist()
    ai = d[d.label == 1].text.tolist()
    rng = random.Random(args.seed)
    rng.shuffle(human)
    rng.shuffle(ai)
    if len(human) < 2 * args.n or len(ai) < 2 * args.n:
        print("not enough documents in the split for this --n")
        return 1

    groups: dict[str, list[str]] = {
        # the case under test: a human document with an AI passage inside it
        "mixed_human_then_ai": [
            trim(human[i], args.half_chars) + "\n\n" + trim(ai[i], args.half_chars)
            for i in range(args.n)],
        "mixed_ai_then_human": [
            trim(ai[i + args.n], args.half_chars) + "\n\n" + trim(human[i + args.n], args.half_chars)
            for i in range(args.n)],
        # controls, so any rule's cost is measurable
        "pure_human": [trim(t, 2 * args.half_chars) for t in human[2 * args.n: 3 * args.n]],
        "pure_ai": [trim(t, 2 * args.half_chars) for t in ai[2 * args.n: 3 * args.n]],
    }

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
