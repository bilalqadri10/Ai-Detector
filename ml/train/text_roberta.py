"""Detector A (text): fine-tune RoBERTa as a binary human/AI classifier.

  python ml/train/text_roberta.py --data ml/artifacts/data/text.parquet \
      --out models/text-roberta/1.0.0 --init openai-community/roberta-base-openai-detector

T4 (Kaggle) reference: ~60K docs, 3 epochs, max_len 512, fp16 -> roughly 1.5-2 h.
"""
from __future__ import annotations

import argparse
import inspect
import math
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import binary_metrics, set_seed, write_json, write_run_manifest  # noqa: E402

AI_LABEL_NAMES = ("ai", "fake", "machine", "generated")


def make_training_args(cls, **kwargs):
    """Build TrainingArguments across transformers 4.x / 5.x (drops keys the installed version lacks)."""
    accepted = set(inspect.signature(cls.__init__).parameters)
    if "eval_strategy" not in accepted and "evaluation_strategy" in accepted:  # transformers < 4.41
        kwargs["evaluation_strategy"] = kwargs.pop("eval_strategy")
    dropped = sorted(k for k in kwargs if k not in accepted)
    if dropped:
        print(f"note: this transformers version does not accept {dropped}; ignoring them")
    return cls(**{k: v for k, v in kwargs.items() if k in accepted})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--init", default="openai-community/roberta-base-openai-detector", help="or roberta-base")
    ap.add_argument("--version", default="1.0.0")
    ap.add_argument("--epochs", type=float, default=3)
    ap.add_argument("--lr", type=float, default=2e-5)
    ap.add_argument("--bs", type=int, default=8)
    ap.add_argument("--grad-accum", type=int, default=4)
    ap.add_argument("--max-len", type=int, default=512)
    ap.add_argument("--max-train", type=int, default=0)
    ap.add_argument("--max-val", type=int, default=5000, help="0 = use the whole validation split")
    ap.add_argument("--patience", type=int, default=2, help="early-stopping patience in evals")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    import pandas as pd
    import torch
    from datasets import Dataset
    from transformers import (
        AutoConfig,
        AutoModelForSequenceClassification,
        AutoTokenizer,
        DataCollatorWithPadding,
        EarlyStoppingCallback,
        Trainer,
        TrainingArguments,
    )

    set_seed(args.seed)
    out = Path(args.out)
    df = pd.read_parquet(args.data)
    train = df[df["split"] == "train"]
    val = df[df["split"] == "val"]
    if args.max_train and len(train) > args.max_train:
        train = train.sample(args.max_train, random_state=args.seed)
    if args.max_val and len(val) > args.max_val:
        val = val.sample(args.max_val, random_state=args.seed)
    print(f"train {len(train)}  val {len(val)}  (AI share train {train['label'].mean():.2f})")

    tok = AutoTokenizer.from_pretrained(args.init)

    def encode(batch):
        return tok(batch["text"], truncation=True, max_length=args.max_len)

    def to_ds(frame):
        ds = Dataset.from_pandas(frame[["text", "label"]].reset_index(drop=True))
        return ds.map(encode, batched=True, remove_columns=["text"])

    ds_train, ds_val = to_ds(train), to_ds(val)

    init_cfg = AutoConfig.from_pretrained(args.init)
    model = AutoModelForSequenceClassification.from_pretrained(
        args.init, num_labels=2, id2label={0: "human", 1: "ai"}, label2id={"human": 0, "ai": 1}, ignore_mismatched_sizes=True
    )
    # Re-use a pretrained 2-way head whose AI class is at index 0 (OpenAI detector: 0=Fake, 1=Real)
    init_labels = {int(k): str(v).lower() for k, v in (init_cfg.id2label or {}).items()}
    head = getattr(getattr(model, "classifier", None), "out_proj", None)
    if init_cfg.num_labels == 2 and init_labels.get(0) in AI_LABEL_NAMES and head is not None:
        with torch.no_grad():
            head.weight.copy_(head.weight.flip(0))
            head.bias.copy_(head.bias.flip(0))
        print("flipped pretrained classifier head so index 1 = AI")

    def compute_metrics(eval_pred):
        logits, labels = eval_pred
        p = torch.softmax(torch.tensor(logits, dtype=torch.float32), dim=-1)[:, 1].numpy()
        return binary_metrics(labels, p)

    # warmup as explicit steps: `warmup_ratio` was removed in transformers v5
    steps_per_epoch = math.ceil(len(ds_train) / (args.bs * args.grad_accum))
    warmup_steps = max(1, int(0.06 * steps_per_epoch * args.epochs))
    targs = make_training_args(
        TrainingArguments,
        output_dir=str(out / "checkpoints"),
        learning_rate=args.lr,
        per_device_train_batch_size=args.bs,
        per_device_eval_batch_size=args.bs * 2,
        gradient_accumulation_steps=args.grad_accum,
        num_train_epochs=args.epochs,
        warmup_steps=warmup_steps,
        weight_decay=0.01,
        eval_strategy="epoch",
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="f1",
        greater_is_better=True,
        save_total_limit=1,
        fp16=torch.cuda.is_available(),
        logging_steps=50,
        report_to="none",
        seed=args.seed,
        dataloader_num_workers=2,
    )
    # With --no-balance in build_text.py no training row is discarded, so the
    # class ratio is corrected here instead: weight each class by its inverse
    # frequency. On already-balanced data the weights are 1.0 and this is a
    # no-op, so the same trainer serves both builds.
    counts = train["label"].value_counts()
    n0, n1 = int(counts.get(0, 0)), int(counts.get(1, 0))
    cw = torch.tensor([(n0 + n1) / (2 * n0), (n0 + n1) / (2 * n1)], dtype=torch.float32)
    print(f"class weights: human={cw[0]:.3f} ai={cw[1]:.3f}  (n0={n0}, n1={n1})")

    class WeightedTrainer(Trainer):
        def compute_loss(self, model, inputs, return_outputs=False, **kw):
            labels = inputs.pop("labels")
            out = model(**inputs)
            loss = torch.nn.functional.cross_entropy(
                out.logits, labels, weight=cw.to(out.logits.device))
            return (loss, out) if return_outputs else loss

    trainer = WeightedTrainer(
        model=model,
        args=targs,
        train_dataset=ds_train,
        eval_dataset=ds_val,
        data_collator=DataCollatorWithPadding(tok),
        compute_metrics=compute_metrics,
        callbacks=[EarlyStoppingCallback(early_stopping_patience=args.patience)],
    )
    trainer.train()
    metrics = trainer.evaluate()
    print(metrics)

    trainer.save_model(str(out))
    tok.save_pretrained(str(out))
    # the loss curves live in the checkpoints' trainer_state.json, which the
    # next line deletes; keep them, because a run cannot be diagnosed for
    # over- or underfitting after its history is gone
    write_json(out / "training_log.json", trainer.state.log_history)
    shutil.rmtree(out / "checkpoints", ignore_errors=True)
    write_json(out / "detector.json", {"kind": "roberta", "version": args.version, "init": args.init, "max_len": args.max_len})
    write_json(out / "metrics.json", metrics)
    write_run_manifest(out, config=vars(args), data_files=[args.data], metrics=metrics)
    print(f"saved to {out}")

    from eval.fit_diagnosis import run as diagnose_fit

    diagnose_fit(out)


if __name__ == "__main__":
    main()
