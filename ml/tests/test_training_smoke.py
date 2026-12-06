"""End-to-end smoke test of every training script on CPU with tiny random models.

Runs the exact commands your partner will run on Kaggle, but on ~100 synthetic
samples and tiny networks, so code bugs show up in minutes instead of after
hours of GPU time. Finishes by loading the produced artefacts through the
production inference service (INFERENCE_MODE=real) and calling it.

  python -m pytest ml/tests/test_training_smoke.py -q -s      (needs torch, transformers, timm, open_clip)
"""
import io
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

torch = pytest.importorskip("torch")
pytest.importorskip("transformers")
pytest.importorskip("timm")
pytest.importorskip("open_clip")

ML = Path(__file__).resolve().parents[1]
REPO = ML.parent
PY = sys.executable


#: Offline is deliberate -- the smoke test must not download anything. But
#: transformers will still try to fetch an optimised activation kernel from the
#: hub at the first training step, and in offline mode that raises instead of
#: falling back, so training fails before it starts. Switching the kernels off
#: is what the real training runs do too.
OFFLINE = {"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1", "USE_HUB_KERNELS": "NO",
           "HF_HUB_DISABLE_XET": "1", "PYTHONUTF8": "1"}


def run(script, *args, env=None):
    res = subprocess.run([PY, str(ML / script), *map(str, args)], capture_output=True, text=True,
                         env={**os.environ, **(env or {}), **OFFLINE})
    assert res.returncode == 0, f"{script} failed:\n{res.stdout[-3000:]}\n{res.stderr[-6000:]}"
    return res.stdout


# ---------------------------------------------------------------- fixtures
@pytest.fixture(scope="module")
def work(tmp_path_factory):
    return tmp_path_factory.mktemp("smoke")


@pytest.fixture(scope="module")
def tiny_text_models(work):
    """A tiny byte-level BPE tokenizer + random RoBERTa classifier + two random GPT-2 LMs."""
    from tokenizers import ByteLevelBPETokenizer
    from transformers import GPT2Config, GPT2LMHeadModel, PreTrainedTokenizerFast, RobertaConfig, RobertaForSequenceClassification

    corpus = [f"this is sample sentence number {i} about factories machines and cities." for i in range(300)]
    bpe = ByteLevelBPETokenizer()
    bpe.train_from_iterator(corpus, vocab_size=400, special_tokens=["<s>", "<pad>", "</s>", "<unk>", "<mask>"])
    tok = PreTrainedTokenizerFast(tokenizer_object=bpe._tokenizer, bos_token="<s>", eos_token="</s>",
                                  unk_token="<unk>", pad_token="<pad>", mask_token="<mask>")
    dirs = {}
    rob_dir = work / "tiny-roberta"
    tok.save_pretrained(rob_dir)
    RobertaForSequenceClassification(RobertaConfig(
        vocab_size=len(tok), hidden_size=32, num_hidden_layers=2, num_attention_heads=2, intermediate_size=64,
        max_position_embeddings=520, pad_token_id=tok.pad_token_id, bos_token_id=tok.bos_token_id,
        eos_token_id=tok.eos_token_id, num_labels=2)).save_pretrained(rob_dir)
    dirs["roberta"] = rob_dir
    for name, seed in (("observer", 0), ("performer", 1)):
        torch.manual_seed(seed)
        d = work / f"tiny-gpt2-{name}"
        tok.save_pretrained(d)
        GPT2LMHeadModel(GPT2Config(vocab_size=len(tok), n_positions=600, n_embd=32, n_layer=2, n_head=2,
                                   bos_token_id=tok.bos_token_id, eos_token_id=tok.eos_token_id)).save_pretrained(d)
        dirs[name] = d
    return dirs


@pytest.fixture(scope="module")
def text_data(work):
    rng = np.random.default_rng(0)
    human = ["the old factory", "my grandmother said", "honestly i think", "we walked to the market"]
    ai = ["as an ai language model", "in conclusion it is important", "furthermore the steam engine", "overall this demonstrates"]
    rows = []
    for i in range(160):
        label = i % 2
        start = (ai if label else human)[i % 4]
        body = " ".join(rng.choice(["machines", "cities", "workers", "grew", "quickly", "and", "the", "factories"], 30))
        split = ["train"] * 6 + ["val"] * 2 + ["test"] * 2
        rows.append({"id": f"t{i}", "text": f"{start} {body}. {start} again. {body}.", "label": label,
                     "generator": "gpt" if label else "human", "source": "synthetic", "domain": "x",
                     "group": f"g{i}", "attack": "none", "split": split[i % 10]})
    path = work / "text.parquet"
    pd.DataFrame(rows).to_parquet(path, index=False)
    return path


@pytest.fixture(scope="module")
def image_data(work):
    from PIL import Image

    root = work / "imgs"
    rng = np.random.default_rng(0)

    def make(folder, n, fake, offset):
        folder.mkdir(parents=True, exist_ok=True)
        for i in range(n):
            a = rng.integers(0, 255, (72, 96, 3), dtype=np.uint8)
            if fake:  # "generator artefact": periodic grid pattern
                a[::4, :, :] = 255
            a[0, 0, 0] = (i + offset) % 255
            Image.fromarray(a).save(folder / f"{i}.png")

    for split, n, off in (("train", 24, 0), ("val", 8, 100)):
        make(root / "sd" / split / "ai", n, True, off)
        make(root / "sd" / split / "nature", n, False, off)
    make(root / "mj" / "val" / "ai", 6, True, 200)
    make(root / "mj" / "val" / "nature", 6, False, 200)
    cfg = work / "image_data.yaml"
    cfg.write_text(f"""seed: 1
val_fraction: 0.25
sources:
  - {{name: sd, root: "{(root / 'sd').as_posix()}", layout: genimage, generator: sd-v1.4, role: train}}
  - {{name: mj, root: "{(root / 'mj').as_posix()}", layout: genimage, generator: midjourney, role: heldout}}
""", encoding="utf-8")
    out = work / "image.parquet"
    run("data/build_image.py", "--config", cfg, "--out", out, "--hash-files")
    return out


# ---------------------------------------------------------------- text
def test_text_training_pipeline(work, tiny_text_models, text_data):
    models = work / "models"
    rob_out = models / "text-roberta" / "0.0.1"
    run("train/text_roberta.py", "--data", text_data, "--out", rob_out, "--init", tiny_text_models["roberta"],
        "--epochs", 1, "--bs", 8, "--grad-accum", 1, "--max-len", 64)
    assert (rob_out / "config.json").exists() and (rob_out / "detector.json").exists()
    manifest = json.loads((rob_out / "manifest.json").read_text())
    assert manifest["data"] and "metrics" in manifest
    cfg = json.loads((rob_out / "config.json").read_text())
    assert cfg["id2label"] == {"0": "human", "1": "ai"}

    common = ["--roberta", rob_out, "--bino-observer", tiny_text_models["observer"], "--bino-performer", tiny_text_models["performer"]]
    for split in ("val", "test"):
        run("eval/score.py", "--modality", "text", "--data", text_data, "--split", split,
            "--out", work / f"scores/text_{split}_none.parquet", *common)
    val = pd.read_parquet(work / "scores/text_val_none.parquet")
    assert {"roberta_logit", "bino_logit", "bino_score", "burstiness"} <= set(val.columns) and len(val) > 10

    comb = models / "text-combiner" / "0.0.1" / "combiner.json"
    run("train/fit_combiner.py", "--scores", work / "scores/text_val_none.parquet",
        "--features", "roberta_logit", "bino_score", "burstiness", "--out", comb, "--version", "0.0.1")
    out = run("eval/report.py", "--modality", "text", "--combiner", comb,
              "--scores", work / "scores/text_test_none.parquet", "--out", work / "reports/text.md")
    for system in ("| roberta |", "| bino |", "| fixed-weights |", "| learned-combiner |"):
        assert system in out, system


# ---------------------------------------------------------------- image
def test_image_training_pipeline(work, image_data):
    models = work / "models"
    eff_out = models / "image-effnet" / "0.0.1"
    run("train/image_effnet.py", "--data", image_data, "--out", eff_out, "--arch", "efficientnet_b0", "--no-pretrained",
        "--epochs", 2, "--bs", 8, "--workers", 0, "--img", 64, "--min-short", 64, "--max-short", 96)
    assert (eff_out / "model.pt").exists() and json.loads((eff_out / "detector.json").read_text())["arch"] == "efficientnet_b0"

    uni_out = models / "image-univfd" / "0.0.1"
    run("train/image_univfd.py", "--data", image_data, "--out", uni_out, "--arch", "ViT-B-32", "--pretrained", "none",
        "--epochs", 3, "--bs", 8, "--workers", 0, "--cache", work / "clip_cache")
    assert (uni_out / "probe.pt").exists()

    common = ["--effnet", eff_out, "--univfd-probe", uni_out / "probe.pt"]
    run("eval/score.py", "--modality", "image", "--data", image_data, "--split", "val",
        "--out", work / "scores/image_val_none.parquet", *common)
    for split, pert in (("test", "none"), ("test", "jpeg75"), ("heldout", "none")):
        run("eval/score.py", "--modality", "image", "--data", image_data, "--split", split, "--perturb", pert,
            "--out", work / f"scores/image_{split}_{pert}.parquet", *common)
    comb = models / "image-combiner" / "0.0.1" / "combiner.json"
    run("train/fit_combiner.py", "--scores", work / "scores/image_val_none.parquet",
        "--features", "effnet_logit", "univfd_logit", "--out", comb, "--version", "0.0.1")
    out = run("eval/report.py", "--modality", "image", "--combiner", comb, "--out", work / "reports/image.md",
              "--scores", *sorted((work / "scores").glob("image_*.parquet")))
    assert "heldout/none" in out and "test/jpeg75" in out and "midjourney" in out


# ---------------------------------------------------------------- serving the trained artefacts
def test_inference_service_loads_trained_models(work, tiny_text_models, monkeypatch):
    """The produced folders plug into INFERENCE_MODE=real exactly as documented in models/README.md."""
    import jsonschema

    models = work / "models"
    env = {
        "INFERENCE_MODE": "real", "DEVICE": "cpu", "MODELS_DIR": str(models),
        "TEXT_ROBERTA": "text-roberta/0.0.1", "TEXT_COMBINER": "text-combiner/0.0.1/combiner.json",
        "TEXT_BINO_OBSERVER": str(tiny_text_models["observer"]), "TEXT_BINO_PERFORMER": str(tiny_text_models["performer"]),
        "IMAGE_EFFNET": "image-effnet/0.0.1", "IMAGE_UNIVFD_PROBE": "image-univfd/0.0.1/probe.pt",
        "IMAGE_COMBINER": "image-combiner/0.0.1/combiner.json", "HF_HUB_OFFLINE": "1",
    }
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    sys.path.insert(0, str(REPO / "services" / "inference"))
    from app import create_app
    from detectkit.registry import Registry

    reg = Registry.from_env()
    assert reg.errors == {}, reg.errors
    assert reg.text.combiner.fitted and reg.image.combiner.fitted
    schema = json.loads((REPO / "packages/schema/envelope.schema.json").read_text())
    client = create_app(reg).test_client()

    text = "As an AI language model, I can explain that factories grew quickly. Furthermore, the steam engine changed cities. " * 3
    r = client.post("/v1/infer/text", json={"text": text})
    assert r.status_code == 200, r.json
    jsonschema.validate(r.json, schema)
    assert r.json["model_version"] == "0.0.1" and set(r.json["components"]) == {"roberta", "binoculars"}
    assert r.json["evidence"]["spans"]

    from PIL import Image

    buf = io.BytesIO()
    Image.fromarray(np.random.default_rng(1).integers(0, 255, (300, 400, 3), dtype=np.uint8)).save(buf, "PNG")
    r = client.post("/v1/infer/image", data={"file": (io.BytesIO(buf.getvalue()), "x.png")}, content_type="multipart/form-data")
    assert r.status_code == 200, r.json
    jsonschema.validate(r.json, schema)
    ev = r.json["evidence"]
    assert ev["heatmap_png_b64"] and ev["source_model"] == "effnet" and set(r.json["components"]) == {"effnet", "univfd"}
