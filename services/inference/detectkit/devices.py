from __future__ import annotations


def pick_device(pref: str = "auto"):
    import torch

    if pref and pref != "auto":
        return torch.device(pref)
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")
