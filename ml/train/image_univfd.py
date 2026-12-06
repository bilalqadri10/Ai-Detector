"""Detector B (image): UnivFD linear probe on frozen CLIP features.

Step 1 extracts CLIP image embeddings once per split (cached as .npz).
Step 2 trains Linear(dim, 1) on them (minutes, even on CPU).

  python ml/train/image_univfd.py --data ml/artifacts/data/image.parquet --out models/image-univfd/1.0.0

Extraction reference (T4, ViT-L/14, fp16): ~100K images in ~1.5-2 h.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS, binary_metrics, md5_short, set_seed, write_json, write_run_manifest  # noqa: E402


class ClipDataset:
    """Module level so DataLoader workers can pickle it. Returns (tensor, is_valid)."""

    def __init__(self, paths, preprocess):
        self.paths = list(paths)
        self.preprocess = preprocess

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        import torch

        from detectkit.image.preprocess import open_image

        try:
            return self.preprocess(open_image(self.paths[i])), 1
        except Exception:  # noqa: BLE001
            return torch.zeros(3, 224, 224), 0


def extract(frame, split, model, preprocess, device, cache_dir: Path, tag: str, bs: int, workers: int):
    import numpy as np
    import torch
    from torch.utils.data import DataLoader

    key = md5_short("|".join(frame["id"].tolist()), 12)
    path = cache_dir / f"{tag}_{split}_{key}.npz"
    if path.exists():
        d = np.load(path)
        print(f"loaded cached {split} features {d['x'].shape}")
        return d["x"], d["y"]

    feats, ok = [], []
    dl = DataLoader(ClipDataset(frame["path"], preprocess), batch_size=bs, num_workers=workers)
    with torch.inference_mode(), torch.autocast(device.type, dtype=torch.float16, enabled=device.type == "cuda"):
        for i, (x, valid) in enumerate(dl):
            feats.append(model.encode_image(x.to(device)).float().cpu().numpy())
            ok.append(valid.numpy().astype(bool))
            if i % 50 == 0:
                print(f"{split}: {i * bs}/{len(frame)}")
    x = np.concatenate(feats)
    mask = np.concatenate(ok)
    y = frame["label"].to_numpy()
    x, y = x[mask], y[mask]
    cache_dir.mkdir(parents=True, exist_ok=True)
    np.savez(path, x=x, y=y)
    print(f"extracted {split}: {x.shape} ({(~mask).sum()} unreadable skipped)")
    return x, y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--version", default="1.0.0")
    ap.add_argument("--arch", default="ViT-L-14")
    ap.add_argument("--pretrained", default="openai")
    ap.add_argument("--cache", default=str(ARTIFACTS / "clip_cache"))
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--wd", type=float, default=1e-4)
    ap.add_argument("--bs", type=int, default=128)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--max-train", type=int, default=0)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    import pandas as pd
    import torch
    from torch import nn

    from detectkit.image.univfd import load_clip

    set_seed(args.seed)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    df = pd.read_parquet(args.data)
    train = df[df["split"] == "train"]
    if args.max_train and len(train) > args.max_train:
        train = train.sample(args.max_train, random_state=args.seed)
    val = df[df["split"] == "val"]

    model, preprocess = load_clip(args.arch, args.pretrained, device)
    tag = f"{args.arch}-{args.pretrained}".replace("/", "_")
    xtr, ytr = extract(train, "train", model, preprocess, device, Path(args.cache), tag, args.bs, args.workers)
    xva, yva = extract(val, "val", model, preprocess, device, Path(args.cache), tag, args.bs, args.workers)
    del model
    if device.type == "cuda":
        torch.cuda.empty_cache()

    xtr_t, ytr_t = torch.tensor(xtr, device=device), torch.tensor(ytr, dtype=torch.float32, device=device)
    xva_t = torch.tensor(xva, device=device)
    fc = nn.Linear(xtr.shape[1], 1).to(device)
    opt = torch.optim.AdamW(fc.parameters(), lr=args.lr, weight_decay=args.wd)
    bce = nn.BCEWithLogitsLoss()
    best, best_state, history = -1.0, None, []
    for epoch in range(1, args.epochs + 1):
        fc.train()
        perm = torch.randperm(len(xtr_t), device=device)
        for i in range(0, len(perm), 512):
            idx = perm[i : i + 512]
            loss = bce(fc(xtr_t[idx]).squeeze(1), ytr_t[idx])
            opt.zero_grad()
            loss.backward()
            opt.step()
        fc.eval()
        with torch.no_grad():
            p = torch.sigmoid(fc(xva_t).squeeze(1)).cpu().numpy()
        m = binary_metrics(yva, p)
        m["epoch"] = epoch
        history.append(m)
        if m["auc"] > best:
            best, best_state = m["auc"], {k: v.detach().cpu().clone() for k, v in fc.state_dict().items()}
        if epoch % 5 == 0:
            print(f"epoch {epoch}: val auc {m['auc']:.4f} f1 {m['f1']:.4f}")

    torch.save(best_state, out / "probe.pt")
    write_json(out / "detector.json", {"kind": "univfd", "arch": args.arch, "pretrained": args.pretrained, "version": args.version})
    write_json(out / "metrics.json", {"best_val_auc": best, "history": history})
    write_run_manifest(out, config=vars(args), data_files=[args.data], metrics={"best_val_auc": best})

    from eval.fit_diagnosis import run as diagnose_fit

    diagnose_fit(out)
    print(f"best val AUC {best:.4f}; saved probe to {out / 'probe.pt'}")


if __name__ == "__main__":
    main()
