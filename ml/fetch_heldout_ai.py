"""Top up the AI side of the held-out GenImage generators.

run_genimage.py took only the first 2 shards per held-out generator, which left
the AI/real mix badly skewed -- Midjourney ended up with 64 AI images against
5,993 real, so its AUC was noise. The real images are already plentiful, so this
walks the remaining shards and keeps ONLY the ai/ side until each generator has
a usable number, then stops. Bytes are written verbatim (no re-encode).
"""
from __future__ import annotations

import io
import os
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ART = REPO / "ml" / "artifacts"
GEN_ROOT = ART / "data" / "genimage"
LOG = ART / "heldout_topup.log"
RAW = ART / "data" / "_heldout_raw"

# generator -> (hf dir, shard indices still unused, AI target)
PLAN = {
    "midjourney": ("test/Midjourney", range(2, 19), 3000),
    "adm":        ("test/ADM",        range(2, 3),  3000),
    "glide":      ("test/glide",      range(2, 3),  3000),
}


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def main():
    from huggingface_hub import HfFileSystem, hf_hub_download
    import pyarrow as pa
    from PIL import Image

    fs = HfFileSystem()
    log("#" * 60)
    log("HELD-OUT AI TOP-UP START")
    for gen, (hf_dir, idxs, target) in PLAN.items():
        dst = GEN_ROOT / gen / "val" / "ai"
        dst.mkdir(parents=True, exist_ok=True)
        have = len(list(dst.glob("*.jpg")))
        log(f"{gen}: {have:,} AI on disk, target {target:,}")
        if have >= target:
            log(f"{gen}: already sufficient")
            continue
        shards = sorted(fs.glob(f"datasets/nebula/GenImage-arrow/data/{hf_dir}/*.arrow"))
        for i in idxs:
            if have >= target or i >= len(shards):
                break
            rel = shards[i].split("GenImage-arrow/", 1)[1]
            try:
                local = hf_hub_download("nebula/GenImage-arrow", rel, repo_type="dataset",
                                        local_dir=str(RAW))
            except Exception as exc:
                log(f"  {gen} shard {i}: download failed {type(exc).__name__}: {exc}")
                continue
            added = 0
            try:
                with open(local, "rb") as fh:
                    for batch in pa.ipc.open_stream(fh):
                        d = batch.to_pydict()
                        for path, blob in zip(d["image_path"], d["image"]):
                            if "/ai/" not in path.replace("\\", "/"):
                                continue
                            if have >= target:
                                break
                            try:
                                Image.open(io.BytesIO(blob)).verify()
                            except Exception:
                                continue
                            (dst / f"{Path(path).stem}.jpg").write_bytes(blob)
                            have += 1
                            added += 1
                        if have >= target:
                            break
            finally:
                os.remove(local)
            log(f"  {gen} shard {i}: +{added:,} AI (total {have:,})")
        log(f"{gen}: DONE {have:,} AI images")
    if RAW.exists():
        import shutil
        shutil.rmtree(RAW, ignore_errors=True)
    log("HELD-OUT AI TOP-UP COMPLETE")


if __name__ == "__main__":
    main()
