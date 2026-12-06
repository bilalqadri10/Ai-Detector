/* Chapters 4-8, References and Appendices of the FYP-I Final Report.
   Appends to the body assembled in report.js. */
const K = require("./docxkit");
const { P, H1, H2, H3, BULLETS, STEPS, TABLE, SEQFIGURE, PAGEBREAK } = K;

module.exports = function part2({ add, TBLCAP, TEAM, SUP, COSUP }) {

/* ----------------------------------------------- 4. Requirements */
add(
  H1("4.  Requirements"),
  P("This chapter summarises the requirements. The complete specification — forty functional requirements, thirty-five non-functional requirements, ten full use cases and the traceability matrix — is in the SRS submitted with this report and is not repeated here."),

  H2("4.1  Functional Requirements (Summary)"),
  P("The forty functional requirements fall into six groups. The table lists the representative requirement from each group together with those that shaped the design most."),
  TBLCAP("Summary of functional requirements"),
  TABLE(["ID", "Requirement", "Priority"], [
    ["FR-001", "The system shall allow a visitor to register with an email address and a password, stored only as a bcrypt hash.", "Must"],
    ["FR-003", "The system shall authenticate a registered user and issue a signed access token and a refresh token.", "Must"],
    ["FR-005", "The system shall allow a user to create a named API key, displaying its plaintext value exactly once.", "Must"],
    ["FR-007", "The system shall allow a user to revoke an API key, after which it shall no longer authenticate.", "Must"],
    ["FR-008", "The system shall accept a text passage for detection and return a verdict with a calibrated probability.", "Must"],
    ["FR-011", "The system shall accept an uploaded image, verifying its real media type from the file's magic bytes rather than the declared type.", "Must"],
    ["FR-013", "The system shall accept an image URL and fetch it server-side behind an SSRF guard that refuses private, loopback and link-local addresses.", "Must"],
    ["FR-014", "The system shall compute the SHA-256 hash of every submission and reuse a recent identical verdict instead of recomputing it.", "Must"],
    ["FR-016", "The system shall score text with two independent detectors and combine their outputs with a learned combiner.", "Must"],
    ["FR-017", "The system shall score images with two independent detectors and combine their outputs with a learned combiner.", "Must"],
    ["FR-018", "The system shall report the verdict `uncertain` when the calibrated probability falls inside the abstention band.", "Must"],
    ["FR-019", "The system shall fold Unicode confusable characters to their ASCII equivalents before tokenising text, without changing the text's length.", "Must"],
    ["FR-020", "The system shall preserve aspect ratio when resizing an image for inference, rather than squashing it to a fixed square.", "Must"],
    ["FR-022", "The system shall generate a Grad-CAM heat-map for every image verdict and store it alongside the original.", "Must"],
    ["FR-024", "The system shall return one unified result envelope containing the verdict, the probability, per-detector scores, the model name and the model version.", "Must"],
    ["FR-027", "The system shall list a user's own submission history, scoped so that no user can read another user's submissions.", "Must"],
    ["FR-029", "The system shall delete expired submissions and their stored media automatically, and shall keep them indefinitely when retention is configured as zero.", "Must"],
    ["FR-031", "The extension shall extract the visible text and candidate images of the current page and submit them for detection.", "Must"],
    ["FR-033", "The extension shall render its results in a closed shadow root so that page styles cannot alter or read the panel.", "Must"],
    ["FR-035", "An administrator shall be able to change the rate limits, the retention period and the de-duplication window without restarting the service.", "Should"],
    ["FR-039", "The system shall expose a health endpoint reporting the status of the database, the queue, the storage driver and each detector.", "Must"],
    ["FR-040", "The system shall process detection work through a queue so that worker capacity can be scaled independently of the API.", "Must"],
  ], [10, 76, 14]),

  H2("4.2  Non-Functional Requirements (Summary)"),
  TBLCAP("Summary of non-functional requirements"),
  TABLE(["ID", "Requirement (measurable)", "Category"], [
    ["NFR-001", "A text detection request shall settle within 2 seconds at the 95th percentile on the reference GPU. Measured: 82–104 ms.", "Performance"],
    ["NFR-002", "An image detection request, including heat-map generation, shall settle within 4 seconds at the 95th percentile. Measured: under 1 s.", "Performance"],
    ["NFR-004", "The extension panel shall appear within 1 second of the user invoking a scan.", "Performance"],
    ["NFR-007", "Text detection shall achieve an F1 of at least 0.88 on the held-out test split. Measured: 0.993.", "Accuracy"],
    ["NFR-008", "Image detection shall achieve an AUC-ROC of at least 0.90 in distribution. Measured: 0.997.", "Accuracy"],
    ["NFR-009", "The false-positive rate shall remain below 8%. Measured: 1.1% for text and 2.3% for images.", "Accuracy"],
    ["NFR-011", "The system shall abstain rather than return a verdict when the probability lies between the low and high thresholds.", "Reliability"],
    ["NFR-012", "Passwords shall be stored only as bcrypt hashes with a cost factor of at least 12.", "Security"],
    ["NFR-013", "API keys shall be stored only as SHA-256 hashes; the plaintext key shall never be persisted.", "Security"],
    ["NFR-015", "Uploaded files shall be type-checked from their magic bytes, not from the client-declared MIME type.", "Security"],
    ["NFR-016", "Server-side URL fetches shall refuse private, loopback, link-local and multicast addresses.", "Security"],
    ["NFR-018", "Every administrative action shall be written to an append-only audit log retained for 90 days.", "Security"],
    ["NFR-020", "A failed detection job shall be retried with bounded exponential backoff and then moved to a dead-letter queue.", "Reliability"],
    ["NFR-021", "The failure of any one detector shall not fail the whole request; the health endpoint shall report the degraded component.", "Reliability"],
    ["NFR-026", "Colour shall never be the only carrier of the verdict; the verdict word shall always be present.", "Accessibility"],
    ["NFR-029", "A detector shall be replaceable by configuration alone, without changes to the API tier.", "Maintainability"],
    ["NFR-030", "Media storage shall be swappable between GridFS, S3-compatible object storage and a local directory behind one interface.", "Maintainability"],
    ["NFR-032", "Automated tests shall cover the API routes, the SSRF guard and the storage contract, and shall pass before any merge.", "Maintainability"],
    ["NFR-034", "Model artefacts shall be versioned, and every verdict shall record the model name and version that produced it.", "Traceability"],
  ], [10, 74, 16]),

  H2("4.3  Use Case Diagram"),
  P("Figure 2 shows the actors and the use cases they participate in. The registered user submits content and reads results; the administrator configures limits and retention and inspects the audit log; the extension acts on the user's behalf with a stored API key; and three external systems — the page under review, the remote media host and Google Safe Browsing — take part without being users of the system."),
  SEQFIGURE("figures/fig_srs_02_usecase.png", "Use case diagram of the system"),
  PAGEBREAK(),
);

/* ----------------------------------------------------- 5. Design */
add(
  H1("5.  Design"),
  P("This chapter summarises the design. The detailed design — the full data dictionary, the class model, the data flow diagrams, the algorithmic design of each detector and the security design — is in the SDS submitted with this report."),

  H2("5.1  System Architecture"),
  P("Figure 3 shows the structure. The system is a four-tier architecture: a presentation tier (web client and Chrome extension), an API tier (Express, authentication, validation, queue and storage), a detection tier (a Flask service holding the models resident in GPU memory) and a data tier (MongoDB with GridFS). The split between the API tier and the detection tier is the important one: the detection service has no concept of a user, a submission or storage, which keeps model code free of application concerns and allows the GPU process to be restarted or moved without touching the API."),
  SEQFIGURE("figures/fig_sds_01_component.png", "System architecture and component responsibilities"),
  P("Detection work is dispatched through a queue interface rather than run inside the request handler, which gives bounded retry with backoff and keeps a slow job from occupying a connection. The deployed implementation runs the job in-process on the API host; because the queue is an interface, a broker-backed implementation can be added behind it if horizontal workers are needed, without changing any calling code. The API waits a short, configurable window for a verdict and falls back to returning 202 with a polling URL if the job has not settled, which keeps the common case synchronous without blocking on the slow case."),

  H2("5.2  Database Design"),
  P("The logical data model is shown in Figure 4. The user is the root of ownership: every API key, submission and audit record belongs to exactly one user. Three decisions are worth stating. The detection result is embedded in the submission rather than normalised into its own collection, because it is written once, always read with its parent, and its shape varies by modality. Expiry is nullable and a TTL index skips documents whose value is not a date, which makes “keep indefinitely” a property of the data rather than of application logic. Image bytes are stored in GridFS rather than in a binary field, because the 16 MB BSON document limit is below the configurable upload limit."),
  SEQFIGURE("figures/fig_sds_04_er.png", "Entity-relationship diagram"),
  P("Submissions reference their stored bytes by media key rather than by a database reference, because the key is the content hash and is therefore shared by every submission of the same content — which is what makes de-duplication a lookup rather than a scan."),

  H2("5.3  Key Design Diagrams"),
  P("Figure 5 traces the detection of an uploaded image from the browser to the stored verdict. The numbered steps show where the content hash is computed, where the de-duplication cache is consulted, the point at which the API's synchronous wait window expires, and the order in which the two detectors, the combiner and Grad-CAM run. It is the clearest single view of how the tiers cooperate."),
  SEQFIGURE("figures/fig_sds_08_sequence.png", "Sequence diagram: image detection, from upload to stored verdict"),
  P("Figure 6 gives the submission lifecycle as a state machine. A submission is queued on creation, moves to processing when a worker claims it, and settles as either done or failed. The retry edge is bounded: after the configured number of attempts the submission settles as failed with a diagnostic rather than cycling. The expiry edge is driven by the TTL index and the retention sweeper, not by application code, which is why a retention setting of zero keeps records indefinitely with no special case."),
  SEQFIGURE("figures/fig_sds_09_state.png", "State diagram: the lifecycle of a submission"),

  H2("5.4  User Interface Design"),
  P("Figure 7 shows the three primary screens: the submission page, the result view with its evidence panel, and the extension overlay. Three rules govern the interface. The verdict word always accompanies the colour, so that colour is never load-bearing. The uncertain verdict is presented as a first-class outcome in neutral styling rather than as a failed detection. And the evidence — the heat-map or the highlighted spans — is shown next to the probability rather than hidden behind a disclosure, because the evidence is the part a reader can actually check."),
  SEQFIGURE("figures/fig_sds_11_wireframes.png", "User interface mock-ups: submission, result with evidence, and the extension panel"),
  PAGEBREAK(),
);

/* --------------------- 6. Preliminary Implementation and Test Plan */
add(
  H1("6.  Preliminary Implementation and Test Plan"),
  P("FYP-I requires that the project be well defined, with implementation completed in FYP-II. This project went further than the minimum: the full pipeline was trained and is running end to end. This chapter reports only what was actually built and measured, and states plainly what was not."),

  H2("6.1  Work Completed in FYP-I"),
  TBLCAP("Modules completed in FYP-I and their current state"),
  TABLE(["Module", "State", "Evidence"], [
    ["Data pipeline (HC3, RAID, CIFAKE, GenImage)", "Complete", "177,095 text documents and 100,722 de-duplicated images ingested with group-wise splits and four generators held out"],
    ["Text detector A — RoBERTa fine-tune", "Complete", "AUC 0.9996, F1 0.993 in distribution"],
    ["Text detector B — Binoculars", "Complete", "AUC 0.872, F1 0.823 zero-shot"],
    ["Text combiner", "Complete", "AUC 1.000, F1 0.993, FPR 1.1%"],
    ["Image detector A — EfficientNet-B4", "Complete", "AUC 0.996, F1 0.971 in distribution"],
    ["Image detector B — UnivFD CLIP probe", "Complete", "AUC 0.979, F1 0.926 in distribution"],
    ["Image combiner", "Complete", "AUC 0.997, F1 0.973, FPR 2.3% in distribution"],
    ["Adversarial defence (confusable fold)", "Complete", "Homoglyph recall restored from 0.035 to 1.000"],
    ["Grad-CAM evidence", "Complete", "Heat-map produced and stored for every image verdict"],
    ["REST API with auth, API keys, history, retention", "Complete", "25 automated tests pass"],
    ["Inference service", "Complete", "34 tests pass; 82–104 ms per request on GPU"],
    ["MongoDB persistence with GridFS media", "Complete", "Verified to survive a service restart with history and image bytes intact"],
    ["React web client", "Complete", "Submission, result and history views"],
    ["Chrome MV3 extension", "Complete", "Page scan with an in-page panel in a closed shadow root"],
    ["Cross-generator evaluation", "Complete", "16,000 held-out images across four unseen generators"],
    ["Video detection", "Not attempted", "Deferred to FYP-II by agreed scope; see Section 1.4"],
    ["Deployment and containerisation", "Not attempted", "Planned for FYP-II; the system currently runs locally"],
  ], [30, 14, 56]),

  H2("6.2  Proof of Concept and Preliminary Results"),
  P("Figure 8 summarises the measured accuracy of all six models. All figures below were produced by running this project's own code on its own hardware. The per-condition tables are reproducible from the evaluation scripts in the repository."),
  SEQFIGURE("figures/fig_rep_02_results.png",
            "Measured AUC-ROC by detector, in distribution and on held-out generators"),
  TBLCAP("Headline results against the targets set in the approved proposal"),
  TABLE(["Proposal target", "Measured result", "Met"], [
    ["Text F1 ≥ 0.88", "0.993 test, 0.990 unseen-generator, 0.937 adversarial", "Yes, with margin"],
    ["Image AUC-ROC ≥ 0.90", "0.997 in distribution; 0.874 on unseen generators", "In distribution only"],
    ["False-positive rate < 8%", "1.1% text, 2.3% image", "Yes, with margin"],
    ["Latency within interactive limits", "82–104 ms per request on GPU; about 9 s on CPU", "Yes"],
  ], [28, 52, 20]),

  H3("6.2.1  Finding 1 — the homoglyph attack was a near-total bypass"),
  P("Substituting Latin letters with visually identical Cyrillic and Greek codepoints reduced AI recall to **0.035** while every other attack in the RAID set stayed above 0.92. The text is unchanged to a human reader. The mechanism is tokenisation, not semantics: the substitution inflated tokens per character by **3.88×**, shattering words into rare multi-byte subwords and pushing roughly three quarters of each document outside the model's 512-token window."),
  P("The fix is a confusable fold applied before tokenisation. It is deliberately length-preserving — one codepoint maps to exactly one codepoint, which is asserted in code — so the character offsets the API promises for suspicious spans remain valid. It is also a no-op on genuine text: accented Latin, dashes, curly quotes, CJK and Greek mathematical symbols are left untouched, so there is no train/serve skew and no retraining was required."),
  TBLCAP("Effect of the confusable fold on adversarial text"),
  TABLE(["Measure", "Before the fix", "After the fix"], [
    ["Homoglyph attack recall", "0.035", "1.000"],
    ["Homoglyph attack AUC", "0.686", "0.996"],
    ["Attacked split, overall AUC", "0.9525", "0.9878"],
    ["Attacked split, overall F1", "0.8788", "0.9372"],
    ["Clean test / held-out AUC", "0.9995 / 0.9991", "Unchanged"],
  ], [40, 30, 30]),
  P("After the fix the weakest remaining attacks are paraphrase at 0.975 recall and zero-width-space insertion at 0.920, both comfortably above the 0.88 target. Eight new unit tests cover the fold itself."),

  H3("6.2.2  Finding 2 — the cross-generator gap, and a combiner that makes it worse"),
  P("Following the GenImage protocol, the image models were trained on Stable Diffusion v1.4 and tested on 16,000 balanced images from four generators never seen in training. This is the project's principal negative result and it is reported in full rather than summarised away."),
  TBLCAP("Image AUC-ROC on generators held out of training"),
  TABLE(["Detector", "In distribution", "Unseen (pooled)", "BigGAN", "GLIDE", "ADM", "Midjourney"], [
    ["EfficientNet-B4", "0.996", "0.408", "0.181", "0.438", "0.292", "0.961"],
    ["UnivFD (frozen CLIP)", "0.979", "0.874", "0.927", "0.904", "0.712", "0.903"],
    ["Combiner (fitted on validation, shipped)", "0.997", "0.706", "0.645", "0.754", "0.516", "0.974"],
    ["Combiner (refitted on a shifted generator)", "0.740", "0.882", "0.954", "0.915", "0.755", "0.833"],
  ], [30, 14, 14, 10, 10, 10, 12]),
  P("Three conclusions follow. First, **EfficientNet does not merely become uncertain out of distribution, it inverts**: on BigGAN its mean AI logit sits below its mean real logit (−3.09 against −1.57). It is confidently wrong. This was verified against the files on disk to rule out a labelling error. Second, **the failure is specific to the architecture family**: the same model transfers to Midjourney at 0.961, another latent diffusion model close to Stable Diffusion, while collapsing on BigGAN, a GAN, at 0.181. It learned one generator's low-level fingerprint, not a general property of synthetic images. Third, **the shipped combiner inherits the problem**: fitted on in-distribution validation data it weights EfficientNet above UnivFD, and therefore scores 0.706 on unseen generators — worse than UnivFD alone. Refitting the combiner under shift drives EfficientNet's weight negative, recovering 0.882, but costs in-distribution accuracy (0.997 to 0.740). No single linear combiner wins both regimes."),
  P("The consequence for deployment is concrete: **against unknown generators, the CLIP probe alone is the correct choice**, at 0.979 in distribution and 0.874 unseen, with no regime detection required. The two-detector ensemble should be reserved for the in-distribution case or gated behind an out-of-distribution check. The proper fix, planned for FYP-II, is a calibration generator held out of both training and the final test set, so that the combiner can be fitted under shift without leaking test information."),

  H3("6.2.3  Finding 3 — ranking survives image degradation, but the threshold does not"),
  TBLCAP("Image AUC-ROC under common degradations (in distribution)"),
  TABLE(["Condition", "EfficientNet-B4", "UnivFD", "Combiner"], [
    ["None", "0.996", "0.979", "0.997"],
    ["JPEG quality 75", "0.996", "0.979", "0.997"],
    ["JPEG quality 50", "0.989", "0.952", "0.991"],
    ["Downscale to 0.5×", "0.873", "0.875", "0.928"],
  ], [34, 22, 22, 22]),
  P("Halving the resolution is the weakest condition. AUC holds at 0.928, but F1 collapses to 0.292: the ranking survives while the 0.5 decision threshold does not. The operating point needs recalibrating per resolution, or a resolution feature needs adding to the combiner — a change scheduled for FYP-II. Reporting AUC alone would have hidden this entirely, which is why all three measures are reported together."),

  H3("6.2.4  Known limitations of the current results"),
  BULLETS([
    "Image results are in distribution unless labelled held-out; 0.874 is the deployment-relevant figure, not 0.997.",
    "CIFAKE images are 32×32 upscaled and come from a single generator, which inflates the in-distribution image figures; GenImage carries the honest result.",
    "Only four of GenImage's eight held-out generators were evaluated; shards were capped to fit local disk and time.",
    "Training sees the first 512 tokens while inference averages up to eight 512-token chunks. The effect of this train/inference mismatch is untested.",
    "The text held-out split contains unseen generators, not unseen domains, so cross-domain generalization is unmeasured.",
  ]),

  H2("6.3  Test Plan"),
  P("Testing in FYP-I covered the API, the storage contract and the inference utilities; 25 Node tests and 34 Python tests pass. FYP-II extends this to integration, system and acceptance levels. Success is measured against the acceptance criteria in the SRS: every Must requirement passes, no Must requirement is in a failed state, and the accuracy thresholds are met or the shortfall is documented and explained."),
  TBLCAP("Test plan"),
  TABLE(["Test ID", "Feature / Requirement", "Test approach", "Planned phase"], [
    ["TC-001", "FR-001, FR-003 — registration and login", "Automated API test: register, log in, assert a valid token", "Done in FYP-I"],
    ["TC-005", "FR-005, FR-007 — API key issue and revocation", "Automated API test: key authenticates before revocation, 401 after", "Done in FYP-I"],
    ["TC-008", "FR-008 — text detection verdict", "Fixed repro set of AI and human passages with expected verdicts", "Done in FYP-I"],
    ["TC-011", "FR-011 — upload type checking", "Unit test: a file whose declared type contradicts its magic bytes is rejected", "Done in FYP-I"],
    ["TC-013", "FR-013, NFR-016 — SSRF guard", "Unit test over private, loopback, link-local and multicast addresses", "Done in FYP-I"],
    ["TC-019", "FR-019 — confusable fold", "Unit test: length preservation asserted; no-op on genuine accented text", "Done in FYP-I"],
    ["TC-029", "FR-029 — retention and TTL", "Integration test: expiry removes the submission and its GridFS bytes; zero retention keeps both", "Done in FYP-I"],
    ["TC-030", "NFR-030 — storage driver contract", "Contract test run against GridFS, S3 and the local driver", "Done in FYP-I"],
    ["TC-101", "NFR-001, NFR-002 — latency", "Load test at the 95th percentile on the reference GPU", "FYP-II"],
    ["TC-104", "FR-031 — extension page scan", "End-to-end browser test with Playwright against a fixture page", "FYP-II"],
    ["TC-110", "NFR-011 — abstention", "System test: a borderline sample returns `uncertain`, not a forced verdict", "FYP-II"],
    ["TC-120", "NFR-020, NFR-021 — failure handling", "Fault injection: stop the inference service mid-job and assert retry then dead-letter", "FYP-II"],
    ["TC-140", "Cross-generator accuracy after refit", "Re-run the GenImage protocol with a held-out calibration generator", "FYP-II"],
    ["TC-150", "User acceptance", "Supervised sessions with five users across the three entry points", "FYP-II"],
  ], [12, 30, 42, 16]),
  PAGEBREAK(),
);

/* ----------------------------------------------- 7. Project Plan */
add(
  H1("7.  Project Plan"),

  H2("7.1  Work Breakdown and Timeline"),
  P("The work breakdown has five streams: data, text models, image models, system engineering, and evaluation and documentation. Figure 9 shows the FYP-I schedule as executed and the FYP-II schedule as planned. The two model streams were run in parallel deliberately, so that a delay in one did not stall the other, and system engineering overlapped both so that an end-to-end path existed before the models were final."),
  SEQFIGURE("figures/fig_rep_03_gantt.png", "Project timeline: FYP-I as executed and FYP-II as planned"),

  H2("7.2  Team Roles and Responsibilities"),
  TBLCAP("Team roles and responsibilities"),
  TABLE(["Member", "Role", "Responsibilities"], [
    [`${TEAM[0][0]} – ${TEAM[0][1]}`, "Group Leader; machine learning",
     "Overall coordination and supervisor liaison; text detector training and the combiner; the adversarial evaluation and the confusable-fold defence; the SRS, SDS and this report."],
    [`${TEAM[1][0]} – ${TEAM[1][1]}`, "Backend and infrastructure",
     "REST API, authentication and API keys; MongoDB schema and GridFS storage; the queue and worker; the retention sweeper; the automated test suites."],
    [`${TEAM[2][0]} – ${TEAM[2][1]}`, "Computer vision and front end",
     "Image detector training and the CLIP probe; Grad-CAM evidence; the cross-generator evaluation; the React web client and the Chrome extension."],
  ], [26, 22, 52]),
  P("All three members reviewed each other's merge requests, and every measurement reported in Chapter 6 was reproduced by a second member before it was written down."),

  H2("7.3  Risk Management"),
  TBLCAP("Risk register"),
  TABLE(["Risk", "Likelihood", "Impact", "Mitigation"], [
    ["Cross-generator accuracy stays below the 0.90 target", "H", "H", "Already quantified in Section 6.2.2. FYP-II introduces a held-out calibration generator and an out-of-distribution gate; UnivFD alone is the documented fallback at 0.874."],
    ["A new generator defeats the detectors after release", "H", "M", "Model artefacts are versioned and swappable by configuration; the evaluation harness re-runs on a new generator without code changes."],
    ["GPU memory (6 GB) blocks a larger backbone", "M", "M", "Batch size 8 with gradient accumulation 4; the 0.5B Binoculars pair rather than a larger one; CPU fallback verified at about 9 s per request."],
    ["A new adversarial attack bypasses the text detector", "M", "H", "The RAID attack suite is part of the regression run; the homoglyph case showed the failure mode is detectable by measurement rather than by inspection."],
    ["False accusation harms a real user", "M", "H", "Abstention band; evidence returned with every verdict; false-positive rate held at 1.1% and 2.3% and reported with every result."],
    ["Video module does not fit the FYP-II schedule", "M", "M", "Attachment points are already named in the SDS; the response schema reserves the verdict value; the module can ship behind a feature flag."],
    ["Dataset licence or availability changes", "L", "M", "All four corpora are version-pinned and checksum-verified locally; no pipeline step requires a live download."],
    ["Team member unavailable for a period", "L", "M", "Every stream has a documented second reviewer; the monorepo and the written specifications make handover possible."],
  ], [26, 11, 9, 54]),

  H2("7.4  Plan for FYP-II"),
  STEPS([
    "Re-run the image evaluation with a calibration generator held out of both training and test, and refit the combiner under shift — the direct remedy for Section 6.2.2.",
    "Add an out-of-distribution gate that routes an unrecognised generator to the CLIP probe alone instead of to the ensemble.",
    "Recalibrate the image operating point per resolution, or add a resolution feature to the combiner, addressing Section 6.2.3.",
    "Implement the video and deepfake module: frame extraction, per-frame image scoring and a temporal aggregation model.",
    "Extend testing to integration, system and user-acceptance levels, including the Playwright extension tests.",
    "Containerise the three services, add a broker-backed queue implementation with separate worker processes, and deploy to a GPU host.",
    "Fit the outstanding text combiner against the current detector version and re-measure the test and held-out splits.",
    "Complete the FYP-II report, the demonstration and the defence.",
  ]),
  PAGEBREAK(),
);

/* --------------------------------- 8. Conclusion and Future Work */
add(
  H1("8.  Conclusion and Future Work"),

  H2("8.1  Conclusion"),
  P("FYP-I set out to build a detector for AI-generated text and images that is accurate, honest about uncertainty, and able to show its work. Measured against the objectives in Section 1.3, seven of the eight are met. Text detection reaches an F1 of 0.993 in distribution and 0.937 under eleven adversarial attacks, against a target of 0.88. Image detection reaches 0.997 AUC in distribution against a target of 0.90. The false-positive rate is 1.1% for text and 2.3% for images, against a ceiling of 8%. Two detectors per modality are combined by a logistic combiner fitted on validation data only; every verdict carries a calibrated probability, evidence, and the model version that produced it; and the system abstains inside a defined uncertainty band rather than guessing. The detector is delivered as a working system with a REST API, a web client and a Chrome extension, backed by MongoDB with GridFS media storage and 59 passing automated tests."),
  P("The eighth objective — image accuracy on generators absent from training — is not met, and the shortfall is reported rather than hidden. At 0.874 the CLIP probe is close to the 0.90 target, but the shipped ensemble reaches only 0.706, below its own better member. That result is the most valuable thing this phase produced. It is a direct measurement of the gap the proposal set out to investigate, it explains itself mechanically (a combiner fitted in distribution weights a generator-bound detector too highly), and it points at a specific remedy that FYP-II can execute."),
  P("Two further findings changed the design rather than merely describing it. The homoglyph bypass showed that a detector's weakest point may lie in preprocessing rather than in the model, and that it is invisible to any evaluation that does not include adversarial input: recall fell to 0.035 with no visible change to the text. The downscaling result showed that a detector can rank correctly while its threshold is entirely wrong, which is why this report gives AUC, F1 and the false-positive rate together everywhere."),

  H2("8.2  Future Work"),
  P("Immediately, in FYP-II: a calibration generator held out of both training and test so the combiner can be fitted under distribution shift without leaking; an out-of-distribution gate so that unknown generators are routed to the detector that generalises; per-resolution calibration of the image operating point; and the video and deepfake module, whose attachment points are already named in the SDS. Engineering work follows: containerised deployment, a broker-backed queue with separate worker processes, and the integration, system and acceptance test levels."),
  P("Beyond the project, three directions are worth pursuing. First, evidence for text is weaker than evidence for images — span attribution is useful but is not the equal of a Grad-CAM heat-map, and a better account of why a passage reads as machine-written would make verdicts more contestable. Second, document-level labels mean the system cannot speak to partially AI-assisted writing, which is the most common real case in education; sentence-level labelling would be a substantial but worthwhile data effort. Third, detection and watermarking are complementary rather than competing: a system that reads a watermark when one is present and falls back to statistical detection when it is not would be stronger than either alone."),
  PAGEBREAK(),
);

/* --------------------------------------------------- References */
add(
  H1("References"),
  ...[
    "A. Vaswani et al., “Attention is all you need,” in Proc. Advances in Neural Information Processing Systems (NeurIPS), 2017, pp. 5998–6008.",
    "A. Hans, A. Schwarzschild, V. Cherepanova, H. Kazemi, A. Saha, M. Goldblum, J. Geiping, and T. Goldstein, “Spotting LLMs with Binoculars: Zero-shot detection of machine-generated text,” in Proc. International Conference on Machine Learning (ICML), 2024.",
    "E. Mitchell, Y. Lee, A. Khazatsky, C. D. Manning, and C. Finn, “DetectGPT: Zero-shot machine-generated text detection using probability curvature,” in Proc. International Conference on Machine Learning (ICML), 2023, pp. 24950–24962.",
    "L. Dugan, A. Hwang, F. Trhlík, J. M. Ludan, A. Zhu, H. Xu, D. Ippolito, and C. Callison-Burch, “RAID: A shared benchmark for robust evaluation of machine-generated text detectors,” in Proc. 62nd Annual Meeting of the Association for Computational Linguistics (ACL), 2024.",
    "U. Ojha, Y. Li, and Y. J. Lee, “Towards universal fake image detectors that generalize across generative models,” in Proc. IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR), 2023, pp. 24480–24489.",
    "J. Kirchenbauer, J. Geiping, Y. Wen, J. Katz, I. Miers, and T. Goldstein, “A watermark for large language models,” in Proc. International Conference on Machine Learning (ICML), 2023, pp. 17061–17084.",
    "V. S. Sadasivan, A. Kumar, S. Balasubramanian, W. Wang, and S. Feizi, “Can AI-generated text be reliably detected?” arXiv:2303.11156, 2023.",
    "R. R. Selvaraju, M. Cogswell, A. Das, R. Vedantam, D. Parikh, and D. Batra, “Grad-CAM: Visual explanations from deep networks via gradient-based localization,” in Proc. IEEE International Conference on Computer Vision (ICCV), 2017, pp. 618–626.",
    "A. Solaiman et al., “Release strategies and the social impacts of language models,” arXiv:1908.09203, 2019. (Accompanies the `roberta-base-openai-detector` checkpoint.)",
    "M. Tan and Q. V. Le, “EfficientNet: Rethinking model scaling for convolutional neural networks,” in Proc. International Conference on Machine Learning (ICML), 2019, pp. 6105–6114.",
    "M. Zhu, H. Chen, Q. Yan, X. Huang, G. Lin, W. Li, Z. Tu, H. Hu, J. Hu, and Y. Wang, “GenImage: A million-scale benchmark for detecting AI-generated image,” in Proc. Advances in Neural Information Processing Systems (NeurIPS) Datasets and Benchmarks Track, 2023.",
    "S.-Y. Wang, O. Wang, R. Zhang, A. Owens, and A. A. Efros, “CNN-generated images are surprisingly easy to spot… for now,” in Proc. IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR), 2020, pp. 8695–8704.",
    "A. Radford et al., “Learning transferable visual models from natural language supervision,” in Proc. International Conference on Machine Learning (ICML), 2021, pp. 8748–8763.",
    "B. Guo, X. Zhang, Z. Wang, M. Jiang, J. Nie, Y. Ding, J. Yue, and Y. Wu, “How close is ChatGPT to human experts? Comparison corpus, evaluation, and detection,” arXiv:2301.07597, 2023. (The HC3 corpus.)",
    "J. J. Bird and A. Lotfi, “CIFAKE: Image classification and explainable identification of AI-generated synthetic images,” IEEE Access, vol. 12, pp. 15642–15650, 2024.",
    "Y. Liu, M. Ott, N. Goyal, J. Du, M. Joshi, D. Chen, O. Levy, M. Lewis, L. Zettlemoyer, and V. Stoyanov, “RoBERTa: A robustly optimized BERT pretraining approach,” arXiv:1907.11692, 2019.",
    "MongoDB Inc., “GridFS,” MongoDB Manual. Accessed: Dec. 5, 2026. [Online]. Available: https://www.mongodb.com/docs/manual/core/gridfs/",
    "Google, “Migrate to Manifest V3,” Chrome for Developers. Accessed: Dec. 5, 2026. [Online]. Available: https://developer.chrome.com/docs/extensions/develop/migrate",
  ].map((t, i) => P(`[${i + 1}]  ${t}`, { after: 110 })),
  PAGEBREAK(),
);

/* --------------------------------------------------- Appendices */
add(
  H1("Appendices"),

  H2("Appendix A  —  Repository Structure"),
  P("The project is a single monorepo. The directories below are the ones referenced in this report."),
  TABLE(["Path", "Contents"], [
    ["`apps/web`", "React + Vite web client"],
    ["`apps/extension`", "Chrome Manifest V3 extension: service worker, content script, options page"],
    ["`services/api`", "Express REST API, Mongoose models, queue, storage drivers, retention sweeper, tests"],
    ["`services/inference`", "Flask inference service and the `detectkit` package holding both ensembles"],
    ["`ml/data`", "Dataset ingestion, group-wise splitting and preprocessing"],
    ["`ml/train`", "Training scripts for the text and image detectors and the combiners"],
    ["`ml/artifacts/reports`", "Generated evaluation reports; the source of every figure in Chapter 6"],
    ["`models/`", "Versioned model artefacts, one directory per detector and version"],
    ["`docs/fyp`", "Sources for the SRS, the SDS and this report, including the diagram toolkit"],
  ], [28, 72]),

  H2("Appendix B  —  Model Artefacts and Versions"),
  TABLE(["Artefact", "Version", "Source checkpoint", "Trainable parameters"], [
    ["text-roberta", "1.2.0", "`roberta-base-openai-detector` [9], [16]", "All (125 M), fine-tuned"],
    ["text-binoculars", "n/a (zero-shot)", "Qwen2.5-0.5B and Qwen2.5-0.5B-Instruct [2]", "None"],
    ["text-combiner", "1.1.0", "Fitted on the validation split", "3 coefficients and an intercept"],
    ["image-effnet", "1.1.0", "EfficientNet-B4 from timm [10]", "All (19 M), fine-tuned"],
    ["image-univfd", "1.1.0", "CLIP ViT-L/14, frozen [5], [13]", "768 probe weights and a bias"],
    ["image-combiner", "1.1.0", "Fitted on the validation split", "2 coefficients and an intercept"],
  ], [22, 16, 40, 22]),
  P("Every verdict records the artefact name and version that produced it, so a result can always be traced to the model that generated it."),

  H2("Appendix C  —  Datasets"),
  TABLE(["Dataset", "Modality", "Use", "Scale"], [
    ["HC3 [14]", "Text", "Human against ChatGPT responses across several domains", "Part of the 177,095-document corpus"],
    ["RAID [4]", "Text", "Eleven generators and eleven adversarial attack types", "Supplies the adversarial split"],
    ["CIFAKE [15]", "Image", "32×32 real against synthetic, upscaled", "Part of the 100,722-image corpus"],
    ["GenImage [11]", "Image", "Trained on Stable Diffusion v1.4; four generators held out", "16,000 balanced held-out images"],
  ], [20, 12, 46, 22]),
  P("All four are version-pinned and checksum-verified locally, so no evaluation step depends on a live download. Splits are group-wise throughout: documents sharing a source article, and images sharing a source scene, never straddle a split boundary."),

  H2("Appendix D  —  Open Issues Carried Into FYP-II"),
  TABLE(["#", "Issue", "Owner", "Target"], [
    ["1", "The text combiner has not been refitted against detector version 1.2.0; the service currently pairs the 1.2.0 detector with the 1.1.0 combiner.", TEAM[0][0], "Early FYP-II"],
    ["2", "Cross-generator image accuracy (0.706 for the ensemble) is below target; needs a held-out calibration generator.", TEAM[2][0], "Early FYP-II"],
    ["3", "The image operating point is not calibrated per resolution; F1 collapses at 0.5× downscale.", TEAM[2][0], "Early FYP-II"],
    ["4", "Four of GenImage's eight held-out generators remain unevaluated.", TEAM[2][0], "Mid FYP-II"],
    ["5", "The train/inference chunking mismatch (512 tokens against eight chunks averaged) is untested.", TEAM[0][0], "Mid FYP-II"],
    ["6", "Video detection is not implemented; attachment points are named in the SDS.", TEAM[1][0], "Mid FYP-II"],
    ["7", "The project code is not yet recorded on the title page.", TEAM[0][0], "Before submission"],
  ], [6, 58, 20, 16]),
);

};
