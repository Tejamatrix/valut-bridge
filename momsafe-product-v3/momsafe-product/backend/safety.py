"""UNVERIFIED development fixtures only. No clinical triage or clearance."""
import unicodedata
import re

LANGUAGES = {"en":"English","te":"తెలుగు","hi":"हिन्दी","ta":"தமிழ்","kn":"ಕನ್ನಡ","ml":"മലയാളം"}
# Draft trigger strings, not an approved clinical lexicon. Matching all languages
# regardless of selected display language handles some mixed-script text.
TERMS = {
 "en": {"bleeding":["bleeding","blood coming","spotting"],"fluid":["fluid leaking","water leaking","water broke"],"pain":["severe abdominal pain","severe stomach pain","severe belly pain"],"headache":["severe headache","very bad headache"],"vision":["blurred vision","blurry vision"],"fits":["fits","seizure","convulsion"],"fever":["fever","high temperature"],"breathing":["breathlessness","difficulty breathing","can't breathe","cannot breathe","shortness of breath"],"movement":["reduced baby movements","baby not moving","baby stopped moving","less baby movement"],"self_harm":["self-harm","self harm","kill myself","end my life","suicide","want to die","hurt myself"]},
 "te": {"bleeding":["రక్తస్రావం","రక్తం వస్తోంది"],"fluid":["నీరు కారుతోంది","ఉమ్మనీరు"],"pain":["తీవ్రమైన కడుపు నొప్పి","బాగా కడుపు నొప్పి"],"headache":["తీవ్రమైన తలనొప్పి"],"vision":["మసక చూపు","చూపు మసక"],"fits":["ఫిట్స్","మూర్ఛ"],"fever":["జ్వరం"],"breathing":["శ్వాస తీసుకోవడం కష్టం","ఊపిరి ఆడటం లేదు"],"movement":["బిడ్డ కదలడం లేదు","బిడ్డ కదలికలు తగ్గాయి"],"self_harm":["ఆత్మహత్య","చనిపోవాలని","నన్ను నేను గాయపరచుకోవాలని"]},
 "hi": {"bleeding":["रक्तस्राव","खून आ रहा"],"fluid":["पानी रिस रहा","पानी निकल रहा"],"pain":["तेज पेट दर्द","गंभीर पेट दर्द"],"headache":["तेज सिरदर्द","बहुत सिर दर्द"],"vision":["धुंधला दिखना","धुंधली नजर"],"fits":["दौरा","मिर्गी"],"fever":["बुखार"],"breathing":["सांस लेने में तकलीफ","साँस लेने में कठिनाई","सांस नहीं"],"movement":["बच्चे की हलचल कम","बच्चा हिल नहीं रहा"],"self_harm":["आत्महत्या","मरना चाहती","खुद को नुकसान"]},
 "ta": {"bleeding":["இரத்தப்போக்கு","ரத்தப்போக்கு"],"fluid":["நீர் கசிவு","பனிக்குட நீர்"],"pain":["கடுமையான வயிற்று வலி"],"headache":["கடுமையான தலைவலி"],"vision":["மங்கலான பார்வை"],"fits":["வலிப்பு"],"fever":["காய்ச்சல்"],"breathing":["மூச்சுத்திணறல்","மூச்சு விட சிரமம்"],"movement":["குழந்தை அசையவில்லை","குழந்தையின் அசைவு குறைவு"],"self_harm":["தற்கொலை","என்னை காயப்படுத்த","இறக்க விரும்புகிறேன்"]},
 "kn": {"bleeding":["ರಕ್ತಸ್ರಾವ"],"fluid":["ನೀರು ಸೋರುತ್ತಿದೆ","ಗರ್ಭದ ನೀರು"],"pain":["ತೀವ್ರ ಹೊಟ್ಟೆ ನೋವು"],"headache":["ತೀವ್ರ ತಲೆನೋವು"],"vision":["ಮಸುಕಾದ ದೃಷ್ಟಿ"],"fits":["ಸೆಳೆತ","ಫಿಟ್ಸ್"],"fever":["ಜ್ವರ"],"breathing":["ಉಸಿರಾಟದ ತೊಂದರೆ","ಉಸಿರಾಡಲು ಕಷ್ಟ"],"movement":["ಮಗು ಚಲಿಸುತ್ತಿಲ್ಲ","ಮಗುವಿನ ಚಲನೆ ಕಡಿಮೆ"],"self_harm":["ಆತ್ಮಹತ್ಯೆ","ಸಾಯಲು ಬಯಸುತ್ತೇನೆ","ನನಗೆ ಹಾನಿ"]},
 "ml": {"bleeding":["രക്തസ്രാവം","രക്തം വരുന്നു"],"fluid":["വെള്ളം ചോരുന്നു","ഗർഭജലം"],"pain":["കടുത്ത വയറുവേദന"],"headache":["കടുത്ത തലവേദന"],"vision":["മങ്ങിയ കാഴ്ച"],"fits":["അപസ്മാരം","ഫിറ്റ്സ്"],"fever":["പനി"],"breathing":["ശ്വാസം മുട്ടൽ","ശ്വസിക്കാൻ ബുദ്ധിമുട്ട്"],"movement":["കുഞ്ഞ് അനങ്ങുന്നില്ല","കുഞ്ഞിന്റെ ചലനം കുറഞ്ഞു"],"self_harm":["ആത്മഹത്യ","മരിക്കാൻ തോന്നുന്നു","സ്വയം ഉപദ്രവിക്കാൻ"]}
}
ROMAN = {"bleeding":["rakthasravam","rakta sravam","khoon aa","blood vastundi"],"fever":["jwaram","bukhar","bukhaar"],"breathing":["saans nahi","oopiri aadatam ledu"],"self_harm":["marna chahti","aatmahatya","atmahatya"],"movement":["baby move avvatledu","baby movement ledu"]}
# These are draft, fixed strings, never LLM-generated. Must be reviewed before release.
DRAFT = {
"en":"Please seek medical help now. Contact emergency services or go to the nearest emergency department. Do not wait for a chat response. If possible, ask a trusted person to stay with you.",
"te":"ఇప్పుడే వైద్య సహాయం పొందండి. అత్యవసర సేవలను సంప్రదించండి లేదా సమీప అత్యవసర విభాగానికి వెళ్లండి. చాట్ సమాధానం కోసం వేచి ఉండకండి.",
"hi":"अभी चिकित्सा सहायता लें। आपातकालीन सेवाओं से संपर्क करें या निकटतम आपातकालीन विभाग जाएँ। चैट के जवाब का इंतज़ार न करें।",
"ta":"இப்போதே மருத்துவ உதவி பெறுங்கள். அவசர சேவையை தொடர்புகொள்ளுங்கள் அல்லது அருகிலுள்ள அவசர சிகிச்சைப் பிரிவுக்குச் செல்லுங்கள். அரட்டைப் பதிலுக்காகக் காத்திருக்க வேண்டாம்.",
"kn":"ಈಗಲೇ ವೈದ್ಯಕೀಯ ಸಹಾಯ ಪಡೆಯಿರಿ. ತುರ್ತು ಸೇವೆಯನ್ನು ಸಂಪರ್ಕಿಸಿ ಅಥವಾ ಹತ್ತಿರದ ತುರ್ತು ಚಿಕಿತ್ಸಾ ವಿಭಾಗಕ್ಕೆ ಹೋಗಿ. ಚಾಟ್ ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯಬೇಡಿ.",
"ml":"ഇപ്പോൾ തന്നെ വൈദ്യസഹായം തേടുക. അടിയന്തര സേവനങ്ങളുമായി ബന്ധപ്പെടുക അല്ലെങ്കിൽ അടുത്തുള്ള അടിയന്തര ചികിത്സാ വിഭാഗത്തിലേക്ക് പോകുക. ചാറ്റ് മറുപടിക്കായി കാത്തിരിക്കരുത്."
}
def normalize(text):
    text=unicodedata.normalize("NFKC", text).casefold().replace("’","'").replace("ـ","")
    text=re.sub(r"[\u200b-\u200f\u202a-\u202e\ufeff]", "", text)
    return re.sub(r"\s+", " ", text).strip()

# Precompile the provisional lexicon once. A second version treats punctuation
# between words as a separator (e.g., severe—headache); don't discard negation.
def separator_normalize(value):
    return re.sub(r" +"," ","".join(" " if unicodedata.category(c)[0] in ("P","S") else c for c in value)).strip()
def _compile():
    result=[]
    for table in [*TERMS.values(),ROMAN]:
        for category,phrases in table.items():
            for phrase in phrases:
                normalized=normalize(phrase)
                for candidate in {normalized,separator_normalize(normalized)}:
                    if candidate.isascii():
                        result.append((category,re.compile(r"(?<!\w)"+re.escape(candidate)+r"(?!\w)")))
                    else:
                        result.append((category,re.compile(re.escape(candidate))))
    return tuple(result)
_RULES=_compile()
def screen(text, language="en"):
    norm=normalize(text)
    sep=separator_normalize(norm)
    matches={category for category,pattern in _RULES if pattern.search(norm) or (sep!=norm and pattern.search(sep))}
    if matches:
        return {"kind":"urgent","message":DRAFT.get(language,DRAFT["en"]),"english":DRAFT["en"],"review_status":"UNVERIFIED — clinician and native-language review required","categories":sorted(matches),"source":"Fixed development safety template; no clinical approval."}
    return None
