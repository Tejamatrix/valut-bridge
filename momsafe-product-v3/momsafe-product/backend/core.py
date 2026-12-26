from datetime import date, timedelta, datetime
from zoneinfo import ZoneInfo
from pathlib import Path
import re, tempfile, subprocess, shutil
import fitz
BASE=Path(__file__).resolve().parent.parent
def today():
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()
def gestation(lmp=None, doctor_due=None, now=None):
    now=now or today()
    a=date.fromisoformat(str(lmp)) if lmp else None
    b=date.fromisoformat(str(doctor_due)) if doctor_due else None
    if a and a>now: raise ValueError("Last period date cannot be in the future.")
    if not a and not b: return None
    due=b or a+timedelta(days=280)
    days=(now-(due-timedelta(days=280))).days
    if not 0<=days<=315: raise ValueError("Date outside this demo's supported calculation range. Check with your clinician.")
    return {"due_date":due.isoformat(),"weeks":days//7,"days":days%7,"total_days":days,"source":"Doctor-given date" if b else "LMP estimate (280 days)","as_of":now.isoformat()}
FIELD_PATTERNS={
 "visit_date":r"Visit\s*date\s*[:\-]\s*(\d{4}-\d{2}-\d{2})(?![\d-])",
 "blood_pressure":r"(?:BP|Blood pressure)\s*[:\-]\s*(\d{2,3}\s*/\s*\d{2,3})\s*(mmHg)\b",
 "haemoglobin":r"(?:Haemoglobin|Hemoglobin|Hb)\s*[:\-]\s*(\d{1,2}(?:\.\d+)?)\s*(g/dL)\b",
 "weight":r"(?:Maternal\s+weight|Weight)\s*[:\-]\s*(\d{1,3}(?:\.\d+)?)\s*(kg)\b"
}
def extract_pdf(raw):
    if len(raw)>5_000_000 or not raw.startswith(b"%PDF"):raise ValueError("Upload a fictional PDF under 5 MB.")
    out={k:{"field":k,"value":None,"unit":None,"page":None,"method":None,"confirmed":False,
        "extraction_status":"missing","candidates":[]} for k in FIELD_PATTERNS}
    with fitz.open(stream=raw,filetype="pdf") as doc:
        if doc.needs_pass or not 1<=len(doc)<=8:raise ValueError("PDF must be unlocked and have 1–8 pages.")
        fictional=False
        for i,page in enumerate(doc):
            txt=page.get_text()
            layers=[(txt,"PDF text")]
            # Large raster image can contain relevant text even with a selectable header.
            area=max(page.rect.get_area(),1)
            raster=any(fitz.Rect(info["bbox"]).get_area()>=area*0.30 for info in page.get_image_info())
            if len(txt.strip())<15 or raster:
                if not shutil.which("tesseract"):raise ValueError("OCR unavailable. Install Tesseract to use scanned PDFs.")
                if page.rect.width*page.rect.height>1_000_000: raise ValueError("Page too large for demo OCR.")
                with tempfile.TemporaryDirectory() as tmp:
                    p=Path(tmp)/"page.png";page.get_pixmap(dpi=150).save(p)
                    proc=subprocess.run(["tesseract",str(p),"stdout","-l","eng"],capture_output=True,text=True,timeout=20)
                    if proc.returncode:raise ValueError("OCR failed. Try a fictional text PDF.")
                    layers.append((proc.stdout,"OCR (unverified)"))
            for txt,method in layers:
                fictional |= bool(re.search(r"\b(?:FICTIONAL|SYNTHETIC)\b",txt,re.I))
                for field,pat in FIELD_PATTERNS.items():
                    for m in re.finditer(r"^[ \t]*"+pat,txt,re.I|re.M):
                        value=m.group(1).replace(" ","")
                        if field=="visit_date":
                            try:date.fromisoformat(value)
                            except ValueError:continue
                        unit={"blood_pressure":"mmHg","haemoglobin":"g/dL","weight":"kg"}.get(field)
                        candidate={"value":value,"unit":unit,"page":i+1,"method":method}
                        if candidate not in out[field]["candidates"]:
                            if len(out[field]["candidates"])>=50:raise ValueError("Too many repeated fields for safe review.")
                            out[field]["candidates"].append(candidate)
        if not fictional:raise ValueError("Only clearly labelled FICTIONAL or SYNTHETIC reports are permitted.")
    for field in out.values():
        unique={c["value"] for c in field["candidates"]}
        if len(unique)>1:field["extraction_status"]="conflicting"
        elif len(unique)==1:
            # Preserve page-level provenance for all occurrences. Only prefill when unambiguous.
            field.update(field["candidates"][0]);field["extraction_status"]="single_value"
    return list(out.values())
