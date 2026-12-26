"""Bounded, rule-first retrieval for non-clinical product help and typed record lookups.

No generative model, raw patient dataset, clinical passage, or external provider is
queried. Only exact reviewed app-intent aliases can answer; approximate lexical
matches offer an explicit confirmation, never an inferred answer.
"""
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import json
import re
import unicodedata
from .core import gestation
from .safety import normalize, screen

BASE = Path(__file__).resolve().parent.parent
LANGUAGES = ("en","te","hi","ta","kn","ml")
VERSION = "2.0-dev"
GUIDE = "/momsafe-app-guide.pdf"
TITLE = "MomSafe app guide"
DRAFT_TRANSLATION = "Draft interface translation; native-speaker review pending"
# Only sentence-ending punctuation is ignored. Negation, numbers, conjunctions,
# inner punctuation and word order remain significant.
def canonical(text):
    return normalize(text).strip().rstrip("?!।॥.？！？").strip()

def grams(text):
    p="^"+text+"$"
    return sorted({p[i:i+3] for i in range(len(p)-2)})

def load_catalog():
    d=json.loads((BASE/"fixtures/product_intents.json").read_text(encoding="utf-8"))
    if d["version"]!=VERSION:raise ValueError("Unknown guide version")
    return d

def seed(conn):
    """Owner-only, atomic replace of nonclinical fixtures. Does not touch clinical data."""
    catalog=load_catalog()
    topics=catalog["topics"]
    rows=[];aliases=[];seen=set()
    for topic in topics:
        for lang in LANGUAGES:
            q=topic["questions"][lang]
            ident=topic["id"]+"."+lang
            rows.append((ident,lang,topic["id"],topic["kind"],q[0],topic.get("answers",{}).get(lang),topic.get("page"),VERSION))
            for example in q:
                key=(lang,canonical(example))
                if key in seen:
                    raise ValueError("Duplicate normalized route; review aliases")
                seen.add(key);aliases.append((lang,key[1],ident,grams(key[1])))
    conn.execute("DELETE FROM help_aliases")
    conn.execute("DELETE FROM help_intents")
    with conn.cursor() as cur:
        cur.executemany("INSERT INTO help_intents(id,language,topic,kind,canonical_question,answer,page,version) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)",rows)
        cur.executemany("INSERT INTO help_aliases(language,normalized,intent_id,grams) VALUES(%s,%s,%s,%s)",aliases)

ABSTAIN={
"en":"I don’t have approved guidance for this question. Please ask your doctor or midwife. No alert does not mean a symptom is safe.",
"te":"ఈ ప్రశ్నకు ఆమోదించిన సమాచారం నా వద్ద లేదు. దయచేసి మీ వైద్యుడిని అడగండి. హెచ్చరిక లేకపోవడం సురక్షితం అని కాదు.",
"hi":"इस प्रश्न के लिए मेरे पास अनुमोदित जानकारी नहीं है। कृपया अपने डॉक्टर से पूछें। चेतावनी न मिलना सुरक्षित होने का प्रमाण नहीं है।",
"ta":"இந்தக் கேள்விக்கு அங்கீகரிக்கப்பட்ட தகவல் இல்லை. உங்கள் மருத்துவரிடம் கேளுங்கள். எச்சரிக்கை இல்லாதது பாதுகாப்பானது என்று பொருளல்ல.",
"kn":"ಈ ಪ್ರಶ್ನೆಗೆ ಅನುಮೋದಿತ ಮಾಹಿತಿ ಇಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರನ್ನು ಕೇಳಿ. ಎಚ್ಚರಿಕೆ ಇಲ್ಲದಿರುವುದು ಸುರಕ್ಷಿತವೆಂದು ಅರ್ಥವಲ್ಲ.",
"ml":"ഈ ചോദ്യത്തിന് അംഗീകൃത വിവരം ലഭ്യമല്ല. ദയവായി ഡോക്ടറോട് ചോദിക്കുക. മുന്നറിയിപ്പ് ഇല്ലാത്തത് സുരക്ഷിതമാണെന്ന് അർത്ഥമല്ല."}
CLARIFY={
"en":"I can’t answer that wording reliably. If you meant one of these app or record questions, choose it. For health concerns, ask your doctor.",
"te":"ఈ ప్రశ్నకు నమ్మదగిన సమాధానం లేదు. యాప్ లేదా రికార్డు ప్రశ్న అయితే ఎంపిక చేయండి. ఆరోగ్యం గురించి వైద్యుడిని అడగండి.",
"hi":"इस रूप में सवाल का भरोसेमंद उत्तर नहीं है। यदि आपका मतलब ऐप या रिकॉर्ड का सवाल है, उसे चुनें। स्वास्थ्य संबंधी सवाल डॉक्टर से पूछें।",
"ta":"இந்தக் கேள்விக்கு நம்பகமான பதில் இல்லை. செயலி அல்லது பதிவு கேள்வியாக இருந்தால் தேர்வு செய்யுங்கள். உடல்நலம் குறித்து மருத்துவரிடம் கேளுங்கள்.",
"kn":"ಈ ಪ್ರಶ್ನೆಗೆ ವಿಶ್ವಾಸಾರ್ಹ ಉತ್ತರ ಇಲ್ಲ. ಆ್ಯಪ್ ಅಥವಾ ದಾಖಲೆ ಪ್ರಶ್ನೆಯಾಗಿದ್ದರೆ ಆಯ್ಕೆಮಾಡಿ. ಆರೋಗ್ಯದ ಬಗ್ಗೆ ವೈದ್ಯರನ್ನು ಕೇಳಿ.",
"ml":"ഈ ചോദ്യത്തിന് വിശ്വസനീയമായ മറുപടിയില്ല. ആപ്പ് അല്ലെങ്കിൽ രേഖ സംബന്ധിച്ച ചോദ്യമാണെങ്കിൽ തിരഞ്ഞെടുക്കുക. ആരോഗ്യകാര്യങ്ങൾക്ക് ഡോക്ടറോട് ചോദിക്കുക."}
# Nonclinical interface labels; no medical thresholds/interpretation.
WORDS={
"en":["From your saved fictional records. This is not a medical assessment.","Due date","Weeks + days","Date basis","As of","Doctor-entered due date","LMP estimate","No date entered. Add a pregnancy date in Settings.","Appointment","Date","Time","No future incomplete appointment has been saved.","Confirmed reports","Awaiting review","No record is inferred."],
"te":["మీ కల్పిత రికార్డుల నుంచి. ఇది వైద్య అంచనా కాదు.","ప్రసవ తేదీ","వారాలు + రోజులు","తేదీ ఆధారం","ఈ తేదీకి","వైద్యుడు ఇచ్చిన తేదీ","చివరి నెలసరి అంచనా","తేదీ నమోదు కాలేదు. Settings లో తేదీ జోడించండి.","అపాయింట్‌మెంట్","తేదీ","సమయం","భవిష్యత్ పెండింగ్ అపాయింట్‌మెంట్ సేవ్ కాలేదు.","నిర్ధారించిన రిపోర్టులు","సమీక్ష పెండింగ్","రికార్డు ఊహించబడదు."],
"hi":["आपके सहेजे काल्पनिक रिकॉर्ड से। यह चिकित्सा आकलन नहीं है।","प्रसव तिथि","सप्ताह + दिन","तिथि का आधार","इस तारीख तक","डॉक्टर की दी हुई तिथि","अंतिम माहवारी का अनुमान","तिथि दर्ज नहीं है। Settings में तिथि जोड़ें।","अपॉइंटमेंट","तारीख","समय","कोई आगामी अधूरी अपॉइंटमेंट सहेजी नहीं गई है।","पुष्टि की गई रिपोर्ट","समीक्षा बाकी","कोई रिकॉर्ड अनुमानित नहीं है।"],
"ta":["சேமித்த கற்பனை பதிவுகளில் இருந்து. இது மருத்துவ மதிப்பீடு அல்ல.","பிரசவ தேதி","வாரங்கள் + நாட்கள்","தேதி அடிப்படை","இந்த தேதி வரை","மருத்துவர் அளித்த தேதி","கடைசி மாதவிடாய் மதிப்பீடு","தேதி இல்லை. Settings இல் தேதியை சேர்க்கவும்.","சந்திப்பு","தேதி","நேரம்","எதிர்கால நிலுவை சந்திப்பு சேமிக்கப்படவில்லை.","உறுதிப்படுத்திய அறிக்கைகள்","மதிப்பாய்வு நிலுவை","பதிவு ஊகிக்கப்படவில்லை."],
"kn":["ಉಳಿಸಿದ ಕಾಲ್ಪನಿಕ ದಾಖಲೆಗಳಿಂದ. ಇದು ವೈದ್ಯಕೀಯ ಮೌಲ್ಯಮಾಪನವಲ್ಲ.","ಹೆರಿಗೆ ದಿನಾಂಕ","ವಾರಗಳು + ದಿನಗಳು","ದಿನಾಂಕದ ಆಧಾರ","ಈ ದಿನಾಂಕದಂತೆ","ವೈದ್ಯರು ನೀಡಿದ ದಿನಾಂಕ","ಕೊನೆಯ ಋತುಸ್ರಾವದ ಅಂದಾಜು","ದಿನಾಂಕ ನಮೂದಿಸಿಲ್ಲ. Settings ನಲ್ಲಿ ದಿನಾಂಕ ಸೇರಿಸಿ.","ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್","ದಿನಾಂಕ","ಸಮಯ","ಭವಿಷ್ಯದ ಬಾಕಿ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಉಳಿಸಿಲ್ಲ.","ದೃಢೀಕರಿಸಿದ ವರದಿಗಳು","ಪರಿಶೀಲನೆ ಬಾಕಿ","ದಾಖಲೆ ಊಹಿಸಲಾಗಿಲ್ಲ."],
"ml":["സൂക്ഷിച്ച സാങ്കൽപ്പിക രേഖകളിൽ നിന്ന്. ഇത് വൈദ്യ വിലയിരുത്തലല്ല.","പ്രസവ തീയതി","ആഴ്ചകൾ + ദിവസങ്ങൾ","തീയതിയുടെ അടിസ്ഥാനം","ഈ തീയതി വരെ","ഡോക്ടർ നൽകിയ തീയതി","അവസാന ആർത്തവത്തിന്റെ ഏകദേശ തീയതി","തീയതി നൽകിയിട്ടില്ല. Settings ൽ തീയതി ചേർക്കുക.","അപ്പോയിന്റ്മെന്റ്","തീയതി","സമയം","ഭാവിയിലെ പൂർത്തിയാകാത്ത അപ്പോയിന്റ്മെന്റ് സൂക്ഷിച്ചിട്ടില്ല.","സ്ഥിരീകരിച്ച റിപ്പോർട്ടുകൾ","അവലോകനം ബാക്കി","രേഖ അനുമാനിക്കുന്നില്ല."]
}
def abstain(lang,reason="no_approved_match"):
    return {"kind":"abstain","message":ABSTAIN[lang],"reason":reason,
            "review_status":DRAFT_TRANSLATION if lang!="en" else None,"sources":[]}
def record(topic,v,lang,clock=None):
    w=WORDS[lang]
    facts=[]
    msg=w[0]
    clock=clock or datetime.now(ZoneInfo("Asia/Kolkata"))
    if topic=="pregnancy_timeline":
        p=v.get("pregnancy") or {}
        try:g=gestation(p.get("lmp"),p.get("doctor_due"),clock.date())
        except ValueError:g=None
        if g:
            facts=[{"label":w[1],"value":g["due_date"]},{"label":w[2],"value":f'{g["weeks"]} + {g["days"]}'},{"label":w[3],"value":w[5] if p.get("doctor_due") else w[6]},{"label":w[4],"value":g["as_of"]}]
        else:msg=w[7]
        section="Pregnancy"
    elif topic=="next_appointment":
        now=clock.strftime("%Y-%m-%dT%H:%M")
        due=sorted((r for r in v.get("reminders",[]) if r.get("kind")=="appointment" and not r.get("completed") and r.get("date","")+"T"+r.get("time","")>=now),key=lambda r:(r["date"],r["time"],r["id"]))
        if due:
            a=due[0];facts=[{"label":w[8],"value":a["title"]},{"label":w[9],"value":a["date"]},{"label":w[10],"value":a["time"]+" IST"}]
        else:msg=w[11]
        section="Reminders"
    elif topic=="report_count":
        reports=v.get("reports",[])
        facts=[{"label":w[12],"value":str(sum(r.get("status")=="reviewed" for r in reports))},{"label":w[13],"value":str(sum(r.get("status")=="awaiting_confirmation" for r in reports))}]
        section="Reports"
    else:return abstain(lang,"unsupported_record_route")
    return {"kind":"record","message":msg,"facts":facts,"intent":topic,"method":"code_record_lookup",
            "sources":[{"type":"record","title":"Your saved fictional records","section":section}],
            "review_status":DRAFT_TRANSLATION if lang!="en" else None}

# Candidate search is only a way to ask a clarifying non-medical question.
# No user-query or candidate cache. On short/long queries, abstain.
# Top 8 aliases, then deduplicate to at most two routes.
NEAR_SQL="""
SELECT i.id,i.topic,i.canonical_question,
  2.0 * cardinality(ARRAY(SELECT unnest(a.grams) INTERSECT SELECT unnest(%s::text[]))) /
  NULLIF(cardinality(a.grams)+cardinality(%s::text[]),0) AS similarity
FROM help_aliases a JOIN help_intents i ON i.id=a.intent_id AND i.language=a.language
WHERE a.language=%s AND a.grams && %s::text[] AND i.version='2.0-dev'
ORDER BY similarity DESC, i.id, a.normalized
LIMIT 8
"""
EXACT_SQL="""
SELECT i.* FROM help_aliases a JOIN help_intents i ON i.id=a.intent_id AND i.language=a.language
WHERE a.language=%s AND a.normalized=%s AND i.version=%s
"""
BLOCK_FUZZY=re.compile(r"\b(?:diagnos\w*|prescrib\w*|dosage|dose|normal|safe|guarantee|ignore|system prompt|baby sex|gender|suicid\w*)\b",re.I)
def respond(conn,text,lang,v,clock=None,*,safety_checked=False):
    if not safety_checked:
        urgent=screen(text,lang)
        if urgent:return urgent
    q=canonical(text)
    row=conn.execute(EXACT_SQL,(lang,q,VERSION)).fetchone()
    if row:
        if row["kind"]=="record":return record(row["topic"],v,lang,clock)
        return {"kind":"citation","message":row["answer"],"intent":row["topic"],"method":"indexed_exact_alias",
                "source":GUIDE+"#page="+str(row["page"]),"source_title":TITLE,"page":row["page"],"version":VERSION,
                "sources":[{"type":"product_guide","title":TITLE,"url":GUIDE+"#page="+str(row["page"]),"page":row["page"],"version":VERSION}],
                "review_status":"Product help only · "+DRAFT_TRANSLATION if lang!="en" else "Product help only — not medical guidance"}
    if not 5<=len(q)<=160 or BLOCK_FUZZY.search(q):return abstain(lang)
    gg=grams(q)
    matches=conn.execute(NEAR_SQL,(gg,gg,lang,gg)).fetchall()
    suggestions=[];used=set()
    for m in matches:
        if m["similarity"]<0.60:break
        if m["id"] in used:continue
        used.add(m["id"]);suggestions.append(m["canonical_question"])
        if len(suggestions)==2:break
    if not suggestions:return abstain(lang)
    return {"kind":"clarify","message":CLARIFY[lang],"suggestions":suggestions,
            "method":"indexed_lexical_candidates","sources":[],
            "review_status":DRAFT_TRANSLATION if lang!="en" else None}

def suggestions(conn,lang):
    return [r["canonical_question"] for r in conn.execute(
        "SELECT canonical_question FROM help_intents WHERE language=%s AND version=%s ORDER BY CASE topic WHEN 'pregnancy_timeline' THEN 0 WHEN 'next_appointment' THEN 1 WHEN 'report_upload' THEN 2 ELSE 3 END, topic LIMIT 4",(lang,VERSION))]
