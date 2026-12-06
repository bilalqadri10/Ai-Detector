"""Unattended end-to-end pipeline: download -> build -> train -> score -> report.

Runs the text track then the image track. Each step appends to
ml/artifacts/pipeline.log; `python ml/status.py <log>` reads progress.

  python ml/run_pipeline.py              # everything
  python ml/run_pipeline.py --text       # text track only
  python ml/run_pipeline.py --image      # image track only
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ART = REPO / "ml" / "artifacts"
LOG = ART / "pipeline.log"
PY = sys.executable

TEXT_V = "1.1.0"   # bumped: data rebuilt with RAID + de-shortcutted clean()
IMAGE_V = "1.0.0"

# CIFAKE budget per class. Full CIFAKE is 100k train / 20k test, which costs
# ~2.7 h of GPU for the weaker single-generator result and delays the GenImage
# cross-generator run behind it.
CIFAKE_CAP_TRAIN = 20000
CIFAKE_CAP_TEST = 4000

ENV = {
    **os.environ,
    "PYTHONUTF8": "1",
    "USE_HUB_KERNELS": "NO",            # transformers 5 would fetch CUDA kernels
    "HF_HUB_DISABLE_XET": "1",          # xet buffered in RAM and never landed
    "HF_HUB_DISABLE_SYMLINKS_WARNING": "1",
    "PYTHONIOENCODING": "utf-8",
}

RAID_CSV = ART / "data" / "raid" / "train.csv"
CIFAKE_DIR = ART / "data" / "cifake" / "CIFAKE"
TEXT_PQ = ART / "data" / "text.parquet"
IMAGE_PQ = ART / "data" / "image.parquet"
SCORES = ART / "scores"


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
    mins = (time.perf_counter() - t0) / 60
    log(f"=== {'OK' if rc == 0 else 'FAILED(rc=%d)' % rc}: {name}  ({mins:.1f} min)")
    return rc == 0


# ---------------------------------------------------------------- downloads
RAID_URL = "https://huggingface.co/datasets/liamdugan/raid/resolve/main/train.csv"


def get_raid() -> bool:
    """Resumable byte-range download to a fixed .part path.

    hf_hub_download names its temp file with a per-attempt suffix, so a restart
    begins again from zero; and its Xet backend writes chunks out of order, so a
    byte-offset resume over an Xet partial can leave holes. Plain Range requests
    against one stable path resume correctly across restarts.
    """
    if RAID_CSV.exists() and RAID_CSV.stat().st_size > 10_000_000_000:
        log(f"RAID already present ({RAID_CSV.stat().st_size/1024**3:.1f} GB)")
        return True
    code = f'''
import os, time, urllib.request
from pathlib import Path

url = "{RAID_URL}"
final = Path(r"{RAID_CSV}")
part = final.with_suffix(".csv.part")
final.parent.mkdir(parents=True, exist_ok=True)

total = int(urllib.request.urlopen(
    urllib.request.Request(url, method="HEAD"), timeout=60).headers["Content-Length"])
print(f"remote size {{total/1024**3:.2f}} GB", flush=True)

for attempt in range(1, 13):
    have = part.stat().st_size if part.exists() else 0
    if have >= total:
        break
    req = urllib.request.Request(url, headers={{"Range": f"bytes={{have}}-"}})
    print(f"attempt {{attempt}}: resuming at {{have/1024**3:.2f}} GB", flush=True)
    try:
        with urllib.request.urlopen(req, timeout=120) as r, open(part, "ab") as f:
            t0, mark = time.time(), have
            while True:
                chunk = r.read(8 << 20)
                if not chunk:
                    break
                f.write(chunk)
                have += len(chunk)
                if have - mark >= (512 << 20):
                    el = time.time() - t0
                    print(f"  {{have/1024**3:.2f}}/{{total/1024**3:.2f}} GB "
                          f"({{100*have/total:.0f}}%, {{(have-mark)/el/1024**2:.1f}} MB/s)", flush=True)
                    t0, mark = time.time(), have
    except Exception as exc:
        print(f"  interrupted: {{type(exc).__name__}}: {{exc}}; retrying", flush=True)
        time.sleep(5)

size = part.stat().st_size if part.exists() else 0
assert size == total, f"size mismatch: got {{size}} want {{total}}"
os.replace(part, final)
print("OK", final, f"{{size/1024**3:.2f}} GB")
'''
    return step("download RAID (resumable)", ["-c", code])


def get_cifake() -> bool:
    """Pull the parquet mirror (48 MB) and materialise the folder layout as PNG.

    Far faster than the 30k-file JPEG repo, and PNG avoids adding a second
    round of JPEG artefacts to images a forensic model will look at.
    """
    if (CIFAKE_DIR / "train" / "REAL").exists() and \
       len(list((CIFAKE_DIR / "train" / "REAL").glob("*.png"))) > 1000:
        log("CIFAKE already materialised")
        return True
    code = f'''
import io
from collections import Counter
from pathlib import Path
from datasets import load_dataset
from PIL import Image

# Capped: CIFAKE is 32x32 upscaled and single-generator, so it is the weaker of
# the two image sources. GenImage carries the cross-generator result, so CIFAKE
# gets a budget rather than all 120k images.
CAP = {{"train": {CIFAKE_CAP_TRAIN}, "test": {CIFAKE_CAP_TEST}}}

root = Path(r"{CIFAKE_DIR}")
ds = load_dataset("dragonintelligence/CIFAKE-image-dataset")
print("available:", {{k: len(v) for k, v in ds.items()}})
names = ds["train"].features["label"].names
print("label names:", names)
for split in ds:
    out_split = "train" if split == "train" else "test"
    for cls in ("REAL", "FAKE"):
        (root / out_split / cls).mkdir(parents=True, exist_ok=True)
    cap, kept = CAP[out_split], Counter()
    for i, row in enumerate(ds[split]):
        cls = names[row["label"]].upper()
        cls = "FAKE" if cls.startswith("FAKE") else "REAL"
        if kept[cls] >= cap:
            if all(v >= cap for v in kept.values()) and len(kept) == 2:
                break
            continue
        img = row["image"]
        if not isinstance(img, Image.Image):
            img = Image.open(io.BytesIO(img["bytes"]))
        img.save(root / out_split / cls / f"{{i:06d}}.png")
        kept[cls] += 1
    print(f"{{split}} -> {{out_split}}: {{dict(kept)}} (cap {{cap}}/class)")
'''
    return step("download+materialise CIFAKE", ["-c", code])


def write_image_config() -> Path:
    cfg = REPO / "ml" / "configs" / "image_data.yaml"
    cfg.write_text(
        "# generated by ml/run_pipeline.py\n"
        "seed: 42\n"
        "val_fraction: 0.15\n"
        "sources:\n"
        "  - name: cifake\n"
        f"    root: {CIFAKE_DIR.as_posix()}\n"
        "    layout: cifake\n"
        "    generator: sd-v1.4-cifake\n"
        "    role: train\n"
        f"    max_per_class: {CIFAKE_CAP_TRAIN}\n"
        f"    max_eval_per_class: {CIFAKE_CAP_TEST}\n",
        encoding="utf-8",
    )
    log(f"wrote {cfg}")
    return cfg


# ---------------------------------------------------------------- tracks
def text_track() -> bool:
    if not get_raid():
        return False
    ok = step("build text data (HC3 + RAID + attacks)", [
        "ml/data/build_text.py", "--raid-csv", RAID_CSV, "--raid-attacks",
        "--out", TEXT_PQ,
    ])
    if not ok:
        return False
    rob = f"models/text-roberta/{TEXT_V}"
    if not step("train RoBERTa (text detector A)", [
        "ml/train/text_roberta.py", "--data", TEXT_PQ, "--out", rob,
    ]):
        return False

    # val -> combiner ; then the three report conditions
    if not step("score text val", [
        "ml/eval/score.py", "--modality", "text", "--data", TEXT_PQ,
        "--split", "val", "--limit", "4000", "--roberta", rob,
    ]):
        return False
    comb = f"models/text-combiner/{TEXT_V}/combiner.json"
    if not step("fit text combiner", [
        "ml/train/fit_combiner.py",
        "--scores", SCORES / "text_val_none.parquet",
        "--features", "roberta_logit", "bino_score", "burstiness",
        "--out", comb, "--version", TEXT_V,
    ]):
        return False

    produced = []
    for split in ("test", "heldout", "attacked"):
        if step(f"score text {split}", [
            "ml/eval/score.py", "--modality", "text", "--data", TEXT_PQ,
            "--split", split, "--limit", "4000", "--roberta", rob,
        ]):
            produced.append(SCORES / f"text_{split}_none.parquet")
    return step("text ablation report", [
        "ml/eval/report.py", "--modality", "text", "--combiner", comb,
        "--scores", *produced,
    ])


def image_track() -> bool:
    if not get_cifake():
        return False
    cfg = write_image_config()
    if not step("build image manifest", [
        "ml/data/build_image.py", "--config", cfg, "--out", IMAGE_PQ, "--hash-files",
    ]):
        return False
    eff = f"models/image-effnet/{IMAGE_V}"
    uni = f"models/image-univfd/{IMAGE_V}"
    if not step("train EfficientNet-B4 (image detector A)", [
        "ml/train/image_effnet.py", "--data", IMAGE_PQ, "--out", eff, "--workers", "8",
    ]):
        return False
    if not step("train UnivFD probe (image detector B)", [
        "ml/train/image_univfd.py", "--data", IMAGE_PQ, "--out", uni, "--workers", "8",
    ]):
        return False

    probe = f"{uni}/probe.pt"
    if not step("score image val", [
        "ml/eval/score.py", "--modality", "image", "--data", IMAGE_PQ,
        "--split", "val", "--limit", "4000", "--effnet", eff, "--univfd-probe", probe,
    ]):
        return False
    comb = f"models/image-combiner/{IMAGE_V}/combiner.json"
    if not step("fit image combiner", [
        "ml/train/fit_combiner.py",
        "--scores", SCORES / "image_val_none.parquet",
        "--features", "effnet_logit", "univfd_logit",
        "--out", comb, "--version", IMAGE_V,
    ]):
        return False

    produced = []
    for perturb in ("none", "jpeg75", "jpeg50", "resize05"):
        if step(f"score image test/{perturb}", [
            "ml/eval/score.py", "--modality", "image", "--data", IMAGE_PQ,
            "--split", "test", "--perturb", perturb, "--limit", "4000",
            "--effnet", eff, "--univfd-probe", probe,
        ]):
            produced.append(SCORES / f"image_test_{perturb}.parquet")
    return step("image ablation report", [
        "ml/eval/report.py", "--modality", "image", "--combiner", comb,
        "--scores", *produced,
    ])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--text", action="store_true")
    ap.add_argument("--image", action="store_true")
    a = ap.parse_args()
    both = not (a.text or a.image)

    t0 = time.perf_counter()
    log("#" * 70)
    log("PIPELINE START")
    results = {}
    if both or a.text:
        results["text"] = text_track()
    if both or a.image:
        results["image"] = image_track()
    log("#" * 70)
    for k, v in results.items():
        log(f"{k:>6} track: {'COMPLETE' if v else 'FAILED'}")
    log(f"total {(time.perf_counter()-t0)/60:.0f} min")


if __name__ == "__main__":
    main()
