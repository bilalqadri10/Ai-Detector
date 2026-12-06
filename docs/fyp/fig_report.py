"""Figures used only by the FYP-I Final Report: the solution block diagram,
the measured-results chart and the project Gantt chart.

The other report figures are reused from the SRS and SDS sets.
"""
import sys

sys.path.insert(0, ".")
from diagramkit import Canvas, INK, MUTED, LINE, PALETTE, S, _f  # noqa: E402

OUT = "figures"


# ------------------------------------------------------------------ Figure 1
def block():
    """High-level overview: one pipeline, two modalities, two detectors each."""
    c = Canvas(1000, 560)

    # input lane
    c.box(30, 70, 150, 54, "Text passage", kind="client", fs=11)
    c.box(30, 140, 150, 54, "Image file or URL", kind="client", fs=11)
    c.box(30, 210, 150, 54, "Web page", kind="client", fs=11,
          sub="Chrome extension")
    c.center(105, 42, "INPUT", 10.5, bold=True, color=MUTED)

    # ingest
    c.box(215, 95, 150, 115, "Ingest and validate", kind="api", fs=11,
          sub="size cap, MIME sniff, SSRF guard, SHA-256 hash, de-duplication")
    c.center(290, 42, "API TIER", 10.5, bold=True, color=MUTED)

    # detector frames
    c.frame(400, 55, 300, 190, "Text pipeline")
    c.box(415, 85, 125, 48, "RoBERTa", kind="ml", fs=10.5, sub="supervised")
    c.box(560, 85, 125, 48, "Binoculars", kind="ml", fs=10.5, sub="zero-shot")
    c.box(415, 150, 270, 44, "Confusable fold + burstiness", kind="ml", fs=10.5,
          sub="defeats the homoglyph bypass")

    c.frame(400, 265, 300, 190, "Image pipeline")
    c.box(415, 295, 125, 48, "EfficientNet-B4", kind="ml", fs=10.5, sub="fine-tuned CNN")
    c.box(560, 295, 125, 48, "UnivFD", kind="ml", fs=10.5, sub="frozen CLIP probe")
    c.box(415, 360, 270, 44, "Aspect-preserving resize", kind="ml", fs=10.5,
          sub="artefacts are not squashed away")
    c.center(550, 40, "DETECTION TIER  (two independent detectors per modality)",
             10.5, bold=True, color=MUTED)

    # combiner
    c.box(735, 170, 110, 170, "Learned\ncombiner", kind="accent", fs=11.5,
          sub="logistic stack fitted on validation only")

    # outputs
    c.box(880, 95, 100, 58, "Verdict", kind="api", fs=11,
          sub="AI / human / uncertain")
    c.box(880, 170, 100, 58, "Probability", kind="api", fs=11, sub="calibrated")
    c.box(880, 245, 100, 58, "Evidence", kind="api", fs=11,
          sub="heat-map, spans")
    c.box(880, 320, 100, 58, "History", kind="data", fs=11, sub="MongoDB")
    c.center(930, 68, "OUTPUT", 10.5, bold=True, color=MUTED)

    # wiring
    c.arrow((180, 97), (215, 130))
    c.arrow((180, 167), (215, 152))
    c.arrow((180, 237), (215, 175))
    c.arrow((365, 130), (400, 120), "text")
    c.arrow((365, 180), (400, 330), "image")
    c.arrow((700, 110), (735, 220))
    c.arrow((700, 320), (735, 290))
    c.arrow((845, 210), (880, 124))
    c.arrow((845, 225), (880, 199))
    c.arrow((845, 265), (880, 274))
    c.arrow((845, 290), (880, 349))

    c.center(500, 490,
             "Each modality is scored by two detectors that fail for different reasons; a logistic"
             " combiner fitted on the validation split alone turns the two scores into one calibrated"
             " probability.", 9.5, color=MUTED)
    c.center(500, 512,
             "Nothing in the detection tier is aware of users or storage, so detectors can be"
             " replaced without touching the API.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_rep_01_block.png")


# ------------------------------------------------------------------ Figure 8
def results():
    """Measured AUC-ROC per detector, in-distribution against unseen generators."""
    c = Canvas(980, 470)
    x0, y0, w, h = 90, 60, 620, 300      # plot area
    lo, hi = 0.0, 1.0

    def ypx(v):
        return y0 + h - (v - lo) / (hi - lo) * h

    # grid and axes
    for g in [0.0, 0.2, 0.4, 0.6, 0.8, 1.0]:
        yy = ypx(g)
        c.d.line([x0 * S, yy * S, (x0 + w) * S, yy * S],
                 fill=(226, 231, 239), width=max(1, int(1 * S)))
        c.text(x0 - 10, yy - 6, f"{g:.1f}", 9.5, color=MUTED, anchor="ra")
    c.d.line([x0 * S, y0 * S, x0 * S, (y0 + h) * S], fill=LINE, width=int(1.4 * S))
    c.d.line([x0 * S, (y0 + h) * S, (x0 + w) * S, (y0 + h) * S], fill=LINE, width=int(1.4 * S))
    c.text(28, y0 + h / 2 + 34, "AUC-ROC", 10.5, bold=True, color=INK)

    groups = [
        ("Text\nRoBERTa", (0.9996, "0.9996"), None),
        ("Text\nBinoculars", (0.872, "0.872"), None),
        ("Text\ncombiner", (1.000, "1.000"), (0.9991, "0.9991")),
        ("Image\nEffNet-B4", (0.996, "0.996"), (0.408, "0.408")),
        ("Image\nUnivFD", (0.979, "0.979"), (0.874, "0.874")),
        ("Image\ncombiner", (0.997, "0.997"), (0.706, "0.706")),
    ]
    gw = w / len(groups)
    bw = 34
    fill_a, edge_a = PALETTE["api"]
    fill_b, edge_b = PALETTE["accent"]
    for i, (name, ind, uns) in enumerate(groups):
        cx = x0 + gw * (i + 0.5)
        bars = [(ind, fill_a, edge_a)] + ([(uns, fill_b, edge_b)] if uns is not None else [])
        span = len(bars) * bw + (len(bars) - 1) * 8
        bx = cx - span / 2
        for (v, lbl), fl, eg in bars:
            c.d.rectangle([bx * S, ypx(v) * S, (bx + bw) * S, (y0 + h) * S],
                          fill=fl, outline=eg, width=max(1, int(1.4 * S)))
            c.center(bx + bw / 2, ypx(v) - 16, lbl, 9, bold=True)
            bx += bw + 8
        for j, ln in enumerate(name.split("\n")):
            c.center(cx, y0 + h + 10 + j * 13, ln, 9.5, bold=(j == 0))

    # legend
    lx, ly = x0 + 20, y0 - 34
    c.d.rectangle([lx * S, ly * S, (lx + 18) * S, (ly + 12) * S],
                  fill=fill_a, outline=edge_a, width=max(1, int(1.3 * S)))
    c.text(lx + 25, ly - 1, "In-distribution test split", 9.5)
    c.d.rectangle([(lx + 210) * S, ly * S, (lx + 228) * S, (ly + 12) * S],
                  fill=fill_b, outline=edge_b, width=max(1, int(1.3 * S)))
    c.text(lx + 235, ly - 1, "Held-out / unseen generators", 9.5)

    c.note(740, 60, 215, 150,
           "The image combiner scores 0.706 on generators it has never seen - below UnivFD alone "
           "at 0.874. EfficientNet-B4 collapses from 0.996 to 0.408 because it learned one "
           "generator's fingerprint rather than 'AI-ness'. This is the project's principal "
           "negative result.")
    c.center(490, 440,
             "Text held-out figures are for unseen generators; the text combiner holds at 0.9991."
             "  Source: ml/artifacts/reports/RESULTS.md.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_rep_02_results.png")


# ------------------------------------------------------------------ Figure 9
def gantt():
    """FYP-I completed work and the FYP-II plan."""
    c = Canvas(1000, 600)
    lx, x0, y0 = 24, 300, 86
    weeks = 32
    colw = (955 - x0) / weeks
    rowh = 22

    def wx(week):
        return x0 + week * colw

    # month scale: FYP-I weeks 1-16, FYP-II weeks 17-32
    c.d.rectangle([x0 * S, (y0 - 40) * S, (x0 + weeks * colw) * S, (y0 - 22) * S],
                  fill=(238, 243, 252), outline=(190, 203, 224), width=max(1, int(1.2 * S)))
    c.center(wx(8), y0 - 37, "FYP-I  (completed)", 10, bold=True)
    c.d.line([wx(16) * S, (y0 - 40) * S, wx(16) * S, (y0 - 22) * S],
             fill=(150, 165, 190), width=int(1.4 * S))
    c.center(wx(24), y0 - 37, "FYP-II  (planned)", 10, bold=True)
    for wk in range(0, weeks, 2):
        c.d.line([wx(wk) * S, (y0 - 18) * S, wx(wk) * S, (y0 + 20 * rowh) * S],
                 fill=(233, 237, 244), width=max(1, int(1 * S)))
        c.center(wx(wk) + colw / 2, y0 - 17, str(wk + 1), 8.5, color=MUTED)

    tasks = [
        ("Problem study and literature review", 0, 3, 0),
        ("Proposal and scope approval", 2, 2, 0),
        ("Dataset acquisition (HC3, RAID, CIFAKE, GenImage)", 3, 3, 0),
        ("Group-wise splitting and preprocessing", 5, 2, 0),
        ("Text detector A - RoBERTa fine-tune", 6, 3, 0),
        ("Text detector B - Binoculars integration", 7, 2, 0),
        ("Image detector A - EfficientNet-B4", 8, 3, 0),
        ("Image detector B - UnivFD CLIP probe", 9, 2, 0),
        ("Combiner fitting and calibration", 11, 2, 0),
        ("Adversarial evaluation; homoglyph defence", 12, 2, 0),
        ("Cross-generator evaluation", 13, 2, 0),
        ("API, database and inference service", 7, 6, 0),
        ("Web client and Chrome extension", 11, 4, 0),
        ("SRS, SDS and final report", 14, 2, 0),
        ("Calibration-generator protocol and refit", 16, 3, 1),
        ("Out-of-distribution gating for images", 18, 3, 1),
        ("Video and deepfake detection module", 19, 6, 1),
        ("System, integration and acceptance testing", 24, 3, 1),
        ("Deployment, containerisation and hardening", 26, 3, 1),
        ("Final evaluation, documentation and defence", 28, 4, 1),
    ]
    fill_a, edge_a = PALETTE["api"]
    fill_b, edge_b = PALETTE["ml"]
    for i, (name, start, dur, phase) in enumerate(tasks):
        yy = y0 + i * rowh
        if i % 2 == 0:
            c.d.rectangle([lx * S, (yy - 2) * S, (x0 + weeks * colw) * S, (yy + rowh - 4) * S],
                          fill=(250, 251, 253))
        c.text(lx + 4, yy + 2, name, 9.5)
        fl, eg = (fill_a, edge_a) if phase == 0 else (fill_b, edge_b)
        c.d.rounded_rectangle([wx(start) * S, (yy + 1) * S, wx(start + dur) * S, (yy + rowh - 7) * S],
                              radius=4 * S, fill=fl, outline=eg, width=max(1, int(1.3 * S)))

    yb = y0 + len(tasks) * rowh + 14
    c.d.rounded_rectangle([x0 * S, yb * S, (x0 + 18) * S, (yb + 11) * S], radius=3 * S,
                          fill=fill_a, outline=edge_a, width=max(1, int(1.2 * S)))
    c.text(x0 + 25, yb - 2, "Completed in FYP-I", 9.5)
    c.d.rounded_rectangle([(x0 + 180) * S, yb * S, (x0 + 198) * S, (yb + 11) * S], radius=3 * S,
                          fill=fill_b, outline=edge_b, width=max(1, int(1.2 * S)))
    c.text(x0 + 205, yb - 2, "Planned for FYP-II", 9.5)
    c.text(lx + 4, yb - 2, "Week number along the top axis", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_rep_03_gantt.png")


if __name__ == "__main__":
    for fn in (block, results, gantt):
        print("wrote", fn())
