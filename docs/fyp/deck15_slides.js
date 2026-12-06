/**
 * The three slides that differ in the 15-slide cut of the progress deck.
 *
 * Reaching 15 from 21 drops the three section dividers (pure structure, no
 * content) and merges three pairs of slides rather than deleting any finding:
 *
 *   "Why one detector is not enough" + "The detector pairs"  -> approach()
 *   the de-duplication box            + "Keeping it honest"  -> honestBox()
 *   "What does not work yet"          + "Phase II"           -> limitsAndNext()
 *
 * Everything else is the long deck's slide, unchanged.
 */
module.exports = function slides(K) {
  const { pres, C, HEX, card, badge, T, newSlide } = K;

  /* ---- merged: why two detectors, and which two ------------------------ */
  function approach() {
    const s = newSlide({ masterName: "CONTENT", sectionTitle: "System" });
    s.addText("The approach: two detectors per modality", { placeholder: "title" });
    s.addText("A supervised model fails and a generalist model fails, but not on the same inputs",
              { placeholder: "subtitle" });

    // the failure mode, compressed into one dark band
    card(s, 0.62, 1.66, 12.09, 1.16, { fill: C.text1, line: C.text1, shadow: false });
    const why = [
      ["Supervised detectors overfit", "Our EfficientNet: 0.996 AUC on test, 0.408 on generators held out of training."],
      ["Zero-shot detectors are blunt", "Binoculars generalises but reaches only 0.872 AUC on text used alone."],
      ["Their errors do not coincide", "That is the opening a combiner exploits: it degrades instead of collapsing."],
    ];
    why.forEach(([h, b], i) => {
      const x = 0.95 + i * 3.95;
      badge(s, x, 1.86, String(i + 1), C.accent1, 0.3);
      T(s, h, { x: x + 0.4, y: 1.85, w: 3.4, h: 0.26, fontSize: 12, bold: true,
                color: "FFFFFF" });
      T(s, b, { x: x + 0.4, y: 2.11, w: 3.45, h: 0.6, fontSize: 10, color: HEX.accent5,
                lineSpacingMultiple: 1.1 });
    });

    // the two pairs
    const panel = (x, heading, tint, items, third) => {
      card(s, x, 2.98, 5.95, 3.26);
      s.addShape(pres.ShapeType.rect, { x, y: 2.98, w: 5.95, h: 0.09,
        fill: { color: tint }, line: { color: tint, width: 0 }, objectName: `ph-${x}` });
      T(s, heading, { x: x + 0.3, y: 3.2, w: 5.3, h: 0.34, fontSize: 18, bold: true,
                      color: C.text1, fontFace: "Cambria" });
      items.forEach(([n, role, d], i) => {
        const y = 3.66 + i * 0.96;
        badge(s, x + 0.3, y + 0.03, role, tint, 0.34);
        T(s, n, { x: x + 0.76, y, w: 4.9, h: 0.26, fontSize: 12.5, bold: true, color: C.text1 });
        T(s, d, { x: x + 0.76, y: y + 0.25, w: 4.95, h: 0.62, fontSize: 10.5, color: C.text2,
                  lineSpacingMultiple: 1.1 });
      });
      T(s, third, { x: x + 0.3, y: 5.62, w: 5.35, h: 0.52, fontSize: 10, color: C.text2,
                    italic: true, lineSpacingMultiple: 1.08 });
    };

    panel(0.62, "Text", C.accent4, [
      ["RoBERTa, fine-tuned", "A", "Supervised. Fine-tuned from roberta-base-openai-detector on our corpus — the piece we actually trained."],
      ["Binoculars", "B", "Zero-shot. A cross-perplexity ratio between Qwen2.5-0.5B and its Instruct sibling. No training data, no generator bias."],
    ], "Burstiness — the variance of sentence-level perplexity — is fed to the combiner as a third feature.");

    panel(6.76, "Image", C.accent1, [
      ["EfficientNet-B4", "A", "Supervised. ~19M trainable parameters on a timm backbone. Learns generator fingerprints from pixels."],
      ["UnivFD probe", "B", "A linear probe — 769 weights — on a frozen CLIP ViT-L/14. Almost nothing to overfit with, so it travels."],
    ], "Grad-CAM over the EfficientNet produces the heat-map the user sees with every image verdict.");

    card(s, 0.62, 6.38, 12.09, 0.5, { fill: C.accent1, line: C.accent1, shadow: false });
    T(s, [
      { text: "Combiner   ", options: { bold: true } },
      { text: "Logistic regression over the two scores, fitted on the validation split only. Abstention band 0.2 – 0.5: inside it the system says “uncertain” rather than guessing.", options: {} },
    ], { x: 1.0, y: 6.49, w: 11.4, h: 0.3, fontSize: 11, color: "FFFFFF" });

    s.addNotes(
      "This one slide carries the whole design rationale. Along the top: a supervised detector " +
      "is excellent on generators it has seen and can be worse than random on ones it has not " +
      "— we measured 0.408, which means actively anti-correlated, not merely uninformed. " +
      "A zero-shot detector generalises but is blunt. Their errors are different errors, which " +
      "is what makes combining them worth doing. " +
      "Below that, the two pairs. Each modality gets one model we trained and one we did not. " +
      "Note the UnivFD probe is 769 weights on frozen CLIP features — deliberately tiny, " +
      "because there is then almost nothing in it to overfit. " +
      "And note the abstention band at the bottom: between 0.2 and 0.5 the system declines to " +
      "call it, which matters more for deployment than another point of accuracy."
    );
  }

  /* ---- merged: the de-duplication finding + the split discipline -------- */
  function honestBox(s) {
    card(s, 6.35, 4.26, 6.36, 2.04, { fill: C.text1, line: C.text1 });
    T(s, "KEEPING THE EVALUATION HONEST", { x: 6.68, y: 4.4, w: 5.8, h: 0.24,
      fontSize: 9.5, bold: true, charSpacing: 1.5, color: HEX.accent2 });
    const pts = [
      ["148,975 collected → 100,722 used.", "48,253 exact duplicates removed by SHA-256; many spanned the train and evaluation sets."],
      ["Group-wise splits.", "Items sharing a source are assigned as a group, so near-duplicates never straddle the line."],
      ["Four generators held out entirely.", "They appear only at evaluation. This is the split that exposed the 0.408 result."],
      ["Combiner fitted on VAL only.", "It never sees test data; coefficients are frozen before any test number is produced."],
    ];
    pts.forEach(([h, b], i) => {
      const y = 4.68 + i * 0.37;
      s.addShape(pres.ShapeType.ellipse, { x: 6.7, y: y + 0.06, w: 0.08, h: 0.08,
        fill: { color: HEX.accent1 }, line: { color: HEX.accent1, width: 0 },
        objectName: `hdot-${i}` });
      T(s, [{ text: h + "  ", options: { bold: true, color: "FFFFFF" } },
            { text: b, options: { color: HEX.accent5 } }],
        { x: 6.9, y: y - 0.02, w: 5.6, h: 0.34, fontSize: 9.5, lineSpacingMultiple: 1.05 });
    });
  }

  /* ---- merged: each limitation, and what phase II does about it --------- */
  function limitsAndNext() {
    const s = newSlide({ masterName: "CONTENT_DARK", sectionTitle: "Live testing" });
    s.addText("What does not work yet — and phase II", { placeholder: "title" });
    s.addText("Every limitation stated plainly, paired with the work that answers it",
              { placeholder: "subtitle" });

    T(s, "LIMITATION", { x: 0.95, y: 1.72, w: 5.4, h: 0.24, fontSize: 9.5, bold: true,
      charSpacing: 1.6, color: HEX.accent6, isTextBox: true, margin: 0 });
    T(s, "WHAT PHASE II DOES", { x: 7.0, y: 1.72, w: 5.4, h: 0.24, fontSize: 9.5, bold: true,
      charSpacing: 1.6, color: HEX.accent1, isTextBox: true, margin: 0 });

    const rows = [
      ["Combiner weights are generator-bound",
       "On unseen generators the combiner scores 0.706 — below the 0.874 of the UnivFD probe alone. The weights inherit the training generators' bias.",
       "Generator-disjoint combiner fitting",
       "Refit both combiners on a split that holds generators out, targeting this result directly."],
      ["A fixed threshold does not survive resizing",
       "At 50% resolution AUC holds at 0.928 but F1 falls to 0.292. The ranking is intact; the operating point is not.",
       "Degradation-aware thresholds",
       "Detect the degradation class at inference time and select the matching operating point."],
      ["Text combiner is a version behind",
       "The service runs text detector v1.2.0 against a combiner fitted for v1.1.0. Reported numbers are for the matched pair.",
       "Refit against v1.2.0",
       "A short job, and the first one scheduled."],
      ["Evaluated on public corpora only",
       "RAID, HC3, CIFAKE and GenImage. No in-the-wild distribution, and no generator released after those sets were built.",
       "In-the-wild evaluation set",
       "Collect and label content from live platforms, including newer generators."],
    ];
    rows.forEach(([lh, lb, rh, rb], i) => {
      const y = 2.04 + i * 1.08;
      card(s, 0.62, y, 5.95, 0.98, { fill: C.text2, line: C.text2, shadow: false });
      card(s, 6.76, y, 5.95, 0.98, { fill: C.text2, line: C.text2, shadow: false });
      s.addShape(pres.ShapeType.rect, { x: 0.62, y, w: 0.07, h: 0.98,
        fill: { color: HEX.accent6 }, line: { color: HEX.accent6, width: 0 },
        objectName: `le-${i}` });
      s.addShape(pres.ShapeType.rect, { x: 6.76, y, w: 0.07, h: 0.98,
        fill: { color: HEX.accent1 }, line: { color: HEX.accent1, width: 0 },
        objectName: `re-${i}` });
      T(s, lh, { x: 0.9, y: y + 0.12, w: 5.5, h: 0.26, fontSize: 12.5, bold: true,
                 color: "FFFFFF" });
      T(s, lb, { x: 0.9, y: y + 0.38, w: 5.55, h: 0.56, fontSize: 9.5, color: HEX.accent5,
                 lineSpacingMultiple: 1.08 });
      T(s, rh, { x: 7.04, y: y + 0.12, w: 5.5, h: 0.26, fontSize: 12.5, bold: true,
                 color: HEX.accent1 });
      T(s, rb, { x: 7.04, y: y + 0.38, w: 5.55, h: 0.56, fontSize: 9.5, color: HEX.accent5,
                 lineSpacingMultiple: 1.08 });
    });

    T(s, [
      { text: "Plus video detection  ", options: { bold: true, color: "FFFFFF" } },
      { text: "— the headline phase II addition, scoped there from the outset. Frame-level scoring with temporal aggregation, reusing the image detector pair as the per-frame backbone.",
        options: { color: HEX.accent5 } },
    ], { x: 0.62, y: 6.42, w: 12.09, h: 0.3, fontSize: 11, align: "center",
         isTextBox: true, margin: 0 });

    s.addNotes(
      "We would rather you hear the limitations from us, so each one is here next to the work " +
      "that answers it. " +
      "First, the combiner inherits generator bias from its fitting data — on unseen " +
      "generators it underperforms the CLIP probe used alone. Phase II refits it on a " +
      "generator-disjoint split. " +
      "Second, the resize threshold collapse: AUC holds but F1 falls to 0.292, so phase II " +
      "makes the operating point degradation-aware. " +
      "Third, the text combiner is a version behind the detector it is paired with; that is a " +
      "short refit and it is first in the queue. " +
      "Fourth, everything here is public benchmark data, so phase II builds an in-the-wild set. " +
      "And video, which was always scoped to phase II, reuses the image pair per frame rather " +
      "than starting over. " +
      "The honest summary: this is a triage tool with a human in the loop, not an oracle — " +
      "which is exactly why the abstention band is in the design."
    );
  }

  return { approach, honestBox, limitsAndNext };
};
