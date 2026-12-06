"""Did this training run overfit, underfit, or neither?

Run automatically at the end of every trainer, because the metric a trainer
prints cannot answer the question. A run that reports 0.999 may be a model that
memorised its training set, a model that learnt something real, or a corpus so
easy that counting words would have scored nearly the same -- and the three
need different responses.

What is checked, and what each check can and cannot see:

* **Loss curves.** Validation loss rising while training loss falls is the
  textbook overfitting signature. Validation loss still falling at the last
  epoch means the run stopped early and had more to give: underfitting.
* **The train/validation gap.** Measured on the same metric, so a wide gap is
  memorisation rather than a harder split.
* **Absolute level.** A model that fits its own training data poorly is
  underfitting whatever the gap says.
* **Unseen generators, when the scores exist.** The decisive check for this
  project: the image EfficientNet scores 0.996 on its test split and 0.408 on
  generators held out of training, and only this check sees that.

What it deliberately does not do is tune anything. It reports; choosing a fix
is a separate decision, and a fix chosen by sweeping settings against the
held-out split turns that split into training data.

A verdict of "healthy" is not a verdict of "good". Pair it with
ml/eval/trivial_baseline.py: a model that barely beats word counting is
reporting a property of its corpus, and no loss curve will tell you so.

    python ml/eval/fit_diagnosis.py models/text-roberta-fr/1.0.0
    python ml/eval/fit_diagnosis.py models/image-effnet/1.0.0 --quiet
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import ARTIFACTS  # noqa: E402

#: Validation loss this much above its own best counts as rising, not noise.
LOSS_RISE = 0.10
#: A train-minus-validation gap wider than this on the headline metric.
GAP_WIDE = 0.05
#: Below this on its own training data, a model has not fitted it.
LOW_ABSOLUTE = 0.90
#: A drop from test to unseen generators worth mentioning, and one worth
#: calling overfitting. Between the two is ordinary distribution shift: the
#: frozen-backbone image probe drops 0.105 and it has almost no capacity to
#: memorise, so treating 0.10 as a failure would libel it.
TRANSFER_NOTE = 0.08
TRANSFER_DROP = 0.20
#: Final validation loss still this far below the previous epoch's: more to give.
STILL_FALLING = 0.05


def _series(model_dir: Path) -> tuple[list[dict], str]:
    """Per-epoch records as {epoch, train_loss?, eval_loss?, auc?}, and their source."""
    log = model_dir / "training_log.json"
    if log.exists():  # transformers Trainer: log_history
        hist = json.loads(log.read_text(encoding="utf-8"))
        # Evaluations are kept in log order, NOT keyed by epoch. With
        # load_best_model_at_end the Trainer runs one more evaluate() after
        # restoring the best checkpoint and logs it under the final epoch
        # number, so keying by epoch lets that record overwrite the real last
        # epoch -- which hides the very overfitting the restore just rescued.
        out, pending = [], []
        for row in hist:
            if "loss" in row and "eval_loss" not in row:
                pending.append(float(row["loss"]))
                continue
            if "eval_loss" not in row and "eval_auc" not in row:
                continue
            rec = {"epoch": float(row.get("epoch") or len(out) + 1)}
            if pending:
                rec["train_loss"] = sum(pending) / len(pending)
                pending = []
            for src, dst in (("eval_loss", "eval_loss"), ("eval_auc", "auc"),
                             ("eval_f1", "f1"), ("eval_accuracy", "accuracy")):
                if src in row:
                    rec[dst] = float(row[src])
            out.append(rec)
        return out, "training_log.json"

    metrics = model_dir / "metrics.json"
    if metrics.exists():  # the image trainers write their own history
        d = json.loads(metrics.read_text(encoding="utf-8"))
        hist = d.get("history") or []
        return [{"epoch": r.get("epoch"), "train_loss": r.get("train_loss"),
                 "auc": r.get("auc"), "f1": r.get("f1")} for r in hist], "metrics.json"
    return [], "nothing"


def _transfer(model_dir: Path, scores_dir: Path) -> dict | None:
    """Clean test against unseen generators, from cached component scores."""
    name = model_dir.parts[-2] if len(model_dir.parts) > 1 else ""
    col = {"text-roberta": "roberta_logit", "image-effnet": "effnet_logit",
           "image-univfd": "univfd_logit"}.get(name)
    if not col:
        return None
    modality = "text" if name.startswith("text") else "image"
    try:
        import pandas as pd
        from sklearn.metrics import roc_auc_score
    except ImportError:
        return None

    out = {}
    for split in ("test", "heldout"):
        p = scores_dir / f"{modality}_{split}_none.parquet"
        if not p.exists():
            continue
        d = pd.read_parquet(p)
        if col not in d or d["label"].nunique() < 2:
            continue
        out[split] = float(roc_auc_score(d["label"], d[col]))
    return out if len(out) == 2 else None


def diagnose(model_dir: Path, scores_dir: Path | None = None) -> dict:
    series, source = _series(model_dir)
    scores_dir = scores_dir or (Path(ARTIFACTS) / "scores")
    findings: list[str] = []
    flags: list[str] = []

    evals = [r for r in series if r.get("eval_loss") is not None]
    if len(evals) >= 2:
        losses = [r["eval_loss"] for r in evals]
        best_i = min(range(len(losses)), key=lambda i: losses[i])
        best = losses[best_i]
        after = losses[best_i + 1:]
        # A trailing record equal to the best is the post-restore evaluation, not
        # another epoch of training. Compared loosely on purpose: the Trainer
        # rounds the losses it logs to four decimals while the final evaluate()
        # returns full precision, so 0.0255 and 0.025503... are the same number
        # recorded twice.
        restored = bool(after) and math.isclose(after[-1], best, rel_tol=5e-3, abs_tol=1e-6)
        trajectory = after[:-1] if restored else after
        worst_after = max(trajectory) if trajectory else None

        if worst_after is not None and worst_after > best * (1 + LOSS_RISE):
            flags.append("overfitting")
            findings.append(
                f"Validation loss rose from its best {best:.4f} (epoch {evals[best_i]['epoch']:g}) "
                f"to {worst_after:.4f} in a later epoch while training loss kept falling. The "
                f"epochs after the best one were spent memorising.")
            if restored:
                findings.append(
                    "The best checkpoint was restored before saving, so the model on disk is the "
                    "good one and this costs accuracy only in wasted epochs. Train for "
                    f"{evals[best_i]['epoch']:g} epochs next time.")
            else:
                findings.append(
                    "No best-checkpoint restore is visible in the history, so the saved weights "
                    "may be the overfitted ones. Check load_best_model_at_end.")
        elif not restored and len(losses) >= 2                 and losses[-2] - losses[-1] > STILL_FALLING * abs(losses[-2]):
            flags.append("underfitting")
            findings.append(
                f"Validation loss was still falling at the end ({losses[-2]:.4f} to "
                f"{losses[-1]:.4f}). The run stopped before the model finished learning; more "
                f"epochs would likely help.")

    withauc = [r for r in series if r.get("auc") is not None]
    if withauc:
        final_auc = withauc[-1]["auc"]
        if final_auc < LOW_ABSOLUTE:
            flags.append("underfitting")
            findings.append(
                f"Validation AUC finished at {final_auc:.4f}, below {LOW_ABSOLUTE}. Whatever "
                f"the gap between train and validation, the model has not fitted the task.")

    trains = [r["train_loss"] for r in series if r.get("train_loss") is not None]
    if len(trains) >= 2 and evals:
        if trains[-1] < trains[0] * 0.05 and evals[-1]["eval_loss"] > trains[-1] * 10:
            flags.append("overfitting")
            findings.append(
                f"Training loss collapsed to {trains[-1]:.5f} while validation loss sat at "
                f"{evals[-1]['eval_loss']:.4f}, an order of magnitude higher.")

    transfer = _transfer(model_dir, scores_dir)
    if transfer:
        drop = transfer["test"] - transfer["heldout"]
        where = (f"AUC goes from {transfer['test']:.4f} on the test split to "
                 f"{transfer['heldout']:.4f} on generators held out of training")
        if drop > TRANSFER_DROP:
            flags.append("overfitting")
            findings.append(
                f"{where}, a drop of {drop:.3f}. The detector learnt the generators it saw, not "
                f"the task. This is the check a loss curve cannot make.")
        elif drop > TRANSFER_NOTE:
            findings.append(
                f"{where}, a drop of {drop:.3f}. That is distribution shift rather than "
                f"memorisation at this size, but it is the margin to watch: it bounds how far "
                f"the detector can be trusted on a generator nobody trained on.")
        else:
            findings.append(
                f"{where}, so the model is not memorising its training generators.")

    flags = sorted(set(flags))
    verdict = ("both overfitting and underfitting signals" if len(flags) > 1
               else flags[0] if flags else "healthy")
    if not series and not transfer:
        verdict = "unknown"
        findings.append(
            f"No loss history in {model_dir} and no cached scores to compare splits, so "
            f"nothing could be checked. The trainer should write training_log.json.")
    elif verdict == "healthy":
        findings.append(
            "No overfitting or underfitting signal. This says the run is sound, not that the "
            "result is strong: run ml/eval/trivial_baseline.py to check the corpus is not "
            "separable without the model.")

    return {"model": str(model_dir), "source": source, "verdict": verdict,
            "flags": flags, "findings": findings, "epochs": len(series),
            "transfer": transfer}


def report(d: dict) -> None:
    mark = {"healthy": "ok", "unknown": "??"}.get(d["verdict"], "!!")
    print(f"\n[{mark}] fit diagnosis: {d['verdict']}  ({d['epochs']} epochs, from {d['source']})")
    for f in d["findings"]:
        print(f"  - {f}")


def run(model_dir, scores_dir=None, write: bool = True, quiet: bool = False) -> dict:
    """Entry point for the trainers: never raise, since training is already done."""
    model_dir = Path(model_dir)
    try:
        d = diagnose(model_dir, Path(scores_dir) if scores_dir else None)
    except Exception as exc:  # noqa: BLE001
        d = {"model": str(model_dir), "verdict": "unknown", "flags": [], "epochs": 0,
             "source": "error", "transfer": None,
             "findings": [f"diagnosis failed: {type(exc).__name__}: {exc}"]}
    if write:
        try:
            (model_dir / "fit_diagnosis.json").write_text(
                json.dumps(d, indent=1), encoding="utf-8")
        except OSError:
            pass
    if not quiet:
        report(d)
    return d


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("model_dir")
    ap.add_argument("--scores", default=None)
    ap.add_argument("--quiet", action="store_true")
    ap.add_argument("--no-write", action="store_true")
    args = ap.parse_args()
    d = run(args.model_dir, args.scores, write=not args.no_write, quiet=args.quiet)
    return 0 if d["verdict"] in ("healthy", "unknown") else 1


if __name__ == "__main__":
    raise SystemExit(main())
