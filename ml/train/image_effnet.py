"""Detector A (image): fine-tune EfficientNet-B4 (timm) with a single AI logit.

  python ml/train/image_effnet.py --data ml/artifacts/data/image.parquet --out models/image-effnet/1.0.0

Augmentation follows Wang et al. (CVPR 2020): random crops of the un-squashed image,
flips, random JPEG re-compression and occasional blur, for robustness to platform
post-processing. T4 reference: ~60K images, 224 crops, bs 32, 8 epochs -> ~5-7 h.
"""
from __future__ import annotations

import argparse
import math
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import binary_metrics, set_seed, write_json, write_run_manifest  # noqa: E402


class ManifestDataset:
    """Map-style dataset over manifest rows (module level so DataLoader workers can pickle it)."""

    def __init__(self, frame, tf):
        self.paths = frame["path"].tolist()
        self.labels = frame["label"].astype("float32").tolist()
        self.tf = tf

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        import torch

        from detectkit.image.preprocess import open_image

        for _ in range(5):  # skip unreadable files
            try:
                return self.tf(open_image(self.paths[i])), torch.tensor(self.labels[i])
            except Exception:  # noqa: BLE001
                i = random.randrange(len(self.paths))
        raise RuntimeError("too many unreadable images")


def build_loaders(df, args):
    from torch.utils.data import DataLoader
    from torchvision import transforms as T

    from detectkit.image.preprocess import IMAGENET_MEAN, IMAGENET_STD, RandomJPEG, ResizePolicy

    policy = ResizePolicy(args.min_short, args.max_short, args.max_long)
    norm = T.Normalize(IMAGENET_MEAN.tolist(), IMAGENET_STD.tolist())
    train_tf = T.Compose(
        [
            policy,
            T.RandomCrop(args.img, pad_if_needed=True, padding_mode="reflect"),
            T.RandomHorizontalFlip(),
            RandomJPEG(p=0.5, quality=(60, 100)),
            T.RandomApply([T.GaussianBlur(5, sigma=(0.1, 2.0))], p=0.1),
            T.ToTensor(),
            norm,
        ]
    )
    eval_tf = T.Compose([policy, T.CenterCrop(args.img), T.ToTensor(), norm])

    train = df[df["split"] == "train"]
    val = df[df["split"] == "val"]
    if args.max_train and len(train) > args.max_train:
        train = train.sample(args.max_train, random_state=args.seed)
    if args.max_val and len(val) > args.max_val:
        val = val.sample(args.max_val, random_state=args.seed)
    print(f"train {len(train)}  val {len(val)}")
    kw = {"num_workers": args.workers, "pin_memory": True, "persistent_workers": args.workers > 0}
    return (
        DataLoader(ManifestDataset(train, train_tf), batch_size=args.bs, shuffle=True, drop_last=True, **kw),
        DataLoader(ManifestDataset(val, eval_tf), batch_size=args.bs * 2, shuffle=False, **kw),
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--version", default="1.0.0")
    ap.add_argument("--arch", default="efficientnet_b4")
    ap.add_argument("--no-pretrained", action="store_true", help="random init (smoke tests only)")
    ap.add_argument("--img", type=int, default=224)
    ap.add_argument("--min-short", type=int, default=224)
    ap.add_argument("--max-short", type=int, default=512)
    ap.add_argument("--max-long", type=int, default=1024)
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--bs", type=int, default=32)
    ap.add_argument("--lr", type=float, default=1e-4)
    ap.add_argument("--label-smoothing", type=float, default=0.05)
    ap.add_argument("--patience", type=int, default=2)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--max-train", type=int, default=0)
    ap.add_argument("--max-val", type=int, default=6000)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    import pandas as pd
    import timm
    import torch
    from torch import nn

    set_seed(args.seed)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    cuda = device.type == "cuda"
    train_dl, val_dl = build_loaders(pd.read_parquet(args.data), args)

    model = timm.create_model(args.arch, pretrained=not args.no_pretrained, num_classes=1, drop_rate=0.3).to(device)
    head_ids = {id(p) for p in model.get_classifier().parameters()}
    opt = torch.optim.AdamW(
        [
            {"params": [p for p in model.parameters() if id(p) not in head_ids], "lr": args.lr},
            {"params": list(model.get_classifier().parameters()), "lr": args.lr * 10},
        ],
        weight_decay=1e-2,
    )
    total = args.epochs * len(train_dl)
    warm = max(1, int(0.03 * total))
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: (s + 1) / warm if s < warm else 0.5 * (1 + math.cos(math.pi * (s - warm) / max(1, total - warm)))
    )
    scaler = torch.amp.GradScaler("cuda", enabled=cuda)
    bce = nn.BCEWithLogitsLoss()
    ls = args.label_smoothing

    def evaluate():
        model.eval()
        ps, ys = [], []
        with torch.inference_mode(), torch.autocast("cuda", dtype=torch.float16, enabled=cuda):
            for x, y in val_dl:
                ps.append(torch.sigmoid(model(x.to(device, non_blocking=True)).float().squeeze(1)).cpu())
                ys.append(y)
        return binary_metrics(torch.cat(ys).numpy(), torch.cat(ps).numpy())

    best, bad, history = -1.0, 0, []
    for epoch in range(1, args.epochs + 1):
        model.train()
        t0, running = time.time(), 0.0
        for step, (x, y) in enumerate(train_dl, 1):
            x, y = x.to(device, non_blocking=True), y.to(device, non_blocking=True)
            with torch.autocast("cuda", dtype=torch.float16, enabled=cuda):
                loss = bce(model(x).squeeze(1), y * (1 - ls) + 0.5 * ls)
            opt.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            sched.step()
            running += loss.item()
            if step % 100 == 0:
                print(f"epoch {epoch} step {step}/{len(train_dl)} loss {running / step:.4f} ({time.time() - t0:.0f}s)")
        m = evaluate()
        m.update(epoch=epoch, train_loss=running / len(train_dl), seconds=time.time() - t0)
        history.append(m)
        print(f"epoch {epoch}: val auc {m['auc']:.4f} f1 {m['f1']:.4f} fpr {m['fpr']:.4f}")
        if m["auc"] > best:
            best, bad = m["auc"], 0
            torch.save(model.state_dict(), out / "model.pt")
        else:
            bad += 1
            if bad >= args.patience:
                print("early stopping")
                break

    write_json(
        out / "detector.json",
        {
            "kind": "effnet",
            "arch": args.arch,
            "version": args.version,
            "policy": {"min_short": args.min_short, "max_short": args.max_short, "max_long": args.max_long},
            "gradcam_layer": "bn2",
        },
    )
    write_json(out / "metrics.json", {"best_val_auc": best, "history": history})
    write_run_manifest(out, config=vars(args), data_files=[args.data], metrics={"best_val_auc": best})

    from eval.fit_diagnosis import run as diagnose_fit

    diagnose_fit(out)
    print(f"best val AUC {best:.4f}; saved to {out}")


if __name__ == "__main__":
    main()
