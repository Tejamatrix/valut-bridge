"""Deterministic reminder states and privacy-minimized calendar export."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from uuid import UUID
IST=ZoneInfo("Asia/Kolkata")
def scheduled(r):
    return datetime.fromisoformat(r["date"]+"T"+r["time"]).replace(tzinfo=IST)
def reminder_view(items,clock=None):
    clock=clock or datetime.now(IST)
    if clock.tzinfo is None:raise ValueError("Timezone required")
    result=[]
    for r in items:
        when=scheduled(r)
        state="completed" if r.get("completed") else "due" if when<=clock else "upcoming"
        result.append({**r,"schedule_status":state})
    result.sort(key=lambda r:(r["date"],r["time"],r["id"]))
    return result
def calendar_file(r,clock=None):
    # Do not include name, title, medicine or symptoms by default, or send to calendar providers.
    uid=str(UUID(r["id"]))
    when=scheduled(r).astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    dt=(clock or datetime.now(timezone.utc)).astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return "\r\n".join(["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MomSafe//Fictional Reminder//EN","CALSCALE:GREGORIAN",
        "BEGIN:VEVENT","UID:"+uid+"@momsafe.local","DTSTAMP:"+dt,"DTSTART:"+when,
        "SUMMARY:MomSafe fictional reminder","CLASS:PRIVATE","TRANSP:TRANSPARENT",
        "DESCRIPTION:Fictional reminder. Confirm dates and times yourself.","BEGIN:VALARM","TRIGGER:-PT10M","ACTION:DISPLAY","DESCRIPTION:MomSafe fictional reminder","END:VALARM","END:VEVENT","END:VCALENDAR",""])
