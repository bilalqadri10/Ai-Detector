"""Detector A (text): supervised RoBERTa sequence classifier.

Works with our fine-tuned checkpoints (id2label {0: human, 1: ai}) and with
third-party checkpoints such as openai-community/roberta-base-openai-detector
(id2label {0: Fake, 1: Real}); the AI class index is resolved from the labels.
Long documents are scored in overlapping 512-token chunks and averaged.
"""
from __future__ import annotations

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from .confusables import fold

_AI_LABELS = ("ai", "fake", "machine", "generated", "chatgpt", "gpt", "label_1")


def resolve_ai_index(id2label: dict) -> int:
    labels = {int(k): str(v).strip().lower() for k, v in (id2label or {}).items()}
    for want in _AI_LABELS:
        for idx, name in labels.items():
            if name == want:
                return idx
    return 1 if len(labels) >= 2 else 0


class RobertaDetector:
    name = "roberta"

    def __init__(self, source: str, device, max_len: int = 512, stride: int = 128, max_chunks: int = 8, batch_size: int = 16):
        self.source = str(source)
        self.device = device
        self.max_len = max_len
        self.stride = stride
        self.max_chunks = max_chunks
        self.batch_size = batch_size
        self.tok = AutoTokenizer.from_pretrained(self.source)
        self.model = AutoModelForSequenceClassification.from_pretrained(self.source).to(device).eval()
        self.ai_index = resolve_ai_index(self.model.config.id2label)

    def describe(self) -> dict:
        return {"name": self.name, "source": self.source, "ai_label": self.model.config.id2label.get(self.ai_index)}

    def _ai_logits(self, logits: torch.Tensor) -> torch.Tensor:
        """Log-odds of the AI class."""
        if logits.shape[-1] == 1:
            return logits[:, 0]
        other = [i for i in range(logits.shape[-1]) if i != self.ai_index]
        return logits[:, self.ai_index] - torch.logsumexp(logits[:, other], dim=-1)

    @torch.inference_mode()
    def logits(self, texts: list[str]) -> list[float]:
        out: list[float] = []
        for i in range(0, len(texts), self.batch_size):
            enc = self.tok(
                [fold(t) for t in texts[i : i + self.batch_size]], truncation=True, max_length=self.max_len, padding=True, return_tensors="pt"
            ).to(self.device)
            out.extend(self._ai_logits(self.model(**enc).logits.float()).tolist())
        return out

    @torch.inference_mode()
    def score_document(self, text: str) -> float:
        enc = self.tok(
            fold(text),
            truncation=True,
            max_length=self.max_len,
            stride=self.stride,
            return_overflowing_tokens=True,
            padding=True,
            return_tensors="pt",
        )
        enc.pop("overflow_to_sample_mapping", None)
        enc = {k: v[: self.max_chunks].to(self.device) for k, v in enc.items()}
        return float(self._ai_logits(self.model(**enc).logits.float()).mean())
