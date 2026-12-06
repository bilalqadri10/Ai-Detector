#!/usr/bin/env bash
# Everything that has to happen after the French detector finishes training.
#
# The English pipeline's steps are reused verbatim -- same scorer, same
# combiner fitter, same report -- with French paths. Run it from the repo root
# once ml/train/text_roberta.py has written models/text-roberta-fr/1.0.0:
#
#     bash ml/pipeline_fr.sh
#
# Scores go to ml/artifacts/scores/text_fr_<split>.parquet rather than the
# default name, which the English run already owns; overwriting those would
# silently invalidate every English number in docs/FINETUNING_METRICS.md.
#
# The combiner is fitted on VAL only, like the English one. Nothing here reads
# the test split until the report step.
set -euo pipefail
cd "$(dirname "$0")/.."

PY="${PY:-$USERPROFILE/.venvs/aidetect/Scripts/python.exe}"
MODEL="${MODEL:-models/text-roberta-fr/1.0.0}"
DATA="${DATA:-ml/artifacts/data/text_fr.parquet}"
COMB="${COMB:-models/text-combiner-fr/1.1.0/combiner.json}"
LIMIT="${LIMIT:-6000}"          # per split; the French corpus is large and the card is small
export PYTHONUTF8=1 PYTHONIOENCODING=utf-8

[ -d "$MODEL" ] || { echo "no model at $MODEL -- has training finished?" >&2; exit 1; }

say() { printf '\n== %s\n' "$1"; }

for split in val test; do
  out="ml/artifacts/scores/text_fr_${split}.parquet"
  if [ -f "$out" ]; then
    say "scores for $split already exist, keeping them"
    continue
  fi
  say "scoring $split with the French detector"
  "$PY" ml/eval/score.py --modality text --data "$DATA" --split "$split" \
      --roberta "$MODEL" --limit "$LIMIT" --out "$out"
done

say "fitting the French combiner on val"
# --temperature 2: without it this combiner puts 95.8% of its outputs
# beyond 0.99 or below 0.01, claiming near-certainty about almost every
# document. T=2 cannot reorder anything, so AUC is unchanged and only the
# confidence becomes honest (docs/FINETUNING_METRICS.md §11.1).
"$PY" ml/train/fit_combiner.py \
    --scores ml/artifacts/scores/text_fr_val.parquet \
    --features roberta_logit bino_score burstiness \
    --temperature 2 \
    --out "$COMB" --version 1.1.0

say "ablation report on test"
"$PY" ml/eval/report.py --modality text --combiner "$COMB" \
    --scores ml/artifacts/scores/text_fr_test.parquet \
    --out ml/artifacts/reports/text_fr.md

say "language identifier, which is the ceiling on all of the above"
"$PY" ml/eval/language_id.py

cat <<'NEXT'

== done
Next, to turn routing on in the running service, set these alongside the
English ones and restart it:

  TEXT_ROBERTA_FR=models/text-roberta-fr/1.0.0
  TEXT_COMBINER_FR=models/text-combiner-fr/1.1.0/combiner.json

/health then reports both languages under text.per_language, and a French
document is scored by the French detector instead of the English one.
NEXT
