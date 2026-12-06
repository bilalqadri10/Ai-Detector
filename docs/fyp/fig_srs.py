"""Figures for the SRS: context diagram and use case diagram."""
import sys
sys.path.insert(0, ".")
from diagramkit import Canvas, INK, MUTED

OUT = "figures"

# ---------------------------------------------------------------- Figure 1
def context():
    c = Canvas(980, 520)
    c.frame(300, 150, 380, 230, "System boundary")
    c.box(330, 200, 320, 130, "AI Content Detection Platform",
          kind="api", fs=13,
          sub="Web app  -  REST API  -  Inference service  -  Chrome extension")

    c.actor(120, 70, "End User")
    c.actor(120, 330, "Administrator")
    c.box(760, 90, 190, 76, "Web page under review", kind="ext",
          sub="text and images in the DOM")
    c.box(760, 230, 190, 76, "Remote media host", kind="ext",
          sub="public image URL")
    c.box(760, 370, 190, 76, "Google Safe Browsing", kind="ext",
          sub="URL reputation check")

    c.arrow((160, 150), (330, 225), "submits text / image / URL", off=-9)
    c.arrow((330, 250), (160, 175), "verdict, confidence, evidence", off=10)
    c.arrow((160, 360), (330, 300), "configures limits, retention", off=-9)
    c.arrow((330, 320), (160, 385), "audit log, usage stats", off=10)

    c.arrow((650, 230), (760, 150), "page content scanned", off=-9)
    c.arrow((650, 265), (760, 265), "fetch media", off=-9)
    c.arrow((760, 290), (650, 290), "image bytes", off=11)
    c.arrow((650, 310), (760, 400), "check URL", off=-9)
    c.arrow((760, 425), (650, 335), "safe / unsafe", off=11)

    c.center(490, 445, "External entities are shown outside the dashed boundary;"
                       " arrows are labelled with the data that crosses it.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_srs_01_context.png")


# ---------------------------------------------------------------- Figure 2
def usecase():
    c = Canvas(1000, 720)
    c.frame(260, 40, 480, 650, "AI Content Detection Platform")

    ucs = [
        (300, 70,  "UC-USER-01  Register / Log in", "api"),
        (300, 134, "UC-USER-02  Manage API keys", "api"),
        (300, 198, "UC-USER-03  Submit text for detection", "ml"),
        (300, 262, "UC-USER-04  Upload image for detection", "ml"),
        (300, 326, "UC-USER-05  Submit media URL", "ml"),
        (300, 390, "UC-USER-06  View detection report", "client"),
        (300, 454, "UC-USER-07  Browse submission history", "client"),
        (300, 518, "UC-EXT-01  Scan open web page automatically", "client"),
        (300, 582, "UC-ADM-01  Configure rate limits and retention", "data"),
        (300, 646, "UC-ADM-02  Review audit log and usage stats", "data"),
    ]
    for x, y, label, kind in ucs:
        c.ellipse(x, y, 400, 50, label, kind=kind, fs=10)

    c.actor(100, 180, "Registered User")
    c.actor(100, 520, "Administrator")
    c.box(810, 180, 150, 64, "Browser extension", kind="ext", sub="secondary actor")
    c.box(810, 430, 150, 64, "Inference service", kind="ext", sub="secondary actor")

    for y in (95, 159, 223, 287, 351, 415, 479):
        c.arrow((140, 245), (300, y), None)
    c.arrow((140, 600), (300, 607), None)
    c.arrow((140, 612), (300, 671), None)

    c.arrow((810, 212), (700, 543), None)
    c.arrow((810, 462), (700, 223), None)
    c.arrow((810, 470), (700, 287), None)
    c.arrow((810, 478), (700, 351), None)

    c.center(500, 700, "Associations from the primary actors are solid lines;"
                       " secondary actors participate in the shaded use cases.", 9.5, color=MUTED)
    return c.save(f"{OUT}/fig_srs_02_usecase.png")


if __name__ == "__main__":
    for f in (context, usecase):
        print("wrote", f())
