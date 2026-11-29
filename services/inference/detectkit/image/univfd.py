"""Detector B (image): UnivFD (Ojha et al., CVPR 2023).

A frozen CLIP image encoder + one linear layer. Accepts either our own probe
(ml/train/image_univfd.py) or the authors' released fc_weights.pth (trained on
ProGAN with CLIP ViT-L/14) as a no-training baseline.

Probe directory layout:
    probe.pt        Linear(dim, 1) state_dict (keys weight/bias, or fc.weight/fc.bias)
    detector.json   {"arch": "ViT-L-14", "pretrained": "openai", "version"}   (optional)
"""
from __future__ import annotations

import json
from pathlib import Path

import torch
from torch import nn


def load_clip(arch: str, pretrained: str, device):
    import open_clip

    weights = None if pretrained in (None, "", "none") else pretrained  # "none" = random init (tests)
    model, _, preprocess = open_clip.create_model_and_transforms(arch, pretrained=weights)
    return model.to(device).eval(), preprocess


class UnivFD:
    name = "univfd"

    def __init__(self, probe_path: str | Path, device, arch: str | None = None, pretrained: str | None = None):
        probe_path = Path(probe_path)
        cfg_path = probe_path.parent / "detector.json"
        cfg = json.loads(cfg_path.read_text(encoding="utf-8")) if cfg_path.exists() else {}
        self.arch = arch or cfg.get("arch", "ViT-L-14")
        self.pretrained = pretrained or cfg.get("pretrained", "openai")
        self.version = cfg.get("version", "0.0.0")
        self.device = device
        self.model, self.preprocess = load_clip(self.arch, self.pretrained, device)
        state = torch.load(probe_path, map_location="cpu", weights_only=True)
        state = {k.split(".")[-1]: v for k, v in state.items()}
        self.fc = nn.Linear(state["weight"].shape[1], 1)
        self.fc.load_state_dict(state)
        self.fc.to(device).eval()
        self.source = str(probe_path)

    def describe(self) -> dict:
        return {"name": self.name, "clip": f"{self.arch}/{self.pretrained}", "version": self.version, "source": self.source}

    @torch.inference_mode()
    def embed(self, imgs) -> torch.Tensor:
        x = torch.stack([self.preprocess(i) for i in imgs]).to(self.device)
        with torch.autocast(device_type=self.device.type, dtype=torch.float16, enabled=self.device.type == "cuda"):
            feats = self.model.encode_image(x)
        return feats.float()

    @torch.inference_mode()
    def logit(self, img) -> float:
        return float(self.fc(self.embed([img]))[0, 0])
