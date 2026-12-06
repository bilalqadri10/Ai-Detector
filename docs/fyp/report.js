/* Builds FYP-I_Final_Report_AI_Content_Detection_Platform.docx
   following the structure of the supplied FYP-I Final Report template. */
const K = require("./docxkit");
const { d, P, H1, H2, H3, BULLETS, STEPS, TABLE, SEQCAPTION, SEQFIGURE, LISTOF,
        PAGEBREAK, TOC, LOGO } = K;

const TITLE = "AI Content Detection Platform";
const SUB = "A Multi-Modal Deep Learning System for Detecting AI-Generated Text and Images";
const SUP = "Dr. Shahbaz Siddiqui";
const COSUP = "Dr. Ghufran Ahmed";
const DATE = "5 December 2026";
const TEAM = [
  ["Bilal Qadri", "22K-5106"],
  ["Muhammad Haris", "22K-5064"],
  ["Muneer Ahmed Babar", "21I-1179"],
];

const BIG = (t, size, opts = {}) => new d.Paragraph({
  alignment: d.AlignmentType.CENTER,
  spacing: { before: opts.before ?? 0, after: opts.after ?? 0 },
  children: [new d.TextRun({ text: t, size, bold: opts.bold, italics: opts.italics,
                             color: opts.color, font: K.FONT })],
});
const TBLCAP = (t) => SEQCAPTION("Table", t, { left: true });

/* ========================================================== title page ==== */
const titlePage = [
  LOGO(),
  BIG(TITLE.toUpperCase(), 44, { bold: true, before: 120, after: 80 }),
  BIG(SUB, 22, { italics: true, color: "555F72", after: 320 }),
  BIG("FYP-I FINAL REPORT", 28, { bold: true, color: "33425E", after: 420 }),

  BIG("PROJECT SUPERVISOR", 20, { bold: true, color: "555F72", after: 40 }),
  BIG(SUP, 24, { after: 240 }),
  BIG("PROJECT CO-SUPERVISOR", 20, { bold: true, color: "555F72", after: 40 }),
  BIG(COSUP, 24, { after: 240 }),
  BIG("PROJECT TEAM", 20, { bold: true, color: "555F72", after: 40 }),
  ...TEAM.map(([n, id]) => BIG(`${n}    ${id}`, 22, { after: 40 })),

  BIG("Submitted in partial fulfillment of the requirements for the degree of",
      19, { italics: true, color: "555F72", before: 320, after: 20 }),
  BIG("Bachelor of Science in Computer Science.", 19, { italics: true, color: "555F72", after: 360 }),

  BIG("FAST SCHOOL OF COMPUTING", 24, { bold: true, after: 50 }),
  BIG("NATIONAL UNIVERSITY OF COMPUTER AND EMERGING SCIENCES", 21, { after: 50 }),
  BIG("KARACHI CAMPUS", 21, { after: 180 }),
  BIG("December 2026", 21, { bold: true }),
];

/* ======================================================== front matter ==== */
const front = [];
const fadd = (...xs) => xs.flat().forEach((x) => front.push(x));

fadd(
  H1("Approval Page"),
  P(`The undersigned certify that the Final Year Project (FYP-I) titled “${TITLE}”, carried out by the students listed below, has been examined and found satisfactory for FYP-I.`),
  TABLE(null, [
    ["Project Title", TITLE],
    ["Project Supervisor", SUP],
    ["Project Co-Supervisor", COSUP],
    ["Project Team", TEAM.map(([n, i]) => `${n} – ${i}`).join("\n")],
    ["Submission Date", DATE],
  ], [28, 72]),
  P(""),
  TABLE(["Supervisor", "Co-Supervisor"], [
    [`Name: ${SUP}`, `Name: ${COSUP}`],
    ["Signature: ____________________", "Signature: ____________________"],
    ["Date: ____________________", "Date: ____________________"],
  ], [50, 50]),
  PAGEBREAK(),

  H1("Declaration"),
  P("We declare that this report is our own original work, prepared under the guidance of our supervisor. All sources, ideas, figures and code taken from other works have been properly cited and acknowledged. This work has not been submitted previously, in whole or in part, for any other degree, course or publication."),
  P("Pre-trained model weights, public benchmark datasets and open-source libraries used in this project are credited in Section 3.3 and in the References. Every measurement reported here was produced by running our own code on our own hardware; no result has been copied from a published paper or estimated."),
  TABLE(["Student Name", "Signature", "Date"],
    TEAM.map(([n, i]) => [`${n} – ${i}`, "", ""]), [50, 28, 22]),
  PAGEBREAK(),

  H1("Acknowledgements"),
  P(`We thank our supervisor, ${SUP}, for steady guidance on scope and for insisting that negative results be reported as carefully as positive ones — advice that shaped Chapter 6 of this report. We thank our co-supervisor, ${COSUP}, for direction on the machine-learning method, in particular on how an ensemble should be evaluated under distribution shift rather than on a single held-out split.`),
  P("We are grateful to the FAST School of Computing for access to laboratory hardware, and to the research groups that released the HC3, RAID, CIFAKE and GenImage datasets and the pre-trained checkpoints on which this work builds. Finally, we thank our families for their patience through a semester of long training runs."),
  PAGEBREAK(),

  H1("Abstract"),
  P("Generative models now produce text and images that ordinary readers cannot reliably distinguish from human work, and the resulting uncertainty is already affecting education, journalism and online trust. Single-detector tools answer this with one opaque score, and most are evaluated only on the generator they were trained on. This project builds an AI Content Detection Platform that pairs two independent detectors for each modality with a learned combiner, and returns a calibrated probability together with evidence: a Grad-CAM heat-map for images and suspicious spans for text. For text it combines a fine-tuned RoBERTa classifier with the zero-shot Binoculars statistic; for images it combines a fine-tuned EfficientNet-B4 with a linear probe over frozen CLIP features. In FYP-I the full pipeline was trained and evaluated on 177,095 text documents and 100,722 images, and delivered as a working system: a REST API, a web client and a Chrome extension. Measured results are an AUC-ROC of 1.000 and an F1 of 0.993 for text in distribution, 0.9878 AUC under eleven adversarial attacks, and 0.997 AUC for images in distribution. Two findings drove the design: a homoglyph substitution attack was a near-total bypass, cutting recall to 0.035 until a length-preserving confusable fold restored it to 1.000; and on image generators never seen in training the ensemble falls to 0.706 AUC, below the CLIP probe alone at 0.874. FYP-II will address cross-generator generalization with a held-out calibration generator and add video detection."),
  P("**Keywords:** AI-generated content detection, deep learning ensembles, adversarial robustness, cross-generator generalization, explainable classification, CLIP."),
  PAGEBREAK(),

  H1("Table of Contents"),
  TOC(),
  PAGEBREAK(),

  H1("List of Figures"),
  LISTOF("Figure"),
  PAGEBREAK(),

  H1("List of Tables"),
  LISTOF("Table"),
  PAGEBREAK(),

  H1("List of Abbreviations"),
  TABLE(["Abbreviation", "Full Form"], [
    ["API", "Application Programming Interface"],
    ["AUC-ROC", "Area Under the Receiver Operating Characteristic Curve"],
    ["BSON", "Binary JSON, the storage format used by MongoDB"],
    ["CLIP", "Contrastive Language–Image Pre-training"],
    ["CNN", "Convolutional Neural Network"],
    ["DFD", "Data Flow Diagram"],
    ["ER", "Entity-Relationship"],
    ["FPR", "False Positive Rate"],
    ["FYP", "Final Year Project"],
    ["GAN", "Generative Adversarial Network"],
    ["Grad-CAM", "Gradient-weighted Class Activation Mapping"],
    ["GridFS", "MongoDB's specification for storing files larger than one document"],
    ["JWT", "JSON Web Token"],
    ["LLM", "Large Language Model"],
    ["MV3", "Manifest V3, the current Chrome extension platform"],
    ["ODM", "Object-Document Mapper"],
    ["OOD", "Out Of Distribution"],
    ["REST", "Representational State Transfer"],
    ["RoBERTa", "Robustly Optimised BERT Pre-training Approach"],
    ["SDS", "Software Design Specification"],
    ["SRS", "Software Requirements Specification"],
    ["SSRF", "Server-Side Request Forgery"],
    ["TTL", "Time To Live"],
    ["UnivFD", "Universal Fake Detect, a linear probe over frozen CLIP features"],
  ], [24, 76]),
);

/* =============================================================== body ===== */
const body = [];
const add = (...xs) => xs.flat().forEach((x) => body.push(x));

/* ------------------------------------------------- 1. Introduction */
add(
  H1("1.  Introduction"),
  P("Generative models have moved from research demonstrations to everyday tools in under three years. Text produced by large language models and images produced by diffusion models now circulate without any marking of their origin, and the people who must judge that origin — teachers, editors, moderators, hiring panels — have no reliable instrument. This chapter sets out why the problem matters, states it precisely, lists the objectives this project is measured against, fixes the scope of FYP-I, and describes how the rest of the report is organised."),

  H2("1.1  Background and Motivation"),
  P("The release of instruction-tuned large language models made fluent long-form text generation free and instantaneous, and latent diffusion models did the same for photorealistic images. Both developments are valuable. Both also remove a signal that institutions have relied on for centuries: that producing a piece of work took human effort proportional to its length and polish."),
  P("Human judgement does not fill the gap. Readers asked to separate machine-written from human-written text perform close to chance, and confidence is uncorrelated with accuracy. The same is true of synthetic images once obvious artefacts such as malformed hands are corrected by newer models. Detection therefore has to be automated."),
  P("Automated detection is itself contested. Several commercial detectors have been withdrawn or publicly criticised for false accusations against students, and the harm is asymmetric: wrongly labelling a human author as a machine can end a course or a career, while missing a machine-written passage merely leaves the status quo. A detector that is to be used in those settings must therefore be accurate, must report uncertainty honestly instead of forcing a binary answer, and must show the reader why it reached its conclusion [6], [7]."),
  P("Two further observations motivated the specific design taken here. First, a detector trained against one generator tends to learn that generator's fingerprint rather than any general property of machine output, so published accuracy figures overstate deployment accuracy [5], [11]. Second, detectors that tokenise text are vulnerable to character-level manipulation that leaves the text visually unchanged — a vulnerability we reproduced, measured and fixed during this project, and which is reported in Section 6.2."),

  H2("1.2  Problem Statement"),
  P("There is no accessible, trustworthy way to judge whether a piece of text or an image was produced by a generative model. The tools that exist return a single opaque score from a single model, are evaluated almost exclusively on the generator family they were trained on, offer no evidence for their verdict, and are routinely defeated by trivial character substitutions. As a result they cannot be used responsibly in exactly the settings — academic integrity, editorial review, content moderation — where the question is being asked."),
  P("Specifically:"),
  BULLETS([
    "**No evidence accompanies the verdict.** A probability alone cannot be checked, contested or appealed by the person it is about.",
    "**Generalization is untested.** Accuracy is reported on the training generator; performance against an unseen generator is usually not measured at all.",
    "**Adversarial manipulation is not considered.** Visually identical Unicode substitutions, paraphrasing and re-encoding are not part of standard evaluation.",
    "**There is no honest abstention.** Detectors are forced to choose a side even when the evidence does not support one, which is precisely when a false accusation occurs.",
    "**Coverage is single-modality.** Text tools and image tools are separate products, although a web page mixes both.",
  ]),

  H2("1.3  Objectives"),
  P("Each objective is stated so that it can be verified by measurement at the end of FYP-II."),
  STEPS([
    "Build a text detector that reaches an F1 score of at least 0.88 on a held-out test split drawn from multiple generators.",
    "Build an image detector that reaches an AUC-ROC of at least 0.90, and measure it separately on generators present in training and on generators held out entirely.",
    "Hold the false-positive rate below 8%, since a false accusation is the costliest error this system can make.",
    "Combine two independent detectors per modality with a learned combiner fitted on validation data only, and report a calibrated probability rather than a raw score.",
    "Return evidence with every verdict: a Grad-CAM heat-map for images and suspicious spans for text.",
    "Abstain when the calibrated probability falls inside a defined uncertainty band instead of guessing.",
    "Measure robustness against at least ten adversarial text attacks and against JPEG re-compression and downscaling for images.",
    "Deliver the detector as a usable system: a REST API, a web client and a browser extension that scans a page in place.",
  ]),

  H2("1.4  Scope"),
  P("**In scope for FYP-I.** Detection of AI-generated English text and of AI-generated images; a two-detector ensemble per modality with a learned combiner; adversarial and cross-generator evaluation; evidence generation; a REST API with authentication, API keys, submission history and retention control; a React web client; and a Chrome Manifest V3 extension that scans the current page."),
  P("**Out of scope, with reasons.**"),
  BULLETS([
    "**Video and deepfake detection** — described in the approved proposal and deferred to FYP-II. The frame-extraction and temporal model are not implemented in this phase; the response schema already reserves a verdict value for them.",
    "**Attribution to a specific generator** — the system answers “AI or human”, not “which model produced this”.",
    "**Languages other than English** — the training corpora are English, so no claim is made for other languages.",
    "**Partially AI-assisted text** — training labels are document-level, so lightly edited or co-written text is outside the claim.",
    "**Browsers other than Chrome** — the extension targets Manifest V3; a Firefox port is not in this phase.",
  ]),

  H2("1.5  Report Organization"),
  P("Chapter 2 reviews related work by theme, compares the existing systems and states the research gap. Chapter 3 presents the proposed solution, the development methodology, the technology stack and a feasibility assessment. Chapter 4 summarises the functional and non-functional requirements, which are specified in full in the accompanying SRS. Chapter 5 summarises the architecture, the data model and the key design diagrams, detailed in full in the accompanying SDS. Chapter 6 reports what was actually built and measured in FYP-I, including two findings that changed the design, and sets out the test plan. Chapter 7 gives the work breakdown, the team roles, the risk register and the FYP-II plan. Chapter 8 concludes and describes future work. References and appendices follow."),
  PAGEBREAK(),
);

/* ------------------------------------------------- 2. Related Work */
add(
  H1("2.  Related Work"),
  P("Literature was selected from IEEE Xplore, the ACM Digital Library, arXiv and the proceedings of NeurIPS, CVPR and ACL, covering 2019 to 2025. The search terms were combinations of “machine-generated text detection”, “AI image detection”, “deepfake detection”, “detector generalization” and “adversarial robustness”. Priority was given to work that reports cross-generator results, since that is the axis on which this project is evaluated. Sixteen sources are cited; they are grouped below by theme rather than discussed one by one."),

  H2("2.1  Review of Literature"),
  H3("2.1.1  Supervised detection of machine-generated text"),
  P("The earliest practical detectors fine-tune a pre-trained transformer as a binary classifier. OpenAI released a RoBERTa model trained on GPT-2 output [9], and the approach remains the strongest single method when the test generator resembles the training generator. Its weakness is equally well documented: accuracy drops sharply on generators and domains absent from training, and the model offers no explanation for its decision. OpenAI withdrew its own public classifier in 2023, citing a low rate of accuracy — an admission that a single supervised detector is not deployable on its own."),

  H3("2.1.2  Zero-shot statistical detection"),
  P("A second family avoids training on generator output. DetectGPT observes that machine-generated text occupies regions of negative curvature in a model's log-probability surface [3]. Binoculars instead contrasts the perplexity of a text under an observer model with its cross-perplexity under a performer model, which normalises away how intrinsically surprising the passage is [2]. Because these methods never see a label, they do not inherit a generator fingerprint, and they degrade more gracefully across generators. They are weaker than a supervised detector in distribution and are sensitive to prompt and domain."),

  H3("2.1.3  Detection of generated images"),
  P("Early work showed that GAN images carry detectable upsampling artefacts in the frequency domain, and that a CNN trained on one GAN transfers to others [12]. Diffusion models weakened this result. Ojha et al. [5] demonstrated that a linear probe over frozen CLIP features (UnivFD) generalises markedly better than a fine-tuned CNN, arguing that fine-tuning overwrites general visual features with generator-specific ones. The GenImage benchmark [11] formalised the evaluation: train on one generator, test on eight."),

  H3("2.1.4  Robustness and adversarial manipulation"),
  P("Sadasivan et al. [7] argue that detection reliability has an information-theoretic ceiling as generators improve, and show that paraphrasing attacks substantially reduce detector accuracy. The RAID benchmark [4] operationalises this with eleven attack types applied to eleven generators, including homoglyph substitution, zero-width-space insertion and paraphrase. Published detectors evaluated on RAID lose a large share of their recall. Work on watermarking [6] offers a complementary route, but requires cooperation from the generator and therefore cannot be relied on for arbitrary content."),

  H3("2.1.5  Explainability"),
  P("Grad-CAM [8] produces a class-discriminative spatial heat-map from the gradients of a convolutional layer without retraining, and is the standard means of showing which region of an image drove a decision. For text there is no equally settled method; token-attribution and span-level scoring are used in practice. The literature on detection rarely reports evidence at all, which is one of the gaps this project addresses."),

  H2("2.2  Comparison of Existing Systems"),
  TBLCAP("Comparison of existing systems and approaches"),
  TABLE(["System / Paper", "Approach", "Strengths", "Limitations", "Relevance to our project"], [
    ["RoBERTa OpenAI detector [9]", "Supervised fine-tuned transformer, single model", "Very strong in distribution; cheap to run", "Collapses off-distribution; no evidence; withdrawn by its authors", "Used as text detector A and as the initialisation for our fine-tune"],
    ["DetectGPT [3]", "Zero-shot log-probability curvature", "No training data needed; generator-agnostic", "Many model passes per document; slow; sensitive to domain", "Rejected on cost; informed the choice of a cheaper zero-shot method"],
    ["Binoculars [2]", "Zero-shot perplexity / cross-perplexity ratio", "Generator-agnostic; two passes only; strong published results", "Weaker than supervised in distribution; threshold needs calibration", "Used as text detector B; fails differently from detector A"],
    ["CNN-based image detectors [12]", "Fine-tuned CNN on generator output", "High in-distribution accuracy; Grad-CAM available", "Learns one generator's fingerprint; collapses across families", "Used as image detector A; we measured and report this exact failure"],
    ["UnivFD [5]", "Linear probe over frozen CLIP ViT-L/14", "Best published cross-generator generalization; tiny trainable head", "Lower ceiling in distribution; no spatial evidence", "Used as image detector B; our results confirm the published claim"],
    ["GenImage benchmark [11]", "Eight-generator evaluation protocol", "Makes the generalization gap measurable", "A benchmark, not a system", "Adopted as our cross-generator evaluation protocol"],
    ["RAID benchmark [4]", "Eleven generators x eleven attacks for text", "Exposes adversarial weaknesses systematically", "A benchmark, not a system", "Adopted as our adversarial evaluation set; exposed the homoglyph bypass"],
    ["Commercial detectors (GPTZero, Turnitin and similar)", "Proprietary, single opaque score", "Available and integrated into workflows", "Closed evaluation; documented false accusations; no abstention; no evidence", "Define the usability bar and the failure mode we set out to avoid"],
    ["**This project**", "Two complementary detectors per modality plus a learned combiner, with evidence and abstention", "Measured in distribution, across generators and under eleven attacks; returns heat-maps and spans; abstains inside an uncertainty band", "Cross-generator image accuracy remains below target; English text only; video deferred", "—"],
  ], [16, 18, 21, 24, 21]),

  H2("2.3  Research Gap"),
  P("Three gaps follow from the review. First, the two families of text detector — supervised and zero-shot — are consistently evaluated against each other rather than combined, although their failure modes are close to complementary. Second, cross-generator generalization is studied for image detectors in isolation [5], [11], but the effect of combining a generalising detector with a non-generalising one is not reported; our results show that a naive combiner can be worse than its better member alone, which is a practically important negative result. Third, adversarial robustness [4], [7] and explainability [8] are treated as separate research topics and are almost never present together in a deployed system."),
  P("This project addresses all three: it combines complementary detectors per modality, measures the combination under distribution shift as well as in distribution, and ships evidence and abstention as part of the product rather than as an experiment."),
  PAGEBREAK(),
);

/* ------------------------------- 3. Proposed Solution and Methodology */
add(
  H1("3.  Proposed Solution and Methodology"),

  H2("3.1  Solution Overview"),
  P("The system accepts a text passage, an image, or a whole web page, and returns a verdict, a calibrated probability and evidence. Content is validated and hashed on arrival, then routed to the pipeline for its modality. Each pipeline runs two independent detectors whose errors are weakly correlated, and a logistic combiner — fitted on the validation split only, never on test data — maps the detector scores to one probability. Thresholds turn that probability into one of three verdicts: AI-generated, human, or uncertain."),
  SEQFIGURE("figures/fig_rep_01_block.png", "High-level overview of the proposed solution"),
  P("The design decisions visible in Figure 1 are deliberate. The two text detectors are chosen to fail differently: RoBERTa is supervised and therefore strong in distribution but generator-bound, while Binoculars is zero-shot and generator-agnostic but weaker overall. The two image detectors are chosen on the same principle: a fine-tuned EfficientNet-B4 against a linear probe over frozen CLIP features. The confusable fold in the text path and the aspect-preserving resize in the image path are both defences against preprocessing that silently destroys the signal — the first against adversarial Unicode substitution, the second against the routine 224×224 squash that discards high-frequency generation artefacts. Nothing in the detection tier knows about users or storage, so a detector can be replaced without touching the API."),

  H2("3.2  Methodology and Development Process"),
  P("**Process model.** The project followed an iterative, increment-based process with two-week cycles. A plan-driven waterfall was rejected because the measurable behaviour of a detector cannot be specified in advance — it has to be discovered by training and evaluation, and two of this project's most important design changes (Sections 6.2.1 and 6.2.2) came from evaluation results rather than from the requirements. Each increment ended with a working end-to-end system and a recorded measurement, so that regressions were visible immediately."),
  P("**Data methodology.** Four public corpora were used: HC3 and RAID for text, CIFAKE and GenImage for images, giving 177,095 text documents across eleven generators and eleven attack types, and 100,722 images once exact duplicates were removed (48,253 of the 148,975 collected images were duplicates, many of them spanning the train and evaluation sets). Splits are group-wise, not random: all documents that share a source article, and all images that share a source scene, fall in the same split, which prevents near-duplicate leakage from inflating accuracy. Four image generators were held out of training entirely so that cross-generator accuracy could be measured rather than assumed."),
  P("**Model methodology.** Pre-trained weights are reused rather than trained from scratch, both for accuracy and because the available GPU has 6 GB of memory. Class imbalance is handled with a weighted loss rather than by discarding majority-class examples, so no data is thrown away. The combiner is fitted on validation only; its coefficients are then folded back into raw feature space so that inference requires no scaler at run time."),
  P("**Evaluation methodology.** Every model is reported on three regimes, and they are never averaged together: the in-distribution test split, a held-out split containing generators absent from training, and an adversarial split. Threshold-free AUC-ROC is reported alongside F1 and the false-positive rate, because a detector can rank correctly while its operating point is miscalibrated — a distinction that mattered in the image downscaling result of Section 6.2.3."),

  H2("3.3  Tools and Technologies"),
  TBLCAP("Technology stack"),
  TABLE(["Layer / Purpose", "Tool / Technology", "Justification"], [
    ["Web client", "React 18 + Vite", "Component model suits the submit-poll-render flow; Vite gives fast iteration."],
    ["Browser extension", "Chrome Manifest V3", "Required platform for new extensions; service worker and content script model."],
    ["API tier", "Node.js 20 + Express 4", "One language across client and server; mature middleware for auth, validation and rate limiting."],
    ["Data validation", "zod", "Schema validation at the boundary, shared between routes and tests."],
    ["Database", "MongoDB 8 + Mongoose", "Verdict envelopes vary by modality, which suits documents; TTL indexes implement retention at the data layer."],
    ["Media storage", "MongoDB GridFS", "Stores image bytes in the same database, above the 16 MB BSON limit, with no second service to deploy or back up."],
    ["Job queue", "In-process queue behind a queue interface", "Keeps detection work off the request path with bounded retry and backoff, and adds no broker to deploy or operate."],
    ["Inference service", "Python 3.12 + Flask 3", "A thin HTTP wrapper; the heavy work is in PyTorch."],
    ["ML framework", "PyTorch 2 + Hugging Face Transformers", "Required by the chosen checkpoints; CUDA with a CPU fallback."],
    ["Text detector A", "RoBERTa initialised from `roberta-base-openai-detector` [9]", "The initialisation already encodes detection-relevant features."],
    ["Text detector B", "Binoculars over Qwen2.5-0.5B and -0.5B-Instruct [2]", "Zero-shot and generator-agnostic; the 0.5B pair fits the GPU budget."],
    ["Image detector A", "EfficientNet-B4 via timm [10]", "Strong accuracy per parameter within the memory budget."],
    ["Image detector B", "UnivFD: frozen CLIP ViT-L/14 + linear probe [5], [13]", "Published to generalise across generators; confirmed here at 0.874 against 0.408."],
    ["Explainability", "Grad-CAM [8]", "Spatial heat-map without modifying the trained model."],
    ["Testing", "node:test and pytest", "25 API and storage tests plus 34 inference tests currently pass."],
    ["Version control", "Git and GitHub", "Monorepo with a protected main branch."],
  ], [18, 26, 56]),

  H2("3.4  Feasibility Study"),
  TBLCAP("Feasibility assessment"),
  TABLE(null, [
    ["Technical feasibility", "Demonstrated rather than argued: the full pipeline was trained and is running. The binding constraint is a single 6 GB GPU, which rules out larger backbones and fixes the batch size at 8 with gradient accumulation of 4. Within that budget all four detectors load concurrently and respond in 82–104 ms. The one technical risk that remains open is cross-generator image accuracy, quantified in Section 6.2.2."],
    ["Operational feasibility", "Three entry points cover the realistic uses: a web client for one-off checks, a Chrome extension for in-place page scanning, and an API key for programmatic access. Verdicts carry evidence and an explicit uncertain band, which is what makes the output defensible in an academic-integrity setting. No training is required of the user beyond pasting text or selecting a file."],
    ["Economic feasibility", "Zero licence cost. All datasets (HC3, RAID, CIFAKE, GenImage) are released for academic use; all pre-trained checkpoints are permissively licensed; the entire stack is open source. Development ran on university and personal hardware, so there was no cloud spend. The only recurring cost in a production deployment would be GPU hosting; the system also runs on CPU, at roughly 9 s per text request instead of 90 ms."],
  ], [24, 76]),
  PAGEBREAK(),
);

/* Chapters 4-8, the references and the appendices live in report_part2.js
   purely to keep each file a readable length; they append to the same body. */
require("./report_part2")({ add, TBLCAP, TEAM, SUP, COSUP, DATE });

/* ============================================================== build ==== */
const doc = K.buildMultiDoc({
  sections: [
    { children: titlePage },
    { children: front, numbering: { start: 1, format: d.NumberFormat.LOWER_ROMAN },
      footerText: `${TITLE}  —  FYP-I Final Report` },
    { children: body, numbering: { start: 1, format: d.NumberFormat.DECIMAL },
      footerText: `${TITLE}  —  FYP-I Final Report` },
  ],
});

K.write(doc, "out/FYP-I_Final_Report_AI_Content_Detection_Platform.docx")
  .then((r) => console.log(`wrote ${r.out}  (${Math.round(r.bytes / 1024)} KB)`));
