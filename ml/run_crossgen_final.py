"""Final stage: rebuild the balanced held-out set, re-score it, and analyse
cross-generator generalization.

Queued behind both the homoglyph re-score (GPU) and the held-out AI top-up
(network) so nothing contends. Produces ml/artifacts/reports/cross_generator.md.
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
LOG = ART / "crossgen.log"
SCORES = ART / "scores"
IMAGE_PQ = ART / "data" / "image.parquet"
CFG = REPO / "ml" / "configs" / "image_data.yaml"
V = "1.1.0"
EFF, UNI = f"models/image-effnet/{V}", f"models/image-univfd/{V}"
COMB = REPO / "models" / "image-combiner" / V / "combiner.json"
PY = sys.executable
F = ["effnet_logit", "univfd_logit"]

ENV = {**os.environ, "PYTHONUTF8": "1", "USE_HUB_KERNELS": "NO",
       "HF_HUB_DISABLE_XET": "1", "HF_HUB_DISABLE_SYMLINKS_WARNING": "1",
       "PYTHONIOENCODING": "utf-8"}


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


def wait_for(path: Path, pattern: str, label: str, timeout_min=120) -> bool:
    deadline = time.time() + timeout_min * 60
    while time.time() < deadline:
        if path.exists():
            tail = path.read_text(encoding="utf-8", errors="replace")[-4000:]
            if re.search(pattern, tail):
                log(f"{label} finished")
                return True
        time.sleep(30)
    log(f"WARNING: timed out waiting for {label}; proceeding anyway")
    return False


def _md(df, fmt=".3f") -> str:
    cols = list(df.columns)

    def cell(v):
        return format(v, fmt) if isinstance(v, float) else str(v)

    head = "| " + " | ".join(cols) + " |"
    rule = "|" + "|".join("---:" if df[c].dtype.kind in "fi" else "---" for c in cols) + "|"
    body = ["| " + " | ".join(cell(v) for v in row) + " |"
            for row in df.itertuples(index=False, name=None)]
    return chr(10).join([head, rule, *body])


def analyse() -> None:
    import numpy as np
    import pandas as pd
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import roc_auc_score
    from sklearn.preprocessing import StandardScaler

    h = pd.read_parquet(SCORES / "image_heldout_none.parquet")
    v = pd.read_parquet(SCORES / "image_val_none.parquet")
    t = pd.read_parquet(SCORES / "image_test_none.parquet")
    cj = json.loads(COMB.read_text(encoding="utf-8"))

    def auc(y, s):
        return roc_auc_score(y, s) if len(set(y)) > 1 else float("nan")

    def fit(df):
        sc = StandardScaler().fit(df[F])
        lr = LogisticRegression(max_iter=1000).fit(sc.transform(df[F]), df.label)
        return (lambda d: lr.decision_function(sc.transform(d[F]))), lr.coef_[0]

    f_val, c_val = fit(v)
    CAL = "glide"
    f_sh, c_sh = fit(h[h.generator == CAL])

    out = [
        "# Cross-generator generalization (GenImage protocol)", "",
        "Trained on Stable Diffusion v1.4 (+ CIFAKE), tested on generators the",
        "models never saw. This is the evaluation that matters for deployment:",
        "a detector is useless if it only recognises the generator it was",
        "trained on.", "",
        "## Per-generator AUC, by detector", "",
    ]
    rows = []
    for g, grp in h.groupby("generator"):
        rows.append({"generator": g,
                     "n_ai": int((grp.label == 1).sum()),
                     "n_real": int((grp.label == 0).sum()),
                     "effnet": auc(grp.label, grp.effnet_logit),
                     "univfd": auc(grp.label, grp.univfd_logit),
                     "combiner (VAL-fit)": auc(grp.label, f_val(grp)),
                     "combiner (shift-fit)": auc(grp.label, f_sh(grp))})
    r = pd.DataFrame(rows).sort_values("n_ai", ascending=False)
    out += [_md(r), "",
            f"`shift-fit` is refitted on **{CAL}** only, so its {CAL} column is "
            "in-sample; the other rows are genuinely unseen by it.", ""]

    out += ["## Pooled", ""]
    pooled = []
    un = h[h.generator != CAL]
    for name, d in (("all held-out generators", h),
                    (f"held-out excluding {CAL} (unseen by both fits)", un)):
        pooled.append({"set": name, "n": len(d),
                       "effnet": auc(d.label, d.effnet_logit),
                       "univfd": auc(d.label, d.univfd_logit),
                       "combiner (VAL-fit)": auc(d.label, f_val(d)),
                       "combiner (shift-fit)": auc(d.label, f_sh(d))})
    pooled.append({"set": "in-distribution test (SD v1.4 + CIFAKE)", "n": len(t),
                   "effnet": auc(t.label, t.effnet_logit),
                   "univfd": auc(t.label, t.univfd_logit),
                   "combiner (VAL-fit)": auc(t.label, f_val(t)),
                   "combiner (shift-fit)": auc(t.label, f_sh(t))})
    out += [_md(pd.DataFrame(pooled)), ""]

    out += ["## Combiner weights (standardised)", "",
            _md(pd.DataFrame([
                {"fitted on": "VAL (in-distribution)", "effnet": c_val[0], "univfd": c_val[1]},
                {"fitted on": f"{CAL} (shifted)", "effnet": c_sh[0], "univfd": c_sh[1]},
            ]), ".2f"), "",
            "Fitted on a shifted generator, the combiner gives EfficientNet a",
            "**negative** weight: it learns to subtract that signal.", ""]

    out += ["## Mean logit by class, per generator", "",
            "A detector that merely fails is uncertain; one that is *inverted*",
            "is confidently wrong. EfficientNet's mean AI logit sits below its",
            "mean real logit on the unseen generators.", ""]
    rows = []
    for g, grp in h.groupby("generator"):
        ai, re_ = grp[grp.label == 1], grp[grp.label == 0]
        rows.append({"generator": g,
                     "effnet AI": ai.effnet_logit.mean(), "effnet real": re_.effnet_logit.mean(),
                     "univfd AI": ai.univfd_logit.mean(), "univfd real": re_.univfd_logit.mean()})
    out += [_md(pd.DataFrame(rows), ".2f"), ""]

    dst = ART / "reports" / "cross_generator.md"
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(chr(10).join(out) + chr(10), encoding="utf-8")
    log(f"wrote {dst}")
    print(chr(10).join(out), flush=True)


def main():
    log("#" * 70)
    log("CROSS-GENERATOR FINAL STAGE START")
    wait_for(ART / "heldout_topup.log", r"HELD-OUT AI TOP-UP COMPLETE", "AI top-up")
    wait_for(ART / "homoglyph.log", r"HOMOGLYPH RESCORE (COMPLETE|FINISHED)", "homoglyph re-score")

    ok = step("rebuild image manifest (balanced held-out)", [
        "ml/data/build_image.py", "--config", CFG, "--out", IMAGE_PQ, "--hash-files"])
    if ok:
        ok = step("re-score image heldout (balanced)", [
            "ml/eval/score.py", "--modality", "image", "--data", IMAGE_PQ,
            "--split", "heldout", "--limit", "16000",
            "--effnet", EFF, "--univfd-probe", f"{UNI}/probe.pt"])
    if ok:
        step("image ablation report", [
            "ml/eval/report.py", "--modality", "image", "--combiner", COMB,
            "--scores",
            SCORES / "image_test_none.parquet", SCORES / "image_test_jpeg75.parquet",
            SCORES / "image_test_jpeg50.parquet", SCORES / "image_test_resize05.parquet",
            SCORES / "image_heldout_none.parquet"])
    try:
        analyse()
    except Exception as exc:
        log(f"analyse FAILED: {type(exc).__name__}: {exc}")
        ok = False
    log(f"CROSS-GENERATOR FINAL STAGE {'COMPLETE' if ok else 'FINISHED WITH ERRORS'}")


if __name__ == "__main__":
    main()
