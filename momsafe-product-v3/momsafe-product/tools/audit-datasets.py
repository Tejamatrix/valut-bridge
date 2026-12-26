"""Local, read-only metadata audit of supplied archives. Does not emit records or ingest into clinical corpus."""
from pathlib import Path
import argparse,collections,csv,hashlib,io,json,zipfile
parser=argparse.ArgumentParser()
parser.add_argument("directory",type=Path)
args=parser.parse_args()
out=[]
for p in sorted(args.directory.iterdir()):
    if not p.is_file():continue
    info={"file":p.name,"size":p.stat().st_size}
    h=hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""):h.update(b)
    info["sha256"]=h.hexdigest()
    if p.suffix.lower()==".zip" and (p.name.startswith("maternal+health+risk") or p.name=="dataverse_files.zip"):
        with zipfile.ZipFile(p) as z:
            info["members"]=[]
            for n in z.infolist():
                m={"name":n.filename,"bytes":n.file_size}
                if n.file_size<=2_000_000 and n.filename.endswith(".csv"):
                    raw=z.read(n)
                    try:txt=raw.decode("utf-8-sig")
                    except UnicodeDecodeError:txt=raw.decode("cp1252")
                    delim=";" if ";" in txt.splitlines()[0] else ","
                    rows=list(csv.reader(io.StringIO(txt),delimiter=delim))
                    m.update(rows=len(rows)-1,columns=rows[0])
                    if n.filename=="Maternal Health Risk Data Set.csv":
                        m["distinct_rows"]=len(set(map(tuple,rows[1:])))
                        m["label_counts"]=dict(collections.Counter(r[-1] for r in rows[1:]))
                elif n.file_size<=2_000_000 and n.filename.endswith(".json"):
                    data=json.loads(z.read(n))
                    a=data["intents"] if isinstance(data,dict) else data
                    m["entries"]=len(a)
                    if isinstance(data,dict):
                        m["patterns"]=sum(len(x.get("patterns",[])) for x in a)
                        m["responses"]=sum(len(x.get("responses",[])) for x in a)
                info["members"].append(m)
    elif p.name.startswith("Maternal-and-Newborn-Health-Coverage-") and p.suffix.lower()==".xlsx":
        from openpyxl import load_workbook
        w=load_workbook(p,read_only=True,data_only=True)
        info["worksheets"]=[{"name":s.title,"nonempty_rows":sum(any(x is not None for x in row) for row in s.iter_rows(values_only=True)),"columns":s.max_column} for s in w]
        w.close()
    out.append(info)
print(json.dumps(out,ensure_ascii=False,indent=2))
