/* Builds FYP-I_SRS_AI_Content_Detection_Platform.docx from the supplied template's structure. */
const K = require("./docxkit");
const { d, P, H1, H2, H3, H4, BULLETS, STEPS, TABLE, FIGURE, CAPTION, PAGEBREAK, RULE, TOC, LOGO } = K;

const TITLE = "AI Content Detection Platform";
const SUB = "A Multi-Modal Deep Learning System for Detecting AI-Generated Text and Images";
const SUP = "Dr. Shahbaz Siddiqui";
const COSUP = "Dr. Ghufran Ahmed";
const DATE = "5 December 2026";

const body = [];
const add = (...xs) => xs.flat().forEach((x) => body.push(x));

/* ------------------------------------------------------------- title page */
add(
  LOGO(),
  new d.Paragraph({ spacing: { before: 0, after: 0 }, alignment: d.AlignmentType.CENTER,
    children: [new d.TextRun({ text: "Software Requirements Specification", size: 30, bold: true, color: "33425E", font: K.FONT })] }),
  new d.Paragraph({ spacing: { before: 240, after: 60 }, alignment: d.AlignmentType.CENTER,
    children: [new d.TextRun({ text: TITLE, size: 48, bold: true, font: K.FONT })] }),
  new d.Paragraph({ spacing: { after: 220 }, alignment: d.AlignmentType.CENTER,
    children: [new d.TextRun({ text: SUB, size: 22, italics: true, color: "555F72", font: K.FONT })] }),
  P("Version: 1.0", { center: true }),
  new d.Paragraph({ spacing: { after: 240 }, children: [] }),
  TABLE(null, [
    ["Project Code", "[Project code]"],
    ["Supervisor", SUP],
    ["Co-Supervisor", COSUP],
    ["Project Team", "Bilal Qadri \u2014 22k-5106 (Group Leader)\nMuhammad Haris \u2014 22k-5064\nMuneer Ahmed Babar \u2014 21i-1179"],
    ["Submission Date", DATE],
  ], [30, 70]),
  new d.Paragraph({ spacing: { before: 400 }, alignment: d.AlignmentType.CENTER,
    children: [new d.TextRun({ text: "FAST School of Computing", size: 24, bold: true, font: K.FONT })] }),
  new d.Paragraph({ spacing: { after: 60 }, alignment: d.AlignmentType.CENTER,
    children: [new d.TextRun({ text: "National University of Computer and Emerging Sciences, Karachi Campus", size: 21, font: K.FONT })] }),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER,
    children: [new d.TextRun({ text: "Session FALL 2026  \u2014  BS Computer Science & Software Engineering", size: 20, color: "555F72", font: K.FONT })] }),
  PAGEBREAK(),
);

/* ------------------------------------------------------- control sections */
add(
  H1("Document History"),
  TABLE(["Version", "Name of person", "Date", "Description of change"], [
    ["1.0", "Bilal Qadri", "05/12/26", "Document created; requirements baselined against the implemented FYP-I build"],
    ["1.0", "Muhammad Haris", "05/12/26", "Contributed the account, API key, submission history and retention requirements; verified the external interface definitions against the implemented API"],
    ["1.0", "Muneer Ahmed Babar", "05/12/26", "Reviewed the image-detection and evidence requirements against the measured results; contributed the use case descriptions for image submission and report viewing"],
  ], [14, 30, 16, 40]),

  H1("Distribution List"),
  TABLE(["Name", "Role", "Date sent"], [
    [SUP, "Supervisor", ""],
    [COSUP, "Co-Supervisor", ""],
    ["Evaluation committee", "Reviewer", ""],
  ], [45, 30, 25]),

  H1("Document Sign-Off"),
  TABLE(["Version", "Sign-off authority", "Signature", "Sign-off date"], [
    ["1.0", "Supervisor — Dr. Shahbaz Siddiqui", "", ""],
    ["1.0", "Co-Supervisor — Dr. Ghufran Ahmed", "", ""],
  ], [15, 35, 25, 25]),
  PAGEBREAK(),
  H1("Table of Contents"),
  TOC(),
  P("", { after: 0 }),
  P("To refresh this table in Word: select all (Ctrl+A) and press F9.", { italics: true }),
  PAGEBREAK(),
);

/* --------------------------------------------------------------- 1. Intro */
add(
  H1("1.  Introduction"),
  H2("1.1  Purpose of Document"),
  P("This Software Requirements Specification states the functional and non-functional requirements of the **AI Content Detection Platform**, version 1.0. The platform detects whether a piece of text or an image was produced by a generative model, and returns a verdict together with machine-readable evidence supporting it."),
  P("This document is the agreed basis for design, implementation and testing. Every design element in the Software Design Specification and every test case written in FYP-II traces back to a requirement identifier defined here. Where a requirement has already been implemented and measured during FYP-I, the measured value is quoted so that the requirement can be verified rather than merely asserted."),

  H2("1.2  Intended Audience"),
  TABLE(["Audience", "How they use this document"], [
    ["Supervisor", "Reviews and approves the requirement baseline; confirms that scope matches the approved proposal."],
    ["Co-Supervisor", "Reviews the requirement baseline alongside the supervisor and advises on the machine-learning method."],
    ["Project team", "Basis for design (SDS), implementation and test-case derivation."],
    ["Evaluation committee", "Assesses scope, completeness and whether the delivered build satisfies the stated criteria."],
    ["Future maintainers", "Reference for why a behaviour exists before changing it."],
  ], [26, 74]),

  H2("1.3  Definitions, Acronyms and Abbreviations"),
  TABLE(["Term", "Definition"], [
    ["SRS", "Software Requirements Specification (this document)."],
    ["SDS", "Software Design Specification; the companion design document."],
    ["AUC", "Area under the ROC curve; a threshold-independent measure of separability."],
    ["F1", "Harmonic mean of precision and recall at a stated decision threshold."],
    ["FPR", "False positive rate: the fraction of human-authored items wrongly flagged as AI-generated."],
    ["RoBERTa", "A transformer language model; used here as the supervised text detector."],
    ["Binoculars", "A zero-shot detection method that compares the perplexity of a text under two related language models."],
    ["Burstiness", "Variance in sentence-level perplexity; human writing is typically more variable than generated text."],
    ["EfficientNet-B4", "A convolutional image classifier; used here as the supervised image detector."],
    ["UnivFD", "Universal Fake Detect: a linear probe over frozen CLIP ViT-L/14 features."],
    ["Grad-CAM", "Gradient-weighted Class Activation Mapping; produces a heat-map of the image regions driving a prediction."],
    ["Ensemble", "A combination of two or more detectors whose scores are merged by a learned combiner."],
    ["Combiner", "A logistic regression fitted on the validation split that maps detector scores to a calibrated probability."],
    ["Held-out generator", "A generator whose outputs appear only in evaluation data, never in training data."],
    ["Homoglyph attack", "Substituting characters with visually identical codepoints from another script to evade detection."],
    ["GridFS", "The MongoDB specification for storing binary files larger than the 16 MB document limit."],
    ["MV3", "Chrome Manifest V3, the current browser-extension platform."],
    ["MoSCoW", "Prioritisation scheme: Must have, Should have, Could have, Won't have (this release)."],
  ], [22, 78]),

  H2("1.4  Document Conventions"),
  BULLETS([
    "Font: Arial; 12 pt for headings, 10 pt for body text. Section numbering is hierarchical.",
    "Requirement IDs: **FR-###** for functional requirements, **NFR-###** for non-functional requirements, **UC-<ROLE>-##** for use cases.",
    "Priority follows MoSCoW: Must have, Should have, Could have, Won't have (this release).",
    "Requirement wording: \u201cshall\u201d = mandatory; \u201cshould\u201d = desirable. Every requirement is a single, testable statement.",
    "Measured values quoted in this document were obtained on this project's own evaluation splits and are reproducible from the scripts in the `ml/` directory of the repository.",
  ]),
  PAGEBREAK(),
);

/* --------------------------------------------------- 2. Overall description */
add(
  H1("2.  Overall Description"),
  H2("2.1  Project Background"),
  P("Generative models have made synthetic text and imagery inexpensive to produce and difficult to distinguish from authentic material. Large language models produce fluent prose on demand, and latent-diffusion image models produce photographic images from a text prompt. The resulting content appears in coursework, product reviews, news comment sections and social media, where readers have no practical means of telling it apart from human-authored material."),
  P("Published detection research has produced strong single-modality detectors, but three gaps persist [1], [4], [5]. First, detectors are usually evaluated on the same generator families they were trained on, and accuracy falls when they meet an unseen generator. Second, most systems return a bare probability with no indication of what drove it, so an error cannot be audited or contested. Third, almost all published work exists as offline research code rather than as a service operating where users actually encounter content."),

  H2("2.2  Problem Statement"),
  P("The problem addressed by this project is:"),
  P("**How can heterogeneous detection signals be combined into a unified multi-modal architecture that maintains accuracy under cross-generator and post-processing conditions, while producing interpretable evidence for every verdict within interactive latency budgets?**"),
  P("This decomposes into three sub-problems, each of which maps to objectives in Section 2.6:"),
  BULLETS([
    "**Generalization.** A detector trained on a fixed set of generators degrades on generator families absent from its training distribution, so in-distribution accuracy overstates real-world performance.",
    "**Evidence.** Treating detection as binary classification and reporting only scalar metrics ignores whether the system can justify a verdict. A score of 0.91 with no supporting evidence cannot be audited.",
    "**Deployment.** Benchmark accuracy is measured on clean, curated inputs. Content in a browser is re-encoded, downscaled and recompressed, and must be scored at interactive latency.",
  ]),

  H2("2.3  Product Perspective"),
  P("The product is a **standalone, self-contained system**. It does not replace an existing system and is not a component of a larger product. It depends on one optional external service (Google Safe Browsing, used to check a URL's reputation before the server fetches it) and otherwise operates entirely on infrastructure the project controls."),
  P("Two client surfaces share one backend: a React web application for deliberate verification of pasted text, uploaded files and URLs, and a Chrome Manifest V3 extension that analyses a page automatically as the user browses. Both call the same public REST API, which delegates scoring to an internal Python inference service. The context diagram in Figure 1 shows the system boundary and the external entities that cross it."),
  FIGURE("figures/fig_srs_01_context.png", "Figure 1: Context diagram showing the system and its external entities."),

  H2("2.4  Product Functions"),
  P("The major functions are listed below; each is specified in detail in Section 4."),
  BULLETS([
    "Account registration, authentication and long-lived API key management.",
    "Submission of content for detection as pasted text, an uploaded file, or a public media URL.",
    "Text detection using an ensemble of a supervised classifier, a zero-shot statistical detector and a burstiness feature.",
    "Image detection using an ensemble of a supervised CNN classifier and a CLIP-feature linear probe.",
    "Generation of evidence for every verdict: Grad-CAM heat-maps for images, suspicious-span attribution for text.",
    "Abstention: returning \u201cuncertain\u201d rather than a guess when the calibrated probability falls inside a defined band.",
    "Content-hash de-duplication, so an identical submission reuses the stored verdict instead of re-running inference.",
    "Persistent per-user submission history, with a stored report for every past submission.",
    "Automatic in-page analysis by the browser extension, with a report panel in the top-right corner of the page.",
    "Administrative configuration of rate limits and media retention, plus an audit trail of privileged actions.",
  ]),

  H2("2.5  Project Scope"),
  P("**In scope (FYP-I).** The functionality delivered and measured in this phase:"),
  BULLETS([
    "Detection of AI-generated **text** (English prose) and AI-generated or diffusion-synthesised **images**.",
    "A React web application supporting pasted text, file upload and URL submission.",
    "A Chrome Manifest V3 extension that scans a page automatically and renders a verdict panel in the top-right corner.",
    "A unified cross-modal response schema and automated evidence generation for both modalities.",
    "Authentication, API keys, per-tier rate limiting, server-side input validation, configurable retention and an audit trail.",
    "A reproducible dataset and training pipeline with version-pinned corpora, group-wise splits and held-out generators.",
  ]),
  P("**Not in scope.** Excluded functionality, with the reason:"),
  BULLETS([
    "**Video and deepfake detection** \u2014 described in the approved proposal but deferred to FYP-II. The frame-extraction and CNN+LSTM temporal model are not implemented in this phase, so specifying them here would create requirements with no design or test coverage. The response schema already reserves the `manipulated` verdict for it.",
    "**Attribution to a specific generator** \u2014 the system answers \u201cAI or human\u201d, not \u201cwhich model produced this\u201d.",
    "**Languages other than English** \u2014 the text corpora are English, so no claim is made for other languages.",
    "**Partially AI-assisted text** \u2014 training labels are document-level, so lightly edited or co-written text is out of scope.",
    "**Browsers other than Chrome** \u2014 the extension targets Manifest V3; a Firefox port is not in this phase.",
  ]),

  H2("2.6  Project Objectives"),
  P("Objectives are stated so that each is measurable and verifiable against the acceptance criteria in Section 8."),
  TABLE(["#", "Objective", "Measure"], [
    ["O1", "Construct a version-pinned, checksum-verified dataset pipeline for both modalities, with group-wise splits and a reserved held-out set of unseen generators.", "177,095 text documents and 100,722 images built; no group crosses a split boundary."],
    ["O2", "Fine-tune modality-specific supervised detectors: RoBERTa for text, EfficientNet-B4 for images.", "Both artefacts trained, versioned and loadable by the inference service."],
    ["O3", "Implement complementary generator-agnostic detectors (Binoculars perplexity-ratio and burstiness for text; CLIP-feature probe for images) and a learned combiner.", "Combiner fitted on the validation split only; coefficients stored with the model."],
    ["O4", "Quantify the contribution of ensembling under in-distribution and cross-generator conditions and under simulated post-processing.", "Per-detector and ensemble metrics reported for each condition."],
    ["O5", "Define and implement one cross-modal response schema carrying verdict, confidence, model identity, version and structured evidence.", "Both modalities return the identical envelope."],
    ["O6", "Generate evidence automatically: Grad-CAM for images, suspicious spans for text.", "Evidence present on every completed submission."],
    ["O7", "Deliver the system as a REST API, a web application and a Chrome extension meeting the latency targets in Section 5.1.", "End-to-end measurement against the stated budgets."],
    ["O8", "Meet the accuracy targets in Section 8 and document the residual benchmark-to-deployment gap.", "Measured results compared against target and stretch thresholds."],
  ], [7, 58, 35]),

  H2("2.7  Stakeholders"),
  TABLE(["Stakeholder", "Interest / role", "Key concerns"], [
    ["End user (reader, reviewer, educator)", "Submits content and acts on the verdict.", "Correctness, especially a low false-positive rate; an understandable justification; speed."],
    ["Administrator", "Operates the deployment.", "Abuse control, storage growth, privacy and retention, auditability."],
    ["Project team", "Designs, builds and evaluates the system.", "Clear, testable requirements; achievable scope within the FYP-I timeline."],
    ["Supervisor and co-supervisor", "Approve scope and assess the work.", "Alignment with the approved proposal; honest reporting of measured results."],
    ["Evaluation committee", "Grades the project.", "Completeness, rigour of evaluation, quality of the demonstration."],
    ["Data providers (HC3, RAID, CIFAKE, GenImage)", "Supply the benchmark corpora.", "Licence compliance and correct citation."],
  ], [22, 30, 48]),

  H2("2.8  User Classes and Characteristics"),
  TABLE(["User class", "Description", "Technical skill", "Main functions used"], [
    ["Casual end user", "A reader who wants to check a page or a passage while browsing.", "Low", "UC-EXT-01, UC-USER-06"],
    ["Deliberate verifier", "An educator or reviewer checking a specific submitted document or image.", "Medium", "UC-USER-03 to UC-USER-07"],
    ["API consumer", "A developer calling the REST API from their own software.", "High", "UC-USER-02, UC-USER-03, UC-USER-04, UC-USER-05"],
    ["Administrator", "Operates the deployment and configures limits.", "High", "UC-ADM-01, UC-ADM-02"],
  ], [20, 40, 13, 27]),

  H2("2.9  Operating Environment"),
  TABLE(["Element", "Requirement"], [
    ["Client (web)", "Chrome 120+, Edge 120+ or Firefox 120+ on desktop; a 1280x720 viewport or larger."],
    ["Client (extension)", "Google Chrome 120+ with Manifest V3 support. Not supported on Chrome for Android."],
    ["Server OS", "Windows 11 or Linux (Ubuntu 22.04 LTS); developed and measured on Windows 11."],
    ["Runtimes", "Node.js 20+ for the API; Python 3.12 for the inference service."],
    ["Database", "MongoDB 7 or later, with GridFS enabled. Measured on MongoDB 8.2.7."],
    ["Accelerator", "NVIDIA GPU with 6 GB VRAM and CUDA 12 recommended. Measured on an RTX 3050 6 GB laptop GPU. CPU-only execution is supported at reduced speed."],
    ["Network", "The clients reach the API over HTTP/HTTPS. The inference service is bound to loopback and is never exposed publicly."],
  ], [24, 76]),

  H2("2.10  Design and Implementation Constraints"),
  BULLETS([
    "**C-01 \u2014 GPU memory.** The development machine has a single 6 GB GPU. All models must fit in that budget concurrently, which rules out larger backbones and constrains the training batch size (batch 8 with gradient accumulation 4 was used).",
    "**C-02 \u2014 Browser extension platform.** Chrome Manifest V3 forbids remote code execution and persistent background pages, so the extension must use a service worker and bundle all of its code.",
    "**C-03 \u2014 Cross-origin access.** Reading page content and image bytes requires explicit `host_permissions`; the extension must upload image bytes rather than ask the server to fetch private URLs.",
    "**C-04 \u2014 Server-side URL fetching.** URLs submitted by a user must be fetched behind an SSRF guard that refuses private and loopback addresses.",
    "**C-05 \u2014 Dataset licensing.** Only corpora whose licences permit academic use may be used, and each must be version-pinned and checksum-verified.",
    "**C-06 \u2014 Timeline.** FYP-I runs to a fixed sixteen-week schedule, which is the reason video detection is deferred.",
    "**C-07 \u2014 Model input length.** The text classifier accepts 512 tokens; longer documents must be chunked and aggregated rather than truncated silently.",
  ]),

  H2("2.11  Assumptions and Dependencies"),
  P("**Assumptions.** If any of these proves false, the affected requirements change."),
  BULLETS([
    "**A-01.** The labels supplied by HC3, RAID, CIFAKE and GenImage are correct; no manual re-annotation is performed, so the system inherits each corpus's provenance.",
    "**A-02.** Submitted content is wholly human-authored or wholly machine-generated. Mixed or lightly edited text is outside the trained distribution.",
    "**A-03.** Users submit content they are entitled to submit.",
    "**A-04.** English is the language of submitted text.",
    "**A-05.** The deployment has a GPU available; without one, the latency requirements in Section 5.1 are relaxed, as noted there.",
  ]),
  P("**Dependencies.** External components the project relies on, with their known limits."),
  TABLE(["Dependency", "Used for", "Known limit or risk"], [
    ["Hugging Face Hub", "Pre-trained weights: `roberta-base-openai-detector`, `Qwen/Qwen2.5-0.5B` and `-Instruct`, CLIP ViT-L/14.", "Requires network access on first run; weights are cached locally thereafter and pinned by revision."],
    ["PyTorch + CUDA", "Model training and inference.", "CUDA version must match the installed driver; CPU fallback is roughly 100x slower for text."],
    ["MongoDB (with GridFS)", "Users, API keys, submissions, audit log and media bytes.", "A single instance is a single point of failure; no replica set in this phase."],
    ["Google Safe Browsing API", "URL reputation check before server-side fetch.", "Rate-limited and requires an API key; the check is skipped with a warning if no key is configured."],
    ["HC3, RAID, CIFAKE, GenImage", "Training and evaluation data.", "Availability and licence terms are outside the project's control; versions and checksums are pinned."],
  ], [22, 38, 40]),

  H2("2.12  Business Rules"),
  TABLE(["ID", "Rule", "Source"], [
    ["BR-01", "A verdict shall never be reported without the model name and model version that produced it, so that any result can be reproduced and audited.", "Project objective O5"],
    ["BR-02", "When the calibrated probability falls inside the abstention band, the system shall report \u201cuncertain\u201d rather than choose a side.", "Supervisor guidance on avoiding false accusations"],
    ["BR-03", "A user may read, and may delete, only their own submissions. Administrators may read aggregate statistics but not other users' content.", "Privacy requirement"],
    ["BR-04", "Stored media shall be deleted automatically once the configured retention period has elapsed, unless retention is explicitly set to \u201ckeep indefinitely\u201d.", "Data-minimisation policy"],
    ["BR-05", "Two submissions with identical content hashes within the de-duplication window shall share one verdict, and the reuse shall be recorded on the submission.", "Cost and consistency"],
    ["BR-06", "Every privileged action (settings change, key revocation) shall be written to the audit log with the acting user and the time.", "Accountability"],
  ], [10, 65, 25]),

  H2("2.13  Legal, Ethical and Regulatory Requirements"),
  BULLETS([
    "**Data protection.** Submitted content may be personal. It is stored only for the configured retention period, is readable only by the submitting user, and is never used as training data for this project.",
    "**Licensing.** All four corpora are used under their stated academic-research terms and are cited in the References. Pre-trained weights are used under their respective model licences.",
    "**Fairness and harm.** A false positive \u2014 labelling human writing as AI-generated \u2014 can cause real harm in an academic or employment setting. The system therefore optimises for a low false-positive rate, abstains rather than guessing inside the uncertainty band, and reports a probability with evidence instead of a bare accusation.",
    "**Honest reporting.** Known weaknesses, in particular the measured drop in image accuracy on unseen generator families (Section 8), are reported in the user-facing documentation rather than concealed.",
    "**Institutional policy.** The report must pass the university similarity check before submission.",
  ]),
  PAGEBREAK(),
);

/* --- continued --- */

/* ------------------------------------------- 3. External interfaces */
add(
  H1("3.  External Interface Requirements"),
  P("This section specifies the interfaces across which the system exchanges data with users, hardware and other software. The system boundary is the one shown in Figure 1."),

  H2("3.1  User Interfaces"),
  BULLETS([
    "**UI-01.** The web client presents one primary action per screen. Submission, result and history are separate views reached from a persistent navigation bar.",
    "**UI-02.** A verdict is shown as a coloured status with the calibrated probability beside it: red for `ai_generated`, green for `real`, amber for `uncertain`. Colour is never the only carrier of meaning; the verdict word is always present, so the interface remains usable for colour-blind users.",
    "**UI-03.** Every verdict view shows the evidence for that modality: the Grad-CAM heat-map beside the original image, or the highlighted suspicious spans within the text.",
    "**UI-04.** Long-running submissions show a progress state and never a frozen screen; the client polls until the submission settles.",
    "**UI-05.** Errors are reported in plain language next to the control that caused them, and state what the user should do next. Internal exception text and stack traces are never shown.",
    "**UI-06.** The extension injects a single panel anchored to the **top-right corner** of the page. It is rendered inside a closed shadow root so that page styles cannot alter it and it cannot alter the page.",
    "**UI-07.** The extension panel can be dismissed, and dismissal is respected for the remainder of that page visit.",
    "**UI-08.** Interactive controls are reachable by keyboard, and text meets a contrast ratio of at least 4.5:1.",
  ]),
  P("Detailed wireframes are given in the SDS, Section 5.5.1."),

  H2("3.2  Hardware Interfaces"),
  P("The system has no direct interface to sensors or peripherals. It does use one hardware resource explicitly:"),
  BULLETS([
    "**HW-01.** The inference service shall use an NVIDIA GPU through CUDA when one is present, and shall fall back to CPU execution when one is not. The selection is made at start-up from the `DEVICE` setting and the observed CUDA availability, and the chosen device is reported on the health endpoint.",
    "**HW-02.** The system shall operate within 6 GB of GPU memory with all detectors for both modalities loaded concurrently.",
  ]),

  H2("3.3  Software Interfaces"),
  TABLE(["External software / API", "Version", "Purpose", "Data exchanged"], [
    ["MongoDB", "7+ (measured on 8.2.7)", "Persistence of users, API keys, submissions, audit records and, through GridFS, media bytes.", "BSON documents over the wire protocol on TCP 27017; binary chunks for media."],
    ["Python inference service", "Internal, Flask 3", "Scoring of text and images.", "JSON `{text}` or multipart image bytes; JSON verdict envelope in reply."],
    ["Hugging Face Hub", "transformers 4.x", "Download of pinned pre-trained weights on first run.", "Model weights and tokenizer files over HTTPS."],
    ["Google Safe Browsing", "v4", "Reputation check of a user-supplied URL before the server fetches it.", "The URL; a safe or unsafe determination in reply."],
    ["Chrome Extensions API", "Manifest V3", "Page access, storage of settings, service-worker messaging.", "DOM text and image bytes; settings in `chrome.storage.local`."],
  ], [20, 14, 32, 34]),

  H2("3.4  Communication Interfaces"),
  BULLETS([
    "**CI-01.** Clients communicate with the API over HTTP/1.1, using HTTPS in any deployment reachable from a network other than loopback.",
    "**CI-02.** All request and response bodies are JSON (`application/json`), except file upload, which is `multipart/form-data`.",
    "**CI-03.** Authentication is either an `Authorization: Bearer <JWT>` header for interactive sessions or an `x-api-key` header for programmatic and extension clients.",
    "**CI-04.** The API and the inference service communicate over plain HTTP restricted to the loopback interface, optionally protected by a shared internal token.",
    "**CI-05.** The client polls `/v1/submissions/{id}` for a submission that has not settled within the synchronous wait window. No WebSocket or server-sent-event channel is used in this phase.",
    "**CI-06.** Cross-origin requests from the web client are permitted only from the origins listed in the server's CORS configuration.",
    "**CI-07.** No email or SMS channel is used; the system sends no outbound notifications.",
  ]),
  PAGEBREAK(),
);

/* ---------------------------------------- 4. Functional requirements */
add(
  H1("4.  Functional Requirements"),
  H2("4.1  Functional Hierarchy"),
  P("The system decomposes into six features. Every feature below has at least one requirement in Section 4.4 and at least one use case in Section 4.3."),
  BULLETS([
    "**1. Account and access management**",
    "1.1 Registration and login", "1.2 Session tokens and refresh", "1.3 API key issue, listing and revocation", "1.4 Role and tier assignment",
    "**2. Content submission**",
    "2.1 Text submission", "2.2 File upload", "2.3 URL submission and safe server-side fetch", "2.4 Validation and content hashing", "2.5 De-duplication",
    "**3. Detection**",
    "3.1 Text ensemble scoring", "3.2 Image ensemble scoring", "3.3 Score combination and calibration", "3.4 Abstention band",
    "**4. Evidence and reporting**",
    "4.1 Grad-CAM heat-map generation", "4.2 Suspicious text-span attribution", "4.3 Unified response schema", "4.4 Report rendering",
    "**5. History and persistence**",
    "5.1 Per-user submission history", "5.2 Media storage and retrieval", "5.3 Retention and expiry",
    "**6. Administration**",
    "6.1 Rate-limit and retention configuration", "6.2 Audit log", "6.3 Health and usage statistics",
  ]),

  H2("4.2  Use Case Diagram"),
  FIGURE("figures/fig_srs_02_usecase.png", "Figure 2: Use case diagram."),

  H2("4.3  Use Case Descriptions"),
  P("Every use case shown in Figure 2 is described below. Post-conditions and alternate scenarios are stated for each."),
);

/* ----- use case renderer ----- */
function UC(id, name, actors, priority, desc, trigger, pre, post, related, main, alts) {
  add(
    H3(`${id} \u2014 ${name}`),
    TABLE(null, [
      ["Use case ID", id], ["Use case name", name], ["Actor(s)", actors], ["Priority", priority],
      ["Description", desc], ["Trigger", trigger], ["Pre-conditions", pre],
      ["Post-conditions", post], ["Related requirements", related],
    ], [22, 78]),
    P("**Main scenario**", { after: 60 }),
    TABLE(["Step #", "Actor action", "System response"],
      main.map((r, i) => [String(i + 1), r[0], r[1]]), [9, 42, 49]),
    P("**Alternate scenarios and exceptions**", { after: 60 }),
    TABLE(["At step", "Condition", "System response"], alts, [11, 38, 51]),
  );
}

UC("UC-USER-01", "Register / Log in", "Unregistered or Registered User", "Must",
  "Allows a visitor to create an account, and a registered user to sign in and obtain a session token.",
  "The user opens the registration or login page, or a client calls the auth endpoint.",
  "For login: the user already has an account.",
  "The user is authenticated and holds an access token and a refresh token; the session is recorded in the audit log.",
  "FR-001, FR-002, FR-003, FR-004, NFR-009, NFR-010",
  [["Opens the registration or login form.", "Displays the form with email and password fields."],
   ["Enters an email address and a password and submits.", "Validates the format, and for registration checks that the email is not already in use."],
   ["", "Hashes the password with bcrypt (cost factor 12) on registration, or verifies it against the stored hash on login."],
   ["", "Issues a signed access token and a refresh token, and returns the user's public profile."],
   ["", "Writes an audit record and redirects to the dashboard."]],
  [["2", "The email is already registered.", "Rejects the registration with a message saying the address is already in use; no account is created."],
   ["2", "The password is shorter than the minimum length.", "Rejects the request and states the minimum length; no account is created."],
   ["3", "The credentials do not match.", "Returns a generic \u201cinvalid email or password\u201d error that does not reveal whether the address exists."],
   ["3", "Repeated failed attempts from one address.", "The attempt is rate-limited in line with NFR-012 and the refusal is logged."],
   ["4", "This is the first account created on a fresh deployment.", "The account is granted the administrator role, in line with FR-004."]]);

UC("UC-USER-02", "Manage API keys", "Registered User", "Must",
  "Allows a user to create, list and revoke long-lived API keys for programmatic and extension access.",
  "The user opens the API keys page, or the extension's options page performs its one-time connection.",
  "The user is authenticated with a valid access token.",
  "A new key exists and its plaintext value has been shown exactly once, or an existing key is marked revoked and no longer authenticates.",
  "FR-005, FR-006, FR-007, NFR-011",
  [["Opens the API keys page.", "Lists existing keys by name and prefix, with creation and last-used times. Key material is never shown again."],
   ["Enters a name and requests a new key.", "Generates a random key, stores only its SHA-256 hash, and returns the plaintext value once."],
   ["Copies the key into their client or the extension.", "Records the creation in the audit log."],
   ["Selects a key and revokes it.", "Marks the key revoked; subsequent requests using it are rejected with 401."]],
  [["2", "The user already holds the maximum number of active keys.", "Refuses to create another and asks the user to revoke one first."],
   ["3", "The user loses the plaintext key.", "The key cannot be recovered; the user must revoke it and create a replacement."],
   ["4", "The key is already revoked.", "The operation is idempotent and succeeds without changing anything."]]);

UC("UC-USER-03", "Submit text for detection", "Registered User; Inference service (secondary)", "Must",
  "Submits a passage of text and receives a verdict with a calibrated probability and the spans that most influenced it.",
  "The user pastes text and presses Analyse, or a client POSTs text to the detection endpoint.",
  "The user is authenticated; the text modality is enabled on the deployment.",
  "A submission is stored with status `done` and a verdict, or with status `failed` and a recorded error; the result is visible in history.",
  "FR-008, FR-010, FR-014, FR-015, FR-018, FR-019, FR-021, FR-024, NFR-001, NFR-003",
  [["Pastes text and presses Analyse.", "Validates length against the configured maximum and rejects empty input."],
   ["", "Computes the SHA-256 hash of the text and looks for a recent identical submission."],
   ["", "Creates a submission record and enqueues a detection job."],
   ["", "Folds confusable characters, then scores with RoBERTa, Binoculars and the burstiness feature."],
   ["", "Applies the learned combiner, maps the probability to a verdict through the thresholds, and attaches suspicious spans."],
   ["", "Persists the result and returns the verdict, probability, evidence, model name and model version."]],
  [["1", "The text is shorter than the configured minimum word count.", "Returns `uncertain` with a note that the passage is too short to score reliably, rather than guessing."],
   ["1", "The text exceeds the maximum character limit.", "Rejects the submission with 413 and states the limit."],
   ["2", "An identical text was analysed within the de-duplication window.", "Returns the stored verdict immediately, marks the submission `cached` and records which submission it was copied from."],
   ["4", "The text is longer than the model's 512-token window.", "The document is chunked and the per-chunk scores are aggregated; no content is silently discarded."],
   ["4", "The inference service is unreachable or times out.", "The job is retried up to the configured limit; on final failure the submission is marked `failed` with a message, and no verdict is invented."],
   ["5", "The combined probability falls inside the abstention band.", "Reports `uncertain` in line with BR-02."]]);

UC("UC-USER-04", "Upload image for detection", "Registered User; Inference service (secondary)", "Must",
  "Uploads an image file and receives a verdict together with a Grad-CAM heat-map showing the regions that drove it.",
  "The user selects or drags an image file and presses Analyse.",
  "The user is authenticated; the image modality is enabled on the deployment.",
  "The image bytes are stored once under their content hash, and a submission exists carrying the verdict and a heat-map reference.",
  "FR-009, FR-011, FR-012, FR-016, FR-017, FR-020, FR-022, FR-025, NFR-002, NFR-013",
  [["Selects an image file and submits it.", "Checks the declared size against the limit and sniffs the real MIME type from the file's magic bytes."],
   ["", "Computes the SHA-256 hash and checks the de-duplication cache."],
   ["", "Stores the bytes in GridFS under `media/<sha256>` and creates a submission record."],
   ["", "Decodes the image, applies the resize policy and scores it with EfficientNet-B4 and the UnivFD CLIP probe."],
   ["", "Combines the scores, generates a Grad-CAM heat-map and stores it alongside the original."],
   ["", "Returns the verdict with both component scores, the probability and the heat-map reference."]],
  [["1", "The file is larger than the configured maximum.", "Rejects the upload with 413 before reading the whole body."],
   ["1", "The declared extension does not match the sniffed content type.", "Rejects the upload; the sniffed type is authoritative."],
   ["1", "The file is not a supported image type.", "Rejects it and lists the accepted types."],
   ["2", "The identical image was analysed recently.", "Reuses the stored verdict and the already-stored bytes; the image is not written twice."],
   ["4", "The image is corrupt and cannot be decoded.", "Marks the submission `failed` with a decode error rather than scoring noise."],
   ["5", "Grad-CAM generation fails.", "The verdict is still returned, with the evidence field marked unavailable; the failure is logged."]]);

UC("UC-USER-05", "Submit media URL", "Registered User; Inference service (secondary)", "Should",
  "Submits the address of a publicly reachable image so that the server fetches and analyses it.",
  "The user enters a URL and presses Analyse.",
  "The user is authenticated and the URL uses the http or https scheme.",
  "Either a submission exists carrying a verdict for the fetched media, or the request is refused with a stated reason and nothing is fetched.",
  "FR-013, FR-014, FR-023, NFR-014, NFR-015",
  [["Enters a media URL and submits.", "Validates the syntax and rejects any scheme other than http or https."],
   ["", "Checks the URL's reputation with Google Safe Browsing when a key is configured."],
   ["", "Resolves the host and refuses private, loopback and link-local addresses."],
   ["", "Fetches the content with a size cap and a timeout, then sniffs its type."],
   ["", "Proceeds exactly as for an uploaded file, from the hashing step onward."]],
  [["1", "The scheme is `file:`, `ftp:` or another unsupported scheme.", "Rejects the submission."],
   ["2", "Safe Browsing reports the URL as unsafe.", "Refuses to fetch it and tells the user why."],
   ["3", "The host resolves to a private or loopback address.", "Refuses the request; this prevents server-side request forgery."],
   ["4", "The response exceeds the size cap or the fetch times out.", "Aborts the download and marks the submission failed."],
   ["4", "The fetched content is not an image.", "Rejects it rather than attempting to score it."]]);

UC("UC-USER-06", "View detection report", "Registered User", "Must",
  "Opens the full report for a submission, showing the verdict, the component scores, the evidence and the model version.",
  "The user selects a submission from history, or follows the link in the extension panel.",
  "The submission exists and belongs to the requesting user.",
  "The report is displayed; no state changes.",
  "FR-024, FR-025, FR-026, FR-030, NFR-016",
  [["Selects a submission.", "Verifies that the requesting user owns it."],
   ["", "Returns the verdict, calibrated probability, per-detector scores, model name and model version."],
   ["", "Returns the evidence: the heat-map for an image, the suspicious spans for text."],
   ["Reads the report.", "Renders the heat-map beside the original image, or highlights the spans inline."]],
  [["1", "The submission belongs to another user.", "Returns 404 rather than 403, so the existence of another user's submission is not disclosed."],
   ["1", "The submission has expired and been removed by the retention policy.", "Returns 404 with a note that the retention period has elapsed."],
   ["3", "The submission is still processing.", "Shows the current status and continues polling."],
   ["4", "The stored media has been deleted but the record remains.", "Shows the verdict and scores, and marks the image preview unavailable."]]);

UC("UC-USER-07", "Browse submission history", "Registered User", "Must",
  "Lists the user's own past submissions, most recent first, with verdict and probability, and allows a submission to be deleted.",
  "The user opens the history page.",
  "The user is authenticated.",
  "The list is displayed; if a deletion was requested, the submission and its media are removed.",
  "FR-027, FR-028, FR-029, FR-030, NFR-016, NFR-017",
  [["Opens the history page.", "Queries submissions owned by that user, sorted newest first and paginated."],
   ["", "Returns each submission's modality, verdict, probability and timestamp."],
   ["Opens one entry.", "Proceeds as UC-USER-06."],
   ["Deletes an entry.", "Removes the submission record and the media it references, unless another submission shares the same content hash."]],
  [["1", "The user has no submissions.", "Shows an empty state inviting a first submission."],
   ["2", "The history is large.", "Results are paginated; the default page size is applied."],
   ["4", "Another submission references the same stored bytes.", "The record is deleted but the shared bytes are kept."],
   ["4", "The user attempts to delete a submission they do not own.", "Returns 404 and makes no change."]]);

UC("UC-EXT-01", "Scan open web page automatically", "Registered User; Browser extension (primary driver)", "Must",
  "On page load the extension collects the readable text and candidate images, has them scored, and renders a report panel in the top-right corner of the page.",
  "The user opens or navigates to a web page while the extension is enabled and automatic scanning is on.",
  "The extension has been connected once and holds a stored API key.",
  "A panel is displayed in the top-right corner carrying the page-level text verdict and per-image verdicts, or a clear error state.",
  "FR-031, FR-032, FR-033, FR-034, NFR-004, NFR-018",
  [["Opens a web page.", "The content script waits until the document is idle and extracts the readable text, skipping navigation, header, footer and script elements."],
   ["", "Selects candidate images, discarding those below the minimum dimensions, up to the configured maximum per page."],
   ["", "The service worker submits the text and uploads each image's bytes with the stored API key."],
   ["", "Polls each submission until it settles, respecting the configured limits."],
   ["", "Renders a panel in a closed shadow root anchored to the top-right corner, showing the page verdict and a thumbnail verdict per image."],
   ["Clicks through to the full report.", "Opens the report view in a new tab."]],
  [["1", "The page has less text than the configured minimum.", "The text verdict is omitted and the panel reports that the page has too little text to score."],
   ["3", "No API key is stored, or the stored key has been revoked.", "The panel shows a \u201cnot connected\u201d state with a link to the options page; no content is sent."],
   ["3", "The API is unreachable.", "The panel reports that the service is offline and offers a retry; the page is never blocked."],
   ["4", "A submission does not settle within the polling budget.", "The entry is shown as still processing rather than reported as a verdict."],
   ["5", "The user navigates within a single-page application.", "A mutation observer detects the change and the scan is repeated for the new content."],
   ["5", "The user dismisses the panel.", "The panel is removed and is not shown again for the remainder of that page visit."]]);

UC("UC-ADM-01", "Configure rate limits and retention", "Administrator", "Should",
  "Allows an administrator to change the per-tier request limits, the de-duplication window and the media retention period.",
  "The administrator opens the settings page and saves a change.",
  "The requester is authenticated and holds the administrator role.",
  "The new settings are stored and take effect for subsequent requests; the change is recorded in the audit log.",
  "FR-035, FR-036, FR-038, NFR-012, NFR-017",
  [["Opens the settings page.", "Returns the effective settings, which are the stored values layered over the environment defaults."],
   ["Changes a value and saves.", "Validates the value against its permitted range."],
   ["", "Persists the setting, invalidates the cached copy and writes an audit record."],
   ["", "Applies the new value to subsequent requests without a restart."]],
  [["1", "The requester is not an administrator.", "Returns 403 and writes an audit record of the refused attempt."],
   ["2", "The value is out of range or not a number.", "Rejects the change and states the permitted range; the stored value is unchanged."],
   ["2", "Retention is set to 0.", "Interpreted as \u201ckeep indefinitely\u201d: submissions are stored without an expiry and the media sweeper is disabled."],
   ["3", "Two administrators save at the same time.", "The last write wins; both changes appear in the audit log."]]);

UC("UC-ADM-02", "Review audit log and usage stats", "Administrator", "Could",
  "Allows an administrator to review privileged actions and aggregate usage without reading any user's submitted content.",
  "The administrator opens the audit or statistics view.",
  "The requester is authenticated and holds the administrator role.",
  "The requested records are displayed; no state changes.",
  "FR-037, FR-038, FR-039, BR-03, NFR-017",
  [["Opens the audit view.", "Returns audit records newest first, paginated."],
   ["Opens the statistics view.", "Returns submission counts by modality, verdict and day, and the health of each component."],
   ["Reads the records.", "Renders them; submitted text and images are not included."]],
  [["1", "The requester is not an administrator.", "Returns 403."],
   ["1", "A record is older than the audit retention period.", "It has already been removed by the audit TTL and does not appear."],
   ["2", "A downstream component is unhealthy.", "The statistics view reports the component as down rather than failing the whole page."]]);

/* --- continued --- */

/* ------------------------------------- 4.4 functional requirements list */
add(
  PAGEBREAK(),
  H2("4.4  Functional Requirements List"),
  P("Each requirement is a single, testable statement. \u201cThe system shall\u201d is implied by the table."),
  P("**Table 1: Functional requirements**", { after: 80 }),
  TABLE(["ID", "Requirement", "Priority", "Use case", "Source"], [
    ["FR-001", "Allow a visitor to register with an email address and a password.", "Must", "UC-USER-01", "Stakeholder: end user"],
    ["FR-002", "Store passwords only as a bcrypt hash with a cost factor of at least 12; never in plaintext or reversible form.", "Must", "UC-USER-01", "Security policy"],
    ["FR-003", "Authenticate a registered user and issue a signed access token and a refresh token.", "Must", "UC-USER-01", "Stakeholder: end user"],
    ["FR-004", "Assign the administrator role to the first account created on a deployment, and the user role to every later account.", "Should", "UC-USER-01", "Operations"],
    ["FR-005", "Allow an authenticated user to create a named API key, returning its plaintext value exactly once.", "Must", "UC-USER-02", "API consumer"],
    ["FR-006", "Store only a hash of each API key, together with a non-secret prefix for display.", "Must", "UC-USER-02", "Security policy"],
    ["FR-007", "Allow a user to list and revoke their own API keys, and reject any request made with a revoked key.", "Must", "UC-USER-02", "API consumer"],
    ["FR-008", "Accept a text submission and classify it as human-written or AI-generated.", "Must", "UC-USER-03", "Objective O2"],
    ["FR-009", "Accept an uploaded image file and classify it as a real photograph or AI-generated.", "Must", "UC-USER-04", "Objective O2"],
    ["FR-010", "Reject a text submission longer than the configured maximum character count.", "Must", "UC-USER-03", "Constraint C-07"],
    ["FR-011", "Reject an uploaded file larger than the configured maximum size.", "Must", "UC-USER-04", "Operations"],
    ["FR-012", "Determine a file's type from its content, not its declared extension, and reject any type not on the accepted list.", "Must", "UC-USER-04", "Security policy"],
    ["FR-013", "Accept a publicly reachable http or https media URL, fetch it server-side and analyse the result.", "Should", "UC-USER-05", "Stakeholder: end user"],
    ["FR-014", "Compute the SHA-256 hash of every submission's content and record it on the submission.", "Must", "UC-USER-03, UC-USER-04", "Objective O1"],
    ["FR-015", "Reuse the stored verdict when an identical content hash was analysed within the de-duplication window, marking the new submission as cached and recording its source.", "Must", "UC-USER-03", "BR-05"],
    ["FR-016", "Score text with an ensemble of a supervised RoBERTa classifier, the Binoculars zero-shot detector and a sentence-level burstiness feature.", "Must", "UC-USER-03", "Objective O3"],
    ["FR-017", "Score images with an ensemble of a fine-tuned EfficientNet-B4 classifier and a linear probe over frozen CLIP ViT-L/14 features.", "Must", "UC-USER-04", "Objective O3"],
    ["FR-018", "Combine component scores using a logistic combiner fitted only on the validation split, and return a calibrated probability.", "Must", "UC-USER-03, UC-USER-04", "Objective O3"],
    ["FR-019", "Normalise visually confusable Unicode characters to their ASCII equivalents before tokenising text, using a length-preserving mapping.", "Must", "UC-USER-03", "Measured homoglyph vulnerability"],
    ["FR-020", "Apply a resize policy that preserves aspect ratio and does not squash images to a fixed square, so that generation artefacts survive preprocessing.", "Must", "UC-USER-04", "Objective O4"],
    ["FR-021", "Chunk text longer than the model's 512-token window and aggregate the per-chunk scores rather than truncating the document.", "Must", "UC-USER-03", "Constraint C-07"],
    ["FR-022", "Produce a Grad-CAM heat-map for every completed image submission and store it alongside the original.", "Must", "UC-USER-04", "Objective O6"],
    ["FR-023", "Refuse to fetch a URL that resolves to a private, loopback or link-local address.", "Must", "UC-USER-05", "Security policy"],
    ["FR-024", "Return, for every verdict, the calibrated probability, the per-detector component scores, the model name and the model version.", "Must", "UC-USER-03, UC-USER-06", "BR-01"],
    ["FR-025", "Return structured evidence appropriate to the modality: a heat-map reference for images, suspicious spans for text.", "Must", "UC-USER-04, UC-USER-06", "Objective O6"],
    ["FR-026", "Report the verdict `uncertain` when the calibrated probability falls between the configured low and high thresholds.", "Must", "UC-USER-06", "BR-02"],
    ["FR-027", "List a user's own submissions, most recent first, with pagination.", "Must", "UC-USER-07", "Stakeholder: end user"],
    ["FR-028", "Allow a user to read and delete only their own submissions, and return 404 for any submission owned by another user.", "Must", "UC-USER-07", "BR-03"],
    ["FR-029", "Retain stored media only for the configured retention period, and delete it automatically once that period elapses.", "Must", "UC-USER-07", "BR-04"],
    ["FR-030", "Keep a submission and its media indefinitely when the retention period is configured as zero.", "Should", "UC-USER-06, UC-USER-07", "Stakeholder: end user"],
    ["FR-031", "Extract the readable text of an open page automatically, excluding navigation, header, footer and script content.", "Must", "UC-EXT-01", "Objective O7"],
    ["FR-032", "Select candidate images from an open page, discarding those below the configured minimum dimensions and capping the number scored per page.", "Must", "UC-EXT-01", "Objective O7"],
    ["FR-033", "Render the page report in a panel anchored to the top-right corner of the page, inside a closed shadow root so that page styles cannot affect it.", "Must", "UC-EXT-01", "Stakeholder: end user"],
    ["FR-034", "Upload image bytes from the extension rather than asking the server to fetch the image URL, so that images requiring page context are still analysed.", "Must", "UC-EXT-01", "Constraint C-03"],
    ["FR-035", "Allow an administrator to configure per-tier rate limits, the de-duplication window and the retention period without a restart.", "Should", "UC-ADM-01", "Operations"],
    ["FR-036", "Reject a configuration value outside its permitted range and leave the stored value unchanged.", "Should", "UC-ADM-01", "Operations"],
    ["FR-037", "Expose aggregate usage statistics by modality, verdict and day to administrators, without exposing submitted content.", "Could", "UC-ADM-02", "BR-03"],
    ["FR-038", "Write an audit record for every privileged action, naming the acting user, the action, the target and the time.", "Must", "UC-ADM-01, UC-ADM-02", "BR-06"],
    ["FR-039", "Expose a health endpoint reporting the status of the database, the queue, the storage driver and each loaded detector.", "Must", "UC-ADM-02", "Operations"],
    ["FR-040", "Enqueue detection work asynchronously and return the verdict synchronously when it completes inside the configured wait window, otherwise allow the client to poll for it.", "Must", "UC-USER-03, UC-USER-04", "Objective O7"],
  ], [8, 46, 9, 18, 19]),
  PAGEBREAK(),
);

/* --------------------------------- 5. Non-functional requirements */
add(
  H1("5.  Non-Functional Requirements"),
  P("Every requirement below states a number, a threshold or a verifiable condition. Values marked **measured** were obtained on this project's own evaluation splits or on the running system; values marked **target** are not yet verified and will be confirmed in FYP-II."),
  P("**Table 2: Non-functional requirements**", { after: 80 }),

  H2("5.1  Performance Requirements"),
  TABLE(["ID", "Requirement", "Measure / how verified", "Priority"], [
    ["NFR-001", "A text submission of up to 1,000 words shall return a verdict within 3 s end-to-end, measured from request receipt to response, on a GPU deployment.", "Measured: 82\u2013104 ms through the inference endpoint on an RTX 3050. Verified by timed API calls.", "Must"],
    ["NFR-002", "An image submission of up to 25 MB shall return a verdict within 3 s end-to-end on a GPU deployment.", "Measured: 173\u2013765 ms including Grad-CAM, first call warm-up included. Verified by timed API calls.", "Must"],
    ["NFR-003", "On a CPU-only deployment the latency budget is relaxed to 15 s per submission, and the client shall poll rather than block.", "Measured: roughly 9 s per text submission on CPU. Verified by timed API calls with CUDA disabled.", "Should"],
    ["NFR-004", "The extension panel shall display an initial state within 1.5 s of page load, before detection completes, so the page is never blocked.", "Target. Verified by extension timing on at least five live sites.", "Must"],
    ["NFR-005", "The API shall sustain 200 requests per second with a 95th-percentile latency below 500 ms for cached and non-inference endpoints.", "Target. Verified by a k6 load test.", "Should"],
    ["NFR-006", "The system shall operate with all detectors for both modalities resident in 6 GB of GPU memory.", "Measured: both ensembles load concurrently on a 6 GB RTX 3050. Verified from the health endpoint and GPU memory reporting.", "Must"],
    ["NFR-007", "A repeated submission of identical content shall return within 500 ms by reusing the cached verdict.", "Target. Verified by submitting the same content twice and timing the second call.", "Should"],
  ], [9, 40, 42, 9]),

  H2("5.2  Safety Requirements"),
  TABLE(["ID", "Requirement", "Measure / how verified", "Priority"], [
    ["NFR-008", "The system shall never present a verdict as certain. Every verdict shall carry a calibrated probability, and probabilities inside the abstention band (0.2 to 0.5) shall be reported as `uncertain`.", "Inspection of the response schema and the combiner thresholds; unit tests on the verdict mapping.", "Must"],
    ["NFR-009", "The system shall not delete a user's submission or media without either an explicit user action or the expiry of the configured retention period.", "Inspection of the retention sweeper; test that a submission with a null expiry survives a sweep.", "Must"],
    ["NFR-010", "A failed detection shall be recorded as `failed` with a diagnostic message, and shall never be reported as a verdict.", "Fault-injection test with the inference service stopped.", "Must"],
    ["NFR-011", "The documentation presented to users shall state the measured limitations of the detectors, in particular the reduced accuracy on unseen image generators.", "Inspection of the user documentation listed in Section 7.", "Should"],
  ], [9, 40, 42, 9]),

  H2("5.3  Security Requirements"),
  TABLE(["ID", "Requirement", "Measure / how verified", "Priority"], [
    ["NFR-012", "Every endpoint other than registration, login and health shall require a valid JWT or a valid API key, and shall return 401 otherwise.", "Automated API tests covering each route unauthenticated.", "Must"],
    ["NFR-013", "Requests shall be rate-limited per user and tier, defaulting to 30 requests per minute for the free tier and 120 for the pro tier.", "Automated test that exceeds the limit and asserts 429.", "Must"],
    ["NFR-014", "All uploads shall be validated server-side by content sniffing; the client-supplied filename and content type shall not be trusted.", "Test that uploads a PNG renamed with a .txt extension and asserts correct handling.", "Must"],
    ["NFR-015", "Server-side URL fetches shall refuse private, loopback, link-local and IPv4-mapped addresses, and shall enforce a size cap and a timeout.", "Automated SSRF test suite covering literal private IPs, localhost names and non-http schemes.", "Must"],
    ["NFR-016", "A user shall be unable to read or delete another user's submission; attempts shall return 404 rather than 403.", "Automated ownership test with two accounts.", "Must"],
    ["NFR-017", "Every privileged action shall be written to an append-only audit log retained for 90 days.", "Inspection of the audit TTL index; test that a settings change creates a record.", "Must"],
    ["NFR-018", "The extension shall transmit page content only to the configured API origin, and shall send nothing when it holds no API key.", "Inspection of the manifest's host permissions; network capture during a scan with no key stored.", "Must"],
    ["NFR-019", "Secrets shall be supplied by environment variables or a local environment file, and shall never be committed to version control.", "Inspection: the environment file is listed in .gitignore; credential hashes are masked in exports.", "Must"],
  ], [9, 40, 42, 9]),

  H2("5.4  Reliability and Availability"),
  TABLE(["ID", "Requirement", "Measure / how verified", "Priority"], [
    ["NFR-020", "A failed detection job shall be retried up to three times with backoff before being marked failed.", "Fault-injection test; inspection of the attempts counter on the submission.", "Must"],
    ["NFR-021", "Failure of the inference service shall not crash the API; submissions shall queue or fail cleanly and the health endpoint shall report the component as down.", "Test with the inference service stopped: the API must stay responsive.", "Must"],
    ["NFR-022", "The system shall target 95% availability during the demonstration period, excluding planned restarts.", "Target. Verified by uptime sampling of the health endpoint.", "Should"],
    ["NFR-023", "No committed submission shall be lost on a clean restart of the API.", "Measured: a user account, two submissions and the stored media survived an API restart. Verified by restart test.", "Must"],
  ], [9, 40, 42, 9]),

  H2("5.5  Usability Requirements"),
  TABLE(["ID", "Requirement", "Measure / how verified", "Priority"], [
    ["NFR-024", "A first-time user shall be able to complete a detection within three interactions of reaching the dashboard: choose modality, provide content, press Analyse.", "Task walkthrough with five users not involved in the project.", "Should"],
    ["NFR-025", "The extension shall require exactly one connection step, after which it operates without further user action.", "Inspection: the options page performs login and key creation in a single Connect action.", "Must"],
    ["NFR-026", "Verdict meaning shall never be carried by colour alone; the verdict word shall always be shown.", "Inspection of the report view and the extension panel.", "Must"],
    ["NFR-027", "Text shall meet a contrast ratio of at least 4.5:1 against its background, and all controls shall be reachable by keyboard.", "Contrast check and keyboard-only walkthrough.", "Should"],
    ["NFR-028", "The interface shall be in English in this release.", "Inspection.", "Won't (this release)"],
  ], [9, 40, 42, 9]),

  H2("5.6  Maintainability, Portability and Scalability"),
  TABLE(["ID", "Requirement", "Measure / how verified", "Priority"], [
    ["NFR-029", "Each detector shall be independently replaceable: adding or removing one shall not require changes to the API or the clients.", "Inspection: detectors are constructed from environment settings by a registry; a disabled detector is skipped and reported on the health endpoint.", "Must"],
    ["NFR-030", "Media storage shall be addressed through a single interface with interchangeable drivers, so that the storage backend can be changed by configuration alone.", "Measured: `gridfs`, `local` and `s3` drivers satisfy one interface, selected by `STORAGE_DRIVER`; a driver test suite covers the contract.", "Must"],
    ["NFR-031", "Every model artefact shall carry a semantic version, and every verdict shall record the version that produced it.", "Inspection of the model manifest and the stored result.", "Must"],
    ["NFR-032", "Automated tests shall cover the API routes and the storage contract, and shall pass before any change is merged.", "Measured: 25 automated tests pass (17 API and SSRF, 8 storage-driver).", "Must"],
    ["NFR-033", "The system shall run on Windows 11 and on Ubuntu 22.04 with no source changes, configuration excepted.", "Target. Verified by a clean install on both platforms.", "Should"],
    ["NFR-034", "The architecture shall permit the inference service to be moved to a separate host without changing the API's source, by configuration alone.", "Inspection: the inference base URL is a configuration value.", "Should"],
    ["NFR-035", "Detection work shall be dispatched through a queue abstraction rather than run directly in the request handler, so that the worker implementation can be replaced without altering the API.", "Inspection: the queue interface and its in-process implementation; the processor is called by the queue, never by a route.", "Should"],
  ], [9, 40, 42, 9]),
  PAGEBREAK(),
);
/* --- continued --- */

/* ------------------------------------------------ 6. Data requirements */
add(
  H1("6.  Data Requirements"),
  P("This section describes the data the system stores or processes. The physical database design, including the full data dictionary, is given in the SDS, Section 5.1."),
  TABLE(["Data entity", "Description", "Key attributes"], [
    ["User", "A person holding an account.", "email (unique), name, bcrypt password hash, role, tier, created-at"],
    ["ApiKey", "A long-lived credential belonging to one user, used by the extension and by API consumers.", "owner, name, display prefix, key hash (unique), last-used-at, revoked-at"],
    ["Submission", "One request to analyse one piece of content, and the verdict produced for it.", "owner, modality, source, client, SHA-256 hash, filename, MIME type, size, text, media key, status, cached flag, result, expiry, timestamps"],
    ["Result (embedded in Submission)", "The verdict envelope returned by the inference service.", "verdict, ai_probability, confidence, per-detector component scores, evidence, thresholds, model name, model version, latency"],
    ["Media object", "The stored bytes of an uploaded or fetched image, and of each generated heat-map.", "content-hash key, length, chunk size, upload date, MIME type, binary chunks"],
    ["Audit record", "One privileged or security-relevant action.", "acting user, action, target, IP address, metadata, created-at"],
    ["Settings", "The single, administrator-editable configuration document.", "retention hours, de-duplication hours, per-tier rate limits"],
  ], [20, 36, 44]),
  P("**Training and evaluation data.** The corpora below are used offline to build the detectors. They are never mixed with user submissions, and user submissions are never added to them."),
  TABLE(["Corpus", "Modality", "Quantity used", "Role"], [
    ["HC3", "Text", "72,348 documents", "Human and ChatGPT answers to the same questions"],
    ["RAID", "Text", "104,747 documents", "Eleven generators and eleven adversarial attack types"],
    ["CIFAKE", "Image", "part of 100,722 images", "CIFAR-10 photographs and diffusion-generated fakes"],
    ["GenImage", "Image", "part of 100,722 images", "ImageNet photographs plus five generator families"],
  ], [18, 14, 26, 42]),
  P("After cleaning and de-duplication the built datasets hold **177,095 text documents** and **100,722 images**. Splits are made group-wise, so that the same source question or source document never appears in two splits, and four image generator families are held out entirely for cross-generator evaluation."),
  P("**Data retention, backup and privacy.** Submitted content is readable only by the submitting user. Media is deleted automatically once the retention period elapses; the default is 72 hours and the value is administrator-configurable, with zero meaning \u201ckeep indefinitely\u201d. Audit records are kept for 90 days by a database-level expiry. Because media is stored inside the same database as the metadata that references it, a single database dump is a complete and consistent backup. Password and API-key material is stored only as a hash and is masked in any export."),

  H1("7.  User Documentation"),
  P("The following documentation is delivered with the system."),
  BULLETS([
    "**Quick-start guide** \u2014 installing the extension, connecting it once, and running a first detection.",
    "**Web application user guide** \u2014 the submission, report and history screens, and how to read a verdict.",
    "**Interpretation guide** \u2014 what the probability means, what the abstention band means, and the measured limitations, including reduced accuracy on unseen image generators.",
    "**REST API reference** \u2014 endpoints, authentication, request and response schemas, error codes and rate limits.",
    "**Administrator guide** \u2014 configuration, retention, rate limits, backup and restore, and reading the audit log.",
    "**Dataset and model report** \u2014 corpora, labelling, preprocessing and measured evaluation results; delivered as `docs/DATASET.md` and the generated evaluation reports.",
    "**Troubleshooting guide** \u2014 common failures: the inference service offline, a revoked API key, CPU-only slowness, GPU memory exhaustion.",
  ]),
  PAGEBREAK(),

  H1("8.  Acceptance Criteria"),
  P("The system is accepted as complete for FYP-I when the criteria below are satisfied, the evidence named is produced, and the supervisor approves. Accuracy thresholds are those set in the approved proposal."),
  P("**Model accuracy exit criteria**", { after: 80 }),
  TABLE(["Modality", "Metric", "Minimum target", "Stretch target", "Measured (FYP-I)", "Status"], [
    ["Text", "F1 score", "0.88", "0.93", "0.9844 (validation, text-roberta 1.2.0); 0.993 (test, 1.1.0)", "Met, stretch exceeded"],
    ["Text", "AUC-ROC", "Not set", "Not set", "0.9999 (validation)", "Met"],
    ["Image", "AUC-ROC (in-distribution)", "0.90", "0.95", "Above 0.99 on the held-out test split", "Met, stretch exceeded"],
    ["Image", "AUC-ROC (unseen generators)", "Not set", "Not set", "0.874 for the CLIP probe alone; 0.408 for the CNN alone", "Reported as a measured generalization gap"],
    ["All", "False positive rate", "below 8%", "below 4%", "2.71% (text, validation)", "Met, stretch exceeded"],
  ], [10, 20, 13, 13, 30, 14]),
  P("The cross-generator image result is reported rather than hidden. It is the project's principal negative finding: the image ensemble is close to perfect in distribution and degrades substantially on generator families absent from training, which is precisely the gap the project set out to measure."),
  P("**Functional acceptance criteria**", { after: 80 }),
  TABLE(["Req. ID", "Acceptance criterion", "Verification method"], [
    ["FR-001, FR-003", "Given a new visitor, when they register and then log in, then they receive a valid token and reach the dashboard.", "Automated API test"],
    ["FR-005, FR-007", "Given an authenticated user, when they create an API key and then revoke it, then the key authenticates before revocation and returns 401 after it.", "Automated API test"],
    ["FR-008, FR-016", "Given a 19-word passage generated by ChatGPT, when it is submitted, then the verdict is `ai_generated`.", "Test with a fixed repro set; measured 1.000 probability on the current model"],
    ["FR-008", "Given a short human-written passage, when it is submitted, then the verdict is `real`.", "Test with a fixed repro set; measured 0.000 on five human samples"],
    ["FR-009, FR-017", "Given an image from the held-out test split, when it is uploaded, then the verdict matches its label.", "Test over a labelled sample"],
    ["FR-019", "Given an AI-generated text whose characters have been replaced with Cyrillic and Greek look-alikes, when it is submitted, then it is still detected.", "Measured: recall rose from 0.035 to 1.000 and AUC from 0.686 to 0.996 after the confusable fold"],
    ["FR-015", "Given the same content submitted twice inside the de-duplication window, when the second request is made, then it returns the stored verdict and is marked cached.", "Automated API test"],
    ["FR-022, FR-025", "Given a completed image submission, when the report is opened, then a Grad-CAM heat-map is present.", "Automated test asserting the evidence field; visual inspection"],
    ["FR-026", "Given a probability inside the abstention band, when the verdict is produced, then it is reported as `uncertain`.", "Unit test on the verdict mapping"],
    ["FR-028", "Given two users, when one requests the other's submission, then the response is 404 and no content is disclosed.", "Automated ownership test"],
    ["FR-030", "Given retention configured as zero, when the retention sweep runs, then no submission or media is deleted.", "Measured: submissions are stored with a null expiry and survive a restart and a sweep"],
    ["FR-031, FR-033", "Given a page with readable text, when it is opened with the extension enabled, then a panel appears in the top-right corner carrying a verdict.", "Manual test on at least five varied live sites"],
    ["FR-039", "Given a running deployment, when the health endpoint is called, then it reports database, queue, storage and per-detector status.", "Automated API test"],
  ], [16, 54, 30]),
  P("**Overall acceptance.** Acceptance requires that every Must requirement passes, that no Must requirement is in a failed state, that the accuracy thresholds above are met or the shortfall is documented and explained, and that the supervisor signs off the version recorded in the sign-off table."),
  PAGEBREAK(),
);

/* --------------------------------- 9. Traceability matrix */
add(
  H1("9.  Requirements Traceability Matrix"),
  P("Every requirement is linked to the use case that exercises it, the design element in the SDS that realises it, and the test case that will verify it. Test identifiers are allocated here and the tests themselves are written in FYP-II; a status of **Implemented** means the behaviour exists in the FYP-I build and has been exercised manually or by an automated test."),
  TABLE(["Req. ID", "Use case", "Design reference (SDS section)", "Test case ID", "Status", "Priority"], [
    ["FR-001", "UC-USER-01", "5.1.2 User; 5.5.2 /v1/auth/register", "TC-001", "Implemented", "Must"],
    ["FR-002", "UC-USER-01", "5.6 Security design", "TC-002", "Implemented", "Must"],
    ["FR-003", "UC-USER-01", "5.5.2 /v1/auth/login", "TC-003", "Implemented", "Must"],
    ["FR-004", "UC-USER-01", "5.1.2 User.role", "TC-004", "Implemented", "Should"],
    ["FR-005", "UC-USER-02", "5.1.2 ApiKey; 5.5.2 /v1/keys", "TC-005", "Implemented", "Must"],
    ["FR-006", "UC-USER-02", "5.6 Security design", "TC-006", "Implemented", "Must"],
    ["FR-007", "UC-USER-02", "5.5.2 /v1/keys", "TC-007", "Implemented", "Must"],
    ["FR-008", "UC-USER-03", "5.2 TextEnsemble; Figure 5", "TC-008", "Implemented", "Must"],
    ["FR-009", "UC-USER-04", "5.2 ImageEnsemble; Figure 5", "TC-009", "Implemented", "Must"],
    ["FR-010", "UC-USER-03", "5.5.2 /v1/detect", "TC-010", "Implemented", "Must"],
    ["FR-011", "UC-USER-04", "5.5.2 /v1/detect", "TC-011", "Implemented", "Must"],
    ["FR-012", "UC-USER-04", "5.6 Security design", "TC-012", "Implemented", "Must"],
    ["FR-013", "UC-USER-05", "5.5.2 /v1/detect; 5.6", "TC-013", "Implemented", "Should"],
    ["FR-014", "UC-USER-03, UC-USER-04", "5.1.2 Submission.sha256", "TC-014", "Implemented", "Must"],
    ["FR-015", "UC-USER-03", "5.3.2 Figure 8, step 3", "TC-015", "Implemented", "Must"],
    ["FR-016", "UC-USER-03", "5.4 Domain-specific design", "TC-016", "Implemented", "Must"],
    ["FR-017", "UC-USER-04", "5.4 Domain-specific design", "TC-017", "Implemented", "Must"],
    ["FR-018", "UC-USER-03, UC-USER-04", "5.4 Combiner; Figure 5", "TC-018", "Implemented", "Must"],
    ["FR-019", "UC-USER-03", "5.4 Confusable fold", "TC-019", "Implemented", "Must"],
    ["FR-020", "UC-USER-04", "5.4 Resize policy", "TC-020", "Implemented", "Must"],
    ["FR-021", "UC-USER-03", "5.4 Chunking and aggregation", "TC-021", "Implemented", "Must"],
    ["FR-022", "UC-USER-04", "5.4 Grad-CAM; Figure 8, step 11", "TC-022", "Implemented", "Must"],
    ["FR-023", "UC-USER-05", "5.6 SSRF guard", "TC-023", "Implemented", "Must"],
    ["FR-024", "UC-USER-03, UC-USER-06", "5.5.2 Response schema", "TC-024", "Implemented", "Must"],
    ["FR-025", "UC-USER-04, UC-USER-06", "5.5.2 Response schema; 5.4", "TC-025", "Implemented", "Must"],
    ["FR-026", "UC-USER-06", "5.4 Thresholds and abstention", "TC-026", "Implemented", "Must"],
    ["FR-027", "UC-USER-07", "5.5.2 /v1/submissions", "TC-027", "Implemented", "Must"],
    ["FR-028", "UC-USER-07", "5.6 Ownership checks", "TC-028", "Implemented", "Must"],
    ["FR-029", "UC-USER-07", "5.1.2 Submission.expiresAt; 4 Data management", "TC-029", "Implemented", "Must"],
    ["FR-030", "UC-USER-06, UC-USER-07", "5.1.2 Submission.expiresAt", "TC-030", "Implemented", "Should"],
    ["FR-031", "UC-EXT-01", "5.5.1 Extension panel; Figure 11", "TC-031", "Implemented", "Must"],
    ["FR-032", "UC-EXT-01", "5.5.1 Extension panel", "TC-032", "Implemented", "Must"],
    ["FR-033", "UC-EXT-01", "5.5.1 Extension panel; Figure 11", "TC-033", "Implemented", "Must"],
    ["FR-034", "UC-EXT-01", "3.1 Component responsibilities", "TC-034", "Implemented", "Must"],
    ["FR-035", "UC-ADM-01", "5.1.2 Settings; 5.5.2 /v1/admin", "TC-035", "Implemented", "Should"],
    ["FR-036", "UC-ADM-01", "5.5.2 /v1/admin", "TC-036", "Implemented", "Should"],
    ["FR-037", "UC-ADM-02", "5.5.2 /v1/admin/stats", "TC-037", "Planned", "Could"],
    ["FR-038", "UC-ADM-01, UC-ADM-02", "5.1.2 Audit", "TC-038", "Implemented", "Must"],
    ["FR-039", "UC-ADM-02", "5.5.2 /health", "TC-039", "Implemented", "Must"],
    ["FR-040", "UC-USER-03, UC-USER-04", "3.1 queue + processor; Figure 8", "TC-040", "Implemented", "Must"],
    ["NFR-001", "UC-USER-03", "3.3 Deployment; 5.4", "TC-101", "Implemented", "Must"],
    ["NFR-002", "UC-USER-04", "3.3 Deployment; 5.4", "TC-102", "Implemented", "Must"],
    ["NFR-003", "UC-USER-03", "3.3 Deployment", "TC-103", "Implemented", "Should"],
    ["NFR-004", "UC-EXT-01", "5.5.1 Extension panel", "TC-104", "Planned", "Must"],
    ["NFR-005", "Cross-cutting", "3.2 Software architecture", "TC-105", "Planned", "Should"],
    ["NFR-006", "Cross-cutting", "3.3 Deployment; 3.4 Technology stack", "TC-106", "Implemented", "Must"],
    ["NFR-008", "UC-USER-06", "5.4 Thresholds and abstention", "TC-108", "Implemented", "Must"],
    ["NFR-010", "UC-USER-03", "5.3.3 State diagram", "TC-110", "Implemented", "Must"],
    ["NFR-012", "Cross-cutting", "5.6 Security design", "TC-112", "Implemented", "Must"],
    ["NFR-013", "UC-ADM-01", "5.6 Security design", "TC-113", "Implemented", "Must"],
    ["NFR-014", "UC-USER-04", "5.6 Security design", "TC-114", "Implemented", "Must"],
    ["NFR-015", "UC-USER-05", "5.6 SSRF guard", "TC-115", "Implemented", "Must"],
    ["NFR-016", "UC-USER-07", "5.6 Ownership checks", "TC-116", "Implemented", "Must"],
    ["NFR-017", "UC-ADM-02", "5.1.2 Audit", "TC-117", "Implemented", "Must"],
    ["NFR-018", "UC-EXT-01", "5.6 Security design", "TC-118", "Implemented", "Must"],
    ["NFR-020", "UC-USER-03", "5.3.3 State diagram", "TC-120", "Implemented", "Must"],
    ["NFR-021", "Cross-cutting", "4 Error handling and logging", "TC-121", "Implemented", "Must"],
    ["NFR-023", "UC-USER-07", "5.1 Database design", "TC-123", "Implemented", "Must"],
    ["NFR-029", "Cross-cutting", "3.1 Component diagram; 5.2", "TC-129", "Implemented", "Must"],
    ["NFR-030", "UC-USER-04", "5.2 StorageDriver; Figure 5", "TC-130", "Implemented", "Must"],
    ["NFR-031", "UC-USER-06", "5.1.2 Submission.result", "TC-131", "Implemented", "Must"],
    ["NFR-032", "Cross-cutting", "7 Test considerations", "TC-132", "Implemented", "Must"],
  ], [10, 20, 32, 12, 14, 12]),
  PAGEBREAK(),
);

/* ------------------------------------------------------- References */
add(
  H1("References"),
  P("[1] G. Bao, Y. Zhao, Z. Teng, L. Yang and Y. Zhang, \u201cFast-DetectGPT: Efficient zero-shot detection of machine-generated text via conditional probability curvature,\u201d in Proc. Int. Conf. Learning Representations (ICLR), 2024.", { indent: 360 }),
  P("[2] A. Hans, A. Schwarzschild, V. Cherepanova, H. Kazemi, A. Saha, M. Goldblum, J. Geiping and T. Goldstein, \u201cSpotting LLMs with Binoculars: Zero-shot detection of machine-generated text,\u201d in Proc. Int. Conf. Machine Learning (ICML), 2024.", { indent: 360 }),
  P("[3] B. Guo, X. Zhang, Z. Wang, M. Jiang, J. Nie, Y. Ding, J. Yue and Y. Wu, \u201cHow close is ChatGPT to human experts? Comparison corpus, evaluation, and detection,\u201d arXiv:2301.07597, 2023. (HC3 corpus)", { indent: 360 }),
  P("[4] L. Dugan, A. Hwang, F. Trhl\u00edk, J. M. Ludan, A. Zhu, H. Xu, D. Ippolito and C. Callison-Burch, \u201cRAID: A shared benchmark for robust evaluation of machine-generated text detectors,\u201d in Proc. 62nd Annu. Meeting Assoc. Computational Linguistics (ACL), 2024.", { indent: 360 }),
  P("[5] U. Ojha, Y. Li and Y. J. Lee, \u201cTowards universal fake image detectors that generalize across generative models,\u201d in Proc. IEEE/CVF Conf. Computer Vision and Pattern Recognition (CVPR), 2023, pp. 24480\u201324489. (UnivFD)", { indent: 360 }),
  P("[6] M. Zhu, H. Chen, Q. Yan, X. Huang, G. Lin, W. Li, Z. Tu, H. Hu, J. Hu and Y. Wang, \u201cGenImage: A million-scale benchmark for detecting AI-generated image,\u201d in Proc. Conf. Neural Information Processing Systems (NeurIPS), Datasets and Benchmarks Track, 2023.", { indent: 360 }),
  P("[7] J. J. Bird and A. Lotfi, \u201cCIFAKE: Image classification and explainable identification of AI-generated synthetic images,\u201d IEEE Access, vol. 12, pp. 15642\u201315650, 2024.", { indent: 360 }),
  P("[8] M. Tan and Q. V. Le, \u201cEfficientNet: Rethinking model scaling for convolutional neural networks,\u201d in Proc. Int. Conf. Machine Learning (ICML), 2019, pp. 6105\u20136114.", { indent: 360 }),
  P("[9] Y. Liu, M. Ott, N. Goyal, J. Du, M. Joshi, D. Chen, O. Levy, M. Lewis, L. Zettlemoyer and V. Stoyanov, \u201cRoBERTa: A robustly optimized BERT pretraining approach,\u201d arXiv:1907.11692, 2019.", { indent: 360 }),
  P("[10] A. Radford, J. W. Kim, C. Hallacy, A. Ramesh, G. Goh, S. Agarwal, G. Sastry, A. Askell, P. Mishkin, J. Clark, G. Krueger and I. Sutskever, \u201cLearning transferable visual models from natural language supervision,\u201d in Proc. Int. Conf. Machine Learning (ICML), 2021, pp. 8748\u20138763. (CLIP)", { indent: 360 }),
  P("[11] R. R. Selvaraju, M. Cogswell, A. Das, R. Vedantam, D. Parikh and D. Batra, \u201cGrad-CAM: Visual explanations from deep networks via gradient-based localization,\u201d in Proc. IEEE Int. Conf. Computer Vision (ICCV), 2017, pp. 618\u2013626.", { indent: 360 }),
  P("[12] IEEE Std 830-1998, IEEE Recommended Practice for Software Requirements Specifications. New York, NY, USA: IEEE, 1998.", { indent: 360 }),
  P("[13] IEEE Std 29148-2018, ISO/IEC/IEEE International Standard \u2014 Systems and Software Engineering \u2014 Life Cycle Processes \u2014 Requirements Engineering. IEEE, 2018.", { indent: 360 }),
  P("[14] Unicode Consortium, \u201cUTS #39: Unicode security mechanisms \u2014 confusable detection.\u201d Accessed: December 3, 2026. [Online]. Available: https://www.unicode.org/reports/tr39/", { indent: 360 }),
  P("[15] Google, \u201cChrome Extensions: Manifest V3.\u201d Accessed: December 4, 2026. [Online]. Available: https://developer.chrome.com/docs/extensions/mv3/intro/", { indent: 360 }),
  P("[16] MongoDB Inc., \u201cGridFS \u2014 MongoDB manual.\u201d Accessed: December 5, 2026. [Online]. Available: https://www.mongodb.com/docs/manual/core/gridfs/", { indent: 360 }),
  PAGEBREAK(),

  H1("Appendices"),
  H2("Appendix A \u2014 Open issues and items to be determined"),
  TABLE(["Issue #", "Open issue / TBD", "Owner", "Due date"], [
    ["1", "The project code is not yet recorded on the title page.", "Bilal Qadri", "Before submission"],
    ["2", "Video detection (the `manipulated` verdict) is deferred to FYP-II; requirements are not written in this version.", "Muhammad Haris", "FYP-II planning"],
    ["3", "The combiner for text model 1.2.0 has not yet been refitted; the deployed build pairs the 1.2.0 classifier with the 1.1.0 combiner.", "Muhammad Haris", "Before FYP-II demo"],
    ["4", "Load testing against NFR-005 (200 RPS, p95 below 500 ms) has not been run.", "Bilal Qadri", "FYP-II"],
    ["5", "Usability walkthrough for NFR-024 with five external users has not been scheduled.", "Muneer Ahmed Babar", "FYP-II"],
    ["6", "Cross-generator image accuracy is below the in-distribution figure; the mitigation strategy for FYP-II is not yet decided.", "Muhammad Haris", "FYP-II planning"],
  ], [10, 54, 20, 16]),
  H2("Appendix B \u2014 Measured evaluation summary"),
  P("Produced by the evaluation scripts in the `ml/` directory of the project repository; reproduced here for reference."),
  TABLE(["Condition", "Detector or ensemble", "Metric", "Value"], [
    ["Text, validation split", "RoBERTa 1.2.0", "AUC", "0.9999"],
    ["Text, validation split", "RoBERTa 1.2.0", "F1", "0.9844"],
    ["Text, validation split", "RoBERTa 1.2.0", "Accuracy", "98.53%"],
    ["Text, validation split", "RoBERTa 1.2.0", "False positive rate", "2.71%"],
    ["Text, test split", "Ensemble 1.1.0", "F1", "0.993"],
    ["Text, adversarial split", "Ensemble 1.1.0", "F1", "0.937"],
    ["Text, homoglyph attack (before fix)", "Ensemble 1.1.0", "Recall / AUC", "0.035 / 0.686"],
    ["Text, homoglyph attack (after fix)", "Ensemble 1.1.0 + confusable fold", "Recall / AUC", "1.000 / 0.996"],
    ["Image, unseen generators", "UnivFD (CLIP probe) alone", "AUC", "0.874"],
    ["Image, unseen generators", "EfficientNet-B4 alone", "AUC", "0.408"],
    ["Image, unseen generators", "Validation-fitted combiner", "AUC", "0.706"],
  ], [30, 30, 22, 18]),
  P("The last three rows are the project's principal negative result and are discussed in Section 8."),
);

/* ------------------------------------------------------------- build */
(async () => {
  const doc = K.buildDoc({
    title: TITLE,
    footerText: "SRS v1.0  \u2014  AI Content Detection Platform",
    sections: body,
  });
  const r = await K.write(doc, "out/FYP-I_SRS_AI_Content_Detection_Platform.docx");
  console.log(`wrote ${r.out}  (${(r.bytes / 1024).toFixed(0)} KB)`);
})();
