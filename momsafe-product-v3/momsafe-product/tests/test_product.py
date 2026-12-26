import unittest,os,json,base64,subprocess,sys
from pathlib import Path
from datetime import date,timedelta
from fastapi.testclient import TestClient
from backend.main import app
from backend.db import db,encrypt,decrypt,digest,set_owner
from backend.core import today,gestation,extract_pdf
from backend.safety import TERMS,screen,DRAFT
from uuid import uuid4
ROOT=Path(__file__).resolve().parent.parent
H={"X-MomSafe-Client":"1"}
def new_client():return TestClient(app,headers=H)
def start(c,lang="en",adult=True):
    assert c.post("/api/onboarding/language",json={"language":lang}).status_code==200
    return c.post("/api/onboarding/consent",json={"accepted":True,"fictional_only":True,"adult":adult})
def login(c,index=1,lang="en"):
    start(c,lang)
    mobile=f"000000{index:04d}"
    r=c.post("/api/otp/request",json={"mobile":mobile});assert r.status_code==200,r.text
    r=c.post("/api/otp/verify",json={"mobile":mobile,"code":r.json()["test_code"]});assert r.status_code==200,r.text
    return r.json()["state"]
def onboard(c,index=1,lang="en",age=27):
    login(c,index,lang)
    fields={"contact":{"email":"fake@example.example","relative_name":"Fictional Contact","relative_relation":"Sister","relative_mobile":"0000000999","relative_permission":True},"address":{"city":"Fictional town","location_permission":False},"about":{"name":"Sample Test Name","age":age},"pregnancy":{"lmp":(today()-timedelta(days=90)).isoformat(),"doctor_due":None},"health":{"doctor":"Dr Fictional","hospital":"Synthetic Clinic"}}
    for step,value in fields.items():
        r=c.put("/api/onboarding/"+step,json=value);assert r.status_code==200,(step,r.text)
    r=c.post("/api/onboarding/complete");assert r.status_code==200,r.text
    return r.json()
class ProductTests(unittest.TestCase):
    def test_dates(self):
        self.assertEqual(gestation("2026-07-01",now=date(2026,12,25))["due_date"],"2027-04-07")
        self.assertEqual(gestation("2026-07-01","2027-04-01",date(2026,12,25))["due_date"],"2027-04-01")
        for a,b in [("2027-01-01",None),("2026-02-30",None),(None,"2029-01-01")]:
            with self.assertRaises(ValueError):gestation(a,b,date(2026,12,25))
    def test_guardian_precontact(self):
        c=new_client();r=start(c,adult=False);self.assertEqual(r.json()["step"],"guardian")
        self.assertEqual(c.post("/api/otp/request",json={"mobile":"0000000101"}).status_code,409)
    def test_auth_otp_validation_attempts(self):
        c=new_client();self.assertEqual(c.get("/api/state").status_code,401)
        self.assertEqual(TestClient(app).post("/api/onboarding/language",json={"language":"en"}).status_code,403)
        self.assertEqual(c.post("/api/onboarding/language",headers={"Origin":"https://bad.example"},json={"language":"en"}).status_code,403)
        start(c);self.assertEqual(c.post("/api/otp/request",json={"mobile":"9999999999"}).status_code,422)
        r=c.post("/api/otp/request",json={"mobile":"0000000102"});code=r.json()["test_code"]
        self.assertEqual(c.post("/api/otp/request",json={"mobile":"0000000102"}).status_code,429)
        wrong="111111" if code!="111111" else "000000"
        for i in range(5):self.assertEqual(c.post("/api/otp/verify",json={"mobile":"0000000102","code":wrong}).status_code,422)
        self.assertEqual(c.post("/api/otp/verify",json={"mobile":"0000000102","code":code}).status_code,422)
    def test_resume_encryption_and_rls(self):
        a,b=new_client(),new_client()
        login(a,104);login(b,105)
        self.assertEqual(a.post("/api/onboarding/complete").status_code,409)
        self.assertEqual(a.put("/api/onboarding/health",json={}).status_code,409)
        self.assertEqual(a.put("/api/onboarding/contact",json={"email":"actual@real.com"}).status_code,422)
        self.assertEqual(a.put("/api/onboarding/contact",json={"email":"private-marker@example.example"}).status_code,200)
        self.assertEqual(a.get("/api/bootstrap").json()["state"]["step"],"address")
        self.assertNotIn("contact",b.get("/api/state").json())
        with db() as c:
            ids=c.execute("SELECT id,mobile_digest FROM accounts").fetchall()
            uid=next(r["id"] for r in ids if r["mobile_digest"]==digest("mobile","0000000104"))
            other=next(r["id"] for r in ids if r["mobile_digest"]==digest("mobile","0000000105"))
            set_owner(c,uid)
            rows=c.execute("SELECT payload,user_id FROM patient_vault").fetchall()
            self.assertEqual(len(rows),1);self.assertEqual(rows[0]["user_id"],uid)
            self.assertNotIn(b"private-marker",bytes(rows[0]["payload"]))
            self.assertEqual(c.execute("SELECT * FROM patient_vault WHERE user_id=%s",(other,)).fetchall(),[])
            self.assertIn("private-marker",decrypt("vault",uid,rows[0]["payload"])["contact"]["email"])
        a.post("/api/logout");self.assertEqual(a.get("/api/state").status_code,401)
        restored=login(a,104);self.assertEqual(restored["step"],"address");self.assertEqual(restored["contact"]["email"],"private-marker@example.example")
    def test_under18_late_gate(self):
        c=new_client();login(c,106)
        c.put("/api/onboarding/contact",json={})
        c.put("/api/onboarding/address",json={})
        r=c.put("/api/onboarding/about",json={"name":"Fictional Minor","age":17})
        self.assertTrue(r.json()["guardian_required"]);self.assertNotIn("about",r.json())
        self.assertEqual(c.put("/api/onboarding/pregnancy",json={}).status_code,409)
        self.assertEqual(c.post("/api/onboarding/complete").status_code,409)
    def test_six_languages_persist_onboarding(self):
        for idx,lang in enumerate(TERMS,200):
            c=new_client();s=onboard(c,idx,lang);self.assertTrue(s["complete"]);self.assertEqual(s["language"],lang);self.assertEqual(s["gestation"]["total_days"],90)
    def test_health_features_and_access(self):
        a,b=new_client(),new_client();onboard(a,300);onboard(b,301)
        self.assertEqual(a.get("/api/weather").json()["status"],"permission_denied")
        a.put("/api/onboarding/address",json={"location_permission":True})
        self.assertEqual(a.get("/api/weather").json()["status"],"provider_not_configured")
        r=a.post("/api/checkins",json={"mood":"worried","symptoms":"I have fever"});self.assertEqual(r.json()["alert"]["kind"],"urgent")
        r=a.post("/api/chat",json={"text":"diagnose me","language":"en"});self.assertEqual(r.json()["result"]["kind"],"abstain")
        r=a.post("/api/reminders",json={"kind":"appointment","title":"Test appointment","date":today().isoformat(),"time":"09:00"});rid=r.json()["reminders"][0]["id"]
        self.assertEqual(b.patch("/api/reminders/"+rid).status_code,404)
        self.assertTrue(a.patch("/api/reminders/"+rid).json()["reminders"][0]["completed"])
        r=a.post("/api/reports",files={"file":("fake.pdf",(ROOT/"fixtures/sample-report.pdf").read_bytes(),"application/pdf")});self.assertEqual(r.status_code,200,r.text)
        report=r.json()["report"];values={f["field"]:f["value"] for f in report["fields"]}
        self.assertEqual(b.post("/api/reports/"+report["id"]+"/confirm",json={"fields":values}).status_code,404)
        self.assertEqual(a.post("/api/reports/"+report["id"]+"/confirm",json={"fields":values}).json()["reports"][0]["status"],"reviewed")
        self.assertEqual(a.get("/api/export").status_code,200)
        self.assertEqual(a.delete("/api/data").status_code,200);self.assertEqual(a.get("/api/state").status_code,401)
        self.assertEqual(b.get("/api/state").status_code,200)
    def test_rules_known_drafts(self):
        for lang,terms in TERMS.items():
            for category,phrases in terms.items():
                for p in phrases:
                    a=screen(p,lang);self.assertIn(category,a["categories"]);self.assertIn("UNVERIFIED",a["review_status"]);self.assertEqual(a["message"],DRAFT[lang])
        for text in ["I have జ్వరం today","मेरे baby movement ledu","I have buck fever","ನನಗೆ fever ಇದೆ","എനിക്ക് fever ഉണ്ട്","I do not have bleeding"]:
            self.assertIsNotNone(screen(text,"en"))
    def test_extraction(self):
        truth=json.loads((ROOT/"fixtures/ground_truth.json").read_text())
        for f,values in truth.items():self.assertEqual({x["field"]:x["value"] for x in extract_pdf((ROOT/"fixtures"/f).read_bytes())},values)
    def test_release_locked(self):
        env={**os.environ,"MOMSAFE_MODE":"production"}
        proc=subprocess.run([sys.executable,"-c","import backend.main"],env=env,capture_output=True)
        self.assertNotEqual(proc.returncode,0);self.assertIn(b"Patient release locked",proc.stderr)
if __name__=="__main__":unittest.main(verbosity=2)
