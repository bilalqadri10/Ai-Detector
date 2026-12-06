"""SDS figures 4-7: ER diagram, class diagram and data-flow diagrams."""
import sys
sys.path.insert(0, ".")
from diagramkit import Canvas, MUTED, INK

OUT = "figures"


def _entity(c, x, y, w, name, rows, kind="data", rh=17):
    head = 26
    h = head + rh * len(rows)
    c.box(x, y, w, h, "", kind=kind, radius=4)
    c.d.rectangle([x * 2, y * 2, (x + w) * 2, (y + head) * 2], fill=(252, 236, 214),
                  outline=(225, 160, 90), width=3)
    c.center(x + w / 2, y + 7, name, 10.5, bold=True)
    for i, (col, note) in enumerate(rows):
        yy = y + head + 3 + i * rh
        c.text(x + 9, yy, col, 8.8, bold=note in ("PK", "FK"))
        if note:
            c.text(x + w - 9, yy, note, 8.2, color=MUTED, anchor="ra")
    return h


def er():
    c = Canvas(1020, 780)
    _entity(c, 60, 60, 230, "User", [
        ("_id", "PK"), ("email  (unique)", ""), ("name", ""), ("passwordHash", ""),
        ("role  user | admin", ""), ("tier  free | pro", ""), ("createdAt / updatedAt", "")])
    _entity(c, 60, 330, 230, "ApiKey", [
        ("_id", "PK"), ("userId", "FK"), ("name", ""), ("prefix", ""),
        ("keyHash  (unique)", ""), ("lastUsedAt", ""), ("revokedAt", "")])
    _entity(c, 60, 560, 230, "Audit", [
        ("_id", "PK"), ("userId", "FK"), ("action", ""), ("target", ""),
        ("ip / meta", ""), ("createdAt  (TTL 90 d)", "TTL")])
    _entity(c, 405, 60, 255, "Submission", [
        ("_id", "PK"), ("userId", "FK"), ("modality  text | image", ""), ("source  text|upload|url", ""),
        ("client  web|extension|api", ""), ("sha256", "idx"), ("filename / mime / size", ""),
        ("text", ""), ("mediaKey", "FK*"), ("status", ""), ("cached / cachedFrom", ""),
        ("result  (embedded)", ""), ("expiresAt  null = keep", "TTL"), ("createdAt / completedAt", "")])
    _entity(c, 765, 60, 215, "media.files  (GridFS)", [
        ("_id", "PK"), ("filename  = mediaKey", "idx"), ("length", ""),
        ("chunkSize", ""), ("uploadDate", ""), ("metadata.mime", "")])
    _entity(c, 765, 260, 215, "media.chunks  (GridFS)", [
        ("_id", "PK"), ("files_id", "FK"), ("n", ""), ("data  (binary)", "")])
    _entity(c, 765, 440, 215, "Settings", [
        ("_id  = 'global'", "PK"), ("retentionHours", ""), ("dedupHours", ""),
        ("rateLimits.free / .pro", "")])

    # User is the parent of ApiKey, Audit and Submission
    c.arrow((175, 201), (175, 330), "1   issues   N", off=0)
    # routed around ApiKey rather than through it
    c.poly([(100, 201), (32, 201), (32, 605), (60, 605)], "1   writes   N",
           label_at=1, off=0)
    c.arrow((290, 100), (405, 100), "1  submits  N", off=-9)
    # Submission references its media by content hash; GridFS splits it into chunks
    c.arrow((660, 100), (765, 100), "mediaKey = filename", off=-9)
    c.arrow((872, 180), (872, 260), "1      N", off=0)

    c.note(340, 560, 390, 140,
           "mediaKey is a logical reference, not an enforced foreign key: it holds the content hash "
           "(media/<sha256>), so identical uploads share one GridFS file and a re-submission is "
           "de-duplicated. expiresAt carries a MongoDB TTL index; a null value opts the row out of "
           "automatic deletion, which is how permanent history is kept. Settings is a singleton.")
    c.center(510, 752, "Figure 4 - entity-relationship diagram (cardinalities given as 1..N labels).",
             9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_04_er.png")


def _cls(c, x, y, w, name, attrs, ops, kind="api"):
    rh = 15
    h = 24 + rh * (len(attrs) + len(ops)) + 8
    c.box(x, y, w, h, "", kind=kind, radius=3)
    c.center(x + w / 2, y + 6, name, 10, bold=True)
    c.d.line([x * 2, (y + 22) * 2, (x + w) * 2, (y + 22) * 2], fill=(150, 160, 178), width=2)
    yy = y + 26
    for a in attrs:
        c.text(x + 7, yy, a, 8.2)
        yy += rh
    c.d.line([x * 2, (yy + 1) * 2, (x + w) * 2, (yy + 1) * 2], fill=(150, 160, 178), width=2)
    yy += 5
    for o in ops:
        c.text(x + 7, yy, o, 8.2)
        yy += rh
    return h


def cls():
    c = Canvas(1020, 790)
    _cls(c, 390, 40, 240, "Registry", ["- mode: str", "- text: TextEnsemble", "- image: ImageEnsemble"],
         ["+ from_env(): Registry", "+ describe(): dict"], "api")
    _cls(c, 110, 190, 250, "TextEnsemble", ["- detectors: List<TextDetector>", "- combiner: Combiner",
                                            "- min_words: int"],
         ["+ predict(text): Verdict"], "ml")
    _cls(c, 660, 190, 250, "ImageEnsemble", ["- detectors: List<ImageDetector>", "- combiner: Combiner",
                                             "- gradcam: bool"],
         ["+ predict(bytes): Verdict"], "ml")
    _cls(c, 40, 370, 200, "RobertaDetector", ["- model, tok", "- max_len = 512"],
         ["+ score(text): float", "+ spans(text): list"], "ml")
    _cls(c, 265, 370, 200, "BinocularsDetector", ["- observer, performer", "- threshold"],
         ["+ score(text): float"], "ml")
    _cls(c, 565, 370, 190, "EffNetDetector", ["- model: EfficientNetB4"],
         ["+ score(img): float", "+ heatmap(img): png"], "ml")
    _cls(c, 780, 370, 190, "UnivFDDetector", ["- clip: ViT-L/14 (frozen)", "- probe: Linear(768,1)"],
         ["+ score(img): float"], "ml")
    # the combiner sits on its own row: both ensembles depend on it
    _cls(c, 420, 520, 180, "Combiner", ["- features: list", "- coef, intercept", "- low, high"],
         ["+ apply(f): float", "+ verdict(p): str"], "data")

    _cls(c, 80, 650, 240, "StorageDriver  <<interface>>", ["+ kind: str"],
         ["+ put(key, bytes, mime)", "+ get(key)", "+ delete(key)"], "api")
    _cls(c, 390, 650, 230, "GridFsStorage", ["- bucket: GridFSBucket"],
         ["+ put / get / delete", "+ listOlderThan(...)"], "api")
    _cls(c, 690, 650, 240, "Processor", ["- storage: StorageDriver", "- inference: Client"],
         ["+ run(submission)"], "api")

    c.arrow((450, 134), (280, 190), None)
    c.arrow((570, 134), (740, 190), None)
    for a, b in (((180, 290), (130, 370)), ((260, 290), (340, 370)),
                 ((740, 290), (660, 370)), ((830, 290), (875, 370))):
        c.arrow(a, b, None)
    c.arrow((300, 290), (470, 520), "uses", off=-9)
    c.arrow((720, 290), (560, 520), "uses", off=-9)

    # realization points from the implementation to the interface
    c.arrow((390, 690), (320, 690), "<<realises>>", off=-9)
    c.arrow((690, 700), (620, 700), "reads media through", off=-9)
    c.center(510, 772, "Figure 5 - class diagram of the detection core and the storage abstraction.",
             9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_05_class.png")


def dfd0():
    c = Canvas(940, 420)
    c.box(50, 150, 150, 80, "End User", kind="ext", fs=11.5)
    c.box(740, 150, 150, 80, "Administrator", kind="ext", fs=11.5)
    c.ellipse(345, 125, 250, 130, "0\nAI Content Detection Platform", kind="api", fs=12)
    c.center(470, 170, "0", 15, bold=True)
    c.center(470, 196, "AI Content Detection", 11, bold=True)
    c.center(470, 211, "Platform", 11, bold=True)

    c.arrow((200, 175), (345, 165), "content + credentials", off=-9)
    c.arrow((345, 215), (200, 205), "verdict + evidence", off=11)
    c.arrow((740, 175), (595, 165), "configuration", off=-9)
    c.arrow((595, 215), (740, 205), "audit + stats", off=11)

    c.box(380, 320, 180, 56, "External media host", kind="ext", sub="image bytes by URL")
    c.arrow((470, 255), (470, 320), "URL / bytes", off=0)
    c.center(470, 400, "Figure 6 - context-level data-flow diagram (DFD level 0).", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_06_dfd0.png")


def dfd1():
    c = Canvas(1060, 790)

    c.box(40, 70, 130, 60, "End User", kind="ext", fs=10.5)
    c.box(40, 600, 130, 60, "Administrator", kind="ext", fs=10.5)
    c.box(560, 700, 165, 56, "Safe Browsing", kind="ext", fs=10.5)

    def proc(x, y, num, l1, l2):
        c.ellipse(x, y, 200, 92, "", kind="api")
        c.center(x + 100, y + 20, num, 11.5, bold=True)
        c.center(x + 100, y + 38, l1, 9.6)
        c.center(x + 100, y + 52, l2, 9.6)

    proc(230, 50,  "1.0", "Authenticate and", "authorise")
    proc(230, 190, "2.0", "Accept and validate", "submission")
    proc(230, 330, "3.0", "De-duplicate by", "SHA-256")
    proc(230, 590, "8.0", "Enforce retention", "and rate limits")
    proc(560, 50,  "4.0", "Preprocess media", "or text")
    proc(560, 190, "5.0", "Run detector", "ensemble")
    proc(560, 330, "6.0", "Produce evidence", "(Grad-CAM, spans)")
    proc(560, 470, "7.0", "Persist result and", "render report")

    for y, name in ((60, "D1   Users and API keys"), (200, "D2   Submissions"),
                    (340, "D3   Media  (GridFS)"), (480, "D4   Audit log")):
        c.lane(850, y, 190, 44, name, kind="data")

    # left column
    c.arrow((170, 90), (230, 96), "credentials", off=-9)
    c.arrow((330, 142), (330, 190), None)
    c.arrow((170, 115), (230, 225), "content", off=-9)
    c.arrow((330, 282), (330, 330), None)

    # 1.0 verifies against D1, routed above the right-hand column
    c.poly([(430, 96), (490, 96), (490, 25), (820, 25), (820, 70), (850, 70)], "verify", label_at=2, off=-9)
    # 3.0 checks the de-duplication cache in D2, routed through the gap between 4.0 and 5.0
    c.poly([(430, 376), (470, 376), (470, 166), (790, 166), (790, 214), (850, 214)],
           "cache lookup", label_at=1, off=0)

    # right-hand pipeline
    c.poly([(430, 350), (520, 350), (520, 300), (545, 300)], None)
    c.arrow((545, 300), (560, 110), "clean input", off=-9)
    c.arrow((660, 142), (660, 190), "tensors", off=0)
    c.arrow((660, 282), (660, 330), "scores", off=0)
    c.arrow((660, 422), (660, 470), "evidence", off=0)

    # 7.0 persists the result, the media and the audit record
    c.poly([(760, 495), (800, 495), (800, 230), (850, 230)], "store result", label_at=1, off=0)
    c.arrow((760, 520), (850, 372), "store bytes", off=-9)
    c.arrow((755, 545), (850, 502), "audit record", off=10)
    c.poly([(660, 562), (660, 770), (100, 770), (100, 130)], "report  (verdict + evidence)",
           label_at=1, off=-9)

    # administration
    c.arrow((170, 625), (230, 630), "limits, retention", off=-9)
    c.poly([(430, 620), (820, 620), (820, 384), (850, 384)], "delete expired media",
           label_at=0, off=-9, dashed=True)

    # URL safety check before the API fetches remote media
    c.poly([(250, 282), (200, 282), (200, 728), (560, 728)], "URL check before fetch",
           label_at=2, off=-9, dashed=True)

    c.center(530, 776, "Figure 7 - DFD level 1. Circles are processes, open rectangles are data stores, "
                       "shaded boxes are external entities.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_07_dfd1.png")


if __name__ == "__main__":
    for f in (er, cls, dfd0, dfd1):
        print("wrote", f())
