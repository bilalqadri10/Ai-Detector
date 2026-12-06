#!/usr/bin/env bash
# Start the inference service with the models this project actually recommends.
#
#     bash scripts/serve-inference.sh
#
# Every component is chosen by an environment variable (see models/README.md),
# so for a long time the real configuration lived only in whatever command
# somebody last typed. Two of those choices are not obvious and were measured
# rather than guessed, which is why they belong in a file:
#
# * text-combiner 1.2.0 instead of 1.1.0 -- the same fit at temperature 2.
#   1.1.0 put 80% of its outputs beyond 0.99 or below 0.01, claiming
#   near-certainty about almost every document. AUC and F1 are identical to
#   four decimals; only the confidence becomes honest.
#
# * image-combiner 1.2.0 instead of 1.1.0 -- weights the generalist 2:1 over
#   the supervised detector. 1.1.0 was fitted on a validation split holding one
#   generator family, so it over-trusted EfficientNet and scored 0.706 on
#   unseen generators, worse than the UnivFD probe alone. 1.2.0 scores 0.842
#   there for 0.002 AUC on the test split.
#
# Both are documented in docs/FINETUNING_METRICS.md §11. Override any of them
# on the command line: IMAGE_COMBINER=... bash scripts/serve-inference.sh
#
# A combiner's coefficients are in the raw logit space of the detector it was
# fitted against, so pairing one with a different version of that detector is a
# silent mismatch. image-effnet 1.1.0 is pinned here because it is the version
# that produced the cached scores the image combiner was fitted on -- which had
# to be worked out from file timestamps, since the manifests record no model
# provenance for a score file. Worth fixing in ml/eval/score.py; until then,
# change these versions together, not one at a time.
set -euo pipefail
cd "$(dirname "$0")/.."

# Refuse to start a second copy. Windows will happily let two processes bind
# port 5000, and then requests land on whichever answers first -- which during
# development meant old and new code serving different verdicts for the same
# document, and a fix that looked like it had not worked. Killing the shell
# that launched this script does not kill the python child, so check the port
# rather than trusting that a stop took effect.
PORT="${PORT:-5000}"
if netstat -ano 2>/dev/null | grep LISTENING | grep -q ":${PORT} "; then
  echo "something is already listening on ${PORT}:" >&2
  netstat -ano 2>/dev/null | grep LISTENING | grep ":${PORT} " >&2
  echo "stop it first (taskkill //PID <pid> //F), then start this again." >&2
  exit 1
fi

PY="${PY:-$USERPROFILE/.venvs/aidetect/Scripts/python.exe}"
[ -x "$PY" ] || PY="$(command -v python3 || command -v python)"

export INFERENCE_MODE="${INFERENCE_MODE:-real}"
export MODELS_DIR="${MODELS_DIR:-$PWD/models}"

export TEXT_ROBERTA="${TEXT_ROBERTA:-text-roberta/1.2.0}"
export TEXT_COMBINER="${TEXT_COMBINER:-text-combiner/1.2.0/combiner.json}"
export IMAGE_EFFNET="${IMAGE_EFFNET:-image-effnet/1.1.0}"
export IMAGE_UNIVFD_PROBE="${IMAGE_UNIVFD_PROBE:-image-univfd/1.0.0/probe.pt}"
export IMAGE_COMBINER="${IMAGE_COMBINER:-image-combiner/1.2.0/combiner.json}"

# French is optional: set only if the detector exists, so this script still
# works on a checkout that has not trained it. Routing identifies the language
# from confusable-folded text and shares one multilingual zero-shot component.
if [ -d "models/text-roberta-fr/1.0.0" ]; then
  export TEXT_ROBERTA_FR="${TEXT_ROBERTA_FR:-text-roberta-fr/1.0.0}"
  [ -f "models/text-combiner-fr/1.1.0/combiner.json" ] && \
    export TEXT_COMBINER_FR="${TEXT_COMBINER_FR:-text-combiner-fr/1.1.0/combiner.json}"
  export TEXT_DEFAULT_LANG="${TEXT_DEFAULT_LANG:-en}"
fi

export PYTHONUTF8=1 PYTHONIOENCODING=utf-8
export USE_HUB_KERNELS="${USE_HUB_KERNELS:-NO}"
export HF_HUB_DISABLE_XET="${HF_HUB_DISABLE_XET:-1}"

echo "text    : $TEXT_ROBERTA + ${TEXT_ROBERTA_FR:-(English only)}"
echo "combiner: $TEXT_COMBINER | $IMAGE_COMBINER"
cd services/inference
exec "$PY" app.py
