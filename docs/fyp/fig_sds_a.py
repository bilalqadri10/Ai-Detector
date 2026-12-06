"""SDS figures 1-3: component, layered and deployment architecture."""
import sys
sys.path.insert(0, ".")
from diagramkit import Canvas, MUTED

OUT = "figures"


def component():
    c = Canvas(1020, 660)
    c.frame(30, 40, 300, 260, "Presentation")
    c.box(55, 80, 250, 86, "apps/web", kind="client",
          sub="React 18 + Vite  -  upload, URL, report, history")
    c.box(55, 186, 250, 96, "apps/extension", kind="client",
          sub="Chrome MV3: service worker, content script, closed Shadow DOM panel")

    c.frame(365, 40, 300, 380, "Application")
    c.box(390, 80, 250, 120, "services/api", kind="api",
          sub="Express 4: /v1/auth, /v1/keys, /v1/detect, /v1/submissions, /v1/admin; JWT + API key, rate limiting")
    c.box(390, 216, 250, 86, "queue + processor", kind="api",
          sub="in-process queue behind a queue interface")
    c.box(390, 318, 250, 86, "storage driver", kind="api",
          sub="gridfs | local | s3, one interface")

    c.frame(700, 40, 290, 380, "Inference")
    c.box(725, 80, 240, 74, "services/inference", kind="ml",
          sub="Flask 3  -  /v1/infer/text, /v1/infer/image")
    c.box(725, 172, 240, 110, "detectkit.text", kind="ml",
          sub="RoBERTa 1.2.0 + Binoculars (Qwen2.5-0.5B) + burstiness -> logistic combiner")
    c.box(725, 298, 240, 106, "detectkit.image", kind="ml",
          sub="EfficientNet-B4 + UnivFD (CLIP ViT-L/14 probe) -> logistic combiner; Grad-CAM")

    c.frame(365, 450, 625, 175, "Data")
    c.cyl(400, 490, 190, 110, "MongoDB 8.2", sub="users, apikeys, submissions, audits, settings")
    c.cyl(625, 490, 170, 110, "GridFS", sub="media.files, media.chunks")
    c.box(830, 505, 135, 80, "models/", kind="data",
          sub="versioned detector artefacts")

    c.frame(30, 450, 300, 175, "Offline (not deployed)")
    c.box(55, 490, 250, 110, "ml/", kind="ext",
          sub="dataset build, training, scoring, combiner fitting, evaluation reports")

    c.arrow((305, 120), (390, 130), "HTTPS / JSON")
    c.arrow((305, 228), (390, 155), "HTTPS / JSON", off=-10)
    c.arrow((515, 200), (515, 216), None)
    c.arrow((640, 259), (725, 117), "internal HTTP", off=-9)
    c.arrow((515, 404), (515, 490), "put / get bytes", off=-9)
    c.elbow((360, 140), (400, 520), "Mongoose ODM", vfirst=False, off=-9)
    c.arrow((640, 361), (668, 490), None)
    c.arrow((845, 282), (845, 298), None)
    c.elbow((897, 505), (897, 404), None, vfirst=True)
    # the offline pipeline writes model artefacts; it is not called at runtime
    c.arrow((305, 545), (830, 545), "produces versioned model artefacts", off=-9, dashed=True)
    c.center(510, 638, "Dashed boundaries group components by layer; arrows show the direction of a call or a write.",
             9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_01_component.png")


def layered():
    c = Canvas(900, 560)
    rows = [
        (70,  "Presentation layer", "React web client  |  Chrome MV3 extension", "client"),
        (165, "Application layer", "Express REST API  -  authentication, validation, rate limiting, job queue, retention", "api"),
        (260, "Inference layer", "Flask service  -  text ensemble, image ensemble, learned combiner, Grad-CAM evidence", "ml"),
        (355, "Data layer", "MongoDB  -  documents and GridFS media in one database", "data"),
    ]
    for y, title, sub, kind in rows:
        c.box(110, y, 680, 76, title, kind=kind, sub=sub, fs=12.5)
    for y in (146, 241, 336):
        c.arrow((450, y), (450, y + 19), None)
        c.arrow((470, y + 19), (470, y), None)

    c.box(110, 455, 320, 62, "Cross-cutting: JWT / API-key auth", kind="ext",
          sub="applied at the application layer for every request")
    c.box(470, 455, 320, 62, "Cross-cutting: audit log and metrics", kind="ext",
          sub="Prometheus counters, Audit collection")
    c.center(450, 536, "Each layer depends only on the layer directly beneath it; no layer is bypassed.",
             9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_02_layered.png")


def deployment():
    c = Canvas(1000, 600)

    c.frame(40, 50, 290, 330, "<<device>>  Client workstation")
    c.box(65, 95, 240, 70, "Google Chrome", kind="client", sub="Manifest V3 runtime")
    c.box(85, 185, 200, 66, "AI Content Detector", kind="client", sub="extension, ~1 MB")
    c.box(85, 271, 200, 66, "Web client", kind="client", sub="served by Vite :5173")

    c.frame(390, 50, 300, 500, "<<device>>  Application host")
    c.box(415, 95, 250, 80, "Node.js 26 runtime", kind="api", sub="services/api  -  TCP :4000")
    c.box(415, 200, 250, 96, "Python 3.12 runtime", kind="ml",
          sub="services/inference  -  TCP :5000, Flask + PyTorch")
    c.box(415, 320, 250, 86, "NVIDIA RTX 3050 6 GB", kind="ext",
          sub="CUDA 12  -  optional; CPU fallback supported")
    c.box(415, 430, 250, 86, "Model artefacts", kind="data",
          sub="models/ on local disk, mounted read-only")

    c.frame(750, 50, 220, 290, "<<device>>  Database host")
    c.box(775, 95, 170, 80, "mongod 8.2.7", kind="data", sub="TCP :27017")
    c.cyl(775, 195, 170, 120, "aidetect", sub="documents + GridFS media")

    c.box(750, 420, 220, 80, "Google Safe Browsing", kind="ext", sub="public HTTPS endpoint")

    c.arrow((305, 215), (415, 130), "HTTPS / JSON", off=-9)
    c.arrow((305, 300), (415, 145), "HTTPS / JSON", off=11)
    c.arrow((540, 175), (540, 200), "HTTP, loopback only", off=0)
    c.arrow((540, 296), (540, 320), "CUDA")
    c.arrow((540, 406), (540, 430), None)
    c.arrow((665, 125), (775, 125), "TCP 27017", off=-9)
    c.arrow((860, 175), (860, 195), None)              # mongod serves the aidetect database
    # the Safe Browsing reputation check is made by the API before it fetches a URL
    c.elbow((665, 160), (750, 460), "HTTPS  (URL check)", vfirst=False, off=-9)

    c.note(40, 420, 290, 130,
           "Development deployment: all three nodes are the same laptop; the API and the inference "
           "service talk over loopback and MongoDB listens on 127.0.0.1 only. The node boundaries "
           "are retained so the same design can be deployed to separate hosts without change.")
    c.center(500, 575, "UML deployment diagram. Nodes are devices; boxes inside them are deployed artefacts.",
             9.5, color=MUTED)
    return c.save(f"{OUT}/fig_sds_03_deployment.png")


if __name__ == "__main__":
    for f in (component, layered, deployment):
        print("wrote", f())
