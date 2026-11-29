"""Shared helpers for data building, training and evaluation scripts.

Importing this module also puts services/inference on sys.path so `detectkit`
(the exact code used in production inference) is importable without pip install.
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
if str(REPO / "services" / "inference") not in sys.path:
    sys.path.insert(0, str(REPO / "services" / "inference"))

ARTIFACTS = REPO / "ml" / "artifacts"


def set_seed(seed: int) -> None:
    random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)
    try:
        import numpy as np

        np.random.seed(seed)
    except ImportError:
        pass
    try:
        import torch

        torch.manual_seed(seed)
        torch.cuda.manual_seed_all(seed)
    except ImportError:
        pass


def md5_short(s: str, n: int = 16) -> str:
    return hashlib.md5(s.encode("utf-8")).hexdigest()[:n]


def sha256_file(path: str | Path, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(chunk), b""):
            h.update(block)
    return h.hexdigest()


def git_commit() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=REPO, stderr=subprocess.DEVNULL).decode().strip()
    except Exception:  # noqa: BLE001
        return "unknown"


def write_json(path: str | Path, obj) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, default=str), encoding="utf-8")


def write_run_manifest(out_dir: str | Path, *, config: dict, data_files: list, metrics: dict | None = None) -> None:
    """Every run records dataset checksums, code commit, config and metrics."""
    manifest = {
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "git_commit": git_commit(),
        "python": sys.version.split()[0],
        "config": config,
        "data": {str(p): sha256_file(p) for p in data_files},
        "metrics": metrics,
    }
    try:
        import torch

        manifest["torch"] = torch.__version__
        manifest["cuda"] = torch.cuda.get_device_name(0) if torch.cuda.is_available() else None
    except ImportError:
        pass
    write_json(Path(out_dir) / "manifest.json", manifest)


def assign_group_splits(groups, seed: int, fractions=(0.70, 0.15, 0.15)) -> dict:
    """Deterministic group -> train/val/test (all items of a group land together)."""
    out = {}
    for g in groups:
        r = int(hashlib.md5(f"{seed}:{g}".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
        out[g] = "train" if r < fractions[0] else ("val" if r < fractions[0] + fractions[1] else "test")
    return out


def binary_metrics(y_true, p_ai, threshold: float = 0.5) -> dict:
    import numpy as np
    from sklearn.metrics import f1_score, roc_auc_score

    y = np.asarray(y_true).astype(int)
    p = np.asarray(p_ai, dtype=float)
    pred = (p >= threshold).astype(int)
    tp = int(((pred == 1) & (y == 1)).sum())
    tn = int(((pred == 0) & (y == 0)).sum())
    fp = int(((pred == 1) & (y == 0)).sum())
    fn = int(((pred == 0) & (y == 1)).sum())
    return {
        "n": int(len(y)),
        "auc": float(roc_auc_score(y, p)) if len(set(y.tolist())) == 2 else float("nan"),
        "f1": float(f1_score(y, pred, zero_division=0)),
        "accuracy": float((tp + tn) / max(1, len(y))),
        "fpr": float(fp / max(1, fp + tn)),
        "tpr": float(tp / max(1, tp + fn)),
    }


def sample_per_group(df, col: str, n: int, seed: int):
    """Up to n random rows per value of `col` (works on pandas 2.x and 3.x)."""
    import pandas as pd

    parts = [g.sample(min(len(g), n), random_state=seed) for _, g in df.groupby(col)]
    return pd.concat(parts) if parts else df.iloc[0:0]


def select_split(df, split: str):
    """Evaluation rows for a split. A held-out set without humans borrows the test humans."""
    import pandas as pd

    rows = df[df["split"] == split]
    if split == "heldout" and rows["label"].nunique() < 2:
        rows = pd.concat([rows, df[(df["split"] == "test") & (df["label"] == 0)]])
    return rows.reset_index(drop=True)
