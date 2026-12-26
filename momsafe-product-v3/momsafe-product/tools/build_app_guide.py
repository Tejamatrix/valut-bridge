"""Build the short, versioned, nonclinical product guide from the exact answer text."""
from pathlib import Path
import json, textwrap
import fitz
ROOT=Path(__file__).resolve().parents[1]
data=json.loads((ROOT/"fixtures/product_intents.json").read_text())
out=ROOT/"frontend/public/momsafe-app-guide.pdf"
doc=fitz.open()
topics=sorted((t for t in data["topics"] if t["kind"]=="guide"), key=lambda t:t["page"])
for t in topics:
    assert t["page"]==len(doc)+1
    p=doc.new_page(width=595,height=842)
    p.draw_rect(fitz.Rect(0,0,595,842),color=None,fill=(.99,.96,.97))
    p.insert_text((48,58),"MomSafe",fontsize=24,fontname="hebo",color=(.32,.15,.34))
    p.insert_text((48,81),"APP GUIDE  |  "+data["version"],fontsize=10,fontname="hebo",color=(.53,.22,.34))
    p.draw_line((48,102),(547,102),color=(.84,.70,.76))
    q=t["questions"]["en"][0];answer=t["answers"]["en"]
    a=p.insert_textbox(fitz.Rect(48,138,547,216),q,fontsize=25,fontname="hebo",color=(.32,.15,.34),lineheight=1.24)
    b=p.insert_textbox(fitz.Rect(48,235,547,425),answer,fontsize=16,fontname="helv",color=(.25,.17,.27),lineheight=1.45)
    assert a>=0 and b>=0, "Guide text does not fit"
    p.draw_rect(fitz.Rect(48,470,547,550),color=None,fill=(.89,.94,.90))
    p.insert_textbox(fitz.Rect(61,489,534,543),"This guide explains the development application only. Use fictional data. It provides no medical advice, and does not replace your care team.",fontsize=12,fontname="helv",color=(.18,.33,.25),lineheight=1.4)
    p.draw_line((48,775),(547,775),color=(.84,.70,.76))
    p.insert_text((48,800),"Internal nonclinical product reference",fontsize=10,color=(.38,.31,.38))
    p.insert_text((517,800),str(t["page"]),fontsize=10,color=(.38,.31,.38))
doc.set_metadata({"title":"MomSafe app guide "+data["version"],"author":"MomSafe development","subject":"Nonclinical application help"})
doc.save(out,garbage=4,deflate=True)
doc.close()
with fitz.open(out) as d:
    assert len(d)==len(topics)
    for p,t in zip(d,topics):
        text=" ".join(p.get_text().split())
        assert " ".join(t["answers"]["en"].split()) in text
print(f"Verified {len(topics)} pages: {out.name}")
