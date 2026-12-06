"""Build a self-contained dataset folder on the Desktop for examination."""
import hashlib, json, shutil, sys
from pathlib import Path
import pandas as pd

REPO = Path(__file__).resolve().parent.parent
DATA = REPO / "ml" / "artifacts" / "data"
def desktop() -> Path:
    """The real Desktop: it is not always ~/Desktop (it can be relocated)."""
    if sys.platform == "win32":
        try:
            import ctypes
            from ctypes import wintypes
            buf = ctypes.create_unicode_buffer(wintypes.MAX_PATH)
            # CSIDL_DESKTOPDIRECTORY = 0x10
            if ctypes.windll.shell32.SHGetFolderPathW(None, 0x10, None, 0, buf) == 0:
                return Path(buf.value)
        except Exception:
            pass
    return Path.home() / "Desktop"


OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else desktop() / "AI-Detector-Dataset"

SAMPLE_N = 300          # rows per split in the Excel-friendly samples
TRUNC = 1500            # characters kept per document in those samples
IMG_EXAMPLES = 24       # images per class per split in examples/


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def flatten(s: str) -> str:
    return " | ".join(str(s).splitlines())


MAGIC = [(b"\x89PNG\r\n\x1a\n", ".png"), (b"\xff\xd8\xff", ".jpg"),
         (b"GIF8", ".gif"), (b"BM", ".bmp"), (b"RIFF", ".webp")]


def real_ext(path: Path) -> str:
    """GenImage names some PNG files .jpg; name the copy after its contents."""
    head = path.open("rb").read(12)
    for sig, ext in MAGIC:
        if head.startswith(sig):
            return ext
    return path.suffix or ".bin"


def counts(d: pd.DataFrame, extra: list[str]) -> pd.DataFrame:
    keys = ["split", "label"] + [c for c in extra if c in d.columns]
    t = d.groupby(keys, dropna=False).size().reset_index(name="documents")
    t["label_meaning"] = t["label"].map({0: "human-written", 1: "AI-generated"})
    return t.sort_values(keys)


def text_corpus(name: str, parquet: Path, folder: str, manifest: Path | None,
                extra_cols: list[str]) -> dict:
    dest = OUT / folder
    dest.mkdir(parents=True, exist_ok=True)
    d = pd.read_parquet(parquet)

    print(f"  copying {parquet.name} ({parquet.stat().st_size/1e6:.0f} MB)")
    shutil.copy2(parquet, dest / parquet.name)

    counts(d, extra_cols).to_csv(dest / "counts.csv", index=False)

    # one Excel-openable sample per split, balanced across the labels present
    for split, part in d.groupby("split"):
        rows = []
        for _, g in part.groupby("label"):
            rows.append(g.sample(min(len(g), SAMPLE_N // max(part["label"].nunique(), 1)),
                                 random_state=42))
        s = pd.concat(rows).sample(frac=1.0, random_state=42)
        s = s.assign(
            text_chars=s["text"].str.len(),
            text=s["text"].str.slice(0, TRUNC).map(flatten),
            label_meaning=s["label"].map({0: "human-written", 1: "AI-generated"}),
        )
        front = [c for c in ("id", "split", "label", "label_meaning", "generator",
                             "source", "kind", "domain", "attack", "text_chars", "text")
                 if c in s.columns]
        s[front].to_csv(dest / f"sample_{split}.csv", index=False, encoding="utf-8-sig")
        print(f"    sample_{split}.csv  {len(s)} rows")

    if manifest and manifest.exists():
        shutil.copy2(manifest, dest / manifest.name)
        built = json.loads(manifest.read_text())
    else:  # no manifest was written for this corpus; produce an equivalent one
        built = {
            "rows": int(len(d)),
            "by_split_label": {f"{a}/{b}": int(n) for (a, b), n
                               in d.groupby(["split", "label"]).size().items()},
            "by_split_generator": {f"{a}/{b}": int(n) for (a, b), n
                                   in d.groupby(["split", "generator"]).size().items()},
            "sha256": sha256(parquet),
            "note": "regenerated from the parquet for this export",
        }
        if "kind" in d.columns:
            built["by_split_kind"] = {f"{a}/{b}": int(n) for (a, b), n
                                      in d.groupby(["split", "kind"]).size().items()}
        (dest / f"{parquet.stem}.manifest.json").write_text(json.dumps(built, indent=2))

    t = counts(d, extra_cols)
    t.insert(0, "corpus", name)
    return {"table": t, "rows": len(d), "sha256": built.get("sha256", ""), "frame": d}


def image_corpus(parquet: Path) -> dict:
    dest = OUT / "image"
    (dest / "examples").mkdir(parents=True, exist_ok=True)
    d = pd.read_parquet(parquet)
    shutil.copy2(parquet, dest / parquet.name)
    shutil.copy2(DATA / "image.manifest.json", dest / "image.manifest.json")
    counts(d, ["generator", "source"]).to_csv(dest / "counts.csv", index=False)

    idx = d.sample(min(len(d), 2000), random_state=42).assign(
        label_meaning=lambda x: x["label"].map({0: "real photo", 1: "AI-generated"}))
    idx[["id", "split", "label", "label_meaning", "generator", "source", "sha256", "path"]] \
        .to_csv(dest / "index_sample.csv", index=False, encoding="utf-8-sig")

    copied = 0
    for split in ("train", "test", "heldout"):
        part = d[d["split"] == split]
        for label, word in ((0, "real"), (1, "ai-generated")):
            g = part[part["label"] == label]
            if g.empty:
                continue
            for gen, gg in g.groupby("generator"):
                sub = dest / "examples" / split / f"{word}_{gen}"
                sub.mkdir(parents=True, exist_ok=True)
                picked = gg.sample(min(len(gg), IMG_EXAMPLES), random_state=42)
                for i, (_, r) in enumerate(picked.iterrows(), 1):
                    src = Path(r["path"])
                    if src.exists():
                        # ids share a prefix, so number the copies instead of
                        # truncating the id, or they overwrite one another
                        shutil.copy2(src, sub / f"{word}_{gen}_{i:02d}{real_ext(src)}")
                        copied += 1
    print(f"    {copied} example images copied")
    t = counts(d, ["generator", "source"])
    t.insert(0, "corpus", "image")
    return {"table": t, "rows": len(d), "copied": copied,
            "sha256": json.loads((DATA / "image.manifest.json").read_text())["sha256"]}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    print("English text:")
    en = text_corpus("text-english", DATA / "text_v2.parquet", "text-english",
                     DATA / "text_v2.manifest.json",
                     ["generator", "source", "attack"])
    print("French text:")
    fr = text_corpus("text-french", DATA / "text_fr.parquet", "text-french",
                     None, ["generator", "source", "kind"])
    print("Images:")
    im = image_corpus(DATA / "image.parquet")

    pd.concat([en["table"], fr["table"], im["table"]], ignore_index=True) \
      .to_csv(OUT / "00_SUMMARY.csv", index=False, encoding="utf-8-sig")

    docs = OUT / "docs"
    docs.mkdir(exist_ok=True)
    for f in ("docs/DATASET.md", "docs/FINETUNING_METRICS.md", "ml/README.md"):
        p = REPO / f
        if p.exists():
            shutil.copy2(p, docs / p.name)

    json.dump({"text_v2.parquet": en["sha256"], "text_fr.parquet": fr["sha256"],
               "image.parquet": im["sha256"],
               "rows": {"text-english": en["rows"], "text-french": fr["rows"],
                        "image": im["rows"]}},
              open(OUT / "checksums.json", "w"), indent=2)
    print("\nrows:", en["rows"], fr["rows"], im["rows"])


if __name__ == "__main__":
    main()
