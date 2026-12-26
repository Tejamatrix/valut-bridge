"""Synthetic report and provider contract to exercise phase 3 without real patients."""
import unittest, json, os, time, hashlib
from uuid import uuid4
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
import fitz, httpx
from test_product import new_client,onboard
from backend.core import extract_pdf,today
from backend.reminders import reminder_view,calendar_file
from backend import weather
ROOT=Path(__file__).resolve().parent.parent
def pdf(pages,scanned=False):
    doc=fitz.open()
    for lines in pages:
        p=doc.new_page()
        p.insert_text((55,65),"\n".join(lines),fontsize=16)
    if scanned:
        scan=fitz.open()
        for p in doc:
            q=scan.new_page(width=p.rect.width,height=p.rect.height)
            q.insert_image(q.rect,pixmap=p.get_pixmap(dpi=180))
            q.insert_text((55,25),"FICTIONAL report header for mixed layout",fontsize=12)
        data=scan.tobytes(deflate=True);scan.close()
    else:data=doc.tobytes()
    doc.close()
    return data
def fixture(i):
    date=(today()-timedelta(days=i+1)).isoformat()
    bp=f"{110+i}/{70+i%10}";hb=f"{10+i%5}.{i%10}";weight=f"{55+i}.{i%10}"
    lines=["FICTIONAL SYNTHETIC TRAINING REPORT",f"Visit date: {date}",f"BP: {bp} mmHg",f"Hb: {hb} g/dL",f"Weight: {weight} kg"]
    expected=dict(visit_date=date,blood_pressure=bp,haemoglobin=hb,weight=weight)
    mode=i%10
    if mode==0:lines[3]="Hb: 999 mmol/L";expected["haemoglobin"]=None
    if mode==1:lines[1]="Visit date: 2026-02-30";expected["visit_date"]=None
    if mode==2:lines.append("Hb: 99.9 g/dL");expected["haemoglobin"]=None
    if mode==3:lines[4]="Baby weight: 3.1 kg";expected["weight"]=None
    if mode==4:lines[2]=lines[2].replace("mmHg","kPa");expected["blood_pressure"]=None
    pages=[lines]
    if mode==5:pages.append(["FICTIONAL report page two", "Weight: 99.9 kg"]);expected["weight"]=None
    if mode==6:pages.append(["FICTIONAL repeated entry",lines[2]])
    return pdf(pages,scanned=mode in (7,8)),expected,mode

class Phase3Tests(unittest.TestCase):
    def test_40_fictional_reports(self):
        n=correct=missing=conflicts=wrong=0
        examples=[]
        for i in range(40):
            raw,expected,mode=fixture(i)
            fields=extract_pdf(raw)
            for f in fields:
                n+=1
                a=expected[f["field"]]
                if f["value"]==a:correct+=1
                else:wrong+=1
                if a is None:missing+=1
                if f["extraction_status"]=="conflicting":conflicts+=1
                if f["value"] is not None:self.assertTrue(f["page"] and f["unit"]=={"visit_date":None,"blood_pressure":"mmHg","haemoglobin":"g/dL","weight":"kg"}[f["field"]])
            if mode in (2,5):
                field=next(f for f in fields if f["field"]==("haemoglobin" if mode==2 else "weight"))
                self.assertEqual(field["extraction_status"],"conflicting");self.assertEqual(len(field["candidates"]),2)
            examples.append({"fixture":i,"mode":mode,"expected":expected,"actual":{f["field"]:f["value"] for f in fields}})
        result={"scope":"Self-authored synthetic PDF layouts; not an independent clinical benchmark.","reports":40,"mixed_raster_header_reports":8,"field_observations":n,"exact_or_correctly_blank":correct,"mismatches":wrong,"expected_blank":missing,"detected_conflicts":conflicts,"cases":examples}
        (ROOT/"docs/phase3-report-benchmark.json").write_text(json.dumps(result,indent=2))
        self.assertEqual(correct,n)
    def test_conflicting_source_correction(self):
        a,b=new_client(),new_client();onboard(a,810);onboard(b,811)
        raw=pdf([["FICTIONAL report","Hb: 11.1 g/dL","Weight: 50.1 kg"],["FICTIONAL report","Hb: 12.2 g/dL"]])
        r=a.post("/api/reports",files={"file":("fictional.pdf",raw,"application/pdf")})
        self.assertEqual(r.status_code,200,r.text)
        report=r.json()["report"]
        fields={f["field"]:f["value"] for f in report["fields"]}
        fields["haemoglobin"]="12.2";fields["weight"]="51.0"
        path="/api/reports/"+report["id"]+"/confirm"
        self.assertEqual(b.post(path,json={"fields":fields}).status_code,404)
        result=a.post(path,json={"fields":fields});self.assertEqual(result.status_code,200,result.text)
        facts={f["field"]:f for f in result.json()["reports"][0]["fields"]}
        self.assertEqual(facts["haemoglobin"]["page"],2);self.assertEqual(facts["weight"]["page"],None)
        self.assertEqual(facts["weight"]["confirmation_source"],"manual")
        self.assertEqual(facts["weight"]["original_source"]["page"],1)
        self.assertEqual(facts["haemoglobin"]["confirmation_source"],"source_candidate")
        self.assertEqual(a.post("/api/reports",files={"file":("not.pdf",pdf([["Not labelled","Hb: 11.1 g/dL"]]),"application/pdf")}).status_code,422)
    def test_reminder_calendar_and_isolation(self):
        a,b=new_client(),new_client();onboard(a,812);onboard(b,813)
        tomorrow=(today()+timedelta(days=1)).isoformat()
        r=a.post("/api/reminders",json={"kind":"medicine","title":"SECRET FICTIONAL TITLE\nSUMMARY:INJECT","date":tomorrow,"time":"09:30"})
        self.assertEqual(r.status_code,200,r.text)
        item=r.json()["reminders"][0];rid=item["id"];self.assertEqual(item["schedule_status"],"upcoming")
        uri="/api/reminders/"+rid
        self.assertEqual(b.get(uri+"/calendar").status_code,404)
        self.assertEqual(new_client().get(uri+"/calendar").status_code,401)
        cal=a.get(uri+"/calendar");self.assertEqual(cal.status_code,200)
        self.assertIn("DTSTART:"+tomorrow.replace("-","")+"T040000Z",cal.text)
        self.assertNotIn("SECRET",cal.text);self.assertNotIn("INJECT",cal.text)
        self.assertIn("CLASS:PRIVATE",cal.text);self.assertIn("no-store",cal.headers["Cache-Control"])
        self.assertEqual(b.delete(uri).status_code,404)
        self.assertEqual(a.patch(uri).json()["reminders"][0]["schedule_status"],"completed")
        self.assertEqual(a.get(uri+"/calendar").status_code,409)
        self.assertEqual(a.delete(uri).json()["reminders"],[])
        dt=datetime.fromisoformat(tomorrow+"T04:00:00+00:00")
        self.assertEqual(reminder_view([item],dt)[0]["schedule_status"],"due")
        self.assertEqual(reminder_view([item],dt-timedelta(seconds=1))[0]["schedule_status"],"upcoming")
    def test_weather_adapter_governance_and_contract(self):
        a=new_client();onboard(a,814)
        with patch.dict(os.environ,{"MOMSAFE_WEATHER_LICENSE_APPROVED":"1","MOMSAFE_WEATHER_API_KEY":"fictional-test-key"}):
            with patch("backend.main.get_weather") as call:
                self.assertEqual(a.post("/api/weather",json={"city":"hyderabad"}).json()["status"],"permission_denied")
                call.assert_not_called()
                a.put("/api/onboarding/address",json={"city":"PRIVATE FICTIONAL ADDRESS","location_permission":True})
                self.assertEqual(a.get("/api/weather").json()["status"],"choose_demo_city")
                self.assertEqual(a.post("/api/weather",json={"city":"arbitrary/private"}).status_code,422)
                call.return_value={"status":"available","temperature_c":25}
                self.assertEqual(a.post("/api/weather",json={"city":"hyderabad"}).json()["temperature_c"],25)
                call.assert_called_once_with("hyderabad")
            clock=1_800_000_000
            fixture_payload={"current":{"last_updated_epoch":clock,"temp_c":26,"feelslike_c":27,"humidity":58,"precip_mm":0,"air_quality":{"pm2_5":14.2,"us-epa-index":2}}}
            record=[]
            def fetch(url,**opts):
                record.append((url,opts))
                return httpx.Response(200,json=fixture_payload,request=httpx.Request("GET",url))
            weather._CACHE.clear()
            data=weather.get_weather("hyderabad",clock=clock,client=fetch)
            self.assertEqual(data["status"],"available",data);self.assertEqual(data["us_epa_category"],2)
            self.assertEqual(weather.get_weather("hyderabad",clock=clock+120,client=fetch)["cached"],True)
            self.assertEqual(len(record),1);self.assertEqual(record[0][0],weather.URL)
            self.assertEqual(record[0][1]["params"]["q"],"Hyderabad, India")
            self.assertFalse(record[0][1]["follow_redirects"])
            self.assertEqual(weather.get_weather("chennai",clock=clock+7300,client=fetch)["status"],"provider_unavailable")
            def failed(*args,**kwargs):raise httpx.ConnectTimeout("fictional")
            self.assertEqual(weather.get_weather("kochi",clock=clock,client=failed)["status"],"provider_unavailable")
            weather._CACHE.clear()
        with patch.dict(os.environ,{"MOMSAFE_WEATHER_LICENSE_APPROVED":"0","MOMSAFE_WEATHER_API_KEY":"fictional-test-key"}):
            self.assertEqual(a.post("/api/weather",json={"city":"hyderabad"}).json()["status"],"provider_not_configured")
if __name__=="__main__":unittest.main()
