/**
 * FYP-I progress presentation for the AI Content Detection Platform.
 *
 *   node docs/fyp/deck.js
 *
 * Every number in this deck comes from ml/artifacts (dataset parquets and the
 * evaluation reports) or from re-scoring the four demo images through the live
 * inference service on 6 December 2026. Nothing here is estimated.
 */
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(
  "C:/Users/noman/.claude/skills/synced/79f74899-1e8c-46ce-b4c5-ad84d634cc9e_f508047c-bcf0-4a05-802d-80be26c55f38/pptx/scripts/apply_theme.js"
);

const FIG = path.join(__dirname, "figures");
const SET = path.join(FIG, "testset");
const OUT = path.join(__dirname, "out", "FYP-I_Progress_Presentation.pptx");

const SUP = "Dr. Shahbaz Siddiqui";
const COSUP = "Dr. Ghufran Ahmed";
const TEAM = [
  ["Bilal Qadri", "22K-5106"],
  ["Muhammad Haris", "22K-5064"],
  ["Muneer Ahmed Babar", "21I-1179"],
];

/* ------------------------------------------------------------------ theme */
const THEME = {
  name: "Detection Signal",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "0E1428", // ink navy — dominant on dark slides
    lt1: "FFFFFF",
    dk2: "1E2A4A", // slate navy — card fills on dark
    lt2: "F2F5FB", // paper — card fills on light
    accent1: "17B8A6", // signal teal — the sharp accent
    accent2: "E8912D", // amber — the "AI-generated" verdict
    accent3: "2E9E6B", // green — the "human" verdict
    accent4: "4F5BD5", // indigo — secondary data series
    accent5: "7C8AA5", // muted slate — labels, rules
    accent6: "C8402F", // red — failures and limits
    hlink: "17B8A6",
    folHlink: "7C8AA5",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.author = "Bilal Qadri, Muhammad Haris, Muneer Ahmed Babar";
pres.company = "National University of Computer and Emerging Sciences";
pres.subject = "FYP-I Progress Review";
pres.title = "AI Content Detection Platform";

const C = pres.SchemeColor;
const W = 13.33;
const FOOT = "AI Content Detection Platform  ·  FYP-I Progress Review";

/* ---------------------------------------------------------------- layouts */
pres.defineSlideMaster({
  title: "TITLE_DARK",
  background: { color: C.text1 },
  objects: [
    { rect: { x: 0, y: 0, w: W, h: 7.5, options: { fill: { color: HEX.dk1 } } } },
    // the motif: a teal signal arc, quiet, behind the type
    {
      placeholder: {
        options: { name: "title", type: "title", x: 0.95, y: 2.0, w: 9.6, h: 1.5,
                   fontSize: 44, bold: true, color: C.background1, valign: "bottom",
                   align: "left" },
        text: " ",
      },
    },
    {
      placeholder: {
        options: { name: "subtitle", type: "body", x: 0.95, y: 3.6, w: 9.6, h: 0.75,
                   fontSize: 19, color: C.accent1, valign: "top" },
        text: " ",
      },
    },
    {
      placeholder: {
        options: { name: "body", type: "body", x: 0.95, y: 5.85, w: 11.4, h: 1.3,
                   fontSize: 12.5, color: C.accent5, valign: "top" },
        text: " ",
      },
    },
  ],
});

pres.defineSlideMaster({
  title: "DIVIDER",
  background: { color: C.text1 },
  objects: [
    { rect: { x: 0, y: 0, w: W, h: 7.5, options: { fill: { color: HEX.dk1 } } } },
    {
      placeholder: {
        options: { name: "title", type: "title", x: 1.1, y: 3.0, w: 10.5, h: 1.1,
                   fontSize: 38, bold: true, color: C.background1, valign: "bottom",
                   align: "left" },
        text: " ",
      },
    },
    {
      placeholder: {
        options: { name: "body", type: "body", x: 1.1, y: 4.3, w: 10.0, h: 0.9,
                   fontSize: 16, color: C.accent5, valign: "top" },
        text: " ",
      },
    },
  ],
  slideNumber: { x: 12.5, y: 6.95, fontSize: 10, color: HEX.accent5, fontFace: "Calibri" },
});

pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background1 },
  objects: [
    {
      placeholder: {
        options: { name: "title", type: "title", x: 0.62, y: 0.38, w: 12.1, h: 0.62,
                   fontSize: 27, bold: true, color: C.text1, valign: "middle",
                   align: "left" },
        text: " ",
      },
    },
    {
      placeholder: {
        options: { name: "subtitle", type: "body", x: 0.64, y: 1.0, w: 12.1, h: 0.42,
                   fontSize: 13.5, color: C.accent5, valign: "top" },
        text: " ",
      },
    },
    {
      placeholder: {
        options: { name: "body", type: "body", x: 0.62, y: 1.6, w: 12.1, h: 5.0,
                   fontSize: 15, color: C.text1, valign: "top" },
        text: " ",
      },
    },
    { text: { text: FOOT, options: { x: 0.62, y: 6.92, w: 9, h: 0.3, fontSize: 9.5,
                                     color: HEX.accent5, fontFace: "Calibri" } } },
  ],
  slideNumber: { x: 12.45, y: 6.92, fontSize: 9.5, color: HEX.accent5, fontFace: "Calibri" },
});

pres.defineSlideMaster({
  title: "CONTENT_DARK",
  background: { color: C.text1 },
  objects: [
    { rect: { x: 0, y: 0, w: W, h: 7.5, options: { fill: { color: HEX.dk1 } } } },
    {
      placeholder: {
        options: { name: "title", type: "title", x: 0.62, y: 0.38, w: 12.1, h: 0.62,
                   fontSize: 27, bold: true, color: C.background1, valign: "middle",
                   align: "left" },
        text: " ",
      },
    },
    {
      placeholder: {
        options: { name: "subtitle", type: "body", x: 0.64, y: 1.0, w: 12.1, h: 0.42,
                   fontSize: 13.5, color: C.accent5, valign: "top" },
        text: " ",
      },
    },
    {
      placeholder: {
        options: { name: "body", type: "body", x: 0.62, y: 1.6, w: 12.1, h: 5.0,
                   fontSize: 15, color: C.background1, valign: "top" },
        text: " ",
      },
    },
    { text: { text: FOOT, options: { x: 0.62, y: 6.92, w: 9, h: 0.3, fontSize: 9.5,
                                     color: HEX.accent5, fontFace: "Calibri" } } },
  ],
  slideNumber: { x: 12.45, y: 6.92, fontSize: 9.5, color: HEX.accent5, fontFace: "Calibri" },
});

/* ------------------------------------------------------------- composition */
const MARK = { CONTENT: true, CONTENT_DARK: true };
/** addSlide, plus the teal accent mark the layouts cannot carry. */
const newSlide = (opts) => {
  const s = pres.addSlide(opts);
  if (MARK[opts.masterName])
    s.addShape(pres.ShapeType.rect, { x: 0.62, y: 0.28, w: 0.42, h: 0.045,
      fill: { color: HEX.accent1 }, line: { color: HEX.accent1, width: 0 },
      objectName: "accent-mark" });
  // the divider slides already carry the numbered badge as their motif
  if (opts.masterName === "TITLE_DARK")
    s.addShape(pres.ShapeType.rect, { x: 0.95, y: 5.58, w: 2.4, h: 0.035,
      fill: { color: HEX.accent1 }, line: { color: HEX.accent1, width: 0 },
      objectName: "accent-rule" });
  return s;
};
let N = 0;
const card = (s, x, y, w, h, opts = {}) =>
  s.addShape(pres.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.07,
    fill: { color: opts.fill || C.background2 },
    line: { color: opts.line || C.background2, width: opts.lineW || 0.75 },
    shadow: opts.shadow === false ? undefined
      : { type: "outer", angle: 90, blur: 7, offset: 0.035, color: "8A97AE", opacity: 0.22 },
    objectName: `card-${++N}`,
  });

/** A small filled circle carrying a number or a short glyph. */
const badge = (s, x, y, txt, color = C.accent1, d = 0.42) =>
  s.addText(txt, {
    shape: pres.ShapeType.ellipse, x, y, w: d, h: d,
    fill: { color }, color: "FFFFFF", fontSize: d > 0.5 ? 15 : 12.5, bold: true,
    align: "center", valign: "middle", margin: 0, objectName: `badge-${++N}`,
  });

const T = (s, txt, o) => s.addText(txt, Object.assign({ isTextBox: true, margin: 0 }, o));

/* ============================================================ 1. TITLE */
pres.addSection({ title: "Opening" });
{
  const s = newSlide({ masterName: "TITLE_DARK", sectionTitle: "Opening" });
  if (fs.existsSync(path.join(FIG, "nu_logo.png")))
    s.addImage({ path: path.join(FIG, "nu_logo.png"), x: 11.25, y: 0.75, w: 1.2, h: 1.17,
                 objectName: "crest" });

  T(s, "FINAL YEAR PROJECT  ·  PHASE I", { x: 0.95, y: 1.45, w: 8, h: 0.3,
    fontSize: 12.5, bold: true, charSpacing: 2.6, color: HEX.accent1 });
  s.addText("AI Content Detection Platform", { placeholder: "title" });
  s.addText("Detecting AI-generated text and images, with evidence", { placeholder: "subtitle" });

  T(s, "Progress Review  ·  December 2026", { x: 0.95, y: 4.55, w: 8, h: 0.3,
    fontSize: 13, color: HEX.accent5 });

  // team row, three columns above the rule
  TEAM.forEach(([n, r], i) => {
    const x = 0.95 + i * 2.75;
    T(s, n, { x, y: 5.95, w: 2.6, h: 0.26, fontSize: 13, bold: true, color: "FFFFFF" });
    T(s, r, { x, y: 6.2, w: 2.6, h: 0.24, fontSize: 11, color: HEX.accent5 });
  });
  T(s, [
    { text: "Supervisor  ", options: { color: HEX.accent5 } },
    { text: SUP, options: { color: "FFFFFF", bold: true } },
    { text: "        Co-Supervisor  ", options: { color: HEX.accent5 } },
    { text: COSUP, options: { color: "FFFFFF", bold: true } },
  ], { x: 0.95, y: 6.72, w: 11.4, h: 0.3, fontSize: 12 });

  s.addNotes(
    "Good morning. We are presenting phase one of the AI Content Detection Platform. " +
    "The system takes a piece of text or an image and returns a verdict — human-written or " +
    "AI-generated — together with the evidence behind that verdict. " +
    "Everything in this deck is measured on our own data; no number is an estimate."
  );
}

/* ============================================ 2. EXECUTIVE SUMMARY */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Opening" });
  s.addText("Where we are", { placeholder: "title" });
  s.addText("Phase I closes with a trained, measured and deployed end-to-end system",
            { placeholder: "subtitle" });

  const stats = [
    ["277,817", "labelled items ingested", "177,095 text  ·  100,722 images", C.accent1],
    ["4", "detectors trained", "2 per modality, 2 combiners fitted", C.accent4],
    ["0.997", "ensemble AUC on image test", "text ensemble reaches 1.000", C.accent3],
    ["4", "services running", "web · API · inference · extension", C.accent2],
  ];
  stats.forEach(([big, lab, sub, col], i) => {
    const x = 0.62 + i * 3.11, w = 2.88;
    card(s, x, 1.75, w, 2.0);
    T(s, big, { x: x + 0.22, y: 1.95, w: w - 0.44, h: 0.72, fontSize: 40, bold: true,
                color: col, fontFace: "Cambria" });
    T(s, lab, { x: x + 0.22, y: 2.72, w: w - 0.44, h: 0.3, fontSize: 13.5, bold: true,
                color: C.text1 });
    T(s, sub, { x: x + 0.22, y: 3.04, w: w - 0.44, h: 0.5, fontSize: 11, color: C.text2 });
  });

  card(s, 0.62, 4.0, 12.09, 2.52, { fill: C.text1, line: C.text1 });
  T(s, "What phase I set out to prove", { x: 1.0, y: 4.22, w: 11, h: 0.3,
    fontSize: 12, bold: true, charSpacing: 1.8, color: HEX.accent1 });
  const proofs = [
    ["Two weak signals beat one strong one.", "Each modality runs two independent detectors whose errors do not overlap; a logistic combiner fitted on validation data only decides the verdict."],
    ["The gains are from our fine-tuning, not the stock weights.", "Measured against the unmodified public checkpoint: AUC 0.841 \u2192 0.999 on test, 0.647 \u2192 0.999 on unseen generators."],
    ["It survives deliberate evasion.", "A homoglyph attack dropped recall to 0.035; a Unicode fold in the tokeniser restored it to 1.000."],
  ];
  proofs.forEach(([h, b], i) => {
    const y = 4.66 + i * 0.6;
    badge(s, 1.0, y, String(i + 1), C.accent1, 0.34);
    T(s, [{ text: h + "  ", options: { bold: true, color: "FFFFFF" } },
          { text: b, options: { color: HEX.accent5 } }],
      { x: 1.48, y: y - 0.02, w: 10.9, h: 0.55, fontSize: 11.5 });
  });

  s.addNotes(
    "Four numbers summarise the phase. We ingested 277,817 labelled items. We trained four " +
    "detectors — two for text, two for images — and fitted a combiner over each pair. " +
    "The image ensemble reaches 0.997 AUC on held-out test data and the text ensemble 1.000. " +
    "And the whole thing runs: a React front end, a Node API, a Flask inference service and a " +
    "Chrome extension. The three claims at the bottom are what the rest of the deck evidences."
  );
}

/* ============================================ 3. THE PROBLEM */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Opening" });
  s.addText("Why a single detector is not enough", { placeholder: "title" });
  s.addText("The failure mode we designed around", { placeholder: "subtitle" });

  const cols = [
    ["Detectors overfit their training generators", C.accent6,
     "A supervised detector learns the fingerprints of the models it saw. Our EfficientNet reaches 0.996 AUC on test images and collapses to 0.408 — worse than a coin toss — on four generators held out of training."],
    ["Zero-shot detectors generalise but are blunt", C.accent2,
     "Binoculars needs no training data and holds up across generators, but on its own it reaches only 0.872 AUC on text. Used alone it would clear far too much AI content."],
    ["Their mistakes do not coincide", C.accent3,
     "That is the opening. Where the supervised model is confident the zero-shot one is weak, and the reverse. A combiner over both is stronger than either, and degrades instead of collapsing."],
  ];
  cols.forEach(([h, col, b], i) => {
    const x = 0.62 + i * 4.14, w = 3.9;
    card(s, x, 1.75, w, 3.5);
    s.addShape(pres.ShapeType.rect, { x, y: 1.75, w, h: 0.09, fill: { color: col },
                                      line: { color: col, width: 0 }, objectName: `cap-${i}` });
    badge(s, x + 0.28, 2.1, String(i + 1), col, 0.4);
    T(s, h, { x: x + 0.28, y: 2.68, w: w - 0.56, h: 0.8, fontSize: 15.5, bold: true,
              color: C.text1, fontFace: "Cambria" });
    T(s, b, { x: x + 0.28, y: 3.5, w: w - 0.56, h: 1.6, fontSize: 11.5, color: C.text2,
              lineSpacingMultiple: 1.12 });
  });

  card(s, 0.62, 5.48, 12.09, 0.95, { fill: C.accent1, line: C.accent1, shadow: false });
  T(s, "Design decision", { x: 1.0, y: 5.66, w: 2, h: 0.25, fontSize: 10.5, bold: true,
                            charSpacing: 1.6, color: "FFFFFF" });
  T(s, "Run two independent detectors per modality and let a logistic combiner, fitted on validation data only, " +
       "produce the verdict. Never fit the combiner on test data.",
    { x: 3.1, y: 5.64, w: 9.3, h: 0.6, fontSize: 13, color: "FFFFFF", bold: true });

  s.addNotes(
    "This slide is the reason the architecture looks the way it does. A supervised detector is " +
    "excellent on generators it has seen and can be worse than random on ones it has not — we " +
    "measured 0.408 AUC, which means it is actively anti-correlated. A zero-shot detector " +
    "generalises but is blunt. Crucially their errors are not the same errors, so combining them " +
    "recovers most of what each one loses. The combiner is fitted on validation only — fitting it " +
    "on test would make every number after this slide meaningless."
  );
}

/* ============================================ 4. ARCHITECTURE */
pres.addSection({ title: "System" });
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "System" });
  s.addText("The system end to end", { placeholder: "title" });
  s.addText("Five deployable units; the detector pair sits behind one inference service",
            { placeholder: "subtitle" });

  const f = path.join(FIG, "fig_rep_01_block.png");
  if (fs.existsSync(f)) s.addImage({ path: f, x: 0.62, y: 1.62, w: 8.5, h: 4.5,
                                     sizing: { type: "contain", w: 8.5, h: 4.5 },
                                     objectName: "block-diagram" });

  card(s, 9.35, 1.62, 3.36, 4.5);
  T(s, "THE PIECES", { x: 9.63, y: 1.85, w: 2.9, h: 0.26, fontSize: 10.5, bold: true,
                       charSpacing: 1.8, color: HEX.accent1 });
  const parts = [
    ["Web client", "React + Vite. Upload, verdict, evidence."],
    ["Chrome extension", "MV3. Scans the current page in place."],
    ["API service", "Node. Auth, submissions, job state."],
    ["Inference service", "Flask. Both detector pairs, GPU."],
    ["MongoDB + GridFS", "Media, results, TTL expiry."],
  ];
  parts.forEach(([h, b], i) => {
    const y = 2.22 + i * 0.76;
    s.addShape(pres.ShapeType.ellipse, { x: 9.63, y: y + 0.07, w: 0.11, h: 0.11,
      fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 },
      objectName: `dot-${i}` });
    T(s, h, { x: 9.88, y, w: 2.6, h: 0.26, fontSize: 12.5, bold: true, color: C.text1 });
    T(s, b, { x: 9.88, y: y + 0.26, w: 2.65, h: 0.42, fontSize: 10.5, color: C.text2 });
  });

  s.addNotes(
    "Five units. The web client and the Chrome extension are the two ways a user reaches the " +
    "system. The Node API owns authentication, submissions and job state; the Flask inference " +
    "service owns the models and is the only unit that needs a GPU. MongoDB with GridFS stores " +
    "the media and the results, with a TTL index that expires submissions automatically. " +
    "Note there is no message broker in this phase — the queue is an interface with an " +
    "in-process implementation, so a broker can be dropped in later without touching callers."
  );
}

/* ============================================ 5. PROGRESS */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "System" });
  s.addText("Progress to date", { placeholder: "title" });
  s.addText("What is complete, what is partial, and what is deferred to phase II",
            { placeholder: "subtitle" });

  const rows = [
    ["Data acquisition and cleaning", "done", "RAID + HC3 text, CIFAKE + GenImage images; de-duplicated by SHA-256"],
    ["Text detector A — RoBERTa fine-tune", "done", "Fine-tuned from roberta-base-openai-detector; v1.2.0 shipped"],
    ["Text detector B — Binoculars", "done", "Zero-shot, Qwen2.5-0.5B observer / Instruct performer"],
    ["Image detector A — EfficientNet-B4", "done", "~19M trainable parameters, timm backbone"],
    ["Image detector B — UnivFD probe", "done", "Frozen CLIP ViT-L/14 + 769-weight linear probe"],
    ["Ensemble combiners", "done", "Logistic, fitted on VAL only, folded back to raw features"],
    ["Evaluation suite", "done", "Cross-generator, adversarial and degradation runs"],
    ["Platform — web, API, inference, extension", "done", "Running end to end with Grad-CAM evidence"],
    ["Text combiner retrain against v1.2.0", "partial", "Service pairs the v1.2.0 detector with the v1.1.0 combiner"],
    ["Video detection", "phase II", "Out of scope for FYP-I by agreement"],
  ];
  const col = { done: C.accent3, partial: C.accent2, "phase II": C.accent5 };
  const lab = { done: "COMPLETE", partial: "PARTIAL", "phase II": "FYP-II" };

  rows.forEach(([what, st, note], i) => {
    const y = 1.68 + i * 0.5;
    if (i % 2 === 0)
      s.addShape(pres.ShapeType.rect, { x: 0.62, y, w: 12.09, h: 0.46,
        fill: { color: C.background2 }, line: { color: C.background2, width: 0 },
        objectName: `zebra-${i}` });
    s.addShape(pres.ShapeType.roundRect, { x: 0.78, y: y + 0.1, w: 1.08, h: 0.26,
      rectRadius: 0.13, fill: { color: col[st] }, line: { color: col[st], width: 0 },
      objectName: `pill-${i}` });
    T(s, lab[st], { x: 0.78, y: y + 0.12, w: 1.08, h: 0.22, fontSize: 8, bold: true,
                    color: "FFFFFF", align: "center", charSpacing: 0.4 });
    T(s, what, { x: 2.0, y: y + 0.1, w: 4.5, h: 0.28, fontSize: 12.5, bold: true,
                 color: C.text1 });
    T(s, note, { x: 6.6, y: y + 0.11, w: 6.0, h: 0.28, fontSize: 11, color: C.text2 });
  });

  s.addNotes(
    "Eight of ten workstreams are complete. Two are not, and we are stating both plainly. " +
    "The text combiner was fitted against detector version 1.1.0 and we have since shipped " +
    "detector 1.2.0, so the running service pairs a new detector with an older combiner — the " +
    "numbers we report are for the matched pair, and refitting is a short job. " +
    "Video detection was agreed as phase II scope from the start."
  );
}

/* ============================================ 6. APPROACH */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "System" });
  s.addText("The detector pairs", { placeholder: "title" });
  s.addText("One supervised model and one generalist per modality, combined logistically",
            { placeholder: "subtitle" });

  const panel = (x, heading, tint, items, third) => {
    card(s, x, 1.72, 5.95, 4.0);
    s.addShape(pres.ShapeType.rect, { x, y: 1.72, w: 5.95, h: 0.09,
      fill: { color: tint }, line: { color: tint, width: 0 }, objectName: `ph-${x}` });
    T(s, heading, { x: x + 0.3, y: 2.0, w: 5.3, h: 0.36, fontSize: 19, bold: true,
                    color: C.text1, fontFace: "Cambria" });
    items.forEach(([n, role, d], i) => {
      const y = 2.52 + i * 1.0;
      badge(s, x + 0.3, y + 0.04, role, tint, 0.36);
      T(s, n, { x: x + 0.78, y, w: 4.9, h: 0.26, fontSize: 13, bold: true, color: C.text1 });
      T(s, d, { x: x + 0.78, y: y + 0.26, w: 4.9, h: 0.6, fontSize: 11, color: C.text2,
                lineSpacingMultiple: 1.1 });
    });
    T(s, third, { x: x + 0.3, y: 4.62, w: 5.3, h: 0.95, fontSize: 11, color: C.text2,
                  italic: true, lineSpacingMultiple: 1.1 });
  };

  panel(0.62, "Text", C.accent4, [
    ["RoBERTa, fine-tuned", "A", "Supervised. Fine-tuned from roberta-base-openai-detector on our corpus. Strong in-distribution, and the piece we actually trained."],
    ["Binoculars", "B", "Zero-shot. A cross-perplexity ratio between Qwen2.5-0.5B and its Instruct sibling. No training data, no generator bias."],
  ], "A third feature — burstiness, the variance of sentence-level perplexity — is fed to the combiner alongside the two detector scores.");

  panel(6.76, "Image", C.accent1, [
    ["EfficientNet-B4", "A", "Supervised. ~19M trainable parameters on a timm backbone. Learns generator fingerprints directly from pixels."],
    ["UnivFD probe", "B", "A linear probe — 769 weights — on a frozen CLIP ViT-L/14. Almost nothing to overfit with, so it travels."],
  ], "Grad-CAM over the EfficientNet produces the heat-map the user sees, so every image verdict carries visible evidence.");

  card(s, 0.62, 5.92, 12.09, 0.6, { fill: C.text1, line: C.text1, shadow: false });
  T(s, [
    { text: "Combiner  ", options: { bold: true, color: HEX.accent1 } },
    { text: "Logistic regression over the two scores, fitted on the validation split only, then folded back into raw feature space so inference needs no scaler. Abstention band 0.2 – 0.5: below is human, above is AI, inside is \u201cuncertain\u201d rather than a guess.",
      options: { color: "FFFFFF" } },
  ], { x: 1.0, y: 6.04, w: 11.4, h: 0.4, fontSize: 11.5 });

  s.addNotes(
    "Each modality follows the same shape: one model we trained, one model we did not. " +
    "For text that is a fine-tuned RoBERTa and Binoculars, a zero-shot method that compares the " +
    "perplexity two different language models assign to the same passage. For images it is " +
    "EfficientNet-B4 against a 769-weight linear probe on frozen CLIP features. " +
    "The probe is deliberately tiny — with 769 weights there is almost nothing to overfit. " +
    "Note the abstention band: between 0.2 and 0.5 the system says it does not know, which " +
    "matters more than squeezing out another point of accuracy."
  );
}

/* ============================================ 7. DIVIDER — DATA */
pres.addSection({ title: "Dataset" });
{
  const s = newSlide({ masterName: "DIVIDER", sectionTitle: "Dataset" });
  badge(s, 1.1, 2.3, "01", C.accent1, 0.62);
  s.addText("The dataset", { placeholder: "title" });
  s.addText("277,817 labelled items, eleven text generators, five image generators, " +
            "and the splits that keep the numbers honest", { placeholder: "body" });
  s.addNotes("Now the data, which is where most of the phase went.");
}

/* ============================================ 8. TEXT DATA */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Dataset" });
  s.addText("Text corpus — 177,095 documents", { placeholder: "title" });
  s.addText("Two public sources, eleven generators, eleven attack types",
            { placeholder: "subtitle" });

  s.addChart(pres.ChartType.bar, [{
    name: "Documents",
    labels: ["human", "chatgpt", "llama-chat", "mistral", "mistral-chat", "gpt4",
             "gpt3", "gpt2", "mpt", "cohere-chat", "cohere", "mpt-chat"],
    values: [76807, 35319, 9423, 9153, 9143, 9071, 8991, 8988, 8390, 611, 606, 593],
  }], {
    x: 0.62, y: 1.68, w: 6.5, h: 4.5, barDir: "bar",
    chartColors: [HEX.accent4], showTitle: true, title: "Documents by generator",
    titleFontFace: "+mn-lt", titleFontSize: 12, titleColor: HEX.accent5,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 8.5,
    dataLabelFontFace: "+mn-lt", dataLabelColor: HEX.accent5, dataLabelFormatCode: "#,##0",
    catAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 9.5, catAxisLabelColor: HEX.accent5,
    valAxisLabelFontFace: "+mn-lt", valAxisLabelFontSize: 9, valAxisLabelColor: HEX.accent5,
    valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
    showLegend: false, barGapWidthPct: 42, objectName: "text-gen-chart",
  });

  const facts = [
    ["Label balance", "100,288 AI  ·  76,807 human", "56.6% / 43.4% — close enough that accuracy is readable"],
    ["Sources", "RAID 104,747  ·  HC3 72,348", "Two independent corpora, different domains and styles"],
    ["Attacks applied", "59,217 attacked documents", "paraphrase, synonym, homoglyph, zero-width space, upper/lower, article deletion and five more"],
    ["Splits", "train 80,744  ·  val 17,479  ·  test 17,845", "plus heldout 1,810 and a dedicated attacked split of 59,217"],
  ];
  facts.forEach(([h, big, sub], i) => {
    const y = 1.68 + i * 1.16;
    card(s, 7.35, y, 5.36, 1.05);
    T(s, h.toUpperCase(), { x: 7.6, y: y + 0.12, w: 4.9, h: 0.22, fontSize: 9,
                            bold: true, charSpacing: 1.4, color: HEX.accent5 });
    T(s, big, { x: 7.6, y: y + 0.34, w: 4.9, h: 0.28, fontSize: 14.5, bold: true,
                color: C.accent4 });
    T(s, sub, { x: 7.6, y: y + 0.63, w: 4.9, h: 0.36, fontSize: 10, color: C.text2 });
  });

  s.addNotes(
    "177,095 text documents. The long tail matters here: ChatGPT dominates the AI side with " +
    "35,319 documents, but we also carry gpt2, gpt3, gpt4, three Mistral variants, Llama-chat, " +
    "MPT and Cohere. The three smallest generators have only a few hundred documents each — " +
    "those are the ones we hold out, because a detector that only works on ChatGPT is not a " +
    "detector. Nearly 60,000 documents are deliberately attacked versions."
  );
}

/* ============================================ 9. IMAGE DATA */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Dataset" });
  s.addText("Image corpus — 100,722 images", { placeholder: "title" });
  s.addText("Six source collections spanning five generator families, de-duplicated by content hash",
            { placeholder: "subtitle" });

  s.addChart(pres.ChartType.doughnut, [{
    name: "Images",
    labels: ["CIFAKE (SD v1.4)", "GenImage SD v1.4", "GenImage BigGAN",
             "GenImage GLIDE", "GenImage ADM", "GenImage Midjourney"],
    values: [47759, 13974, 12000, 8999, 8997, 8993],
  }], {
    x: 0.5, y: 1.62, w: 5.6, h: 4.6, holeSize: 52,
    chartColors: [HEX.accent1, HEX.accent4, HEX.accent2, HEX.accent3, HEX.accent6, HEX.accent5],
    showLegend: true, legendPos: "b", legendFontFace: "+mn-lt", legendFontSize: 9.5,
    legendColor: HEX.accent5,
    showValue: true, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 9,
    dataLabelColor: "FFFFFF", dataLabelFormatCode: "#,##0",
    showTitle: true, title: "Images by source collection", titleFontFace: "+mn-lt",
    titleFontSize: 12, titleColor: HEX.accent5, objectName: "image-src-chart",
  });

  const facts = [
    ["Label balance", "54,994 real  ·  45,728 AI", C.accent1],
    ["Generator families", "Stable Diffusion, BigGAN, GLIDE, ADM, Midjourney", C.accent4],
    ["Splits", "train 45,935  ·  val 7,875  ·  test 7,923  ·  heldout 38,989", C.accent3],
  ];
  facts.forEach(([h, b, col], i) => {
    const y = 1.68 + i * 0.86;
    card(s, 6.35, y, 6.36, 0.76);
    s.addShape(pres.ShapeType.rect, { x: 6.35, y, w: 0.07, h: 0.76, fill: { color: col },
      line: { color: col, width: 0 }, objectName: `fedge-${i}` });
    T(s, h.toUpperCase(), { x: 6.62, y: y + 0.12, w: 5.9, h: 0.22, fontSize: 9, bold: true,
                            charSpacing: 1.4, color: HEX.accent5 });
    T(s, b, { x: 6.62, y: y + 0.34, w: 5.9, h: 0.3, fontSize: 13, bold: true, color: C.text1 });
  });

  card(s, 6.35, 4.3, 6.36, 1.92, { fill: C.text1, line: C.text1 });
  T(s, "DE-DUPLICATION", { x: 6.68, y: 4.5, w: 5.8, h: 0.24, fontSize: 9.5, bold: true,
                           charSpacing: 1.6, color: HEX.accent2 });
  T(s, "148,975 images collected  \u2192  100,722 used",
    { x: 6.68, y: 4.76, w: 5.8, h: 0.34, fontSize: 16, bold: true, color: "FFFFFF",
      fontFace: "Cambria" });
  T(s, "48,253 exact duplicates were removed by SHA-256. Many of them spanned the train and " +
       "evaluation sets \u2014 had we left them in, every test number in this deck would have been " +
       "inflated by memorisation rather than detection.",
    { x: 6.68, y: 5.18, w: 5.8, h: 0.9, fontSize: 11, color: HEX.accent5,
      lineSpacingMultiple: 1.12 });

  s.addNotes(
    "100,722 images after cleaning. CIFAKE is the largest single collection; GenImage " +
    "contributes five generator families including BigGAN, which is a GAN rather than a " +
    "diffusion model, and Midjourney, which is a closed commercial system. " +
    "The box on the lower right is the most important thing on this slide. We collected " +
    "148,975 images and removed 48,253 exact duplicates. Many of those duplicates crossed the " +
    "train/test boundary. If we had not caught that, the model would have been scored on images " +
    "it had already memorised and every result would be worthless."
  );
}

/* ============================================ 10. SPLITS */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Dataset" });
  s.addText("Keeping the evaluation honest", { placeholder: "title" });
  s.addText("Three deliberate constraints, each of which makes our reported numbers lower",
            { placeholder: "subtitle" });

  const items = [
    ["Group-wise splits", C.accent1,
     "Documents sharing a source prompt or article are assigned to the same split as a group. A near-duplicate can never sit on both sides of the train/test line."],
    ["Held-out generators", C.accent4,
     "Four generators are withheld from training entirely and appear only at evaluation time. This is the split that exposed EfficientNet's 0.408 AUC — and we report it."],
    ["Combiner fitted on VAL only", C.accent3,
     "The logistic combiner never sees test data. Its coefficients are learned on the validation split and then frozen before any test number is produced."],
  ];
  items.forEach(([h, col, b], i) => {
    const y = 1.78 + i * 1.5;
    card(s, 0.62, y, 12.09, 1.34);
    badge(s, 0.95, y + 0.42, String(i + 1), col, 0.5);
    T(s, h, { x: 1.68, y: y + 0.26, w: 4.0, h: 0.36, fontSize: 17, bold: true,
              color: C.text1, fontFace: "Cambria" });
    T(s, b, { x: 5.9, y: y + 0.26, w: 6.5, h: 0.9, fontSize: 12, color: C.text2,
              lineSpacingMultiple: 1.14 });
  });

  T(s, "Each of these costs us headline accuracy. We would rather report a number that holds " +
       "than one that does not.",
    { x: 0.62, y: 6.45, w: 12.09, h: 0.32, fontSize: 12.5, italic: true, color: HEX.accent5,
      align: "center", isTextBox: true, margin: 0 });

  s.addNotes(
    "Three constraints, and all three make our numbers look worse than they could. " +
    "Group-wise splitting stops near-duplicates straddling the train/test line. " +
    "Four generators are held out of training completely — that is the split where our " +
    "EfficientNet scores 0.408, and we are reporting it rather than hiding it. " +
    "And the combiner is fitted on validation only. Any of these could have been relaxed to " +
    "produce a prettier slide. The point of the evaluation is to find out whether the thing " +
    "works, not to decorate it."
  );
}

/* ============================================ 11. DIVIDER — RESULTS */
pres.addSection({ title: "Results" });
{
  const s = newSlide({ masterName: "DIVIDER", sectionTitle: "Results" });
  badge(s, 1.1, 2.3, "02", C.accent1, 0.62);
  s.addText("Results", { placeholder: "title" });
  s.addText("What fine-tuning bought, what the ensembles achieve, and where the system " +
            "still breaks", { placeholder: "body" });
  s.addNotes("Results. Three slides of what works, then one slide of what does not.");
}

/* ============================================ 12. BEFORE / AFTER */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Results" });
  s.addText("What fine-tuning bought us", { placeholder: "title" });
  s.addText("The stock public checkpoint vs our fine-tune, scored on identical items",
            { placeholder: "subtitle" });

  s.addChart(pres.ChartType.bar, [
    { name: "Stock checkpoint", labels: ["Test", "Unseen generators", "Attacked"],
      values: [0.8406, 0.6473, 0.6953] },
    { name: "Our fine-tune", labels: ["Test", "Unseen generators", "Attacked"],
      values: [0.9987, 0.9987, 0.9857] },
  ], {
    x: 0.62, y: 1.7, w: 7.5, h: 4.4, barDir: "col",
    chartColors: [HEX.accent5, HEX.accent1],
    showTitle: true, title: "ROC AUC, before and after fine-tuning",
    titleFontFace: "+mn-lt", titleFontSize: 12, titleColor: HEX.accent5,
    showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 10,
    dataLabelFontFace: "+mn-lt", dataLabelColor: HEX.accent5, dataLabelFormatCode: "0.000",
    catAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 11, catAxisLabelColor: HEX.accent5,
    valAxisLabelFontFace: "+mn-lt", valAxisLabelFontSize: 9.5, valAxisLabelColor: HEX.accent5,
    valAxisMinVal: 0, valAxisMaxVal: 1.05, valAxisHidden: true,
    valGridLine: { style: "none" }, catGridLine: { style: "none" },
    showLegend: true, legendPos: "t", legendFontFace: "+mn-lt", legendFontSize: 11,
    legendColor: HEX.accent5, barGapWidthPct: 55, objectName: "ft-chart",
  });

  card(s, 8.4, 1.7, 4.31, 4.4, { fill: C.text1, line: C.text1 });
  T(s, "THE HEADLINE", { x: 8.72, y: 1.92, w: 3.7, h: 0.24, fontSize: 9.5, bold: true,
                         charSpacing: 1.6, color: HEX.accent1 });
  T(s, "On generators it had never seen, the stock model scored 0.647.\nOurs scores 0.999.",
    { x: 8.72, y: 2.2, w: 3.7, h: 1.0, fontSize: 17, bold: true, color: "FFFFFF",
      fontFace: "Cambria", lineSpacingMultiple: 1.08, isTextBox: true, margin: 0 });

  const deltas = [
    ["False positive rate", "0.1025", "0.0125", "\u2212 9.0 pp"],
    ["Recall, unseen gens", "0.3851", "0.9934", "+ 60.8 pp"],
    ["F1, attacked split", "0.6234", "0.9265", "+ 30.3 pp"],
  ];
  T(s, "", { x: 8.72, y: 3.3, w: 3.7, h: 0.01 });
  deltas.forEach(([lab, a, b, d], i) => {
    const y = 3.42 + i * 0.78;
    T(s, lab, { x: 8.72, y, w: 3.7, h: 0.24, fontSize: 11, color: HEX.accent5 });
    T(s, [
      { text: a, options: { color: HEX.accent5 } },
      { text: "  \u2192  ", options: { color: HEX.accent5 } },
      { text: b, options: { color: "FFFFFF", bold: true } },
      { text: "   " + d, options: { color: HEX.accent1, bold: true } },
    ], { x: 8.72, y: y + 0.24, w: 3.7, h: 0.3, fontSize: 13, isTextBox: true, margin: 0 });
  });
  T(s, "Measured 6 Dec 2026 on 4,000 / 3,810 / 4,000 items respectively.",
    { x: 8.72, y: 5.72, w: 3.7, h: 0.3, fontSize: 9.5, italic: true, color: HEX.accent5,
      isTextBox: true, margin: 0 });

  s.addNotes(
    "This is the slide that answers \u201cwhat did you actually do\u201d. We re-ran the unmodified " +
    "public checkpoint over the exact same items as our fine-tuned model, intersected on item id " +
    "so both columns see identical data, and compared. " +
    "On the standard test split AUC goes from 0.841 to 0.999. On generators neither model was " +
    "trained on, the stock checkpoint manages 0.647 — barely better than guessing — and ours " +
    "holds at 0.999. The false positive rate drops nine percentage points, which in deployment " +
    "is the number that matters most: it is how often we accuse a human of being a machine."
  );
}

/* ============================================ 13. ENSEMBLE RESULTS */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Results" });
  s.addText("Ensemble results", { placeholder: "title" });
  s.addText("Component detectors against the fitted combiner, on the held-out test splits",
            { placeholder: "subtitle" });

  const head = ["", "AUC", "F1", "FPR", ""];
  const mk = (x, title, tint, rows, note) => {
    T(s, title, { x, y: 1.72, w: 5.95, h: 0.32, fontSize: 18, bold: true, color: C.text1,
                  fontFace: "Cambria", isTextBox: true, margin: 0 });
    s.addTable(
      [head.map((h) => ({ text: h, options: { bold: true, fontSize: 10.5,
        color: HEX.accent5, fill: { color: "FFFFFF" }, align: h ? "right" : "left" } }))]
        .concat(rows.map(([n, a, f, p, best]) => [
          { text: n, options: { fontSize: 11.5, bold: !!best,
                                color: best ? HEX.accent1 : "1E2A4A", align: "left" } },
          { text: a, options: { fontSize: 11.5, bold: !!best,
                                color: best ? HEX.accent1 : "1E2A4A", align: "right" } },
          { text: f, options: { fontSize: 11.5, bold: !!best,
                                color: best ? HEX.accent1 : "1E2A4A", align: "right" } },
          { text: p, options: { fontSize: 11.5, bold: !!best,
                                color: best ? HEX.accent1 : "1E2A4A", align: "right" } },
          { text: best ? "\u25C0" : "", options: { fontSize: 9, color: HEX.accent1,
                                                   align: "center" } },
        ])),
      { x, y: 2.14, w: 5.95, colW: [2.35, 1.0, 1.0, 1.0, 0.6], rowH: 0.34,
        border: { type: "solid", color: "DCE3EE", pt: 0.5 },
        fill: { color: "FFFFFF" }, fontFace: "Calibri", valign: "middle",
        margin: [2, 6, 2, 6], objectName: `tbl-${x}` }
    );
    T(s, note, { x, y: 3.68, w: 5.95, h: 0.95, fontSize: 11, color: C.text2,
                 lineSpacingMultiple: 1.12, isTextBox: true, margin: 0 });
  };

  mk(0.62, "Text", C.accent4, [
    ["RoBERTa (ours)", "0.999", "0.994", "0.011", false],
    ["Binoculars", "0.872", "0.823", "0.043", false],
    ["Combiner", "1.000", "0.994", "0.011", true],
  ], "Binoculars contributes little on the clean test split — RoBERTa is already near-perfect " +
     "there. Its value shows up on generators and attacks that RoBERTa has not seen, which is " +
     "exactly when a single supervised model is least trustworthy.");

  mk(6.76, "Image", C.accent1, [
    ["EfficientNet-B4", "0.996", "0.971", "0.034", false],
    ["UnivFD probe", "0.979", "0.926", "0.065", false],
    ["Combiner", "0.997", "0.973", "0.023", true],
  ], "On test the combiner is a small gain over EfficientNet alone \u2014 but it cuts the false " +
     "positive rate by a third, from 0.034 to 0.023. The large gain is on unseen generators, " +
     "on the next slide.");

  card(s, 0.62, 5.5, 12.09, 1.0, { fill: C.background2, line: "DCE3EE", lineW: 1 });
  T(s, "Read this slide with the next one.", { x: 1.0, y: 5.66, w: 4, h: 0.26, fontSize: 12,
    bold: true, color: C.text1, isTextBox: true, margin: 0 });
  T(s, "Clean-test numbers flatter every detector. The ensemble's real contribution is not the " +
       "third decimal place here \u2014 it is refusing to collapse when the input comes from a " +
       "generator nobody trained on.",
    { x: 1.0, y: 5.92, w: 11.4, h: 0.5, fontSize: 11.5, color: C.text2, isTextBox: true,
      margin: 0 });

  s.addNotes(
    "Left, text. Right, images. In both cases the combiner row is the best row, but look at how " +
    "small the margin is on the clean test split — 0.996 to 0.997 for images. " +
    "If this were the only evaluation we ran, you would reasonably ask why we bothered with two " +
    "models. The answer is on the next slide."
  );
}

/* ============================================ 14. ROBUSTNESS */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Results" });
  s.addText("Where the ensemble earns its place", { placeholder: "title" });
  s.addText("Generators held out of training, and a deliberate evasion attack",
            { placeholder: "subtitle" });

  // left: heldout generator collapse
  card(s, 0.62, 1.72, 5.95, 2.5);
  T(s, "Unseen generators \u2014 image AUC", { x: 0.95, y: 1.92, w: 5.3, h: 0.3,
    fontSize: 14.5, bold: true, color: C.text1, isTextBox: true, margin: 0 });
  const hv = [["EfficientNet-B4", 0.408, C.accent6], ["UnivFD probe", 0.874, C.accent4],
              ["Combiner", 0.706, C.accent1]];
  hv.forEach(([n, v, col], i) => {
    const y = 2.32 + i * 0.46;
    T(s, n, { x: 0.95, y, w: 1.95, h: 0.3, fontSize: 11.5, color: C.text1, isTextBox: true,
              margin: 0, valign: "middle" });
    s.addShape(pres.ShapeType.rect, { x: 3.0, y: y + 0.07, w: 2.55, h: 0.17,
      fill: { color: "E6EBF4" }, line: { color: "E6EBF4", width: 0 },
      objectName: `trk-${i}` });
    s.addShape(pres.ShapeType.rect, { x: 3.0, y: y + 0.07, w: 2.55 * v, h: 0.17,
      fill: { color: col }, line: { color: col, width: 0 }, objectName: `bar-${i}` });
    T(s, v.toFixed(3), { x: 5.62, y, w: 0.72, h: 0.3, fontSize: 11.5, bold: true,
                         color: col, isTextBox: true, margin: 0, valign: "middle" });
  });
  T(s, "The supervised model inverts \u2014 0.408 is worse than chance. The 769-weight probe " +
       "holds at 0.874, and the combiner lands between them at 0.706: degraded, not collapsed.",
    { x: 0.95, y: 3.58, w: 5.3, h: 0.6, fontSize: 10.5, color: C.text2,
      lineSpacingMultiple: 1.1, isTextBox: true, margin: 0 });

  // right: homoglyph
  card(s, 6.76, 1.72, 5.95, 2.5, { fill: C.text1, line: C.text1 });
  T(s, "The homoglyph attack", { x: 7.09, y: 1.92, w: 5.3, h: 0.3, fontSize: 14.5,
    bold: true, color: "FFFFFF", isTextBox: true, margin: 0 });
  T(s, "Swapping Latin letters for visually identical Cyrillic ones leaves the text unchanged " +
       "to a reader, but inflates the token count 3.88\u00D7 \u2014 it is a tokenisation attack, " +
       "not a semantic one.",
    { x: 7.09, y: 2.26, w: 5.3, h: 0.72, fontSize: 10.5, color: HEX.accent5,
      lineSpacingMultiple: 1.1, isTextBox: true, margin: 0 });
  T(s, "Recall under attack", { x: 7.09, y: 3.08, w: 2.4, h: 0.24, fontSize: 10,
    color: HEX.accent5, isTextBox: true, margin: 0 });
  T(s, [
    { text: "0.035", options: { color: HEX.accent6, bold: true, fontSize: 30 } },
    { text: "   \u2192   ", options: { color: HEX.accent5, fontSize: 19 } },
    { text: "1.000", options: { color: HEX.accent1, bold: true, fontSize: 30 } },
  ], { x: 7.09, y: 3.3, w: 5.3, h: 0.55, fontFace: "Cambria", isTextBox: true, margin: 0 });
  T(s, "Fixed by folding Unicode confusables to their Latin skeleton before tokenising \u2014 " +
       "length-preserving, so offsets into the original text still line up.",
    { x: 7.09, y: 3.86, w: 5.3, h: 0.3, fontSize: 10, italic: true, color: HEX.accent5,
      isTextBox: true, margin: 0 });

  // bottom: degradation
  card(s, 0.62, 4.42, 12.09, 2.0);
  T(s, "Image degradation \u2014 and a finding that matters for deployment",
    { x: 0.95, y: 4.6, w: 11.4, h: 0.3, fontSize: 14.5, bold: true, color: C.text1,
      isTextBox: true, margin: 0 });
  const deg = [["No degradation", "0.997", "0.973", C.accent3],
               ["JPEG quality 75", "0.994", "0.964", C.accent3],
               ["JPEG quality 50", "0.988", "0.943", C.accent2],
               ["Resized to 50%", "0.928", "0.292", C.accent6]];
  deg.forEach(([n, auc, f1, col], i) => {
    const x = 0.95 + i * 2.95;
    T(s, n.toUpperCase(), { x, y: 5.02, w: 2.7, h: 0.22, fontSize: 9, bold: true,
      charSpacing: 1.2, color: HEX.accent5, isTextBox: true, margin: 0 });
    T(s, [{ text: "AUC ", options: { fontSize: 10, color: HEX.accent5 } },
          { text: auc, options: { fontSize: 16, bold: true, color: C.text1 } },
          { text: "    F1 ", options: { fontSize: 10, color: HEX.accent5 } },
          { text: f1, options: { fontSize: 16, bold: true, color: col } }],
      { x, y: 5.26, w: 2.8, h: 0.34, isTextBox: true, margin: 0 });
  });
  T(s, "Halving an image's resolution barely moves AUC \u2014 0.997 to 0.928 \u2014 but F1 falls " +
       "off a cliff, 0.973 to 0.292. The ranking survives; the calibrated threshold does not. " +
       "A deployed system that accepts resized uploads needs its threshold re-fitted per " +
       "degradation, or it will clear almost everything.",
    { x: 0.95, y: 5.76, w: 11.4, h: 0.55, fontSize: 11, color: C.text2,
      lineSpacingMultiple: 1.1, isTextBox: true, margin: 0 });

  s.addNotes(
    "Three robustness findings. Top left: on four generators held out of training, " +
    "EfficientNet scores 0.408 — below 0.5, meaning it is systematically wrong, not merely " +
    "uninformed. The tiny CLIP probe holds at 0.874 because there is almost nothing in it to " +
    "overfit. The combiner lands at 0.706 — worse than the probe alone, which tells us the " +
    "combiner weights are themselves fitted to the training generators. That is an honest " +
    "limitation and it is on the limits slide. " +
    "Top right: the homoglyph attack took recall to 0.035. We traced it to tokenisation — " +
    "Cyrillic lookalikes blow the token count up almost fourfold — and fixed it with a " +
    "confusable fold. Recall went to 1.000. " +
    "Bottom: the resize finding is the one to remember. AUC stays high while F1 collapses, " +
    "because the scores all shift relative to a fixed threshold."
  );
}

/* ============================================ 15. DIVIDER — LIVE */
pres.addSection({ title: "Live testing" });
{
  const s = newSlide({ masterName: "DIVIDER", sectionTitle: "Live testing" });
  badge(s, 1.1, 2.3, "03", C.accent1, 0.62);
  s.addText("Live testing", { placeholder: "title" });
  s.addText("Four images put through the running system, scored on 6 December 2026",
            { placeholder: "body" });
  s.addNotes(
    "The last section is the system actually running. These four images were submitted through " +
    "the web client and re-scored through the inference service while preparing this deck, so " +
    "the numbers on the next slides are live output, not recollection."
  );
}

/* ============================================ 16. FOUR IMAGES */
const CASES = [
  { f: "celeb_unenhanced.jpg", ar: 401 / 600, label: "Press photograph",
    sub: "Public figure, unmodified", p: 0.0954, conf: 0.9046, eff: 0.2604, uni: 0.3993,
    verdict: "HUMAN / REAL", ok: true, ms: 9152 },
  { f: "celeb_enhanced.jpg", ar: 335 / 597, label: "Same subject, AI-altered",
    sub: "As circulated on social media", p: 0.9744, conf: 0.9744, eff: 0.7866, uni: 0.9923,
    verdict: "AI-GENERATED", ok: true, ms: 309 },
  { f: "sheru.png", ar: 210 / 365, label: "Stylised composite",
    sub: "Anthropomorphic subject, text-to-image", p: 0.9304, conf: 0.9304, eff: 0.8882,
    uni: 0.7289, verdict: "AI-GENERATED", ok: true, ms: 195 },
  { f: "unc.png", ar: 465 / 467, label: "Photorealistic portrait",
    sub: "The hardest of the four", p: 0.9908, conf: 0.9908, eff: 0.6020, uni: 0.9999,
    verdict: "AI-GENERATED", ok: true, ms: 314 },
];
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Live testing" });
  s.addText("Four images through the live system", { placeholder: "title" });
  s.addText("image-ensemble v1.1.0  ·  all four verdicts correct  ·  scored 6 December 2026",
            { placeholder: "subtitle" });

  const BOXH = 2.45;
  CASES.forEach((c, i) => {
    const x = 0.62 + i * 3.11, w = 2.88;
    card(s, x, 1.68, w, 4.75);
    const iw = Math.min(BOXH * c.ar, w - 0.5);
    s.addImage({ path: path.join(SET, c.f), x: x + (w - iw) / 2, y: 1.86, w: iw, h: BOXH,
                 rounding: false, objectName: `case-img-${i}` });

    const vc = c.p >= 0.5 ? C.accent2 : C.accent3;
    s.addShape(pres.ShapeType.roundRect, { x: x + 0.22, y: 4.46, w: w - 0.44, h: 0.3,
      rectRadius: 0.15, fill: { color: vc }, line: { color: vc, width: 0 },
      objectName: `verd-${i}` });
    T(s, c.verdict, { x: x + 0.22, y: 4.49, w: w - 0.44, h: 0.25, fontSize: 9.5, bold: true,
                      color: "FFFFFF", align: "center", charSpacing: 0.6 });

    T(s, Math.round(c.p * 100) + "%", { x: x + 0.22, y: 4.84, w: w - 0.44, h: 0.42,
      fontSize: 25, bold: true, color: vc, align: "center", fontFace: "Cambria" });
    T(s, "AI probability", { x: x + 0.22, y: 5.24, w: w - 0.44, h: 0.22, fontSize: 9,
      color: HEX.accent5, align: "center" });

    T(s, c.label, { x: x + 0.22, y: 5.5, w: w - 0.44, h: 0.24, fontSize: 11.5, bold: true,
      color: C.text1, align: "center" });
    T(s, c.sub, { x: x + 0.18, y: 5.73, w: w - 0.36, h: 0.3, fontSize: 9.5,
      color: C.text2, align: "center" });

    T(s, [
      { text: "EffNet ", options: { color: HEX.accent5 } },
      { text: c.eff.toFixed(2), options: { color: "1E2A4A", bold: true } },
      { text: "    CLIP ", options: { color: HEX.accent5 } },
      { text: c.uni.toFixed(2), options: { color: "1E2A4A", bold: true } },
    ], { x: x + 0.18, y: 6.08, w: w - 0.36, h: 0.24, fontSize: 10, align: "center",
         isTextBox: true, margin: 0 });
  });

  s.addNotes(
    "Four images, four correct verdicts. Left to right: an unmodified press photograph of a " +
    "public figure, correctly cleared at 10% AI probability. The same subject in an AI-altered " +
    "image of the kind that circulates on social media, flagged at 97%. A stylised " +
    "text-to-image composite at 93%. And a photorealistic synthetic portrait at 99% — the " +
    "hardest of the four for a human to judge, and the one the system was most confident about. " +
    "The two component scores under each image show the pair disagreeing in useful ways; " +
    "the next slides unpack two of these."
  );
}

/* ============================================ 17. PAIR CASE STUDY */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Live testing" });
  s.addText("The case that matters: same subject, two images", { placeholder: "title" });
  s.addText("This is the scenario the platform exists for \u2014 a real person, an altered likeness",
            { placeholder: "subtitle" });

  const pair = [CASES[0], CASES[1]];
  pair.forEach((c, i) => {
    const x = 0.62 + i * 3.4, w = 3.15, h = 3.3;
    const iw = Math.min(h * c.ar, w - 0.4);
    card(s, x, 1.7, w, 4.6);
    s.addImage({ path: path.join(SET, c.f), x: x + (w - iw) / 2, y: 1.88, w: iw, h,
                 objectName: `pair-${i}` });
    const vc = c.p >= 0.5 ? C.accent2 : C.accent3;
    T(s, c.verdict, { x: x + 0.2, y: 5.32, w: w - 0.4, h: 0.26, fontSize: 11, bold: true,
      color: vc, align: "center", charSpacing: 0.6 });
    T(s, Math.round(c.p * 100) + "% AI probability", { x: x + 0.2, y: 5.6, w: w - 0.4, h: 0.26,
      fontSize: 12, color: C.text2, align: "center" });
    T(s, c.sub, { x: x + 0.2, y: 5.88, w: w - 0.4, h: 0.26, fontSize: 10, italic: true,
      color: HEX.accent5, align: "center" });
  });

  card(s, 7.45, 1.7, 5.26, 4.6, { fill: C.text1, line: C.text1 });
  T(s, "WHAT THIS DEMONSTRATES", { x: 7.78, y: 1.95, w: 4.7, h: 0.24, fontSize: 9.5,
    bold: true, charSpacing: 1.6, color: HEX.accent1 });
  const pts = [
    ["The system separates them cleanly.", "10% against 97% on the same subject, with the abstention band nowhere near either verdict."],
    ["Both detectors agree on the fake.", "EffNet 0.79, CLIP probe 0.99. On the real photo both stay low, 0.26 and 0.40."],
    ["The CLIP probe leads.", "0.99 against EffNet's 0.79 \u2014 the generalist is more certain here than the supervised model, which is the pairing working as designed."],
    ["Altered likenesses are the real harm.", "Wholly synthetic images are a curiosity. An altered photograph of an identifiable person, passed off as genuine, is the case that causes damage."],
  ];
  pts.forEach(([h, b], i) => {
    const y = 2.3 + i * 1.0;
    badge(s, 7.78, y, String(i + 1), C.accent1, 0.32);
    T(s, h, { x: 8.22, y: y - 0.02, w: 4.2, h: 0.26, fontSize: 12, bold: true, color: "FFFFFF" });
    T(s, b, { x: 8.22, y: y + 0.24, w: 4.26, h: 0.7, fontSize: 10.5, color: HEX.accent5,
              lineSpacingMultiple: 1.1 });
  });

  s.addNotes(
    "This pair is the heart of the demo. On the left, an unmodified press photograph: the " +
    "system returns 10% and clears it. On the right, the same person in an AI-altered image of " +
    "the sort that spreads on social media: 97%, flagged. " +
    "Note the component scores. On the fake, the CLIP probe is at 0.99 while EfficientNet is at " +
    "0.79 — the generalist is the more confident of the two. That is precisely the behaviour we " +
    "designed the pair to have. " +
    "And note why this case matters more than the fully synthetic ones: nobody is harmed by an " +
    "obviously generated picture. The harm is an altered photograph of a real, identifiable " +
    "person presented as genuine."
  );
}

/* ============================================ 18. GRAD-CAM */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Live testing" });
  s.addText("Evidence, not just a verdict", { placeholder: "title" });
  s.addText("Grad-CAM over the EfficientNet shows which regions drove the decision",
            { placeholder: "subtitle" });

  const show = [
    ["unc.png", "Submitted image", "Photorealistic synthetic portrait"],
    ["unc_overlay.png", "Grad-CAM overlay", "Heat concentrates on cheek, temple and forehead"],
  ];
  show.forEach(([f, h, sub], i) => {
    const x = 0.62 + i * 3.5, w = 3.25, bh = 3.25;
    card(s, x, 1.7, w, 4.6);
    s.addImage({ path: path.join(SET, f), x: x + (w - bh) / 2, y: 1.9, w: bh, h: bh,
                 objectName: `cam-${i}` });
    T(s, h, { x: x + 0.2, y: 5.32, w: w - 0.4, h: 0.28, fontSize: 13, bold: true,
      color: C.text1, align: "center" });
    T(s, sub, { x: x + 0.2, y: 5.62, w: w - 0.4, h: 0.5, fontSize: 10.5, color: C.text2,
      align: "center" });
  });

  card(s, 7.62, 1.7, 5.09, 4.6);
  T(s, "WHY IT MATTERS", { x: 7.92, y: 1.95, w: 4.6, h: 0.24, fontSize: 9.5, bold: true,
    charSpacing: 1.6, color: HEX.accent1 });
  T(s, "A bare verdict is not actionable.",
    { x: 7.92, y: 2.25, w: 4.5, h: 0.32, fontSize: 16, bold: true, color: C.text1,
      fontFace: "Cambria", isTextBox: true, margin: 0 });
  T(s, "A moderator told only \u201c99% AI\u201d has no way to check the model or to explain the " +
       "decision to the person affected. Every image verdict this system returns carries a " +
       "Grad-CAM map alongside it.",
    { x: 7.92, y: 2.64, w: 4.5, h: 0.85, fontSize: 11.5, color: C.text2,
      lineSpacingMultiple: 1.14, isTextBox: true, margin: 0 });

  T(s, "On this image", { x: 7.92, y: 3.6, w: 4.5, h: 0.26, fontSize: 10, bold: true,
    charSpacing: 1.2, color: HEX.accent5, isTextBox: true, margin: 0 });
  const obs = [
    ["Skin texture, not composition", "The heat sits on broad areas of rendered skin \u2014 where diffusion models leave their most consistent artefacts."],
    ["Detectors disagree, combiner resolves", "EffNet 0.60, CLIP probe 1.00, combined 0.99. The supervised model is only moderately sure; the probe is certain."],
    ["314 ms end to end", "Including Grad-CAM generation, on the deployment GPU."],
  ];
  obs.forEach(([h, b], i) => {
    const y = 3.9 + i * 0.82;
    s.addShape(pres.ShapeType.ellipse, { x: 7.95, y: y + 0.07, w: 0.1, h: 0.1,
      fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 },
      objectName: `obsdot-${i}` });
    T(s, h, { x: 8.2, y, w: 4.2, h: 0.24, fontSize: 11.5, bold: true, color: C.text1 });
    T(s, b, { x: 8.2, y: y + 0.24, w: 4.25, h: 0.52, fontSize: 10, color: C.text2,
              lineSpacingMultiple: 1.08 });
  });

  s.addNotes(
    "Explainability was a requirement, not a nice-to-have. Every image verdict ships with a " +
    "Grad-CAM map taken from the EfficientNet's last convolutional block. " +
    "On this portrait the heat concentrates on the cheek, temple and forehead — broad, " +
    "continuous regions of rendered skin, which is where diffusion models leave their most " +
    "consistent artefacts. It is not keying off the background or the composition. " +
    "The component split is interesting too: EfficientNet is only at 0.60, which is barely " +
    "past the threshold, while the CLIP probe is at essentially 1.00. The combiner resolves " +
    "that to 0.99. A single-detector system built on EfficientNet alone would have called this " +
    "one far too close."
  );
}

/* ============================================ 19. LIMITS */
{
  const s = newSlide({ masterName: "CONTENT_DARK", sectionTitle: "Live testing" });
  s.addText("What does not work yet", { placeholder: "title" });
  s.addText("Stated plainly, because each one changes how the system should be deployed",
            { placeholder: "subtitle" });

  const lim = [
    ["Combiner weights are themselves generator-bound", C.accent6,
     "On unseen generators the combiner scores 0.706 \u2014 below the 0.874 of the UnivFD probe used alone. The weights were fitted on validation data drawn from the training generators, so they inherit that bias."],
    ["A fixed threshold does not survive resizing", C.accent6,
     "At 50% resolution AUC holds at 0.928 but F1 falls to 0.292. The ranking is intact; the operating point is not. Thresholds must be re-fitted per degradation class."],
    ["Text combiner is a version behind", C.accent2,
     "The service runs text detector v1.2.0 against a combiner fitted for v1.1.0. The reported text numbers are for the matched pair; refitting is outstanding."],
    ["Evaluated on public corpora only", C.accent2,
     "RAID, HC3, CIFAKE and GenImage. No in-the-wild distribution, and no generator released after those datasets were built."],
  ];
  lim.forEach(([h, col, b], i) => {
    const x = 0.62 + (i % 2) * 6.14, y = 1.72 + Math.floor(i / 2) * 2.45;
    card(s, x, y, 5.95, 2.25, { fill: C.text2, line: C.text2, shadow: false });
    s.addShape(pres.ShapeType.rect, { x, y, w: 5.95, h: 0.08, fill: { color: col },
      line: { color: col, width: 0 }, objectName: `lcap-${i}` });
    T(s, h, { x: x + 0.3, y: y + 0.32, w: 5.35, h: 0.66, fontSize: 15, bold: true,
              color: "FFFFFF", fontFace: "Cambria" });
    T(s, b, { x: x + 0.3, y: y + 1.04, w: 5.35, h: 1.05, fontSize: 11.5, color: HEX.accent5,
              lineSpacingMultiple: 1.14 });
  });

  T(s, "None of these is a reason not to deploy. Each is a reason to deploy with an abstention " +
       "band and a human in the loop \u2014 which is what the system does.",
    { x: 0.62, y: 6.5, w: 12.09, h: 0.3, fontSize: 12, italic: true, color: HEX.accent1,
      align: "center", isTextBox: true, margin: 0 });

  s.addNotes(
    "We would rather you hear these from us. " +
    "First, the combiner inherits generator bias from its fitting data — on unseen generators " +
    "it actually underperforms the CLIP probe used alone. That is a real finding and we would " +
    "address it by fitting the combiner on a generator-disjoint split. " +
    "Second, the resize threshold problem. Third, the text combiner is a version behind the " +
    "detector it is paired with in the running service. Fourth, everything here is public " +
    "benchmark data; we have no in-the-wild evaluation. " +
    "The honest conclusion is that this is a triage tool with a human in the loop, not an " +
    "oracle — and the abstention band is in the design for exactly that reason."
  );
}

/* ============================================ 20. NEXT */
{
  const s = newSlide({ masterName: "CONTENT", sectionTitle: "Live testing" });
  s.addText("Phase II", { placeholder: "title" });
  s.addText("Four workstreams, in the order we intend to take them",
            { placeholder: "subtitle" });

  const next = [
    ["Video detection", "The headline addition. Frame-level scoring with temporal aggregation, reusing the image pair as the per-frame backbone.", C.accent1],
    ["Generator-disjoint combiner fitting", "Refit both combiners on a split that holds generators out, directly targeting the 0.706 result on this deck.", C.accent4],
    ["Degradation-aware thresholds", "Detect the degradation class at inference time and select the matching operating point, fixing the resize collapse.", C.accent2],
    ["In-the-wild evaluation set", "Collect and label content from live platforms, including generators released after our training corpora were built.", C.accent3],
  ];
  next.forEach(([h, b, col], i) => {
    const y = 1.78 + i * 1.2;
    card(s, 0.62, y, 12.09, 1.05);
    badge(s, 0.95, y + 0.3, String(i + 1), col, 0.46);
    T(s, h, { x: 1.62, y: y + 0.22, w: 3.9, h: 0.32, fontSize: 16, bold: true, color: C.text1,
              fontFace: "Cambria" });
    T(s, b, { x: 5.7, y: y + 0.24, w: 6.7, h: 0.7, fontSize: 11.5, color: C.text2,
              lineSpacingMultiple: 1.12 });
  });

  T(s, "Video was agreed as phase II scope at the outset; the remaining three come directly " +
       "out of the limitations on the previous slide.",
    { x: 0.62, y: 6.5, w: 12.09, h: 0.3, fontSize: 11.5, italic: true, color: HEX.accent5,
      align: "center", isTextBox: true, margin: 0 });

  s.addNotes(
    "Four things for phase two. Video is the headline and was always scoped there — the plan is " +
    "frame-level scoring with temporal aggregation, reusing the image detector pair as the " +
    "per-frame backbone rather than starting over. " +
    "The other three come straight off the limitations slide: refit the combiners on a " +
    "generator-disjoint split, make thresholds degradation-aware, and build an in-the-wild " +
    "evaluation set. We would rather spend phase two closing known gaps than adding features."
  );
}

/* ============================================ 21. CLOSE */
{
  const s = newSlide({ masterName: "DIVIDER", sectionTitle: "Live testing" });
  if (fs.existsSync(path.join(FIG, "nu_logo.png")))
    s.addImage({ path: path.join(FIG, "nu_logo.png"), x: 11.1, y: 5.55, w: 1.1, h: 1.07,
                 objectName: "crest-end" });
  s.addText("Thank you", { placeholder: "title" });
  s.addText("Questions", { placeholder: "body" });

  s.addShape(pres.ShapeType.rect, { x: 1.1, y: 5.0, w: 0.9, h: 0.035,
    fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: "endrule" });
  TEAM.forEach(([n, r], i) => {
    const x = 1.1 + i * 2.75;
    T(s, n, { x, y: 5.45, w: 2.6, h: 0.26, fontSize: 12.5, bold: true, color: "FFFFFF" });
    T(s, r, { x, y: 5.7, w: 2.6, h: 0.24, fontSize: 10.5, color: HEX.accent5 });
  });
  T(s, [
    { text: "Supervisor  ", options: { color: HEX.accent5 } },
    { text: SUP, options: { color: "FFFFFF" } },
    { text: "        Co-Supervisor  ", options: { color: HEX.accent5 } },
    { text: COSUP, options: { color: "FFFFFF" } },
  ], { x: 1.1, y: 6.2, w: 9.5, h: 0.3, fontSize: 11.5, isTextBox: true, margin: 0 });

  s.addNotes("Thank you. We are happy to take questions, and we can run a live submission " +
             "through the system if the panel would like to see it.");
}

/* -------------------------------------------------------------------- write */
fs.mkdirSync(path.dirname(OUT), { recursive: true });
pres.writeFile({ fileName: OUT })
  .then(() => applyTheme(OUT, THEME))
  .then(() => console.log("wrote " + OUT))
  .catch((e) => { console.error(e); process.exit(1); });
