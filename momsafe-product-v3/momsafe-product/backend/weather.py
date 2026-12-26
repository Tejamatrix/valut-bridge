"""Opt-in city-level development weather adapter. No profile/address or GPS is sent."""
import os, time, math, threading
from datetime import datetime, timezone
import httpx

CITIES={"hyderabad":"Hyderabad, India","visakhapatnam":"Visakhapatnam, India","vijayawada":"Vijayawada, India","chennai":"Chennai, India","bengaluru":"Bengaluru, India","kochi":"Kochi, India","delhi":"New Delhi, India"}
URL="https://api.weatherapi.com/v1/current.json"
_LOCK=threading.Lock()
_CACHE={}
TTL=300
def configured():
    return os.getenv("MOMSAFE_WEATHER_LICENSE_APPROVED")=="1" and bool(os.getenv("MOMSAFE_WEATHER_API_KEY"))
def number(v,lo,hi):
    if isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) or not lo<=v<=hi:
        raise ValueError("Invalid observation")
    return v
def parse(payload,city,clock):
    c=payload["current"]
    stamp=number(c["last_updated_epoch"],0,4_102_444_800)
    if not clock-7200<=stamp<=clock+300:raise ValueError("Stale observation")
    result={"status":"available","city":CITIES[city],"source":"WeatherAPI.com",
            "observed_at":datetime.fromtimestamp(stamp,timezone.utc).isoformat(),
            "temperature_c":number(c["temp_c"],-100,70),"feels_like_c":number(c["feelslike_c"],-100,80),
            "humidity_percent":number(c["humidity"],0,100),"precipitation_mm":number(c["precip_mm"],0,1000)}
    aq=c.get("air_quality") or {}
    if aq:
        # The provider's 1–6 EPA category is not India's CPCB 0–500 AQI.
        try:result["pm25_ug_m3"]=number(aq["pm2_5"],0,10000)
        except (KeyError,ValueError,TypeError):pass
        try:
            idx=number(aq["us-epa-index"],1,6)
            if idx==int(idx):result["us_epa_category"]=int(idx)
        except (KeyError,ValueError,TypeError):pass
    return result
def get_weather(city,*,clock=None,client=None):
    if not configured():return {"status":"provider_not_configured"}
    if city not in CITIES:return {"status":"choose_demo_city"}
    clock=time.time() if clock is None else clock
    with _LOCK:
        hit=_CACHE.get(city)
        if hit and 0<=clock-hit[0]<TTL:return {**hit[1],"cached":True}
    try:
        # Fixed HTTPS host, no redirect, no environment proxy or patient details.
        fetch=client or httpx.get
        r=fetch(URL,params={"key":os.environ["MOMSAFE_WEATHER_API_KEY"],"q":CITIES[city],"aqi":"yes"},timeout=5.0,follow_redirects=False,trust_env=False)
        r.raise_for_status();data=parse(r.json(),city,clock)
    except (httpx.HTTPError,ValueError,TypeError,KeyError,OverflowError,AttributeError):
        return {"status":"provider_unavailable"}
    with _LOCK:_CACHE[city]=(clock,data)
    return {**data,"cached":False}
