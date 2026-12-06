"""Re-score the text splits with the confusable fold active, then quantify it.

Queued behind the GenImage phase so the two never contend for the GPU. The
pre-fix score files were copied to ml/artifacts/scores/prefix_homoglyph/ before
the fold was wired in, so the comparison below is a true before/after on the
same items with the same model.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ART = REPO / "ml" / "artifacts"
LOG = ART / "homoglyph.log"
GEN_LOG = ART / "genimage.log"
SCORES = ART / "scores"
PREFIX = SCORES / "prefix_homoglyph"
TEXT_PQ = ART / "data" / "text.parquet"
ROB = "models/text-roberta/1.1.0"
COMB = REPO / "models" / "text-combiner" / "1.1.0" / "combiner.json"
PY = sys.executable

ENV = {**os.environ, "PYTHONUTF8": "1", "USE_HUB_KERNELS": "NO",
       "HF_HUB_DISABLE_XET": "1", "HF_HUB_DISABLE_SYMLINKS_WARNING": "1",
       "PYTHONIOENCODING": "utf-8"}


def _md(df, fmt=".4f") -> str:
    """Markdown table without depending on tabulate."""
    cols = list(df.columns)

    def cell(v):
        return format(v, fmt) if isinstance(v, float) else str(v)

    head = "| " + " | ".join(cols) + " |"
    rule = "|" + "|".join("---:" if df[c].dtype.kind in "fi" else "---" for c in cols) + "|"
    body = ["| " + " | ".join(cell(v) for v in row) + " |"
            for row in df.itertuples(index=False, name=None)]
    return chr(10).join([head, rule, *body])


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def step(name: str, args: list) -> bool:
    log(f"=== STEP: {name}")
    t0 = time.perf_counter()
    with open(LOG, "a", encoding="utf-8") as f:
        rc = subprocess.run([PY, *map(str, args)], cwd=REPO, env=ENV,
                            stdout=f, stderr=subprocess.STDOUT).returncode
    log(f"=== {'OK' if rc == 0 else 'FAILED(rc=%d)' % rc}: {name} "
        f"({(time.perf_counter()-t0)/60:.1f} min)")
    return rc == 0


def wait_for_genimage(timeout_min=240) -> bool:
    """run_genimage.py logs 'GENIMAGE PHASE COMPLETE' or '... FAILED' at the end."""
    deadline = time.time() + timeout_min * 60
    while time.time() < deadline:
        if GEN_LOG.exists():
            tail = GEN_LOG.read_text(encoding="utf-8", errors="replace")[-4000:]
            if re.search(r"GENIMAGE PHASE (COMPLETE|FAILED)", tail):
                log("GenImage phase ended; GPU free")
                return True
        time.sleep(60)
    log("WARNING: timed out waiting for GenImage; proceeding anyway")
    return False


def compare() -> None:
    """Before/after on the attacked split, overall and per attack type."""
    import numpy as np
    import pandas as pd
    from sklearn.metrics import f1_score, roc_auc_score

    cj = json.loads(COMB.read_text(encoding="utf-8"))
    feats, coef, b = cj["features"], np.array(cj["coef"]), cj["intercept"]
    meta = pd.read_parquet(TEXT_PQ, columns=["id", "attack"])

    def load(p):
        d = pd.read_parquet(p).merge(meta, on="id", how="left")
        d["p"] = 1 / (1 + np.exp(-(d[feats].to_numpy() @ coef + b)))
        return d

    out = ["# Homoglyph defence: before / after the confusable fold", "",
           "The fold maps confusable codepoints (Cyrillic/Greek lookalikes,",
           "fullwidth and mathematical Latin) back to ASCII before tokenisation.",
           "It is length-preserving, so client span offsets stay valid, and a",
           "no-op on text containing no confusables.", ""]

    for split in ("attacked", "test", "heldout"):
        before_p, after_p = PREFIX / f"text_{split}_none.parquet", SCORES / f"text_{split}_none.parquet"
        if not (before_p.exists() and after_p.exists()):
            continue
        rows = []
        for tag, p in (("before", before_p), ("after", after_p)):
            d = load(p)
            if d.label.nunique() < 2:
                continue
            yhat = (d.p >= 0.5).astype(int)
            rows.append({"fold": tag, "n": len(d),
                         "AUC": roc_auc_score(d.label, d.p),
                         "F1@0.5": f1_score(d.label, yhat),
                         "FPR@0.5": float((d[d.label == 0].p >= 0.5).mean()),
                         "recall@0.5": float((d[d.label == 1].p >= 0.5).mean())})
        if not rows:
            continue
        r = pd.DataFrame(rows)
        out += [f"## {split}", "", _md(r, ".4f"), ""]

    # per-attack, attacked split only
    db, da = load(PREFIX / "text_attacked_none.parquet"), load(SCORES / "text_attacked_none.parquet")
    rows = []
    for atk in sorted(da[da.label == 1].attack.dropna().unique()):
        gb, ga = db[(db.label == 1) & (db.attack == atk)], da[(da.label == 1) & (da.attack == atk)]
        negb, nega = db[db.label == 0], da[da.label == 0]
        rows.append({
            "attack": atk, "n_ai": len(ga),
            "recall before": float((gb.p >= 0.5).mean()),
            "recall after": float((ga.p >= 0.5).mean()),
            "AUC before": roc_auc_score(pd.concat([gb, negb]).label, pd.concat([gb, negb]).p),
            "AUC after": roc_auc_score(pd.concat([ga, nega]).label, pd.concat([ga, nega]).p),
        })
    r = pd.DataFrame(rows).sort_values("recall after")
    out += ["## Per attack type (AI recall at 0.5; negatives = all human in split)", "",
            _md(r, ".3f"), ""]

    dst = ART / "reports" / "homoglyph_defence.md"
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text("\n".join(out) + "\n", encoding="utf-8")
    log(f"wrote {dst}")
    print("\n".join(out), flush=True)


def main():
    log("#" * 70)
    log("HOMOGLYPH RESCORE START")
    wait_for_genimage()
    ok = True
    for split in ("attacked", "test", "heldout"):
        ok &= step(f"re-score text {split} (fold active)", [
            "ml/eval/score.py", "--modality", "text", "--data", TEXT_PQ,
            "--split", split, "--limit", "4000", "--roberta", ROB])
    step("text ablation report (fold active)", [
        "ml/eval/report.py", "--modality", "text", "--combiner", COMB,
        "--scores", SCORES / "text_test_none.parquet",
        SCORES / "text_heldout_none.parquet", SCORES / "text_attacked_none.parquet"])
    try:
        compare()
    except Exception as exc:
        log(f"compare FAILED: {type(exc).__name__}: {exc}")
        ok = False
    log(f"HOMOGLYPH RESCORE {'COMPLETE' if ok else 'FINISHED WITH ERRORS'}")


if __name__ == "__main__":
    main()
