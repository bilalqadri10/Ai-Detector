/* Builds FYP-I_SDS_AI_Content_Detection_Platform.docx from the supplied template's structure. */
const K = require("./docxkit");
const { d, P, H1, H2, H3, H4, BULLETS, STEPS, TABLE, FIGURE, CAPTION, PAGEBREAK, TOC, LOGO } = K;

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
    children: [new d.TextRun({ text: "Software Design Specification", size: 30, bold: true, color: "33425E", font: K.FONT })] }),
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
  H1("Document Information"),
  TABLE(null, [
    ["Customer", "FAST School of Computing \u2014 Final Year Project (academic)"],
    ["Project", TITLE],
    ["Document", "Software Design Specification"],
    ["Document version", "1.0"],
    ["Related SRS version", "1.0"],
    ["Status", "Draft \u2014 for supervisor review"],
    ["Author(s)", "Bilal Qadri, Muhammad Haris, Muneer Ahmed Babar"],
    ["Approver(s)", SUP + " (supervisor); " + COSUP + " (co-supervisor)"],
    ["Issue date", "05/12/2026"],
    ["Document location", "[Repository / drive link]"],
  ], [28, 72]),

  H1("Document History"),
  TABLE(["Version", "Name of person", "Date", "Description of change"], [
    ["1.0", "Bilal Qadri", "05/12/26", "Document created; design baselined against the implemented FYP-I build"],
    ["1.0", "Muhammad Haris", "05/12/26", "Contributed the database design, the data dictionary and the storage-driver and queue sections; verified the API interface design against the implemented routes"],
    ["1.0", "Muneer Ahmed Babar", "05/12/26", "Reviewed the image pipeline design and the Grad-CAM evidence path; contributed the resize-policy and cross-generator sections of the algorithmic design"],
  ], [14, 30, 16, 40]),

  H1("Document Sign-Off"),
  TABLE(["Version", "Sign-off authority", "Signature", "Sign-off date"], [
    ["1.0", "Supervisor — Dr. Shahbaz Siddiqui", "", ""],
    ["1.0", "Co-Supervisor — Dr. Ghufran Ahmed", "", ""],
    ["", "", "", ""],
  ], [15, 35, 25, 25]),

  H1("Definitions, Acronyms and Abbreviations"),
  P("Terms already defined in SRS Section 1.3 are not repeated. The following are specific to the design."),
  TABLE(["Term", "Description"], [
    ["SDS", "Software Design Specification (this document)."],
    ["Combiner", "A logistic regression over detector scores, fitted on the validation split only, whose coefficients are folded back into raw feature space for serving."],
    ["Detector", "One scoring component. A modality has two or more; each is independently loadable and may be disabled."],
    ["Ensemble", "The object that holds a modality's detectors and its combiner, and exposes a single `predict` operation."],
    ["Registry", "The object that constructs both ensembles from environment settings at start-up and reports what loaded."],
    ["Storage driver", "An interchangeable implementation of the media-storage interface: `gridfs`, `local` or `s3`."],
    ["GridFS bucket", "A pair of MongoDB collections (`media.files`, `media.chunks`) holding chunked binary objects."],
    ["Media key", "The logical storage address of a stored object, of the form `media/<sha256>` or `heatmaps/<id>.png`."],
    ["Abstention band", "The probability interval between the low and high thresholds in which the verdict is reported as `uncertain`."],
    ["Confusable fold", "A length-preserving mapping of look-alike Unicode codepoints to ASCII, applied before tokenisation."],
    ["Group-wise split", "A train/validation/test split in which all rows sharing a source identifier are assigned to the same split."],
    ["Linear probe", "A single linear layer trained over frozen backbone features, leaving the backbone unchanged."],
    ["TTL index", "A MongoDB index that deletes a document once a date field has passed; a null value is skipped."],
    ["Shadow root (closed)", "An encapsulated DOM subtree whose styles and nodes are isolated from the host page."],
  ], [22, 78]),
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
  P("This Software Design Specification describes **how** the AI Content Detection Platform is designed to satisfy the requirements stated in the SRS, version 1.0. It records the structure of the system, the responsibilities of each part, the data it holds, the interfaces between the parts, and the reasoning behind the choices that were open."),
  P("It is used by the development team as the basis for implementation, by testers as the basis for test design in FYP-II, and by reviewers to judge whether the design is adequate for the requirements it claims to meet."),

  H2("1.2  Intended Audience"),
  BULLETS([
    "**Supervisor** \u2014 reviews and approves the design before FYP-II implementation continues.",
    "**Co-Supervisor** \u2014 reviews the design and advises on the machine-learning method and evaluation.",
    "**Project team** \u2014 implements from it and keeps it current as the build changes.",
    "**Evaluation committee** \u2014 assesses technical depth, soundness and completeness.",
    "**Future maintainers** \u2014 need the reasoning, not only the structure, before changing anything.",
  ]),

  H2("1.3  Project Overview"),
  P("The platform accepts text or an image, scores it with an ensemble of complementary detectors, and returns a calibrated probability together with evidence for the verdict. It is delivered through a React web application and a Chrome Manifest V3 extension that share one REST API. Full background and scope are in SRS Sections 2.1 to 2.5 and are not repeated here."),

  H2("1.4  Scope of the Design"),
  P("This design covers the whole of the FYP-I scope defined in SRS Section 2.5: account and access management, submission, text and image detection, evidence generation, history and persistence, and administration."),
  P("**Deferred to FYP-II.** The following are consciously left out of this design, and the places where they would attach are identified so that adding them does not require restructuring:"),
  TABLE(["Deferred item", "Where it will attach"], [
    ["Video and deepfake detection", "A third ensemble registered alongside text and image in the Registry (Section 5.2); the `manipulated` verdict is already reserved in the response schema; a `video` value is already permitted by the Submission.modality field."],
    ["Separate worker processes", "Detection work already goes through a queue interface, so a broker-backed implementation can be added behind it without changing any calling code."],
    ["ONNX export and inference optimisation", "Behind the detector interface in Section 5.2; replacing a detector's implementation does not affect its callers."],
    ["Refitting the text combiner for model 1.2.0", "Section 5.4; the combiner file is versioned and loaded by path."],
  ], [28, 72]),

  H2("1.5  Document Conventions and References"),
  BULLETS([
    "Notation is **UML 2.x**: component, deployment, class, sequence and state diagrams. Data-flow diagrams follow Gane\u2013Sarson conventions.",
    "Every figure carries a number, a caption and an explanation in the surrounding text.",
    "Identifiers from the SRS (FR-###, NFR-###, UC-\u2026) are used unchanged, so that traceability in Section 6 is mechanical.",
    "Code identifiers, paths, endpoints and configuration keys are set in `monospace`.",
    "This document depends on: the SRS version 1.0; the project proposal (FALL 2026); the dataset report `docs/DATASET.md`; and the standards listed in the References.",
  ]),
  PAGEBREAK(),
);

/* --------------------------------------------- 2. Design considerations */
add(
  H1("2.  Design Considerations"),
  P("This section records the issues that had to be resolved before a complete design could be produced. Assumptions already stated in SRS Section 2.11 are not repeated; only their design consequences are."),

  H2("2.1  Assumptions and Dependencies"),
  TABLE(["#", "Design-level assumption or dependency", "Consequence for the design"], [
    ["DA-01", "A single machine hosts the API, the inference service and the database during FYP-I.", "The inference service binds to loopback and is never exposed; the deployment diagram still separates the nodes so the same design can be split across hosts later."],
    ["DA-02", "One GPU with 6 GB of memory is available, shared by four models.", "Models are loaded once at start-up and held resident; no model is loaded per request. Batch sizes and the choice of EfficientNet-B4 over a larger backbone follow from this."],
    ["DA-03", "Pre-trained weights are downloaded once and cached locally.", "Model sources are resolved at start-up through a registry that accepts either a local path or a hub identifier, so an offline deployment works from the local cache."],
    ["DA-04", "No message broker is deployed in this phase.", "Detection work is dispatched through a queue interface whose in-process implementation runs the job on the API host. A broker-backed implementation can satisfy the same contract later without changing calling code."],
    ["DA-05", "MongoDB 7 or later is available, so GridFS and TTL indexes can be relied on.", "Media is stored in the database rather than on a separate object store, and expiry is delegated to the database rather than implemented in application code."],
    ["DA-06", "The extension runs under Manifest V3.", "No remote code; a service worker instead of a background page; all logic bundled with the extension."],
  ], [8, 42, 50]),

  H2("2.2  Design Constraints"),
  P("The constraints in SRS Section 2.10 that most shape this design, and how the design answers each:"),
  TABLE(["Constraint", "Effect on the design"], [
    ["C-01  GPU memory 6 GB", "EfficientNet-B4 rather than a larger CNN; Qwen2.5-0.5B rather than a larger pair for Binoculars; a frozen CLIP backbone with only a linear probe trained. All four models are resident simultaneously within budget."],
    ["C-02  Manifest V3", "Service-worker architecture; settings in `chrome.storage.local`; the panel injected by a content script rather than served remotely."],
    ["C-03  Cross-origin image access", "The extension reads image bytes in the page context and uploads them, instead of passing a URL for the server to fetch. This also avoids the SSRF guard blocking legitimate private-network images."],
    ["C-04  SSRF risk on URL submission", "A dedicated guard resolves the host and refuses private, loopback, link-local and mapped addresses before any fetch."],
    ["C-07  512-token model input", "Documents longer than the window are chunked and the chunk scores aggregated, rather than truncated."],
  ], [22, 78]),

  H2("2.3  Design Goals and Principles"),
  TABLE(["Quality goal", "Priority", "How the design supports it"], [
    ["Correctness, with a low false-positive rate", "1", "Two independent detectors per modality rather than one; a combiner calibrated on a held-out validation split; an explicit abstention band so the system declines rather than guesses. A false accusation is treated as the most costly error."],
    ["Auditability", "2", "Every verdict carries the model name and version; evidence is produced for every verdict; privileged actions are written to an append-only audit log."],
    ["Security and privacy", "3", "Authentication on every route; ownership checks that return 404 rather than 403; server-side content sniffing; an SSRF guard; retention limits; hashed credentials."],
    ["Maintainability", "4", "Detectors behind one interface and constructed by a registry; storage behind one interface with three drivers; a failed component is skipped and reported rather than crashing the service."],
    ["Performance", "5", "Models loaded once and kept resident; content-hash de-duplication; a short synchronous wait with polling as the fallback; queued work so inference never blocks the API event loop."],
    ["Portability", "6", "No dependence on a specific cloud service; storage, queue and device are all configuration choices."],
  ], [26, 10, 64]),
  P("Where goals conflict, the ordering above decides. The clearest case is correctness against performance: the abstention band deliberately reduces the proportion of submissions that receive a definite answer, and ensembling costs roughly twice the inference time of a single detector. Both costs were accepted."),

  H2("2.4  Risks and Volatile Areas"),
  TABLE(["Risk / volatile area", "Impact", "Design mitigation"], [
    ["New generator families appear and accuracy on them is unknown or poor. This is measured, not hypothetical: the image ensemble scores above 0.99 AUC in distribution but 0.874 (CLIP probe), 0.706 (combiner) and 0.408 (CNN) on unseen generators.", "H", "A generator-agnostic detector is included in each ensemble precisely because it degrades more gracefully. Model artefacts are versioned and swappable without code change, so a retrained detector can be deployed by configuration. The limitation is documented for users rather than concealed."],
    ["Evasion by input manipulation. Measured: a homoglyph substitution attack reduced text recall to 0.035.", "H", "A length-preserving confusable fold normalises look-alike codepoints before tokenisation, restoring recall to 1.000. The fold is a separate, independently testable module so further normalisations can be added."],
    ["The combiner is fitted on one split and may not transfer.", "M", "The combiner is a separate versioned artefact loaded by path, never baked into the detectors, so refitting does not require retraining or redeployment of the models."],
    ["Third-party model weights change or disappear upstream.", "M", "Sources are pinned and cached locally; the registry accepts a local directory, so a deployment can run with no network access."],
    ["Storage growth from retained media.", "M", "Content-addressed keys mean identical uploads are stored once; retention is enforced by a database TTL index plus a sweeper for orphaned bytes."],
    ["Chrome Web Store policy or Manifest V3 changes.", "L", "The extension holds no detection logic; it is a thin client over the same public API the web application uses, so a port to another browser affects only the client layer."],
    ["Single database instance is a single point of failure.", "M", "Accepted for FYP-I. The design keeps all state in one database precisely so that a single dump is a consistent backup; a replica set is a deployment change, not a design change."],
  ], [38, 8, 54]),
  PAGEBREAK(),
);

/* ---------------------------------------------------- 3. Architecture */
add(
  H1("3.  System Architecture"),
  H2("3.1  System Level Architecture"),
  P("The system is partitioned into five deployable or buildable units: two clients, a public API, an internal inference service and a database. A sixth unit, the offline machine-learning pipeline, produces model artefacts but is not deployed and is never called at run time. Figure 1 shows the decomposition and the direction of every call."),
  FIGURE("figures/fig_sds_01_component.png", "Figure 1: System-level architecture (component diagram)."),
  P("The partition follows one rule: **the detectors are reachable only through the API**. The inference service holds no authentication, no user data and no persistence, and binds to loopback. Everything a user is permitted to do is decided in the API layer, which keeps the security surface in one place and lets the inference service be replaced or scaled without touching authorisation logic."),
  TABLE(["Component", "Responsibility", "Interfaces"], [
    ["apps/web", "Deliberate verification: pasted text, file upload, URL submission; report and history views.", "Consumes the REST API over HTTPS with a bearer token."],
    ["apps/extension", "Automatic in-page analysis; renders the verdict panel in the top-right corner.", "Consumes the REST API with an API key; reads the page DOM; `chrome.storage.local` for settings."],
    ["services/api", "The whole of the public contract: authentication, API keys, validation, rate limiting, de-duplication, job management, ownership checks, retention, audit.", "Exposes `/v1/auth`, `/v1/keys`, `/v1/detect`, `/v1/submissions`, `/v1/admin`, `/health`; calls the inference service; uses the storage driver and Mongoose."],
    ["queue + processor", "Runs a detection job: fetch media, call inference, store evidence, update the submission.", "Queue interface; the in-process implementation is the one deployed."],
    ["storage driver", "Reads and writes media objects by logical key.", "One interface, three implementations: `gridfs`, `local`, `s3`."],
    ["services/inference", "Loads the detectors and scores content. Stateless.", "Exposes `/v1/infer/text`, `/v1/infer/image`, `/v1/models`, `/health` on loopback."],
    ["detectkit.text / detectkit.image", "The ensembles: detector implementations, the combiner and evidence generation.", "A single `predict` operation per modality, returning the unified envelope."],
    ["MongoDB + GridFS", "All persistent state: documents and media in one database.", "Wire protocol on TCP 27017."],
    ["ml/ (offline)", "Dataset construction, training, scoring, combiner fitting and evaluation reporting.", "Writes versioned artefacts into `models/`; not called at run time."],
  ], [20, 42, 38]),
  P("**Global error-handling strategy.** Every request passes through one error middleware that converts an internal exception into a typed response with a status code, a machine-readable code and a safe message; stack traces never leave the server. A detector that fails to load is skipped and reported on the health endpoint rather than preventing start-up, so a deployment missing one model still serves the other modality. A detection job that fails is retried with backoff and finally recorded as `failed` with a diagnostic, never as a verdict."),

  H2("3.2  Software Architecture"),
  P("The software is layered, and each layer depends only on the one beneath it. No layer is bypassed: the clients never reach the database, and the inference layer never reaches the data layer."),
  FIGURE("figures/fig_sds_02_layered.png", "Figure 2: Layered software architecture."),
  P("Within the application layer the API follows a conventional request pipeline: CORS and security headers, body parsing and size limits, authentication, rate limiting, route-level schema validation, the route handler, then the error middleware. Two concerns cut across every layer and are therefore shown separately in Figure 2: authentication, which is resolved once at the application layer and carried as a request-scoped user, and the audit log, which records privileged actions wherever they occur."),
  P("The layering is what makes the deferred work in Section 1.4 cheap. Adding video detection adds a third ensemble inside the inference layer and a new enumeration value in the data layer; the presentation and application layers change only to display a third modality."),

  H2("3.3  Deployment Architecture"),
  P("Figure 3 shows the deployment used during FYP-I. Three logical nodes are drawn even though all three are the same laptop, because the boundaries are real: they are the points at which the system can be split across hosts without any source change."),
  FIGURE("figures/fig_sds_03_deployment.png", "Figure 3: Deployment diagram."),
  TABLE(["Node", "Deployed artefacts", "Notes"], [
    ["Client workstation", "Google Chrome; the AI Content Detector extension; the web client.", "The extension is loaded unpacked during development; the web client is served by Vite on port 5173."],
    ["Application host", "Node.js runtime with `services/api` on TCP 4000; Python runtime with `services/inference` on TCP 5000; the `models/` directory; optionally a CUDA-capable GPU.", "The inference port is bound to loopback. Measured on an RTX 3050 6 GB; the service falls back to CPU when CUDA is unavailable."],
    ["Database host", "mongod 8.2.7 on TCP 27017, serving the `aidetect` database including its GridFS buckets.", "Bound to 127.0.0.1 in the development deployment."],
    ["External", "Google Safe Browsing.", "Called by the API only, and only before fetching a user-supplied URL."],
  ], [20, 46, 34]),

  H2("3.4  Technology Stack"),
  TABLE(["Layer / purpose", "Technology", "Version", "Justification"], [
    ["Front end", "React + Vite", "React 18, Vite 5", "Component model suits the report and history views; Vite gives fast reloads during development."],
    ["Browser extension", "Chrome Manifest V3", "MV3", "The only supported extension platform in current Chrome; required for Web Store distribution."],
    ["Public API", "Node.js + Express", "Node 20+, Express 4", "Non-blocking I/O suits an API whose work is delegated; a large, well-understood middleware ecosystem."],
    ["Authentication", "jsonwebtoken + bcryptjs", "RS256 tokens, bcrypt cost 12", "Asymmetric signing lets a verifier check a token without the signing key; bcrypt is a deliberately slow password hash."],
    ["Validation", "zod", "3.x", "Schema validation at the route boundary, so handlers receive typed, already-valid input."],
    ["Job queue", "In-process queue behind a queue interface", "n/a", "Keeps detection work off the request path and gives bounded retry with backoff, with no broker to deploy or operate. The interface is the extension point if horizontal workers are needed later."],
    ["Database", "MongoDB with Mongoose", "MongoDB 8.2, Mongoose 8", "A document model fits the variable `result` envelope; TTL indexes implement retention without application code; GridFS keeps media in the same backup."],
    ["Media storage", "MongoDB GridFS", "driver 6.x", "Chosen over S3/MinIO so the deployment needs no second service and one dump backs up metadata and media consistently. The 16 MB BSON document limit rules out inlining the bytes."],
    ["Inference service", "Flask", "Flask 3", "A thin HTTP wrapper is all that is needed; the heavy work is in PyTorch."],
    ["ML framework", "PyTorch + Hugging Face Transformers", "PyTorch 2.x, Transformers 4.x", "Required by the chosen pre-trained checkpoints; CUDA support with a CPU fallback."],
    ["Text detector A", "RoBERTa, initialised from `roberta-base-openai-detector`", "artefact 1.2.0", "A supervised discriminative classifier; the initialisation already encodes detection-relevant features."],
    ["Text detector B", "Binoculars over Qwen2.5-0.5B and -0.5B-Instruct", "Qwen2.5-0.5B", "Zero-shot and generator-agnostic, so it fails differently from the supervised detector. The 0.5B pair fits the GPU budget."],
    ["Image detector A", "EfficientNet-B4 (timm)", "artefact 1.1.0", "Strong accuracy per parameter; fits the memory budget."],
    ["Image detector B", "UnivFD: frozen CLIP ViT-L/14 + linear probe", "artefact 1.1.0", "Published to generalise across generators better than a fine-tuned CNN; measured here at 0.874 AUC on unseen generators against 0.408 for the CNN."],
    ["Explainability", "Grad-CAM over EfficientNet-B4", "in-house", "Produces a spatial heat-map without modifying the trained model."],
    ["Image handling", "Pillow, torchvision", "Pillow 13, tv 0.24", "Decoding and the aspect-preserving resize policy."],
    ["Testing", "node:test; pytest", "built-in; pytest 8", "25 automated tests currently pass across the API, the SSRF guard and the storage driver."],
    ["Version control", "Git + GitHub", "Git 2.56", "Monorepo with a protected main branch."],
  ], [17, 24, 14, 45]),
  PAGEBREAK(),
);
/* --- continued --- */

/* ------------------------------------------------- 4. Design strategy */
add(
  H1("4.  Design Strategy"),
  P("The strategic decisions that shape the overall organisation, with their reasoning and the trade-off accepted in each case."),
  TABLE(["Concern", "Strategy and reasoning"], [
    ["Future extension / enhancement",
     "Both variable parts of the system sit behind interfaces: a **detector** (score, and optionally produce evidence) and a **storage driver** (put, get, delete, list-older-than). Detectors are constructed at start-up by a registry that reads environment settings, so adding the FYP-II video ensemble means registering a third ensemble, not editing the API. The response envelope is identical for every modality and already reserves the `manipulated` verdict.\nTrade-off: an extra layer of indirection, and a registry whose failures must be reported clearly \u2014 which is why `/health` enumerates each component and its load error."],
    ["Reuse",
     "Pre-trained weights are reused rather than trained from scratch: `roberta-base-openai-detector` [9], Qwen2.5-0.5B for Binoculars [2], CLIP ViT-L/14 [10] frozen behind a linear probe [5], and EfficientNet-B4 [8] from timm. Only the classifier head, the probe and the fine-tuned weights are produced by this project. Libraries: Express, Mongoose, zod, PyTorch, Transformers, Pillow, React. Licences are recorded with each dependency and all are permissive or academic-use.\nTrade-off: the system inherits the biases and the licence terms of each upstream artefact, which is why every artefact is version-pinned."],
    ["User interface paradigm",
     "Two deliberately different surfaces over one API. The web client is for **deliberate** verification and can therefore ask for input and show a full report. The extension is for **ambient** verification and must never interrupt: it renders asynchronously into a closed shadow root anchored to the top-right corner, and it degrades to a visible 'not connected' or 'service offline' state rather than blocking the page.\nTrade-off: two clients to maintain; mitigated by keeping all logic server-side so both clients stay thin."],
    ["Data management",
     "One database holds everything. Documents and media live together, media in GridFS keyed by content hash so identical bytes are stored once. Retention is delegated to a MongoDB TTL index on `expiresAt`; a null value opts a row out, which is how 'keep indefinitely' is expressed. A sweeper removes orphaned media that no live submission references.\nTrade-off: the database carries binary load that an object store would carry better at scale. Accepted because it removes a second service from the deployment and makes one dump a complete, consistent backup \u2014 and because the storage interface allows the `s3` driver to be selected later by configuration alone."],
    ["Concurrency and synchronization",
     "Detection work is queued rather than executed on the request path, so a slow model never blocks the API event loop. A request waits briefly for its own job (`SYNC_WAIT_MS`, 2.5 s) and returns the verdict if it settles; otherwise it returns `pending` and the client polls. De-duplication is by content hash, which makes resubmission idempotent. Writes to a submission are single-writer: only the processor that owns the job updates it.\nTrade-off: a polling fallback instead of a push channel. Accepted for FYP-I because on GPU most submissions settle inside the synchronous window."],
    ["Error handling and logging",
     "Validation happens at the boundary with zod, so handlers never see malformed input. Every error becomes a typed application error carrying an HTTP status, a stable machine-readable code and a safe message; one middleware renders them and nothing else reaches the client. Jobs retry with backoff and are finally marked `failed` with a diagnostic. Logging is structured JSON (pino) with a level per environment; request logs never contain submitted content, credentials or key material.\nTrade-off: more boilerplate than ad-hoc error handling, in exchange for uniform client behaviour and no information leakage."],
  ], [24, 76]),
  PAGEBREAK(),
);

/* --------------------------------------------- 5. Detailed system design */
add(
  H1("5.  Detailed System Design"),
  H2("5.1  Database Design"),
  H3("5.1.1  ER Diagram"),
  P("The logical data model is shown in Figure 4. `User` is the root of ownership: every API key, submission and audit record belongs to exactly one user. `Submission` references its stored bytes by media key rather than by a database reference, because the key is the content hash and is therefore shared by every submission of the same content."),
  FIGURE("figures/fig_sds_04_er.png", "Figure 4: Entity-relationship diagram."),
  P("Three design points are worth stating explicitly. First, the detection `result` is embedded in the submission rather than normalised into its own collection: it is written once, always read with its parent, and its shape varies by modality, all of which favour embedding. Second, `expiresAt` is nullable, and the TTL index skips documents whose value is not a date \u2014 this is what makes 'keep indefinitely' a data-level property rather than application logic. Third, GridFS is used in preference to a binary field because the 16 MB BSON document limit is below the configurable upload limit."),

  H3("5.1.2  Data Dictionary"),
  P("One entry per collection. Types are the Mongoose schema types; 'Length' is the enforced maximum where one applies."),
);

function ENTITY(name, alias, where, content, cols) {
  add(
    H4(name),
    TABLE(null, [["Entity name", name], ["Alias", alias],
                 ["Where used / how used", where], ["Content description", content]], [26, 74]),
    TABLE(["Column", "Description", "Type", "Length", "Nullable", "Default", "Key"],
      cols, [17, 34, 13, 9, 9, 9, 9]),
  );
}

ENTITY("User", "Account",
  "Written by registration; read on every authenticated request to resolve role and tier.",
  "One person holding an account on the platform.",
  [["_id", "Unique identifier", "ObjectId", "12 B", "NO", "auto", "PK"],
   ["email", "Login identifier, lower-cased and trimmed", "String", "254", "NO", "none", "Unique"],
   ["name", "Display name", "String", "80", "YES", "null", ""],
   ["passwordHash", "bcrypt hash of the password, cost factor 12", "String", "60", "NO", "none", ""],
   ["role", "Authorisation role: user or admin", "String (enum)", "5", "NO", "user", ""],
   ["tier", "Rate-limit tier: free or pro", "String (enum)", "4", "NO", "free", ""],
   ["createdAt", "Record creation time", "Date", "8 B", "NO", "now", ""],
   ["updatedAt", "Last modification time", "Date", "8 B", "NO", "now", ""]]);

ENTITY("ApiKey", "Access token",
  "Created from the API keys page and by the extension's one-time connection; read on every request authenticated by key.",
  "A long-lived credential belonging to one user.",
  [["_id", "Unique identifier", "ObjectId", "12 B", "NO", "auto", "PK"],
   ["userId", "Owning user", "ObjectId", "12 B", "NO", "none", "FK \u2192 User, idx"],
   ["name", "Label chosen by the user to identify the key", "String", "60", "NO", "none", ""],
   ["prefix", "First characters of the key, safe to display", "String", "12", "NO", "none", ""],
   ["keyHash", "SHA-256 hash of the key; the key itself is never stored", "String", "64", "NO", "none", "Unique"],
   ["lastUsedAt", "Time the key was last accepted", "Date", "8 B", "YES", "null", ""],
   ["revokedAt", "Time the key was revoked; non-null means it no longer authenticates", "Date", "8 B", "YES", "null", ""],
   ["createdAt", "Record creation time", "Date", "8 B", "NO", "now", ""]]);

ENTITY("Submission", "Detection job",
  "Created by the detection endpoint; updated by the processor; read by the report and history views.",
  "One request to analyse one piece of content, together with the verdict produced for it.",
  [["_id", "Unique identifier, also the public submission id", "ObjectId", "12 B", "NO", "auto", "PK"],
   ["userId", "Submitting user; the basis of every ownership check", "ObjectId", "12 B", "NO", "none", "FK \u2192 User, idx"],
   ["modality", "text | image (video reserved for FYP-II)", "String (enum)", "5", "NO", "none", ""],
   ["source", "How the content arrived: text | upload | url", "String (enum)", "6", "NO", "none", ""],
   ["client", "Which surface submitted it: web | extension | api", "String (enum)", "9", "NO", "api", ""],
   ["sha256", "Content hash; the de-duplication key", "String", "64", "NO", "none", "idx"],
   ["filename", "Original filename, when uploaded", "String", "255", "YES", "null", ""],
   ["url", "Source URL, when submitted by address", "String", "2048", "YES", "null", ""],
   ["mime", "Content type determined by server-side sniffing", "String", "64", "YES", "null", ""],
   ["size", "Size of the stored media in bytes", "Number", "8 B", "YES", "null", ""],
   ["text", "The submitted text, for the text modality", "String", "100000", "YES", "null", ""],
   ["mediaKey", "Logical storage address, media/<sha256>", "String", "80", "YES", "null", "FK* \u2192 media.files"],
   ["status", "queued | processing | done | failed", "String (enum)", "10", "NO", "queued", "idx"],
   ["cached", "True when the verdict was reused from an earlier submission", "Boolean", "1 B", "NO", "false", ""],
   ["cachedFrom", "The submission the verdict was copied from", "ObjectId", "12 B", "YES", "null", ""],
   ["result", "The embedded verdict envelope (see below)", "Mixed", "variable", "YES", "null", ""],
   ["error", "Diagnostic message when status is failed", "String", "512", "YES", "null", ""],
   ["attempts", "Number of processing attempts made", "Number", "8 B", "NO", "0", ""],
   ["completedAt", "Time the verdict was produced", "Date", "8 B", "YES", "null", ""],
   ["expiresAt", "Expiry instant; null means never expire", "Date", "8 B", "YES", "null", "TTL idx"],
   ["createdAt", "Record creation time", "Date", "8 B", "NO", "now", ""]]);

add(P("**Embedded document: `result`.** Written by the processor from the inference service's reply; the same shape for both modalities, which is what allows one client to render any verdict."));
add(TABLE(["Field", "Description", "Type"], [
  ["verdict", "real | ai_generated | uncertain (manipulated reserved for video)", "String"],
  ["ai_probability", "Calibrated probability that the content is AI-generated, 0.00 to 1.00", "Number"],
  ["confidence", "Distance of the probability from the decision boundary", "Number"],
  ["components", "Per-detector raw scores, e.g. { effnet: 0.9889, univfd: 0.9916 }", "Object"],
  ["evidence", "Modality-specific: heat-map key and dimensions, or suspicious spans", "Object"],
  ["thresholds", "The low and high thresholds in force when the verdict was produced", "Object"],
  ["model_name", "Identifier of the ensemble, e.g. image-ensemble", "String"],
  ["model_version", "Semantic version of the ensemble artefact", "String"],
  ["latency_ms", "Inference time in milliseconds", "Number"],
  ["error", "Error message when inference failed, otherwise null", "String | null"],
], [18, 62, 20]));

ENTITY("media.files / media.chunks", "GridFS bucket",
  "Written when media is stored; read by the processor before inference and by the report view.",
  "The stored bytes of an uploaded image or a generated heat-map, split into chunks.",
  [["_id", "Unique identifier of the stored file", "ObjectId", "12 B", "NO", "auto", "PK"],
   ["filename", "The media key, e.g. media/<sha256>", "String", "80", "NO", "none", "idx"],
   ["length", "Total size in bytes", "Number", "8 B", "NO", "none", ""],
   ["chunkSize", "Bytes per chunk", "Number", "8 B", "NO", "261120", ""],
   ["uploadDate", "Time stored; used by the retention sweeper", "Date", "8 B", "NO", "now", ""],
   ["metadata.mime", "Content type of the stored object", "String", "64", "NO", "none", ""],
   ["files_id", "(chunks) The file this chunk belongs to", "ObjectId", "12 B", "NO", "none", "FK \u2192 media.files"],
   ["n", "(chunks) Zero-based chunk sequence number", "Number", "8 B", "NO", "none", ""],
   ["data", "(chunks) The binary payload", "Binary", "261120", "NO", "none", ""]]);

ENTITY("Audit", "Audit log",
  "Written on every privileged or security-relevant action; read only by administrators.",
  "One recorded action, for accountability.",
  [["_id", "Unique identifier", "ObjectId", "12 B", "NO", "auto", "PK"],
   ["userId", "The acting user", "ObjectId", "12 B", "YES", "null", "FK \u2192 User"],
   ["action", "What was done, e.g. settings.update, key.revoke", "String", "64", "NO", "none", ""],
   ["target", "What it was done to", "String", "128", "YES", "null", ""],
   ["ip", "Source address of the request", "String", "45", "YES", "null", ""],
   ["meta", "Additional structured context", "Mixed", "variable", "YES", "null", ""],
   ["createdAt", "Time of the action; expires after 90 days", "Date", "8 B", "NO", "now", "TTL idx"]]);

ENTITY("Settings", "Global configuration",
  "Read on every request through a five-second cache; written only by an administrator.",
  "A single document holding administrator-editable configuration, layered over the environment defaults.",
  [["_id", "Fixed value 'global'; enforces the singleton", "String", "6", "NO", "global", "PK"],
   ["retentionHours", "Media retention period; 0 means keep indefinitely", "Number", "8 B", "YES", "72", ""],
   ["dedupHours", "Window within which an identical hash reuses a verdict", "Number", "8 B", "YES", "24", ""],
   ["rateLimits.free", "Requests per minute for the free tier", "Number", "8 B", "YES", "30", ""],
   ["rateLimits.pro", "Requests per minute for the pro tier", "Number", "8 B", "YES", "120", ""],
   ["updatedAt", "Time of the last change", "Date", "8 B", "NO", "now", ""]]);

add(
  P("**Indexes.** Beyond the primary keys: `User.email` and `ApiKey.keyHash` are unique; `Submission` carries a compound index on (`userId`, `_id` descending) for the history query, a compound index on (`sha256`, `status`, `createdAt`) for de-duplication lookups, and a TTL index on `expiresAt`; `Audit.createdAt` carries a 90-day TTL index; `media.files` carries an index on (`filename`, `uploadDate`) which serves both key lookup and the sweeper's prefix range scan."),
  PAGEBREAK(),
);
/* --- continued --- */

/* ------------------------------- 5.2 class and component design */
add(
  H2("5.2  Class and Component Design"),
  P("Figure 5 shows the detection core and the storage abstraction. Two inheritance hierarchies carry the extensibility described in Section 4: every detector satisfies a common scoring contract, and every storage backend satisfies a common object-store contract."),
  FIGURE("figures/fig_sds_05_class.png", "Figure 5: Class diagram."),
  TABLE(["Class / component", "Responsibility", "Key methods / interfaces"], [
    ["Registry", "Builds both ensembles from environment settings at start-up; records why any component failed to load; reports what is available.", "from_env(): Registry; describe(): dict"],
    ["TextEnsemble", "Holds the text detectors and the combiner; enforces the minimum word count; chunks long input and aggregates the chunk scores.", "predict(text): Verdict"],
    ["ImageEnsemble", "Holds the image detectors and the combiner; applies the resize policy; requests the Grad-CAM heat-map.", "predict(bytes): Verdict"],
    ["RobertaDetector", "Supervised text classifier. Applies the confusable fold, tokenises to 512 tokens and returns the AI logit; also returns the spans that contributed most.", "score(text): float; spans(text): list"],
    ["BinocularsDetector", "Zero-shot text detector: the ratio of the observer model's perplexity to the performer model's cross-perplexity.", "score(text): float"],
    ["EffNetDetector", "Supervised image classifier (EfficientNet-B4) and the source of the Grad-CAM heat-map.", "score(img): float; heatmap(img): png"],
    ["UnivFDDetector", "Generator-agnostic image detector: a linear probe over frozen CLIP ViT-L/14 features.", "score(img): float"],
    ["Combiner", "Applies the fitted logistic coefficients to the feature vector and maps the probability to a verdict through the low and high thresholds.", "apply(features): float; verdict(p): str"],
    ["StorageDriver (interface)", "The contract every media backend satisfies; the processor and the sweeper are written against it alone.", "put, get, exists, delete, listOlderThan"],
    ["GridFsStorage", "The default implementation: stores objects in MongoDB GridFS keyed by media key.", "implements StorageDriver"],
    ["Processor", "Runs one detection job: read the media, call inference, store the evidence, update the submission.", "run(submission)"],
  ], [20, 48, 32]),
  P("The **Combiner is a separate class rather than a method on each ensemble** because it is a separately fitted, separately versioned artefact. Refitting it after retraining a detector is then a file replacement, not a code change \u2014 which matters because the deployed build currently pairs the 1.2.0 text classifier with the 1.1.0 combiner, pending the refit recorded in SRS Appendix A."),

  H2("5.3  Application Design"),
  H3("5.3.1  Data Flow Diagrams"),
  P("Figure 6 shows the system as a single process with its external entities, and Figure 7 decomposes it into the eight processes that carry out a detection."),
  FIGURE("figures/fig_sds_06_dfd0.png", "Figure 6: DFD Level 0 (context level)."),
  P("At context level the platform exchanges content and credentials for a verdict and evidence with the end user, configuration for audit and statistics with the administrator, and fetches media from an external host when a URL is submitted."),
  FIGURE("figures/fig_sds_07_dfd1.png", "Figure 7: DFD Level 1."),
  P("Process 1.0 resolves the caller against D1 and attaches the user to the request. Process 2.0 validates the submission and hashes it. Process 3.0 looks for a recent identical hash in D2 and short-circuits the pipeline when it finds one. Processes 4.0 to 6.0 are the detection pipeline proper: preprocessing, ensemble scoring and evidence generation. Process 7.0 writes the result to D2, the media and heat-map to D3 and the audit record to D4, and renders the report. Process 8.0 runs independently of any request, enforcing rate limits on the request path and removing expired media from D3."),
  P("The separation of 3.0 from 4.0 is deliberate: de-duplication is checked before any preprocessing or model work, because reusing a verdict must be cheap for it to be worth doing."),

  H3("5.3.2  Sequence Diagrams"),
  P("Figure 8 traces UC-USER-04, the most involved use case, from the client to the verdict."),
  FIGURE("figures/fig_sds_08_sequence.png", "Figure 8: Sequence diagram \u2014 Upload image for detection (UC-USER-04)."),
  P("The exchange shows four design decisions at work. Validation and hashing (step 2) happen before anything is stored, so a rejected upload costs no storage. The de-duplication lookup (step 3) precedes the write, so identical content is never stored twice. The media is written (step 4) before the submission row (step 5), so a submission never references bytes that do not exist. And the API waits only briefly for its own job (steps 6 to 13): on GPU the verdict is ready inside the synchronous window and is returned at step 14, while on CPU the call returns `pending` and the client polls `/v1/submissions/{id}`."),
  P("The text use case UC-USER-03 follows the same shape with two differences: there is no media write, so steps 4, 7 and 11 are absent, and the confusable fold is applied inside the detector before tokenisation."),

  H3("5.3.3  State Transition Diagrams"),
  P("A submission is the only object in the system with a non-trivial lifecycle. Figure 9 shows it."),
  FIGURE("figures/fig_sds_09_state.png", "Figure 9: State diagram \u2014 Submission lifecycle."),
  TABLE(["State", "Meaning", "Entered when", "Left when"], [
    ["queued", "Accepted and validated, awaiting a worker.", "The detection endpoint has stored the record and enqueued the job.", "A worker takes the job."],
    ["processing", "A worker holds the job and inference is running.", "The worker claims the job and increments the attempt counter.", "Inference returns, or fails."],
    ["done", "A verdict exists and is persisted. Terminal.", "The result envelope has been written and completedAt set.", "Never; the record is immutable thereafter."],
    ["failed", "Inference could not produce a verdict. Terminal.", "Retries are exhausted, or the input proved undecodable.", "Never; a new submission must be made."],
    ["cached", "The verdict was copied from an earlier identical submission.", "The de-duplication lookup matched inside the window.", "Immediately: the record is created already settled."],
  ], [12, 26, 32, 30]),
  P("Two transitions deserve comment. The retry loop from `processing` back to `queued` is bounded by the attempt counter stored on the record, so a permanently failing input cannot cycle forever. And neither terminal state is an end of life: whether the record is eventually removed is decided by `expiresAt`, not by the state machine, which is why retention is drawn as a data concern in Figure 7 rather than as a transition here."),

  H3("5.3.4  Activity Diagrams"),
  P("Not applicable. The system has no multi-actor workflow with branching ownership, approvals or parallel paths: the only non-trivial control flow is the detection pipeline, which is fully described by the sequence diagram in Figure 8 and the state diagram in Figure 9. Adding an activity diagram would restate those without adding information."),
  PAGEBREAK(),
);

/* --------------------------- 5.4 domain-specific / algorithmic design */
add(
  H2("5.4  Domain-Specific and Algorithmic Design"),
  P("This section specifies the detection core: the part of the system that is not routine application code. It covers the data pipeline, the feature vector for each modality, the combiner, the decision rule, evidence generation and the specific failure modes that were measured and designed against."),

  H3("5.4.1  Data pipeline"),
  P("The pipeline is offline and produces versioned artefacts; it is never invoked at run time."),
  STEPS([
    "**Acquire.** Four corpora, each version-pinned and checksum-verified: HC3 and RAID for text [3], [4]; CIFAKE and GenImage for images [6], [7].",
    "**Clean.** Normalise line endings and escaped newline sequences; strip URL placeholder tokens and empty bracket pairs; remove spaces before punctuation and inside contractions; collapse repeated whitespace. Every rule is applied to **both** classes, so that cleaning cannot itself become a class signal.",
    "**Filter.** Drop documents below the minimum word count. For images, decode every file and discard any that fails to open.",
    "**De-duplicate.** Hash every image with SHA-256 and remove exact duplicates. This removed 48,253 of 148,975 collected images, many of which spanned the train and evaluation sets.",
    "**Split.** Partition 70/15/15 **by group**, not by row, so that the same source question (HC3) or source document (RAID) never appears in two splits. Four image generator families are reserved entirely for a held-out split.",
    "**Balance.** For text, keep every training row and correct the class ratio with a weighted loss rather than discarding the majority class. Augment the short-length band per class so that length cannot act as a proxy for the label.",
  ]),
  P("Step 2 is not cosmetic. Before cleaning, the single rule \u201cis there a space before the full stop?\u201d separated the two classes with 87.9% accuracy, because HC3's human answers arrived pre-tokenised and its AI answers did not. A model trained on that data would have learned the formatting artefact rather than the content. After cleaning, the same rule scores 50.0% \u2014 chance. Step 6 addresses the equivalent trap for length: the short band was 9,172 human against 273 AI documents, which taught the first model that short text is human, the single most visible failure in the product."),

  H3("5.4.2  Text detection"),
  P("Three features are computed per document and combined."),
  TABLE(["Feature", "Source", "Rationale"], [
    ["roberta_logit", "RoBERTa fine-tuned from `roberta-base-openai-detector` [9]; the AI-class logit.", "A supervised discriminative signal; strongest in distribution."],
    ["bino_score", "Binoculars [2]: the ratio of the observer model's perplexity to the performer model's cross-perplexity, over a Qwen2.5-0.5B pair.", "Zero-shot and generator-agnostic; it fails on different inputs than the supervised detector, which is the point of combining them."],
    ["burstiness", "Variance of sentence-level perplexity across the document.", "Human writing varies more from sentence to sentence than generated text; a cheap, model-independent third signal."],
  ], [20, 42, 38]),
  P("**Training configuration (artefact 1.2.0).** Initialised from the OpenAI detector checkpoint, whose classifier head places the Fake class at index 0; the head is flipped at load time so that index 1 is consistently AI. Five epochs over 110,805 training documents, batch size 8 with gradient accumulation 4 (an effective batch of 32), maximum sequence length 512, class-weighted cross-entropy (human 1.032, AI 0.970), early stopping on validation F1 with patience 2. Epoch 4 was selected; epoch 5 was slightly worse. Training took 4 h 37 min on an RTX 3050."),
  P("**Long documents.** Input beyond 512 tokens is chunked and the chunk scores aggregated, rather than truncated, so that evidence occurring late in a document is not discarded (FR-021)."),

  H3("5.4.3  Defending the tokenizer: the confusable fold"),
  P("The adversarial evaluation exposed one near-total bypass. Under a homoglyph attack \u2014 replacing Latin characters with visually identical Cyrillic and Greek codepoints \u2014 recall fell to **0.035** and AUC to **0.686**. The content was unchanged to a reader; the model simply could not see it."),
  P("The cause is tokenization, not semantics. Substituted characters fall outside the byte-pair vocabulary and fragment into many tokens: measured token-per-character inflation was **3.88x**, which pushed roughly three quarters of a typical document outside the 512-token window. The model was scoring a fragment of the text."),
  P("The design response is a **length-preserving** fold applied immediately before tokenisation in both text detectors. Each confusable codepoint maps to its ASCII look-alike, and the mapping is asserted to preserve string length so that character offsets computed on the folded text remain valid offsets into the caller's original string \u2014 which is what allows suspicious spans to be reported against the text the user actually submitted. The table covers Cyrillic and Greek capitals and unambiguous smalls, fullwidth forms, mathematical alphanumerics and Unicode space variants: 977 mappings in total. Greek alpha and beta are deliberately **excluded**, because they occur legitimately in technical prose. Text that is already ASCII takes a fast path and is returned unchanged."),
  TABLE(["Condition", "Recall at 0.5", "AUC"], [
    ["Homoglyph attack, before the fold", "0.035", "0.686"],
    ["Homoglyph attack, after the fold", "1.000", "0.996"],
    ["Clean test and held-out splits", "unchanged (bit-identical scores)", "unchanged"],
  ], [48, 26, 26]),
  P("The last row matters as much as the first: the fold is a no-op on text containing no confusables, so the defence costs nothing on ordinary input."),

  H3("5.4.4  Image detection"),
  TABLE(["Feature", "Source", "Rationale"], [
    ["effnet_logit", "EfficientNet-B4 [8] fine-tuned end to end.", "Supervised; learns the artefacts of the generators present in training."],
    ["univfd_logit", "A linear probe over frozen CLIP ViT-L/14 features [5], [10].", "The backbone never sees the training generators, so the probe is far less able to overfit to them."],
  ], [20, 42, 38]),
  P("**Resize policy.** Images are **not** squashed to 224x224. The short side is scaled into a 224\u2013512 band and the long side capped at 1024, preserving aspect ratio. Squashing resamples the image and destroys the high-frequency periodic artefacts left by a generator's upsampling layers \u2014 exactly the signal the CNN depends on. Training adds a random 224 crop, a horizontal flip, a JPEG re-encode at quality 60\u2013100 with probability 0.5, and a Gaussian blur on 10% of images, so that the detector meets re-compressed input during training rather than first in deployment. Evaluation uses a deterministic centre crop."),

  H3("5.4.5  Score combination and the decision rule"),
  P("Scores are combined by a logistic regression fitted **only on the validation split**, never on training or test data, so that the combination itself is evaluated out of sample. The fitted coefficients are folded back into raw feature space and stored in a versioned `combiner.json` alongside the thresholds, so serving requires no feature scaler at run time."),
  P("The probability is mapped to a verdict by two thresholds rather than one:"),
  BULLETS([
    "`p < low` (0.2) \u2192 **real**",
    "`low \u2264 p < high` (0.5) \u2192 **uncertain** \u2014 the abstention band",
    "`p \u2265 high` (0.5) \u2192 **ai_generated**",
  ]),
  P("The asymmetry is intentional. A false positive accuses a person of passing off generated work and is the costlier error, so the design prefers to abstain over the region where the evidence is weak (BR-02, NFR-008)."),

  H3("5.4.6  Evidence generation"),
  BULLETS([
    "**Images.** Grad-CAM [11] over the final convolutional block of EfficientNet-B4 produces a class-activation heat-map, stored as a PNG under `heatmaps/<submission id>.png` and returned by reference. Failure to produce a heat-map degrades the evidence field but never the verdict.",
    "**Text.** Token attributions are aggregated into sentence-level spans and the highest-scoring spans returned as character offsets into the submitted text. Offsets are valid against the original string because the confusable fold preserves length.",
  ]),

  H3("5.4.7  Measured results and the principal negative finding"),
  P("In distribution the design meets its targets comfortably. Across generator families it does not, and the design records this rather than concealing it."),
  TABLE(["Condition", "Detector or ensemble", "Metric", "Value"], [
    ["Text, validation", "RoBERTa 1.2.0", "AUC / F1", "0.9999 / 0.9844"],
    ["Text, validation", "RoBERTa 1.2.0", "Accuracy / FPR", "98.53% / 2.71%"],
    ["Text, test", "Ensemble 1.1.0", "F1", "0.993"],
    ["Text, adversarial", "Ensemble 1.1.0", "F1", "0.937"],
    ["Image, in-distribution test", "Ensemble 1.1.0", "AUC", "above 0.99"],
    ["Image, unseen generators", "UnivFD probe alone", "AUC", "0.874"],
    ["Image, unseen generators", "EfficientNet-B4 alone", "AUC", "0.408"],
    ["Image, unseen generators", "Validation-fitted combiner", "AUC", "0.706"],
  ], [26, 30, 22, 22]),
  P("Three conclusions follow, and each is a design input for FYP-II. First, the generalization gap is real and large: the supervised CNN is worse than chance on unseen families, having learned generator-specific artefacts rather than a general notion of synthesis. Second, the generator-agnostic detector behaves exactly as the literature predicts [5], degrading far more gracefully \u2014 which vindicates including it. Third, and least comfortable, **the combiner fitted on in-distribution validation data is worse out of distribution (0.706) than the CLIP probe alone (0.874)**: fitting on validation data taught it to trust the CNN, which does not transfer. The design consequence is that the combiner must be refitted, or selected per deployment condition, before the image ensemble can be recommended over the probe alone for unseen generators."),
  PAGEBREAK(),
);
/* --- continued --- */

/* ---------------------------------------------- 5.5 interface design */
add(
  H2("5.5  Interface Design"),
  H3("5.5.1  User Interface Design"),
  P("**Screen inventory.** Landing, Register, Log in, Dashboard (new detection), Report, History, API keys, Admin settings, plus the extension's options page, popup and in-page panel. Figure 10 shows how a user moves between them."),
  FIGURE("figures/fig_sds_10_navflow.png", "Figure 10: Navigation flow between screens."),
  P("Navigation is deliberately shallow: every screen is at most two steps from the dashboard, and the report is always reachable from history, so a user never has to resubmit content to see a past verdict."),
  FIGURE("figures/fig_sds_11_wireframes.png", "Figure 11: Wireframes of the main screens."),
  P("The wireframes fix layout and control placement, not visual styling. Four points are design decisions rather than sketching choices:"),
  BULLETS([
    "**The verdict leads.** On the report screen the verdict and probability occupy the top band at the largest type size on the page, with the model name and version immediately beneath, so that the claim and its provenance are read together (BR-01).",
    "**Evidence sits beside the original.** The Grad-CAM overlay is placed next to the unmodified image rather than replacing it, because a heat-map is only interpretable in comparison.",
    "**The extension panel is anchored top-right and is self-contained.** It renders inside a closed shadow root with `all: initial`, so page CSS cannot restyle it and its own styles cannot leak into the page. It shows the page-level text verdict, a thumbnail verdict per scanned image, and a link to the full report (FR-033).",
    "**Verdict colour is never load-bearing.** Red, green and amber accompany the verdict word; the word alone carries the meaning (NFR-026).",
  ]),

  H3("5.5.2  API / Service Interface Design"),
  P("**Public REST API.** All bodies are JSON unless stated. Authentication is a bearer JWT or an `x-api-key` header. Errors share one envelope: `{ error: { code, message } }` with an appropriate HTTP status."),
  TABLE(["Method", "Endpoint", "Request", "Response", "Auth"], [
    ["POST", "/v1/auth/register", "{ email, password, name? }", "201 { user, accessToken, refreshToken }", "none"],
    ["POST", "/v1/auth/login", "{ email, password }", "200 { user, accessToken, refreshToken }", "none"],
    ["POST", "/v1/auth/refresh", "{ refreshToken }", "200 { accessToken }", "none"],
    ["GET", "/v1/auth/me", "none", "200 { user }", "JWT"],
    ["GET", "/v1/keys", "none", "200 [ { id, name, prefix, createdAt, lastUsedAt, revokedAt } ]", "JWT"],
    ["POST", "/v1/keys", "{ name }", "201 { id, name, prefix, key }  \u2014 key returned once only", "JWT"],
    ["DELETE", "/v1/keys/{id}", "none", "204", "JWT"],
    ["POST", "/v1/detect", "{ text } or { url } or multipart file", "200/202 submission envelope", "JWT or key"],
    ["POST", "/v1/detect/lookup", "{ sha256 }", "200 { found, submission? }", "JWT or key"],
    ["GET", "/v1/submissions", "?page, ?limit, ?modality", "200 { items, page, total }", "JWT or key"],
    ["GET", "/v1/submissions/{id}", "none", "200 submission envelope with evidence", "JWT or key"],
    ["DELETE", "/v1/submissions/{id}", "none", "204", "JWT or key"],
    ["GET", "/v1/media/{key}", "signed query parameters", "200 image bytes", "signed URL"],
    ["GET", "/v1/settings", "none", "200 effective settings", "JWT"],
    ["PATCH", "/v1/admin/settings", "{ retentionHours?, dedupHours?, rateLimits? }", "200 updated settings", "JWT (admin)"],
    ["GET", "/v1/admin/audit", "?page, ?limit", "200 { items, page, total }", "JWT (admin)"],
    ["GET", "/v1/admin/stats", "none", "200 counts by modality, verdict and day", "JWT (admin)"],
    ["GET", "/health", "none", "200 { status, db, queue, storage, inference }", "none"],
  ], [10, 24, 24, 30, 12]),
  P("**Internal inference interface.** Bound to loopback, optionally protected by a shared token. It is deliberately minimal and stateless: it has no concept of a user, a submission or storage."),
  TABLE(["Method", "Endpoint", "Request", "Response"], [
    ["POST", "/v1/infer/text", "{ text }", "The unified verdict envelope"],
    ["POST", "/v1/infer/image", "multipart file, or raw bytes", "The unified verdict envelope, with evidence.heatmap_png_b64"],
    ["GET", "/v1/models", "none", "Loaded detectors, their sources and versions"],
    ["GET", "/health", "none", "Mode, device, per-component status and load errors"],
  ], [10, 24, 26, 40]),
  P("**Status codes used.** 200 settled, 202 accepted and still processing, 204 deleted, 400 malformed, 401 unauthenticated, 403 forbidden (administrative routes only), 404 not found or not owned, 413 payload too large, 415 unsupported media type, 422 modality disabled, 429 rate limited, 500 internal, 503 a dependency is down."),

  H2("5.6  Security Design"),
  P("Security requirements NFR-012 to NFR-019 are realised as follows."),
  TABLE(["Concern", "Design"], [
    ["Authentication", "Two credential types over one resolution step. Interactive clients present an RS256-signed JWT with a one-hour access lifetime and a seven-day refresh token; programmatic clients and the extension present an API key. One middleware resolves either into a request-scoped user, so every downstream handler is written against a single notion of identity."],
    ["Credential storage", "Passwords are bcrypt hashes at cost factor 12. API keys are stored only as a SHA-256 hash with a short non-secret display prefix; the plaintext key is returned exactly once at creation and is unrecoverable thereafter. Neither appears in logs, and both are masked in any database export."],
    ["Authorization", "Role-based for administrative routes. For user-owned resources the ownership check is part of the query itself rather than a test applied afterwards, and a non-owner receives **404 rather than 403**, so the existence of another user's submission is not disclosed (NFR-016)."],
    ["Input validation", "Every route body is parsed by a zod schema at the boundary. Upload type is determined by sniffing the file's magic bytes; the client-supplied filename and content type are never trusted (NFR-014). Text length and file size are capped before the body is fully read."],
    ["Server-side request forgery", "A dedicated guard runs before any outbound fetch: it rejects non-http schemes, resolves the hostname, and refuses private, loopback, link-local and IPv4-mapped addresses, then enforces a size cap and a timeout on the download. The guard has its own automated test suite covering literal private addresses, localhost names and disallowed schemes."],
    ["Rate limiting", "Per user and per tier, with the limits held in the Settings document so they can be changed without a restart. Exceeding a limit returns 429 and the refusal is recorded."],
    ["Transport and isolation", "The inference service binds to loopback and is never routable from outside the host; CORS permits only the configured client origins; security headers are set by helmet. The extension declares the API origin in its host permissions and sends nothing at all when no key is stored (NFR-018)."],
    ["Auditability", "Every privileged action writes an append-only audit record naming the actor, action, target, address and time, kept for 90 days by a TTL index. Audit records never contain submitted content."],
    ["Secrets", "Supplied by environment variables or a local `.env` file that is excluded from version control; no secret is committed. JWT signing keys live outside the source tree."],
    ["Data minimisation", "Media is retained only for the configured period and then deleted automatically; the default is 72 hours. Submitted content is never used as training data."],
  ], [22, 78]),
  PAGEBREAK(),
);

/* ------------------------------ 6. traceability, 7. test considerations */
add(
  H1("6.  Requirements-to-Design Traceability"),
  P("Every requirement in the SRS is covered by at least one design element below. The mapping is grouped by feature to keep it readable; the complete per-requirement matrix, including test identifiers and current status, is given in SRS Section 9 and is not duplicated here."),
  TABLE(["SRS requirement", "Use case", "Design element (class / component)", "Diagram / section", "Test case"], [
    ["FR-001 \u2013 FR-004", "UC-USER-01", "Express auth routes; User model; bcrypt hashing", "Figure 1; 5.1.2; 5.6", "TC-001 \u2013 TC-004"],
    ["FR-005 \u2013 FR-007", "UC-USER-02", "Key routes; ApiKey model; key-hash resolution middleware", "Figure 4; 5.5.2; 5.6", "TC-005 \u2013 TC-007"],
    ["FR-008, FR-016", "UC-USER-03", "TextEnsemble; RobertaDetector; BinocularsDetector; burstiness feature", "Figure 5; 5.4.2", "TC-008, TC-016"],
    ["FR-009, FR-017", "UC-USER-04", "ImageEnsemble; EffNetDetector; UnivFDDetector", "Figure 5; 5.4.4", "TC-009, TC-017"],
    ["FR-010 \u2013 FR-012", "UC-USER-03, UC-USER-04", "zod route schemas; content sniffing; upload size cap", "5.5.2; 5.6", "TC-010 \u2013 TC-012"],
    ["FR-013, FR-023", "UC-USER-05", "URL route; SSRF guard; Safe Browsing client", "Figure 7 (process 2.0); 5.6", "TC-013, TC-023"],
    ["FR-014, FR-015", "UC-USER-03, UC-USER-04", "Content hashing; de-duplication lookup on (sha256, status, createdAt)", "Figure 8 steps 2\u20133; 5.1.2", "TC-014, TC-015"],
    ["FR-018, FR-026", "UC-USER-03, UC-USER-06", "Combiner class; low/high thresholds; abstention band", "Figure 5; 5.4.5", "TC-018, TC-026"],
    ["FR-019", "UC-USER-03", "Confusable fold module, applied in both text detectors", "5.4.3", "TC-019"],
    ["FR-020", "UC-USER-04", "ResizePolicy in the image preprocessing path", "5.4.4", "TC-020"],
    ["FR-021", "UC-USER-03", "TextEnsemble chunking and score aggregation", "5.4.2", "TC-021"],
    ["FR-022, FR-025", "UC-USER-04, UC-USER-06", "Grad-CAM over EfficientNet-B4; evidence field of the envelope", "Figure 8 step 11; 5.4.6", "TC-022, TC-025"],
    ["FR-024, NFR-031", "UC-USER-06", "Unified result envelope embedded in Submission", "5.1.2; 5.5.2", "TC-024, TC-131"],
    ["FR-027, FR-028", "UC-USER-07", "Submission routes; ownership-scoped queries; (userId, _id) index", "5.1.2; 5.6", "TC-027, TC-028"],
    ["FR-029, FR-030", "UC-USER-07", "expiresAt TTL index; retention sweeper; null = keep indefinitely", "Figure 7 (process 8.0); 5.1.2", "TC-029, TC-030"],
    ["FR-031 \u2013 FR-034", "UC-EXT-01", "Content script extraction; service worker; closed shadow-root panel; byte upload", "Figure 11; 5.5.1", "TC-031 \u2013 TC-034"],
    ["FR-035 \u2013 FR-038", "UC-ADM-01, UC-ADM-02", "Admin routes; Settings singleton with cached read; Audit model", "5.1.2; 5.5.2", "TC-035 \u2013 TC-038"],
    ["FR-039", "UC-ADM-02", "Health endpoint aggregating db, queue, storage and detector status", "Figure 1; 5.5.2", "TC-039"],
    ["FR-040", "UC-USER-03, UC-USER-04", "Queue interface; Processor; synchronous wait window with polling fallback", "Figure 8; 3.1", "TC-040"],
    ["NFR-001 \u2013 NFR-003, NFR-006", "Cross-cutting", "Resident model loading; GPU selection with CPU fallback", "Figure 3; 3.4", "TC-101 \u2013 TC-106"],
    ["NFR-008, NFR-010", "UC-USER-06", "Abstention band; failed state carrying a diagnostic", "5.4.5; Figure 9", "TC-108, TC-110"],
    ["NFR-012 \u2013 NFR-019", "Cross-cutting", "Auth middleware; rate limiter; sniffing; SSRF guard; audit; .env exclusion", "5.6", "TC-112 \u2013 TC-118"],
    ["NFR-020, NFR-021", "Cross-cutting", "Bounded retry with backoff; component isolation; health reporting", "Figure 9; 3.1", "TC-120, TC-121"],
    ["NFR-023", "UC-USER-07", "Persistent MongoDB with GridFS media in the same database", "Figure 3; 5.1", "TC-123"],
    ["NFR-029, NFR-030", "Cross-cutting", "Registry-constructed detectors; StorageDriver interface with three drivers", "Figure 5; 4", "TC-129, TC-130"],
    ["NFR-032", "Cross-cutting", "Automated test suites for the API, the SSRF guard and the storage contract", "7", "TC-132"],
  ], [18, 16, 30, 20, 16]),
  P("**Gaps.** Two requirements have no verified design coverage yet, and both are recorded in SRS Appendix A. NFR-005 (200 requests per second at a p95 below 500 ms) has an intended design \u2014 queued work and stateless API processes \u2014 but no load test has been run. FR-037 (aggregate usage statistics) has a designed endpoint that is not yet implemented. No requirement is without a designated design element."),

  H1("7.  Test Considerations"),
  P("This section records the decisions taken to make the system testable, and the approach intended for FYP-II."),
  H2("7.1  Design for testability"),
  BULLETS([
    "**Interfaces at every variable point.** Detectors and storage drivers are resolved through interfaces, so a test can substitute a fake detector or an in-memory store without touching the code under test. The API test suite runs against a fake inference client that returns schema-shaped envelopes, which makes API tests fast and deterministic.",
    "**Configuration over hard-coding.** Device, model paths, storage driver, queue backend, thresholds and limits are all settings, so a test can drive the system into an unusual configuration without editing source.",
    "**An in-memory database for tests.** When no database URL is configured the system starts an ephemeral MongoDB, so the full persistence path \u2014 including GridFS \u2014 is exercised in tests rather than mocked away.",
    "**Deterministic seeds.** Dataset construction and training take an explicit seed, and splits are group-wise, so an evaluation run is reproducible.",
    "**Versioned artefacts.** Every verdict records its model version, so a regression can be attributed to a specific artefact.",
    "**Observable internals.** The health endpoint reports each component's load state and error, which turns a silent misconfiguration into an assertable condition.",
  ]),
  H2("7.2  Test levels"),
  TABLE(["Level", "Scope", "Tools", "Target"], [
    ["Unit", "Verdict mapping and thresholds; the confusable fold; the resize policy; validators and utilities.", "node:test, pytest", "All branch cases of the decision rule; the fold's length-preservation invariant"],
    ["Contract", "The storage-driver interface, exercised identically against each implementation.", "node:test", "Every driver satisfies put, get, exists, delete and listOlderThan"],
    ["Integration", "API routes against a real database and a fake inference service.", "node:test, supertest, in-memory MongoDB", "Every route, authenticated and unauthenticated"],
    ["Security", "SSRF guard, ownership checks, rate limits, upload sniffing.", "node:test", "Private and mapped addresses rejected; 404 for non-owners; 429 past the limit"],
    ["ML regression", "Detector output on fixed sample fixtures, asserted on every version bump.", "pytest with stored fixtures", "No unexplained change in score on the fixture set"],
    ["Model evaluation", "Accuracy on test, held-out-generator and adversarial splits.", "Project evaluation scripts", "The thresholds in SRS Section 8"],
    ["End-to-end (web)", "Upload through to rendered report.", "Playwright", "The critical submission and report paths"],
    ["End-to-end (extension)", "Automatic scan on varied live sites.", "Chrome DevTools Protocol", "Panel appears top-right on at least five varied sites with no page errors"],
    ["Load", "API throughput and latency under concurrency.", "k6", "NFR-005: 200 RPS, p95 below 500 ms"],
  ], [14, 34, 22, 30]),
  P("**Current state.** 25 automated tests pass: 17 covering the API routes and the SSRF guard, and 8 covering the storage-driver contract. The unit, contract, integration and security levels are established; ML regression, end-to-end and load testing are scheduled for FYP-II."),
  H2("7.3  Test data"),
  BULLETS([
    "**Fixed repro sets** of short AI-generated and short human-written passages, used to guard the specific failure that motivated retraining the text model.",
    "**Labelled samples** drawn from the held-out test split for each modality.",
    "**Adversarial samples** for each of the eleven RAID attack types, with the homoglyph case retained as a named regression test.",
    "**Held-out generator samples** from BigGAN, GLIDE, ADM and Midjourney, which exist specifically to detect over-fitting to the training generators.",
    "**Malformed inputs**: truncated images, a PNG with a misleading extension, oversized uploads, and URLs resolving to private addresses.",
    "No user-submitted content is ever used as test data.",
  ]),
  H2("7.4  Verifying non-functional requirements"),
  TABLE(["Requirement class", "How it will be verified"], [
    ["Performance (NFR-001 \u2013 NFR-007)", "Timed API calls on both GPU and CPU deployments for latency; k6 for throughput and p95. Latency figures quoted in this document were obtained this way."],
    ["Security (NFR-012 \u2013 NFR-019)", "The automated security suite, plus manual inspection of the manifest's host permissions and a network capture during an extension scan with no key stored."],
    ["Reliability (NFR-020 \u2013 NFR-023)", "Fault injection: stop the inference service and assert the API stays responsive and the health endpoint reports it down; restart the API and assert that accounts, history and media survive."],
    ["Usability (NFR-024 \u2013 NFR-028)", "Task walkthrough with five users outside the project; contrast measurement; a keyboard-only pass."],
    ["Maintainability (NFR-029 \u2013 NFR-035)", "Inspection plus the contract test suite: disabling a detector by configuration must degrade the service gracefully and be reported on the health endpoint."],
  ], [26, 74]),
  PAGEBREAK(),
);

/* ------------------------------------------------- references, appendices */
add(
  H1("References"),
  P("[1] IEEE Std 1016-2009, IEEE Standard for Information Technology \u2014 Systems Design \u2014 Software Design Descriptions. New York, NY, USA: IEEE, 2009.", { indent: 360 }),
  P("[2] A. Hans, A. Schwarzschild, V. Cherepanova, H. Kazemi, A. Saha, M. Goldblum, J. Geiping and T. Goldstein, \u201cSpotting LLMs with Binoculars: Zero-shot detection of machine-generated text,\u201d in Proc. Int. Conf. Machine Learning (ICML), 2024.", { indent: 360 }),
  P("[3] B. Guo, X. Zhang, Z. Wang, M. Jiang, J. Nie, Y. Ding, J. Yue and Y. Wu, \u201cHow close is ChatGPT to human experts? Comparison corpus, evaluation, and detection,\u201d arXiv:2301.07597, 2023. (HC3 corpus)", { indent: 360 }),
  P("[4] L. Dugan, A. Hwang, F. Trhl\u00edk, J. M. Ludan, A. Zhu, H. Xu, D. Ippolito and C. Callison-Burch, \u201cRAID: A shared benchmark for robust evaluation of machine-generated text detectors,\u201d in Proc. 62nd Annu. Meeting Assoc. Computational Linguistics (ACL), 2024.", { indent: 360 }),
  P("[5] U. Ojha, Y. Li and Y. J. Lee, \u201cTowards universal fake image detectors that generalize across generative models,\u201d in Proc. IEEE/CVF Conf. Computer Vision and Pattern Recognition (CVPR), 2023, pp. 24480\u201324489. (UnivFD)", { indent: 360 }),
  P("[6] M. Zhu et al., \u201cGenImage: A million-scale benchmark for detecting AI-generated image,\u201d in Proc. Conf. Neural Information Processing Systems (NeurIPS), Datasets and Benchmarks Track, 2023.", { indent: 360 }),
  P("[7] J. J. Bird and A. Lotfi, \u201cCIFAKE: Image classification and explainable identification of AI-generated synthetic images,\u201d IEEE Access, vol. 12, pp. 15642\u201315650, 2024.", { indent: 360 }),
  P("[8] M. Tan and Q. V. Le, \u201cEfficientNet: Rethinking model scaling for convolutional neural networks,\u201d in Proc. Int. Conf. Machine Learning (ICML), 2019, pp. 6105\u20136114.", { indent: 360 }),
  P("[9] Y. Liu et al., \u201cRoBERTa: A robustly optimized BERT pretraining approach,\u201d arXiv:1907.11692, 2019.", { indent: 360 }),
  P("[10] A. Radford et al., \u201cLearning transferable visual models from natural language supervision,\u201d in Proc. Int. Conf. Machine Learning (ICML), 2021, pp. 8748\u20138763. (CLIP)", { indent: 360 }),
  P("[11] R. R. Selvaraju, M. Cogswell, A. Das, R. Vedantam, D. Parikh and D. Batra, \u201cGrad-CAM: Visual explanations from deep networks via gradient-based localization,\u201d in Proc. IEEE Int. Conf. Computer Vision (ICCV), 2017, pp. 618\u2013626.", { indent: 360 }),
  P("[12] Unicode Consortium, \u201cUTS #39: Unicode security mechanisms \u2014 confusable detection.\u201d Accessed: December 3, 2026. [Online]. Available: https://www.unicode.org/reports/tr39/", { indent: 360 }),
  P("[13] MongoDB Inc., \u201cGridFS \u2014 MongoDB manual.\u201d Accessed: December 5, 2026. [Online]. Available: https://www.mongodb.com/docs/manual/core/gridfs/", { indent: 360 }),
  P("[14] MongoDB Inc., \u201cExpire data from collections by setting TTL.\u201d Accessed: December 5, 2026. [Online]. Available: https://www.mongodb.com/docs/manual/tutorial/expire-data/", { indent: 360 }),
  P("[15] Google, \u201cChrome Extensions: Manifest V3.\u201d Accessed: December 4, 2026. [Online]. Available: https://developer.chrome.com/docs/extensions/mv3/intro/", { indent: 360 }),
  P("[16] OWASP Foundation, \u201cServer Side Request Forgery Prevention Cheat Sheet.\u201d Accessed: December 5, 2026. [Online]. Available: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html", { indent: 360 }),
  P("[17] Software Requirements Specification, AI Content Detection Platform, version 1.0, FAST School of Computing, 2026. (Companion document)", { indent: 360 }),
  PAGEBREAK(),

  H1("Appendices"),
  H2("Appendix A \u2014 Configuration reference"),
  P("Settings that change the design's behaviour at run time, with the values used in the FYP-I deployment."),
  TABLE(["Setting", "Purpose", "Value used"], [
    ["MONGO_URL", "Database connection; empty starts a throwaway in-memory instance (development only).", "mongodb://127.0.0.1:27017/aidetect"],
    ["REDIS_URL", "Queue backend; empty selects the in-process queue.", "(empty \u2014 in-process)"],
    ["STORAGE_DRIVER", "Media backend: gridfs | local | s3.", "gridfs"],
    ["RETENTION_HOURS", "Media retention; 0 means keep indefinitely.", "0"],
    ["DEDUP_HOURS", "De-duplication window.", "24"],
    ["SYNC_WAIT_MS", "How long a request waits for its own job before returning pending.", "2500"],
    ["INFERENCE_URL", "Location of the inference service.", "http://127.0.0.1:5000"],
    ["DEVICE", "auto | cpu | cuda.", "cuda"],
    ["TEXT_ROBERTA / TEXT_COMBINER", "Text detector and combiner artefacts.", "models/text-roberta/1.2.0; models/text-combiner/1.1.0"],
    ["IMAGE_EFFNET / IMAGE_UNIVFD_PROBE / IMAGE_COMBINER", "Image detector and combiner artefacts.", "models/image-effnet/1.1.0; models/image-univfd/1.1.0; models/image-combiner/1.1.0"],
    ["TEXT_MIN_WORDS", "Below this word count the text verdict abstains.", "10"],
    ["MAX_UPLOAD_MB / MAX_TEXT_CHARS", "Input size limits.", "25 MB / 100,000 characters"],
  ], [26, 44, 30]),
  H2("Appendix B \u2014 Index of figures"),
  TABLE(["Figure", "Title", "Section"], [
    ["Figure 1", "System-level architecture (component diagram)", "3.1"],
    ["Figure 2", "Layered software architecture", "3.2"],
    ["Figure 3", "Deployment diagram", "3.3"],
    ["Figure 4", "Entity-relationship diagram", "5.1.1"],
    ["Figure 5", "Class diagram", "5.2"],
    ["Figure 6", "DFD Level 0 (context level)", "5.3.1"],
    ["Figure 7", "DFD Level 1", "5.3.1"],
    ["Figure 8", "Sequence diagram \u2014 Upload image for detection", "5.3.2"],
    ["Figure 9", "State diagram \u2014 Submission lifecycle", "5.3.3"],
    ["Figure 10", "Navigation flow between screens", "5.5.1"],
    ["Figure 11", "Wireframes of the main screens", "5.5.1"],
  ], [14, 62, 24]),
  H2("Appendix C \u2014 Open design issues"),
  TABLE(["Issue #", "Open issue", "Owner", "Due"], [
    ["1", "The text combiner must be refitted against model 1.2.0; the deployed build pairs it with the 1.1.0 combiner.", "Muhammad Haris", "Before the FYP-II demo"],
    ["2", "The image combiner is worse out of distribution than the CLIP probe alone; refit, or select per condition.", "Muhammad Haris", "FYP-II planning"],
    ["3", "Video ensemble design (attachment points identified in Section 1.4).", "Muhammad Haris", "FYP-II planning"],
    ["4", "Load-test design for NFR-005 has not been written.", "Bilal Qadri", "FYP-II"],
    ["5", "Replica-set deployment to remove the single-database point of failure.", "Bilal Qadri", "FYP-II (optional)"],
    ["6", "Final visual design and accessibility audit of the screens wireframed in Figure 11.", "Muneer Ahmed Babar", "FYP-II"],
  ], [10, 56, 20, 14]),
);

/* ------------------------------------------------------------- build */
(async () => {
  const doc = K.buildDoc({
    title: TITLE,
    footerText: "SDS v1.0  \u2014  AI Content Detection Platform",
    sections: body,
  });
  const r = await K.write(doc, "out/FYP-I_SDS_AI_Content_Detection_Platform.docx");
  console.log(`wrote ${r.out}  (${(r.bytes / 1024).toFixed(0)} KB)`);
})();
