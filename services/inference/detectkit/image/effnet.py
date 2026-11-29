"""Detector A (image): fine-tuned EfficientNet-B4 with a single AI logit, plus Grad-CAM.

Checkpoint directory layout (written by ml/train/image_effnet.py):
    model.pt        state_dict
    detector.json   {"arch", "version", "policy": {...}, "gradcam_layer"}
"""
from __future__ import annotations

import json
from pathlib import Path

import torch
import torch.nn.functional as F

from .preprocess import ResizePolicy, to_tensor


class EffNetDetector:
    name = "effnet"

    def __init__(self, ckpt_dir: str | Path, device):
        import timm

        ckpt_dir = Path(ckpt_dir)
        cfg_path = ckpt_dir / "detector.json"
        cfg = json.loads(cfg_path.read_text(encoding="utf-8")) if cfg_path.exists() else {}
        self.arch = cfg.get("arch", "efficientnet_b4")
        self.version = cfg.get("version", "0.0.0")
        pol = cfg.get("policy", {})
        self.resize = ResizePolicy(pol.get("min_short", 224), pol.get("max_short", 512), pol.get("max_long", 1024))
        self.device = device
        self.model = timm.create_model(self.arch, pretrained=False, num_classes=1)
        state = torch.load(ckpt_dir / "model.pt", map_location="cpu", weights_only=True)
        if isinstance(state, dict) and "state_dict" in state:
            state = state["state_dict"]
        self.model.load_state_dict(state)
        self.model.to(device).eval()
        layer_name = cfg.get("gradcam_layer", "bn2")
        modules = dict(self.model.named_modules())
        if layer_name not in modules:
            raise ValueError(f"Grad-CAM layer {layer_name!r} not found in {self.arch}")
        self.cam_layer = modules[layer_name]
        self.source = str(ckpt_dir)

    def describe(self) -> dict:
        return {"name": self.name, "arch": self.arch, "version": self.version, "source": self.source}

    def prepare(self, img):
        return self.resize(img)

    def _tensor(self, img):
        return to_tensor(self.prepare(img)).unsqueeze(0).to(self.device)

    @torch.inference_mode()
    def logit(self, img) -> float:
        return float(self.model(self._tensor(img))[0, 0])

    def logit_and_cam(self, img):
        """Returns (logit, cam[H,W] in [0,1]) where H,W is the resized image size."""
        x = self._tensor(img)
        store: dict = {}

        def hook(_module, _inp, out):
            store["act"] = out
            out.register_hook(lambda g: store.__setitem__("grad", g))

        handle = self.cam_layer.register_forward_hook(hook)
        try:
            with torch.enable_grad():
                self.model.zero_grad(set_to_none=True)
                out = self.model(x)[0, 0]
                out.backward()
        finally:
            handle.remove()
        act, grad = store["act"][0].detach(), store["grad"][0].detach()  # C,h,w
        weights = grad.mean(dim=(1, 2))
        cam = torch.relu((weights[:, None, None] * act).sum(0))
        cam = cam / (cam.max() + 1e-8)
        cam = F.interpolate(cam[None, None], size=x.shape[-2:], mode="bilinear", align_corners=False)[0, 0]
        return float(out.detach()), cam.cpu().numpy()
