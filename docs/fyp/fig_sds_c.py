"""SDS figures 8-11: sequence, state, navigation flow and wireframes."""
import sys
sys.path.insert(0, ".")
from diagramkit import Canvas, MUTED, INK, LINE

OUT = "figures"


def sequence():
    """UML sequence diagram for UC-USER-04, upload image for detection."""
    c = Canvas(1140, 730)
    lifelines = [
        (95,  "Extension /\nWeb client", "client"),
        (280, "Express API\n/v1/detect", "api"),
        (460, "Queue +\nProcessor", "api"),
        (640, "GridFS\nstorage", "data"),
        (820, "Flask inference\n/v1/infer/image", "ml"),
        (985, "MongoDB", "data"),
    ]
    top, bottom = 95, 600
    for x, label, kind in lifelines:
        parts = label.split("\n")
        c.box(x - 78, 40, 156, 48, "", kind=kind, radius=4)
        c.center(x, 48, parts[0], 9.6, bold=True)
        if len(parts) > 1:
            c.center(x, 62, parts[1], 8.6, color=MUTED)
        c._dashed(x * 2, top * 2, x * 2, bottom * 2, (170, 180, 195), 1.2, dash=6, gap=5)

    steps = [
        (120, 95, 280, "1  POST /v1/detect  (multipart image, x-api-key)"),
        (150, 280, 280, "2  authenticate, rate-limit, sniff MIME, SHA-256"),
        (185, 280, 985, "3  find cached Submission by sha256 (24 h)"),
        (215, 280, 640, "4  put(media/<sha256>, bytes, mime)"),
        (245, 280, 985, "5  insert Submission {status: queued}"),
        (275, 280, 460, "6  enqueue(submissionId)"),
        (305, 460, 640, "7  get(mediaKey)"),
        (335, 460, 820, "8  POST /v1/infer/image"),
        (365, 820, 820, "9  score, combine, Grad-CAM"),
        (400, 820, 460, "10  verdict, ai_probability, evidence, model_version"),
        (430, 460, 640, "11  put(heatmaps/<id>.png)"),
        (460, 460, 985, "12  update Submission {status: done, result}"),
        (490, 280, 985, "13  read settled Submission"),
        (520, 280, 95,  "14  200 OK  {verdict, aiProbability, evidence}"),
    ]
    for y, x0, x1, label in steps:
        if x0 == x1:  # self-call
            c.d.line([x0 * 2, y * 2, (x0 + 55) * 2, y * 2], fill=LINE, width=3)
            c.d.line([(x0 + 55) * 2, y * 2, (x0 + 55) * 2, (y + 18) * 2], fill=LINE, width=3)
            c.d.line([(x0 + 55) * 2, (y + 18) * 2, x0 * 2, (y + 18) * 2], fill=LINE, width=3)
            c._head((x0 + 55) * 2, (y + 18) * 2, x0 * 2, (y + 18) * 2, LINE)
            c.text(x0 + 62, y + 2, label, 8.6, color=INK)
        else:
            c.arrow((x0, y), (x1, y), None, lw=1.5)
            mid = (x0 + x1) / 2
            c._tag(label, mid, y - 9, 8.6)

    c.note(60, 616, 620, 62,
           "Steps 3 and 13 are the de-duplication and settle paths. On GPU the whole exchange "
           "completes inside SYNC_WAIT_MS (2.5 s), so step 14 carries the verdict; on CPU the API "
           "returns status 'pending' and the client polls /v1/submissions/{id}.")
    c.center(570, 706, "Figure 8 - sequence diagram for UC-USER-04, Upload image for detection.",
             9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_08_sequence.png")


def state():
    c = Canvas(1000, 480)
    c.d.ellipse([70 * 2, 196 * 2, 94 * 2, 220 * 2], fill=(40, 48, 62))

    c.box(150, 178, 150, 62, "queued", kind="api", sub="accepted, awaiting worker")
    c.box(400, 178, 150, 62, "processing", kind="ml", sub="inference running")
    c.box(660, 90, 160, 62, "done", kind="client", sub="result persisted")
    c.box(660, 290, 160, 62, "failed", kind="accent", sub="error recorded")
    c.box(400, 310, 150, 62, "cached", kind="data", sub="reused prior verdict")

    c.d.ellipse([890 * 2, 108 * 2, 914 * 2, 132 * 2], outline=(40, 48, 62), width=3)
    c.d.ellipse([895 * 2, 113 * 2, 909 * 2, 127 * 2], fill=(40, 48, 62))

    c.arrow((94, 208), (150, 208), "submit", off=-9)
    c.arrow((300, 208), (400, 208), "worker picks up", off=-9)
    c.arrow((550, 196), (660, 130), "inference returns", off=-9)
    c.arrow((550, 222), (660, 310), "error / timeout", off=11)
    c.poly([(475, 178), (475, 150), (330, 150), (330, 178)], "retry  (attempts < 3)", label_at=1, off=-9)
    c.arrow((820, 121), (890, 121), None)
    c.poly([(740, 290), (740, 250), (780, 250)], None)
    c.text(752, 232, "attempts exhausted", 8.6, color=MUTED)
    c.arrow((225, 240), (400, 330), "identical sha256 within 24 h", off=11)
    c.poly([(550, 330), (600, 330), (600, 160), (660, 135)], "verdict copied", label_at=1, off=0)

    c.note(70, 390, 560, 72,
           "A submission row is immutable once it reaches done or failed. expiresAt decides whether "
           "MongoDB later removes it: a Date value expires the row through the TTL index, while null "
           "(RETENTION_HOURS=0) keeps it indefinitely as permanent user history.")
    c.center(500, 468, "Figure 9 - state diagram for the Submission lifecycle.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_09_state.png")


def navflow():
    c = Canvas(1000, 520)
    c.box(60, 210, 150, 60, "Landing", kind="ext")
    c.box(260, 120, 150, 60, "Register", kind="client")
    c.box(260, 300, 150, 60, "Log in", kind="client")
    c.box(470, 210, 160, 64, "Dashboard", kind="api", sub="new detection")
    c.box(700, 60, 230, 62, "Text submission", kind="ml")
    c.box(700, 150, 230, 62, "Image upload", kind="ml")
    c.box(700, 240, 230, 62, "URL submission", kind="ml")
    c.box(700, 330, 230, 62, "Report  (verdict + evidence)", kind="client")
    c.box(700, 420, 230, 62, "History  /  API keys", kind="client")
    c.box(470, 400, 160, 62, "Admin settings", kind="data", sub="admin role only")

    c.arrow((210, 225), (260, 160), None)
    c.arrow((210, 255), (260, 320), None)
    c.arrow((410, 155), (470, 225), None)
    c.arrow((410, 325), (470, 255), None)
    for y in (91, 181, 271):
        c.arrow((630, 235), (700, y), None)
    c.arrow((815, 212), (815, 330), "on completion", off=0)
    c.arrow((815, 302), (815, 330), None)
    c.arrow((630, 258), (700, 440), None)
    c.arrow((550, 274), (550, 400), "role = admin", off=0)
    c.poly([(700, 455), (660, 455), (660, 361)], "open past report", label_at=0, off=-9)
    c.center(500, 500, "Figure 10 - navigation flow between screens of the web client.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_10_navflow.png")


def _frame(c, x, y, w, h, title):
    c.d.rounded_rectangle([x * 2, y * 2, (x + w) * 2, (y + h) * 2], radius=8,
                          fill=(255, 255, 255), outline=(120, 132, 150), width=3)
    c.d.rectangle([x * 2, y * 2, (x + w) * 2, (y + 26) * 2], fill=(242, 245, 250))
    c.d.line([x * 2, (y + 26) * 2, (x + w) * 2, (y + 26) * 2], fill=(120, 132, 150), width=3)
    for i, cx in enumerate((x + 12, x + 24, x + 36)):
        c.d.ellipse([cx * 2 - 7, (y + 13) * 2 - 7, cx * 2 + 7, (y + 13) * 2 + 7],
                    fill=(196, 204, 216))
    c.center(x + w / 2, y + 7, title, 9.4, bold=True)


def _ph(c, x, y, w, h, label="", fill=(238, 241, 246), fs=8.6, dash=False):
    c.d.rectangle([x * 2, y * 2, (x + w) * 2, (y + h) * 2], fill=fill,
                  outline=(188, 196, 210), width=2)
    if label:
        c.center(x + w / 2, y + h / 2 - fs / 2, label, fs, color=(90, 100, 118))


def wireframes():
    c = Canvas(1040, 700)

    # --- 1. upload / new detection -------------------------------------
    _frame(c, 30, 40, 300, 290, "New detection")
    _ph(c, 45, 78, 270, 22, "AI Content Detector            user@nu.edu.pk")
    _ph(c, 45, 110, 86, 20, "Text", (219, 232, 255))
    _ph(c, 135, 110, 86, 20, "Image")
    _ph(c, 225, 110, 90, 20, "URL")
    _ph(c, 45, 142, 270, 96, "")   # caption drawn below, on two lines
    c.center(180, 180, "Drop a file here or click to browse", 9, color=(110, 120, 138))
    c.center(180, 196, "PNG / JPEG  -  max 25 MB", 8.2, color=(140, 150, 166))
    _ph(c, 45, 250, 130, 24, "Analyse", (205, 228, 214))
    _ph(c, 185, 250, 130, 24, "Clear")
    _ph(c, 45, 286, 270, 30, "Recent: 2 submissions")

    # --- 2. report ------------------------------------------------------
    _frame(c, 365, 40, 320, 290, "Detection report")
    _ph(c, 380, 78, 290, 46, "", (255, 232, 232))
    c.center(525, 86, "AI-GENERATED        99.96%", 11.5, bold=True)
    c.center(525, 104, "image-ensemble 1.1.0  -  128 ms", 8.4, color=(150, 110, 110))
    _ph(c, 380, 134, 140, 110, "original")
    _ph(c, 530, 134, 140, 110, "Grad-CAM overlay", (255, 238, 222))
    _ph(c, 380, 254, 290, 20, "effnet 0.9889        univfd 0.9916")
    _ph(c, 380, 282, 140, 22, "Download report")
    _ph(c, 530, 282, 140, 22, "Submit another")

    # --- 3. history -----------------------------------------------------
    _frame(c, 720, 40, 290, 290, "History")
    _ph(c, 735, 78, 260, 20, "Filter:  all | text | image            search")
    for i, (lab, col) in enumerate([("image   AI-generated   99.96%", (255, 236, 236)),
                                    ("text    AI-generated   97.35%", (255, 236, 236)),
                                    ("text    Real            0.10%", (233, 246, 237)),
                                    ("image   Uncertain      21.40%", (253, 245, 222))]):
        _ph(c, 735, 108 + i * 34, 260, 28, lab, col)
    _ph(c, 735, 250, 260, 20, "< 1 2 3 >")
    _ph(c, 735, 282, 260, 30, "Retention: results kept indefinitely")

    # --- 4. extension panel --------------------------------------------
    _frame(c, 30, 370, 300, 270, "Browser extension - in-page panel (top right)")
    _ph(c, 45, 408, 270, 20, "web page content behind the panel", (248, 249, 252))
    c.d.rounded_rectangle([175 * 2, 436 * 2, 318 * 2, 614 * 2], radius=8,
                          fill=(255, 255, 255), outline=(90, 100, 120), width=3)
    c.center(246, 444, "AI Content Detector", 9.2, bold=True)
    _ph(c, 184, 462, 125, 34, "", (255, 232, 232))
    c.center(246, 468, "Page text: AI", 9, )
    c.center(246, 482, "97% confidence", 8.2, color=(150, 110, 110))
    _ph(c, 184, 504, 125, 20, "4 images scanned")
    for i in range(4):
        _ph(c, 186 + i * 31, 530, 27, 27, "")
    _ph(c, 184, 566, 125, 18, "Open full report")
    _ph(c, 184, 590, 125, 16, "Re-scan page")

    # --- 5. admin -------------------------------------------------------
    _frame(c, 365, 370, 320, 270, "Admin settings")
    _ph(c, 380, 408, 290, 22, "Retention hours        [ 0 ]  = keep forever")
    _ph(c, 380, 438, 290, 22, "De-duplication window  [ 24 ] hours")
    _ph(c, 380, 468, 290, 22, "Rate limit, free tier   [ 30 ] / min")
    _ph(c, 380, 498, 290, 22, "Rate limit, pro tier    [ 120 ] / min")
    _ph(c, 380, 532, 140, 24, "Save", (205, 228, 214))
    _ph(c, 380, 568, 290, 50, "Audit log (last 50 actions)")

    # --- 6. login -------------------------------------------------------
    _frame(c, 720, 370, 290, 270, "Log in")
    _ph(c, 760, 420, 210, 20, "Email")
    _ph(c, 760, 450, 210, 20, "Password")
    _ph(c, 760, 486, 210, 24, "Log in", (205, 228, 214))
    _ph(c, 760, 520, 210, 20, "Create an account")
    c.center(865, 566, "Errors appear inline beneath the field", 8.4, color=(140, 150, 166))

    c.center(520, 672, "Figure 11 - wireframes of the main screens. Layout and control placement only; "
                       "final visual design is produced in FYP-II.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_11_wireframes.png")


if __name__ == "__main__":
    for f in (sequence, state, navflow, wireframes):
        print("wrote", f())
