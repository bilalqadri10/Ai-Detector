"""Live training progress for a run started by ml/train/*.py.

  python ml/status.py                       # text run (default log)
  python ml/status.py path\to\train.log     # any run log
  python ml/status.py --watch               # refresh every 15 s

Parses the tqdm progress line that transformers' Trainer writes, so it works
while training is still going.
"""
from __future__ import annotations

import re
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

DEFAULT_LOG = Path(
    r"C:\Users\noman\AppData\Local\Temp\claude\cb1114b77c0fd9d8"
    r"\06e572bc-3395-4cab-a2a7-98f61bf2b4a6\scratchpad\train_text.log"
)

# e.g. " 45%|####5     | 1550/3444 [22:31<27:14,  1.16it/s]"
BAR = re.compile(r"(\d+)%\|.*?\|\s*(\d+)/(\d+)\s*\[([\d:]+)<([\d:?]+),\s*([\d.]+)(it/s|s/it)")
EVAL = re.compile(r"\{'eval_loss'.*?\}")


def secs(hms: str) -> int | None:
    if "?" in hms:
        return None
    parts = [int(p) for p in hms.split(":")]
    while len(parts) < 3:
        parts.insert(0, 0)
    return parts[0] * 3600 + parts[1] * 60 + parts[2]


def bar(frac: float, width: int = 34) -> str:
    done = int(frac * width)
    return "[" + "#" * done + "-" * (width - done) + "]"


def report(log: Path) -> bool:
    """Print one status block. Returns True if the run looks finished."""
    if not log.exists():
        print(f"log not found: {log}")
        return True
    text = log.read_text(encoding="utf-8", errors="replace")
    hits = BAR.findall(text.replace("\r", "\n"))
    evals = EVAL.findall(text)
    finished = "saved to" in text

    print(f"log: {log.name}   checked {datetime.now():%H:%M:%S}")
    if not hits:
        print("  no progress line yet (still loading data / model)")
        return finished

    _, cur, total, el, rem, rate, unit = hits[-1]
    cur, total = int(cur), int(total)
    frac = cur / total
    el_s = secs(el) or 0
    rem_s = secs(rem)
    sps = float(rate) if unit == "it/s" else 1 / float(rate)

    print(f"  {bar(frac)} {frac*100:5.1f}%   step {cur:,} / {total:,}")
    print(f"  elapsed {timedelta(seconds=el_s)}   rate {sps:.2f} steps/s")

    if finished:
        print("  STATUS: finished — model saved")
        return True

    if rem_s is None:
        rem_s = int((total - cur) / sps) if sps else 0
    # Trainer's ETA ignores the per-epoch eval passes; add the ones still to come
    per_eval = 60
    epochs_total = 3
    done_evals = len(evals)
    left_evals = max(0, epochs_total - done_evals)
    eta = rem_s + left_evals * per_eval
    end = datetime.now() + timedelta(seconds=eta)
    print(f"  remaining ~{timedelta(seconds=int(eta))}  (incl. {left_evals} eval pass(es))")
    print(f"  ESTIMATED FINISH  {end:%H:%M:%S}  ({end:%a %d %b})")

    if evals:
        print("\n  completed epochs:")
        for i, e in enumerate(evals, 1):
            auc = re.search(r"'eval_auc': ([\d.]+)", e)
            f1 = re.search(r"'eval_f1': ([\d.]+)", e)
            fpr = re.search(r"'eval_fpr': ([\d.]+)", e)
            print(f"    epoch {i}:  AUC {auc.group(1)[:6] if auc else '?':>6}"
                  f"   F1 {f1.group(1)[:6] if f1 else '?':>6}"
                  f"   FPR {fpr.group(1)[:6] if fpr else '?':>6}")
    return False


def main():
    args = [a for a in sys.argv[1:] if a != "--watch"]
    watch = "--watch" in sys.argv[1:]
    log = Path(args[0]) if args else DEFAULT_LOG
    while True:
        print()
        done = report(log)
        if done or not watch:
            break
        time.sleep(15)


if __name__ == "__main__":
    main()
