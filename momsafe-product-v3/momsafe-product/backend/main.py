"""MomSafe product foundation. Development-only mode, fictional aliases, no clinical release."""
from datetime import datetime, date, timezone, timedelta
from uuid import uuid4
from pathlib import Path
import secrets,re,os,hmac,hashlib
from fastapi import FastAPI, Request, Response, HTTPException, Depends, File, UploadFile
from fastapi.responses import JSONResponse
from .weather import get_weather, configured as weather_configured, CITIES
from .reminders import reminder_view, calendar_file
from fastapi.exceptions import RequestValidationError
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.concurrency import run_in_threadpool
from .db import db,digest,token,encrypt,decrypt,get_vault,save_vault,set_owner,limit
from .models import *
from .core import gestation,today,extract_pdf
from .safety import screen,DRAFT
from .retrieval import respond,suggestions,abstain
app=FastAPI(title="MomSafe product foundation",docs_url=None,redoc_url=None,openapi_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["127.0.0.1","localhost","testserver"])
SESSION="momsafe_session"; DRAFT_COOKIE="momsafe_draft"
def now():return datetime.now(timezone.utc)
def cookie(response,name,value,days=7):
    response.set_cookie(name,value,httponly=True,samesite="strict",secure=os.getenv("MOMSAFE_HTTPS")=="1",max_age=days*86400,path="/")
def wipe(response,name):response.delete_cookie(name,path="/",httponly=True,samesite="strict",secure=os.getenv("MOMSAFE_HTTPS")=="1")
@app.middleware("http")
async def security(req,call_next):
    if req.url.path.startswith("/api/") and req.method not in ("GET","HEAD"):
        if req.headers.get("x-momsafe-client")!="1":return JSONResponse({"detail":"Invalid request origin."},403)
        # Browser Origin, if present, must match host. No CORS middleware.
        origin=req.headers.get("origin")
        if origin and origin not in (f"http://{req.url.netloc}",f"https://{req.url.netloc}"):return JSONResponse({"detail":"Invalid request origin."},403)
    try:r=await call_next(req)
    except Exception:r=JSONResponse({"detail":"Request could not be completed. Try again; no health inference was made."},500)
    r.headers["X-Content-Type-Options"]="nosniff";r.headers["Referrer-Policy"]="no-referrer";r.headers["X-Frame-Options"]="DENY"
    r.headers["Permissions-Policy"]="microphone=(self), geolocation=(), camera=(), on-device-speech-recognition=(self)"
    if req.url.path.startswith("/api/"):r.headers["Cache-Control"]="no-store"
    return r
@app.exception_handler(RequestValidationError)
async def field_error(req,exc):return JSONResponse({"detail":"Check the required fields and fictional test formats."},422)
def session(req:Request):
    raw=req.cookies.get(SESSION,"")
    if not raw:raise HTTPException(401,"Sign in first.")
    with db() as c:
        r=c.execute("""SELECT s.user_id,a.role FROM auth_sessions s JOIN accounts a ON s.user_id=a.id WHERE s.token_digest=%s AND s.expires>now()""",(digest("session",raw),)).fetchone()
    if not r or r["role"]!="patient":raise HTTPException(401,"Sign in first.")
    return r["user_id"]
def draft_row(c,req):
    raw=req.cookies.get(DRAFT_COOKIE,"")
    if not raw:raise HTTPException(401,"Begin with language selection.")
    r=c.execute("SELECT * FROM onboarding_drafts WHERE token_digest=%s AND expires>now() FOR UPDATE",(digest("draft",raw),)).fetchone()
    if not r:raise HTTPException(401,"Start a new onboarding session.")
    return r,decrypt("draft",r["id"],r["payload"])
def draft_save(c,r,v):c.execute("UPDATE onboarding_drafts SET payload=%s WHERE id=%s",(encrypt("draft",r["id"],v),r["id"]))
def public(v):
    out=dict(v)
    # Old releases could store legacy citation text. The current build cannot
    # attest to those sources: do not present them as active answers.
    safe=[]
    for msg in v.get("messages",[]):
        r=msg.get("result",{})
        if msg.get("role")=="assistant" and r.get("kind")=="citation" and not (r.get("method")=="indexed_exact_alias" and str(r.get("source","")).startswith("/momsafe-app-guide.pdf#page=")):
            safe.append({"role":"assistant","result":abstain(v.get("language","en"),"legacy_unverified_content")})
        else:safe.append(msg)
    out["messages"]=safe
    out["reminders"]=reminder_view(v.get("reminders",[]))
    preg=v.get("pregnancy") or {}
    try:out["gestation"]=gestation(preg.get("lmp"),preg.get("doctor_due"))
    except ValueError:out["gestation"]=None
    return out
def ready(v):
    if not v.get("complete") or v.get("guardian_required"):raise HTTPException(409,"Complete verified onboarding first.")
def initial(language,mobile,consent):
    return {"language":language,"consent":consent,"mobile":mobile,"step":"contact","complete":False,"guardian_required":False,"checkins":[],"reminders":[],"reports":[],"messages":[]}
StepModels={"contact":Contact,"address":Address,"about":About,"pregnancy":Pregnancy,"health":Health}
StepOrder=list(StepModels)
@app.get("/api/health")
def health():
    with db() as c:c.execute("SELECT 1")
    return {"mode":"development","database":"postgresql","clinical_release":False,"approved_sources":False,"retrieval":"indexed-lexical-confirmation-v2"}
@app.get("/api/bootstrap")
def bootstrap(req:Request):
    try:
        uid=session(req)
        with db() as c:return {"authenticated":True,"state":public(get_vault(c,uid))}
    except HTTPException:pass
    try:
        with db() as c:
            r,v=draft_row(c,req)
            return {"authenticated":False,"step":v.get("step"),"language":v.get("language","en"),"guardian_required":v.get("guardian_required",False)}
    except HTTPException:return {"authenticated":False,"step":"language","language":"en"}
@app.post("/api/onboarding/language")
def language(body:Language,req:Request,res:Response):
    with db() as c:
        try:r,v=draft_row(c,req)
        except HTTPException:
            raw=token();ident=uuid4();v={"language":body.language,"step":"consent"}
            c.execute("INSERT INTO onboarding_drafts(id,token_digest,payload,expires) VALUES(%s,%s,%s,now()+interval '7 days')",(ident,digest("draft",raw),encrypt("draft",ident,v)))
            cookie(res,DRAFT_COOKIE,raw)
        else:v["language"]=body.language;v["step"]="consent";draft_save(c,r,v)
    return {"step":"consent","language":body.language}
@app.post("/api/onboarding/consent")
def consent(body:Consent,req:Request):
    with db() as c:
        r,v=draft_row(c,req)
        v["consent"]={"version":"development-2026-12","timestamp":now().isoformat(),"fictional_only":True,"adult_attestation":body.adult}
        v["guardian_required"]=not body.adult;v["step"]="otp" if body.adult else "guardian"
        draft_save(c,r,v)
        return {"step":v["step"],"guardian_required":v["guardian_required"]}
@app.post("/api/otp/request")
def request_otp(body:OtpRequest,req:Request):
    with db() as c:
        r,v=draft_row(c,req)
        if not (v.get("consent") or {}).get("adult_attestation"):raise HTTPException(409,"Consent and adult verification required.")
        phone=digest("mobile",body.mobile)
        if r["otp_sent"] and r["otp_sent"]>now()-timedelta(seconds=30):raise HTTPException(429,"Wait 30 seconds before requesting another code.")
        allowed=limit(c,phone,"otp",5,3600) and limit(c,str(r["id"]),"otp",5,3600)
        if not allowed:c.commit();raise HTTPException(429,"Too many attempts. Try later.")
        code=f"{secrets.randbelow(1_000_000):06}"
        c.execute("UPDATE onboarding_drafts SET mobile_digest=%s,otp_digest=%s,otp_expires=now()+interval '5 minutes',otp_attempts=0,otp_sent=now() WHERE id=%s",(phone,digest("otp",str(r["id"])+":"+code),r["id"]))
        return {"test_code":code,"provider":"development-only; no SMS sent","expires_seconds":300}
@app.post("/api/otp/verify")
def verify_otp(body:OtpVerify,req:Request,res:Response):
    with db() as c:
        r,v=draft_row(c,req);phone=digest("mobile",body.mobile)
        if not (v.get("consent") or {}).get("adult_attestation") or not r["otp_expires"] or r["otp_expires"]<now() or r["otp_attempts"]>=5 or phone!=r["mobile_digest"]:raise HTTPException(422,"Code expired or unavailable. Request a new one.")
        correct=hmac.compare_digest(r["otp_digest"] or "",digest("otp",str(r["id"])+":"+body.code))
        if not correct:
            c.execute("UPDATE onboarding_drafts SET otp_attempts=otp_attempts+1 WHERE id=%s",(r["id"],));c.commit()
            raise HTTPException(422,"Incorrect code.")
        uid=uuid4()
        inserted=c.execute("INSERT INTO accounts(id,mobile_digest) VALUES(%s,%s) ON CONFLICT(mobile_digest) DO NOTHING RETURNING id",(uid,phone)).fetchone()
        if inserted:
            set_owner(c,uid);state=initial(v["language"],body.mobile,v["consent"])
            c.execute("INSERT INTO patient_vault(user_id,payload) VALUES(%s,%s)",(uid,encrypt("vault",uid,state)))
        else:
            acct=c.execute("SELECT id,role FROM accounts WHERE mobile_digest=%s",(phone,)).fetchone()
            if acct["role"]!="patient":raise HTTPException(403,"Access denied.")
            uid=acct["id"];state=get_vault(c,uid,True)
            state["language"]=v["language"];state["consent"]=v["consent"];save_vault(c,uid,state)
        t=token()
        # Revoke previous cookie session, rotate token; other sessions allowed.
        if req.cookies.get(SESSION):c.execute("DELETE FROM auth_sessions WHERE token_digest=%s",(digest("session",req.cookies[SESSION]),))
        c.execute("INSERT INTO auth_sessions(token_digest,user_id,expires) VALUES(%s,%s,now()+interval '7 days')",(digest("session",t),uid))
        c.execute("DELETE FROM onboarding_drafts WHERE id=%s",(r["id"],))
        cookie(res,SESSION,t);wipe(res,DRAFT_COOKIE)
        return {"authenticated":True,"state":public(state)}
@app.put("/api/onboarding/{step}")
async def save_step(step:str,req:Request,uid=Depends(session)):
    if step not in StepModels:raise HTTPException(404,"Unknown step.")
    try:body=StepModels[step].model_validate(await req.json()).model_dump(mode="json")
    except Exception:raise HTTPException(422,"Check the required fields and fictional test formats.")
    if step=="contact":
        has_relative=any(body[x] for x in ("relative_name","relative_relation","relative_mobile"))
        if has_relative and not (all(body[x] for x in ("relative_name","relative_relation","relative_mobile")) and body["relative_permission"]):raise HTTPException(422,"Add complete fictional contact details and permission, or leave all blank.")
    if step=="pregnancy":
        try:gestation(body["lmp"],body["doctor_due"])
        except ValueError as e:raise HTTPException(422,str(e))
    with db() as c:
        v=get_vault(c,uid,True)
        if v.get("guardian_required"):raise HTTPException(409,"Guardian verification required.")
        for previous in StepOrder[:StepOrder.index(step)]:
            if previous not in v:raise HTTPException(409,"Complete earlier onboarding steps.")
        if step=="about" and body["age"]<18:
            # Do not store minor name/age or allow subsequent clinical data.
            v["guardian_required"]=True;v["complete"]=False;v["step"]="guardian"
            for k in ("contact","address","about","pregnancy","health","checkins","reminders","reports","messages"):
                v.pop(k,None)
        else:
            v[step]=body
            i=StepOrder.index(step);v["step"]=StepOrder[i+1] if i+1<len(StepOrder) else "review"
        save_vault(c,uid,v)
        return public(v)
@app.post("/api/onboarding/complete")
def complete(uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid,True)
        if v.get("guardian_required") or any(k not in v for k in StepOrder) or v["about"]["age"]<18:raise HTTPException(409,"Review incomplete or guardian approval required.")
        v["complete"]=True;v["step"]="home";save_vault(c,uid,v);return public(v)
@app.get("/api/state")
def state(uid=Depends(session)):
    with db() as c:return public(get_vault(c,uid))
@app.put("/api/language")
def switch(body:Language,uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid,True);v["language"]=body.language;save_vault(c,uid,v);return public(v)
@app.post("/api/checkins")
def checkin(body:Checkin,uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid,True);ready(v)
        if not limit(c,str(uid),"checkin",30,86400):c.commit();raise HTTPException(429,"Daily limit reached.")
        alert=screen(body.symptoms,v["language"])
        item=body.model_dump();item.update(id=str(uuid4()),date=today().isoformat())
        v["checkins"]=(v["checkins"]+[item])[-365:];save_vault(c,uid,v)
        return {"state":public(v),"alert":alert}
@app.post("/api/reminders")
def reminder(body:Reminder,uid=Depends(session)):
    if body.date<today():raise HTTPException(422,"Choose today or a future date.")
    with db() as c:
        v=get_vault(c,uid,True);ready(v)
        if len(v["reminders"])>=100:raise HTTPException(422,"Reminder limit reached.")
        r=body.model_dump(mode="json");r.update(id=str(uuid4()),completed=False)
        v["reminders"].append(r);save_vault(c,uid,v);return public(v)
@app.patch("/api/reminders/{rid}")
def toggle(rid:str,uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid,True);ready(v)
        r=next((r for r in v["reminders"] if r["id"]==rid),None)
        if not r:raise HTTPException(404,"Reminder not found.")
        r["completed"]=not r["completed"];save_vault(c,uid,v);return public(v)
@app.get("/api/chat/suggestions")
def chat_suggestions(language:str="en",uid=Depends(session)):
    if language not in ("en","te","hi","ta","kn","ml"):raise HTTPException(422,"Unknown language")
    with db() as c:
        v=get_vault(c,uid);ready(v)
        return {"questions":suggestions(c,language),"clinical_release":False}
@app.post("/api/chat")
def talk(body:Message,uid=Depends(session)):
    # Fixed rule escalation is first, including after the normal chat rate cap.
    urgent=screen(body.text,body.language)
    with db() as c:
        v=get_vault(c,uid,True);ready(v)
        if not urgent and not limit(c,str(uid),"chat",80,3600):c.commit();raise HTTPException(429,"Please try again later.")
        r={**(urgent if urgent else respond(c,body.text,body.language,v,safety_checked=True)),"language":body.language}
        v["messages"]=(v["messages"]+[{"role":"user","text":body.text},{"role":"assistant","result":r}])[-100:];save_vault(c,uid,v)
        return {"result":r,"state":public(v)}
@app.post("/api/reports")
async def upload(file:UploadFile=File(...),uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid);ready(v)
        if not limit(c,str(uid),"upload",10,3600):c.commit();raise HTTPException(429,"Upload limit reached.")
    data=await file.read(5_000_001);await file.close()
    try:fields=await run_in_threadpool(extract_pdf,data)
    except Exception:raise HTTPException(422,"Could not extract a clearly labelled fictional PDF. Check the format and OCR setup.")
    with db() as c:
        v=get_vault(c,uid,True);ready(v)
        if len(v["reports"])>=20:raise HTTPException(422,"Report limit reached.")
        report={"id":str(uuid4()),"status":"awaiting_confirmation","date":today().isoformat(),"fields":fields}
        v["reports"].append(report);save_vault(c,uid,v);return {"report":report,"state":public(v)}
@app.post("/api/reports/{rid}/confirm")
def confirm(rid:str,body:Confirm,uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid,True);ready(v)
        r=next((r for r in v["reports"] if r["id"]==rid),None)
        if not r:raise HTTPException(404,"Report not found.")
        patterns={"visit_date":r"\d{4}-\d{2}-\d{2}","blood_pressure":r"\d{2,3}/\d{2,3}","haemoglobin":r"\d{1,2}(?:\.\d+)?","weight":r"\d{1,3}(?:\.\d+)?"}
        if set(body.fields)!=set(patterns):raise HTTPException(422,"Review every field.")
        for f in r["fields"]:
            val=body.fields[f["field"]]
            if val is not None and not re.fullmatch(patterns[f["field"]],val):raise HTTPException(422,"Check the original numeric field format.")
            if f["field"]=="visit_date" and val:
                try:date.fromisoformat(val)
                except ValueError:raise HTTPException(422,"Invalid date.")
            f["original_value"]=f.get("original_value",f["value"])
            if "original_source" not in f:
                f["original_source"]={k:f.get(k) for k in ("value","page","method","unit")}
            original=f["original_source"]
            f["value"]=val;f["confirmed"]=bool(val)
            f["manual_edit"]=val!=f["original_value"]
            candidates=f.get("candidates",[])
            matches=[x for x in candidates if x["value"]==val]
            if val is None:
                f.update(page=None,method=None,unit=None,confirmation_source="omitted")
            elif matches:
                f.update(page=matches[0]["page"],method=matches[0]["method"],unit=matches[0]["unit"],confirmation_source="source_candidate")
            elif val==original["value"] and original["page"] is not None:
                f.update(page=original["page"],method=original["method"],unit=original["unit"],confirmation_source="original_source")
            else:
                # A correction not found in the report must never inherit source provenance.
                f.update(page=None,method="Manual entry",unit={"blood_pressure":"mmHg","haemoglobin":"g/dL","weight":"kg","visit_date":None}[f["field"]],confirmation_source="manual")
        r["status"]="reviewed";save_vault(c,uid,v);return public(v)
@app.get("/api/weather")
def weather(uid=Depends(session)):
    with db() as c:v=get_vault(c,uid);ready(v)
    if not (v.get("address") or {}).get("location_permission"):return {"status":"permission_denied"}
    return {"status":"choose_demo_city" if weather_configured() else "provider_not_configured"}
@app.post("/api/weather")
def weather_fetch(body:WeatherRequest,uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid);ready(v)
        if not (v.get("address") or {}).get("location_permission"):return {"status":"permission_denied"}
        if not weather_configured():return {"status":"provider_not_configured"}
        if not limit(c,str(uid),"weather",30,3600):c.commit();raise HTTPException(429,"Weather refresh limit reached.")
    return get_weather(body.city)

@app.get("/api/reminders/{rid}/calendar")
def calendar(rid:str,uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid);ready(v)
        r=next((r for r in v["reminders"] if r["id"]==rid),None)
        if not r:raise HTTPException(404,"Reminder not found.")
        if r.get("completed"):raise HTTPException(409,"Completed reminder.")
        return Response(calendar_file(r),media_type="text/calendar",headers={"Content-Disposition":'attachment; filename="momsafe-fictional-reminder.ics"'})
@app.delete("/api/reminders/{rid}")
def delete_reminder(rid:str,uid=Depends(session)):
    with db() as c:
        v=get_vault(c,uid,True);ready(v)
        if not any(r["id"]==rid for r in v["reminders"]):raise HTTPException(404,"Reminder not found.")
        v["reminders"]=[r for r in v["reminders"] if r["id"]!=rid]
        save_vault(c,uid,v);return public(v)
@app.get("/api/export")
def export(uid=Depends(session)):
    with db() as c:return public(get_vault(c,uid))
@app.post("/api/logout")
def logout(req:Request,res:Response):
    with db() as c:
        if req.cookies.get(SESSION):c.execute("DELETE FROM auth_sessions WHERE token_digest=%s",(digest("session",req.cookies[SESSION]),))
        if req.cookies.get(DRAFT_COOKIE):c.execute("DELETE FROM onboarding_drafts WHERE token_digest=%s",(digest("draft",req.cookies[DRAFT_COOKIE]),))
    wipe(res,SESSION);wipe(res,DRAFT_COOKIE);return {"signed_out":True}
@app.delete("/api/data")
def delete(req:Request,res:Response,uid=Depends(session)):
    with db() as c:
        set_owner(c,uid)
        c.execute("DELETE FROM accounts WHERE id=%s",(uid,))
        c.execute("DELETE FROM rate_buckets WHERE subject=%s",(str(uid),))
    wipe(res,SESSION);wipe(res,DRAFT_COOKIE);return {"deleted":True}
out=Path(__file__).resolve().parent.parent/"frontend"/"out"
if out.is_dir():app.mount("/",StaticFiles(directory=out,html=True),name="frontend")
