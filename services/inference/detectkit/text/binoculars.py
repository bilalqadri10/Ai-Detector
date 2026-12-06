"""Detector B (text): zero-shot Binoculars-style score with a small model pair.

Binoculars (Hans et al., ICML 2024) divides the performer's log-perplexity by
the observer/performer cross-perplexity. The original uses two 7B Falcon
models; here the pair is configurable and defaults to Qwen2.5-0.5B (observer)
and Qwen2.5-0.5B-Instruct (performer), which share a tokenizer and fit a CPU
latency budget. Lower score => more likely machine-generated.

The decision threshold for the small pair must be re-estimated on our
validation data; `threshold` is only used for the un-fitted fallback logit and
is replaced by the fitted combiner (ml/train/fit_combiner.py).
"""
from __future__ import annotations

import logging
import statistics

import torch
import torch.nn.functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer

from ..textutil import split_sentences
from .confusables import fold
from .result import BinocularsResult

log = logging.getLogger(__name__)

__all__ = ["BinocularsSmall", "BinocularsResult"]


class BinocularsSmall:
    name = "binoculars"

    def __init__(self, observer: str, performer: str, device, max_len: int = 512, threshold: float = 0.9, scale: float = 20.0, dtype=None):
        self.observer_id, self.performer_id = observer, performer
        self.device = device
        self.max_len = max_len
        self.threshold = threshold
        self.scale = scale
        dt = dtype or (torch.float16 if device.type == "cuda" else torch.float32)
        self.tok = AutoTokenizer.from_pretrained(observer)
        perf_tok = AutoTokenizer.from_pretrained(performer)
        if self.tok.vocab_size != perf_tok.vocab_size:
            log.warning("observer/performer vocab sizes differ (%s vs %s); logits will be truncated", self.tok.vocab_size, perf_tok.vocab_size)
        self.observer = AutoModelForCausalLM.from_pretrained(observer, torch_dtype=dt).to(device).eval()
        self.performer = AutoModelForCausalLM.from_pretrained(performer, torch_dtype=dt).to(device).eval()

    def describe(self) -> dict:
        return {"name": self.name, "observer": self.observer_id, "performer": self.performer_id, "threshold": self.threshold}

    @torch.inference_mode()
    def analyze(self, text: str) -> BinocularsResult | None:
        # fold() is length-preserving, so offset_mapping indices computed on the
        # folded text remain valid offsets into the caller's original `text`.
        enc = self.tok(fold(text), return_tensors="pt", truncation=True, max_length=self.max_len, return_offsets_mapping=True)
        ids = enc["input_ids"].to(self.device)
        if ids.shape[1] < 8:
            return None
        attn = enc["attention_mask"].to(self.device)
        obs = self.observer(input_ids=ids, attention_mask=attn).logits[0, :-1].float()
        perf = self.performer(input_ids=ids, attention_mask=attn).logits[0, :-1].float()
        vocab = min(obs.shape[-1], perf.shape[-1])
        obs, perf = obs[:, :vocab], perf[:, :vocab]
        targets = ids[0, 1:]

        log_ppl = F.cross_entropy(perf, targets, reduction="none").mean()
        x_ent = (F.softmax(obs, dim=-1) * -F.log_softmax(perf, dim=-1)).sum(-1).mean()
        score = float(log_ppl / x_ent)

        obs_nll = F.cross_entropy(obs, targets, reduction="none").tolist()
        offsets = [(int(a), int(b)) for a, b in enc["offset_mapping"][0, 1:].tolist()]
        result = BinocularsResult(score=score, logit=(self.threshold - score) * self.scale, burstiness=0.0, token_nll=obs_nll, offsets=offsets)

        sent = [v for v in result.sentence_nll(split_sentences(text)) if v is not None]
        if len(sent) >= 2 and statistics.fmean(sent) > 0:
            result.burstiness = statistics.pstdev(sent) / statistics.fmean(sent)
        return result
