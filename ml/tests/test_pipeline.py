"""CPU-only smoke test of the data -> combiner -> report pipeline (no torch, no downloads).

  python -m pytest ml/tests -q
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ML = Path(__file__).resolve().parents[1]


def run(script, *args):
    res = subprocess.run([sys.executable, str(ML / script), *map(str, args)], capture_output=True, text=True)
    assert res.returncode == 0, res.stdout + res.stderr
    return res.stdout


@pytest.fixture()
def image_tree(tmp_path):
    from PIL import Image

    def make(folder, n, color, offset=0):
        folder.mkdir(parents=True, exist_ok=True)
        for i in range(n):
            Image.new("RGB", (64, 48), (color, (i + offset) * 3 % 255, 100)).save(folder / f"{i}.png")

    gen = tmp_path / "sd14"
    for split, n, off in (("train", 20, 0), ("val", 6, 40)):
        make(gen / split / "ai", n, 200, off)
        make(gen / split / "nature", n, 20, off)
    # one val image duplicates a train image -> must be dropped as leakage
    make(gen / "val" / "ai" / "dup", 1, 200, 0)
    held = tmp_path / "mj"
    make(held / "val" / "ai", 5, 150)
    make(held / "val" / "nature", 5, 40)
    cfg = tmp_path / "cfg.yaml"
    cfg.write_text(
        f"""seed: 1
val_fraction: 0.2
sources:
  - {{name: sd14, root: "{gen.as_posix()}", layout: genimage, generator: sd-v1.4, role: train}}
  - {{name: mj, root: "{held.as_posix()}", layout: genimage, generator: midjourney, role: heldout}}
""",
        encoding="utf-8",
    )
    return cfg


def test_build_image(image_tree, tmp_path):
    out = tmp_path / "image.parquet"
    run("data/build_image.py", "--config", image_tree, "--out", out, "--hash-files")
    df = pd.read_parquet(out)
    assert set(df["split"]) == {"train", "val", "test", "heldout"}
    assert (df["split"] == "test").sum() == 12  # 13 eval images, the duplicate removed
    assert df["sha256"].is_unique
    assert (df.loc[df["split"] == "heldout", "generator"] == "midjourney").all()
    assert df["label"].isin([0, 1]).all() and df["path"].map(lambda p: Path(p).exists()).all()
    assert json.loads(out.with_suffix(".manifest.json").read_text())["rows"] == len(df)


def test_build_text_from_raid_csv(tmp_path):
    """RAID-format CSV (no HC3, offline): group splits, held-out generators, attacked split, balancing."""
    rng = np.random.default_rng(0)
    rows = []
    models = ["human", "gpt4", "chatgpt", "llama-chat", "cohere"]
    for src in range(120):
        for m in models:
            for attack in ("none", "paraphrase"):
                words = " ".join(f"w{rng.integers(0, 10_000)}" for _ in range(40))
                rows.append({"id": f"{src}-{m}-{attack}", "source_id": f"src{src}", "adv_source_id": None,
                             "model": m, "attack": attack, "domain": "news", "generation": f"{m} {attack} {words}"})
    raid = tmp_path / "raid.csv"
    pd.DataFrame(rows).to_csv(raid, index=False)
    extra = tmp_path / "turing.csv"
    pd.DataFrame({"text": [" ".join(["x"] * 30) + str(i) for i in range(10)], "label": [0, 1] * 5, "generator": "gpt2"}).to_csv(extra, index=False)

    out = tmp_path / "text.parquet"
    run("data/build_text.py", "--no-hc3", "--raid-csv", raid, "--raid-attacks", "--raid-max-per-bucket", "1000",
        "--heldout-generators", "cohere", "--extra", f"turingbench={extra}", "--out", out)
    df = pd.read_parquet(out)
    assert {"train", "val", "test", "heldout", "attacked"} <= set(df["split"])
    assert "label" in df and df["label"].isin([0, 1]).all()
    train = df[df["split"] == "train"]
    assert train["label"].value_counts().nunique() == 1, "train must be class-balanced"
    assert "cohere" not in set(df.loc[df["split"].isin(["train", "val", "test"]), "generator"])
    assert (df.loc[df["split"] == "attacked", "attack"] != "none").all()
    assert (df.loc[df["split"] != "attacked", "attack"].isin(["none"])).all()
    # no source document crosses train/val/test
    core = df[df["split"].isin(["train", "val", "test"]) & (df["source"] == "raid")]
    assert core.groupby("group")["split"].nunique().max() == 1
    assert {"turingbench"} <= set(df.loc[df["split"] == "heldout", "source"])


def synthetic_scores(path, n, shift, split, seed):
    rng = np.random.default_rng(seed)
    y = np.repeat([0, 1], n // 2)
    a = rng.normal(np.where(y == 1, shift, -shift), 1.0)
    b = rng.normal(np.where(y == 1, shift / 2, -shift / 2), 1.0)
    pd.DataFrame(
        {"id": [f"x{i}" for i in range(n)], "label": y, "generator": np.where(y == 1, "gen", "human"), "source": "s",
         "split": split, "perturb": "none", "roberta_logit": a, "bino_logit": b, "bino_score": 0.9 - b / 20, "burstiness": rng.random(n)}
    ).to_parquet(path, index=False)


def test_fit_combiner_and_report(tmp_path):
    val, test = tmp_path / "val.parquet", tmp_path / "test.parquet"
    synthetic_scores(val, 1000, 1.5, "val", 0)
    synthetic_scores(test, 600, 1.2, "test", 1)
    comb_path = tmp_path / "combiner.json"
    run("train/fit_combiner.py", "--scores", val, "--features", "roberta_logit", "bino_score", "burstiness",
        "--out", comb_path, "--target-fpr", "0.05")
    comb = json.loads(comb_path.read_text())
    assert comb["coef"] and 0.5 <= comb["high"] <= 0.99 and comb["low"] < comb["high"]
    assert comb["meta"]["val_at_high"]["fpr"] <= 0.06

    sys.path.insert(0, str(ML.parent / "services" / "inference"))
    from detectkit.combiner import Combiner

    c = Combiner.load(comb_path)
    row = pd.read_parquet(val).iloc[0].to_dict()
    assert 0.0 <= c.predict(row) <= 1.0

    report = tmp_path / "report.md"
    out = run("eval/report.py", "--modality", "text", "--combiner", comb_path, "--scores", test, "--out", report)
    assert "learned-combiner" in out and "fixed-weights" in out and "roberta" in out
    assert report.exists() and report.with_suffix(".json").exists()
