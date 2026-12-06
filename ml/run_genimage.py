"""Phase 2: GenImage cross-generator image track.

Why: CIFAKE alone is 32x32 upscaled and single-generator, so it cannot show the
cross-generator generalization the project claims. GenImage's official protocol
is "train on SD v1.4, test on all 8 generators", which is exactly the held-out
evaluation we need.

Sequence (all unattended):
  1. wait for RAID to finish      (don't steal its bandwidth)
  2. download + materialise shards (network-bound; runs while text trains on GPU)
  3. wait for run_pipeline.py      (don't contend for the GPU)
  4. rebuild manifest, train EfficientNet + UnivFD, score, combine, report

Images are written as the original JPEG bytes -- no re-encode, so no second
round of compression artefacts on data a forensic model inspects.
"""
from __future__ import annotations

import io
import os
import re
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ART = REPO / "ml" / "artifacts"
LOG = ART / "genimage.log"
PIPE_LOG = ART / "pipeline.log"
PY = sys.executable
GEN_ROOT = ART / "data" / "genimage"
RAID_CSV = ART / "data" / "raid" / "train.csv"
IMAGE_PQ = ART / "data" / "image.parquet"
SCORES = ART / "scores"
V = "1.1.0"

ENV = {**os.environ, "PYTHONUTF8": "1", "USE_HUB_KERNELS": "NO",
       "HF_HUB_DISABLE_XET": "1", "HF_HUB_DISABLE_SYMLINKS_WARNING": "1",
       "PYTHONIOENCODING": "utf-8"}

# (hf split dir, generator, how many shards, role)
PLAN = [
    ("train/stable_diffusion_v_1_4", "sd-v1.4", 8, "train"),
    ("test/BigGAN",                  "biggan",  2, "heldout"),
    ("test/glide",                   "glide",   2, "heldout"),
    ("test/ADM",                     "adm",     2, "heldout"),
    ("test/Midjourney",              "midjourney", 2, "heldout"),
]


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
    log(f"=== {'OK' if rc == 0 else 'FAILED(rc=%d)' % rc}: {name} ({(time.perf_counter()-t0)/60:.1f} min)")
    return rc == 0


def wait_for_raid(timeout_min=90):
    deadline = time.time() + timeout_min * 60
    while time.time() < deadline:
        if RAID_CSV.exists() and RAID_CSV.stat().st_size > 10_000_000_000:
            log("RAID present; bandwidth free")
            return True
        time.sleep(30)
    log("WARNING: timed out waiting for RAID; proceeding anyway")
    return False


def wait_for_pipeline(timeout_min=600):
    """run_pipeline.py logs a final 'total N min' line when it is done."""
    deadline = time.time() + timeout_min * 60
    while time.time() < deadline:
        if PIPE_LOG.exists():
            tail = PIPE_LOG.read_text(encoding="utf-8", errors="replace")[-4000:]
            if re.search(r"\]\s+total\s+\d+\s+min", tail):
                log("main pipeline finished; GPU free")
                return True
        time.sleep(60)
    log("WARNING: timed out waiting for pipeline; proceeding anyway")
    return False


def fetch():
    from huggingface_hub import HfFileSystem, hf_hub_download
    import pyarrow as pa
    from PIL import Image

    fs = HfFileSystem()
    for hf_dir, gen, n_shards, role in PLAN:
        split_dir = "train" if role == "train" else "val"   # genimage layout
        out_base = GEN_ROOT / gen
        done_marker = out_base / f".done_{n_shards}"
        if done_marker.exists():
            log(f"{gen}: already materialised")
            continue
        shards = sorted(fs.glob(f"datasets/nebula/GenImage-arrow/data/{hf_dir}/*.arrow"))[:n_shards]
        log(f"{gen}: {len(shards)} shard(s) from {hf_dir}")
        kept = 0
        for sp in shards:
            rel = sp.split("GenImage-arrow/", 1)[1]
            local = hf_hub_download("nebula/GenImage-arrow", rel, repo_type="dataset",
                                    local_dir=str(ART / "data" / "_genimage_raw"))
            with open(local, "rb") as fh:
                reader = pa.ipc.open_stream(fh)
                for batch in reader:
                    d = batch.to_pydict()
                    for path, blob in zip(d["image_path"], d["image"]):
                        cls = "ai" if "/ai/" in path.replace("\\", "/") else "nature"
                        dst = out_base / split_dir / cls
                        dst.mkdir(parents=True, exist_ok=True)
                        name = Path(path).stem
                        try:                      # verify decodable, write bytes verbatim
                            Image.open(io.BytesIO(blob)).verify()
                        except Exception:
                            continue
                        (dst / f"{name}.jpg").write_bytes(blob)
                        kept += 1
            os.remove(local)                      # keep disk bounded
            log(f"  {gen}: {kept:,} images so far")
        done_marker.parent.mkdir(parents=True, exist_ok=True)
        done_marker.write_text("ok", encoding="utf-8")
        log(f"{gen}: DONE {kept:,} images -> {out_base}")
    raw = ART / "data" / "_genimage_raw"
    if raw.exists():
        import shutil
        shutil.rmtree(raw, ignore_errors=True)


def write_config() -> Path:
    cifake = ART / "data" / "cifake" / "CIFAKE"
    lines = ["# generated by ml/run_genimage.py", "seed: 42", "val_fraction: 0.15", "sources:"]
    lines += [
        "  - name: genimage-sdv14",
        f"    root: {(GEN_ROOT / 'sd-v1.4').as_posix()}",
        "    layout: genimage",
        "    generator: sd-v1.4",
        "    role: train",
        "    max_per_class: 0",
        "    max_eval_per_class: 0",
    ]
    if cifake.exists():
        lines += [
            "  - name: cifake",
            f"    root: {cifake.as_posix()}",
            "    layout: cifake",
            "    generator: sd-v1.4-cifake",
            "    role: train",
            "    max_per_class: 0",
            "    max_eval_per_class: 0",
        ]
    for gen in ("biggan", "glide", "adm", "midjourney"):
        d = GEN_ROOT / gen
        if d.exists():
            lines += [
                f"  - name: genimage-{gen}",
                f"    root: {d.as_posix()}",
                "    layout: genimage",
                f"    generator: {gen}",
                "    role: heldout",
                "    max_per_class: 0",
            ]
    cfg = REPO / "ml" / "configs" / "image_data.yaml"
    cfg.write_text("\n".join(lines) + "\n", encoding="utf-8")
    log(f"wrote {cfg}")
    return cfg


def train_and_report(cfg: Path) -> bool:
    if not step("build image manifest (GenImage + CIFAKE)", [
            "ml/data/build_image.py", "--config", cfg, "--out", IMAGE_PQ, "--hash-files"]):
        return False
    eff, uni = f"models/image-effnet/{V}", f"models/image-univfd/{V}"
    if not step("train EfficientNet-B4", [
            "ml/train/image_effnet.py", "--data", IMAGE_PQ, "--out", eff, "--workers", "8"]):
        return False
    if not step("train UnivFD probe", [
            "ml/train/image_univfd.py", "--data", IMAGE_PQ, "--out", uni, "--workers", "8"]):
        return False
    probe = f"{uni}/probe.pt"
    if not step("score image val", [
            "ml/eval/score.py", "--modality", "image", "--data", IMAGE_PQ, "--split", "val",
            "--limit", "4000", "--effnet", eff, "--univfd-probe", probe]):
        return False
    comb = f"models/image-combiner/{V}/combiner.json"
    if not step("fit image combiner", [
            "ml/train/fit_combiner.py", "--scores", SCORES / "image_val_none.parquet",
            "--features", "effnet_logit", "univfd_logit", "--out", comb, "--version", V]):
        return False

    produced = []
    for perturb in ("none", "jpeg75", "jpeg50", "resize05"):
        if step(f"score image test/{perturb}", [
                "ml/eval/score.py", "--modality", "image", "--data", IMAGE_PQ, "--split", "test",
                "--perturb", perturb, "--limit", "4000", "--effnet", eff, "--univfd-probe", probe]):
            produced.append(SCORES / f"image_test_{perturb}.parquet")
    if step("score image heldout (cross-generator)", [
            "ml/eval/score.py", "--modality", "image", "--data", IMAGE_PQ, "--split", "heldout",
            "--limit", "6000", "--effnet", eff, "--univfd-probe", probe]):
        produced.append(SCORES / "image_heldout_none.parquet")
    return step("image ablation report", [
        "ml/eval/report.py", "--modality", "image", "--combiner", comb, "--scores", *produced])


def main():
    log("#" * 70)
    log("GENIMAGE PHASE START")
    wait_for_raid()
    fetch()
    wait_for_pipeline()
    ok = train_and_report(write_config())
    log(f"GENIMAGE PHASE {'COMPLETE' if ok else 'FAILED'}")


if __name__ == "__main__":
    main()
