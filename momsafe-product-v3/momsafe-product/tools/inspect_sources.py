"""Read-only source inspection and local candidate-page staging.
Defaults to metadata only. Never inserts into the application database.
Raw excerpts are private reviewer artifacts; they must not be shipped or served.
"""
import argparse, hashlib, json, shutil, subprocess, tempfile
from pathlib import Path
import fitz
ROOT=Path(__file__).resolve().parent.parent
def hash_file(path):
    with path.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def inspect(catalog,source_dir):
    output=[]
    for item in catalog:
        p=source_dir/item["filename"]
        if not p.is_file() or hash_file(p)!=item["sha256"]:
            raise ValueError("Missing or changed source: "+item["id"])
        with fitz.open(p) as doc:
            if len(doc)!=item["physical_pages"]:raise ValueError("Page count changed")
            pages=[]
            for i,page in enumerate(doc):
                text=page.get_text("text").strip()
                pages.append({"page":i+1,"method":"embedded_text" if text else "no_embedded_text","characters":len(text),
                    "text_sha256":hashlib.sha256(text.encode()).hexdigest() if text else None})
        output.append({"id":item["id"],"sha256":item["sha256"],"count":len(pages),"embedded_text_pages":sum(x["characters"]>0 for x in pages),"no_embedded_text_pages":sum(x["characters"]==0 for x in pages),"indexed":False,"pages":pages})
    return {"purpose":"Review preparation only; no medical answer content","sources":output}
def extract_page(page,ocr):
    txt=page.get_text("text").strip()
    if txt:return txt,"embedded_text"
    if not ocr:return "","no_embedded_text"
    if not shutil.which("tesseract"):raise ValueError("Tesseract is required")
    if page.rect.width*page.rect.height>2_000_000:raise ValueError("Oversize page")
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)/"page.png"
        page.get_pixmap(dpi=180,alpha=False).save(p)
        proc=subprocess.run(["tesseract",str(p),"stdout","-l","eng"],capture_output=True,text=True,timeout=90)
        if proc.returncode:raise ValueError("OCR failed")
        return proc.stdout.strip(),"ocr_unverified"
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("directory",type=Path);p.add_argument("--inventory",type=Path,required=True)
    p.add_argument("--stage-source");p.add_argument("--pages",help="Physical page numbers, comma separated (max 20 per run)")
    p.add_argument("--ocr",action="store_true");p.add_argument("--authorized-private-review",action="store_true")
    a=p.parse_args()
    c=json.loads((ROOT/"fixtures/clinical_source_catalog.json").read_text())
    inv=inspect(c,a.directory)
    a.inventory.write_text(json.dumps(inv,ensure_ascii=False,indent=2)+"\n")
    for i in inv["sources"]: print(i["id"],i["count"],i["embedded_text_pages"],i["no_embedded_text_pages"])
    if a.stage_source:
        if not a.authorized_private_review or not a.pages:raise SystemExit("Explicit private review authorization and page list required")
        item=next((i for i in c if i["id"]==a.stage_source),None)
        if not item:raise SystemExit("Unknown source")
        ns=sorted(set(map(int,a.pages.split(","))))
        if not 1<=len(ns)<=20 or not all(1<=n<=item["physical_pages"] for n in ns):raise SystemExit("Choose 1–20 valid page numbers")
        private=ROOT/".local"/"review";private.mkdir(mode=0o700,parents=True,exist_ok=True)
        with fitz.open(a.directory/item["filename"]) as doc:
            for n in ns:
                txt,method=extract_page(doc[n-1],a.ocr)
                payload={"source_id":item["id"],"source_sha256":item["sha256"],"page":n,"method":method,"status":"UNVERIFIED; NOT FOR PATIENT ANSWERS","text":txt}
                dest=private/f'{item["id"]}-p{n:04d}.json'
                # No overwrite: preserve the review edition; avoid silent changes.
                with dest.open("x",encoding="utf-8") as f:json.dump(payload,f,ensure_ascii=False)
        print("Private review candidates saved locally only; not indexed.")
if __name__=="__main__":main()
