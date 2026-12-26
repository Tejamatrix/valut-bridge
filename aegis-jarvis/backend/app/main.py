from __future__ import annotations

from datetime import datetime
from typing import Literal
import uuid

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Response, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .ai_orchestrator import process_voice_command, transcribe_audio_bytes
from .privacy_guard import evaluate_access
from .store import SUPPORTED_SECRET_KEYS, store

load_dotenv()

app = FastAPI(
    title="AEGIS OS — Executive Voice & Zero-Trust Agent API",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LiveConnectionManager:
    def __init__(self) -> None:
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast_dashboard(self) -> None:
        if not self.active:
            return
        payload = {"type": "dashboard_sync", "dashboard": store.get_dashboard()}
        stale: list[WebSocket] = []
        for ws in list(self.active):
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)


ws_manager = LiveConnectionManager()


class VoiceCommandRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)
    package_name: str | None = None


class SimulateCallRequest(BaseModel):
    caller_name: str = "Vikram Rao"
    caller_number: str = "+91 99001 44810"
    category: Literal["VIP Client", "Delivery", "Unknown", "Spam"] = "Unknown"
    transcript_reason: str = "Calling regarding tomorrow's product launch walkthrough."


class ChatReplyRequest(BaseModel):
    reply_text: str = Field(..., min_length=1, max_length=1000)


class ResolveActionRequest(BaseModel):
    decision: Literal["approved", "rejected"]


class SecurityTestRequest(BaseModel):
    package_name: str | None = None
    text: str = ""
    flag_secure: bool = False
    has_password_field: bool = False


class CustomBlockRequest(BaseModel):
    package_name: str = Field(..., min_length=3, max_length=120)


class ProviderSettingsRequest(BaseModel):
    provider: Literal["demo", "gemini", "openai"] | None = None
    autonomy_mode: Literal["brief_only", "confirm_outbound", "auto_low_risk"] | None = None
    wake_word_enabled: bool | None = None
    call_screening_enabled: bool | None = None


class VaultSecretsRequest(BaseModel):
    secrets: dict[str, str]


class MemoryCreateRequest(BaseModel):
    category: str = Field(default="Preference", min_length=1, max_length=40)
    fact: str = Field(..., min_length=2, max_length=500)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "aegis-os-backend", "provider": store.provider}


@app.get("/api/dashboard")
def get_dashboard() -> dict:
    return store.get_dashboard()


@app.websocket("/ws/live")
async def websocket_live(ws: WebSocket) -> None:
    await ws_manager.connect(ws)
    try:
        await ws.send_json({"type": "dashboard_sync", "dashboard": store.get_dashboard()})
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(ws)


@app.post("/api/voice/command")
async def voice_command(payload: VoiceCommandRequest) -> dict:
    result = await process_voice_command(
        text=payload.text,
        store=store,
        package_name=payload.package_name,
    )
    await ws_manager.broadcast_dashboard()
    return {"result": result, "dashboard": store.get_dashboard()}


@app.post("/api/voice/audio")
async def voice_audio_upload(file: UploadFile = File(...)) -> dict:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty audio recording received.")

    transcript, stt_engine = await transcribe_audio_bytes(
        audio_bytes=raw,
        mime_type=file.content_type or "audio/webm",
        filename=file.filename or "voice.webm",
        store=store,
    )
    if not transcript:
        raise HTTPException(
            status_code=422,
            detail="No GEMINI_API_KEY or OPENAI_API_KEY configured in Vault to transcribe audio. Add a key in Vault or type/dictate your command.",
        )

    result = await process_voice_command(text=transcript, store=store)
    result["transcript"] = transcript
    result["stt_engine"] = stt_engine
    await ws_manager.broadcast_dashboard()
    return {"result": result, "dashboard": store.get_dashboard()}


@app.post("/api/calls/simulate")
async def simulate_incoming_call(payload: SimulateCallRequest) -> dict:
    now_str = datetime.now().strftime("%I:%M %p").lstrip("0")
    status = "blocked" if payload.category == "Spam" else "screened"
    ai_line = (
        "No promotional calls are accepted. Disconnecting."
        if payload.category == "Spam"
        else f"Got it, {payload.caller_name}. I've summarized your reason and notified Karthik."
    )
    new_call = {
        "id": f"call-{uuid.uuid4().hex[:6]}",
        "caller_name": payload.caller_name,
        "caller_number": payload.caller_number,
        "category": payload.category,
        "status": status,
        "duration_sec": 12 if status == "blocked" else 34,
        "timestamp": now_str,
        "summary": payload.transcript_reason,
        "ai_action_taken": "Auto-terminated spam caller." if status == "blocked" else "Screened via VoIP bridge & summarized.",
        "transcript": [
            {"speaker": "Aegis AI", "text": "Hello, Aegis screening assistant speaking. Who's calling and how can I assist?"},
            {"speaker": payload.caller_name, "text": payload.transcript_reason},
            {"speaker": "Aegis AI", "text": ai_line},
        ],
    }
    store.add_call(new_call)
    store.add_audit(
        event="Live Call Screened",
        target=f"{payload.caller_name} ({payload.category})",
        outcome=status.upper(),
        detail=payload.transcript_reason,
    )
    await ws_manager.broadcast_dashboard()
    return {"call": new_call, "dashboard": store.get_dashboard()}


@app.post("/api/chats/{chat_id}/reply")
async def send_chat_reply(chat_id: str, payload: ChatReplyRequest) -> dict:
    target = store.get_chat(chat_id)
    if not target:
        raise HTTPException(status_code=404, detail="Chat thread not found")

    guard = evaluate_access(
        package_name=target.get("package_name"),
        text=payload.reply_text,
        custom_blocked_packages=store.custom_blocked_packages,
    )
    if not guard.allowed:
        store.blocked_attempts_today += 1
        store.add_audit("Chat Reply Blocked", target["sender"], "BLOCKED", guard.reason)
        await ws_manager.broadcast_dashboard()
        raise HTTPException(status_code=403, detail=guard.reason)

    target["unread"] = False
    target["last_message"] = f"You (via Aegis): {guard.sanitized_text}"
    target["suggested_reply"] = None
    target["timestamp"] = datetime.now().strftime("%I:%M %p").lstrip("0")
    store.save_chat(target)
    store.add_audit(
        event="Chat Reply Dispatched",
        target=f"{target['channel']} · {target['sender']}",
        outcome="SENT",
        detail="Confirmed by user and dispatched via notification reply bridge.",
    )
    await ws_manager.broadcast_dashboard()
    return {"chat": target, "dashboard": store.get_dashboard()}


@app.post("/api/actions/{action_id}/resolve")
async def resolve_action(action_id: str, payload: ResolveActionRequest) -> dict:
    target = store.get_action(action_id)
    if not target:
        raise HTTPException(status_code=404, detail="Action item not found")

    target["status"] = payload.decision
    store.save_action(target)
    store.add_audit(
        event="Action Queue Decision",
        target=target["title"],
        outcome=payload.decision.upper(),
        detail=f"User {payload.decision} action via Command Center.",
    )
    await ws_manager.broadcast_dashboard()
    return {"action": target, "dashboard": store.get_dashboard()}


@app.post("/api/security/test-guard")
async def test_security_guard(payload: SecurityTestRequest) -> dict:
    guard = evaluate_access(
        package_name=payload.package_name,
        text=payload.text,
        flag_secure=payload.flag_secure,
        has_password_field=payload.has_password_field,
        custom_blocked_packages=store.custom_blocked_packages,
    )
    if not guard.allowed:
        store.blocked_attempts_today += 1
        store.add_audit(
            event="Zero-Trust Shield Triggered",
            target=guard.blocked_app_name or (payload.package_name or "Protected Payload"),
            outcome="BLOCKED",
            detail=guard.reason,
        )
    elif guard.redactions_count > 0:
        store.redacted_tokens_today += guard.redactions_count
        store.add_audit(
            event="Pre-LLM Guard Sanitization",
            target=payload.package_name or "Text Stream",
            outcome="SANITIZED",
            detail=guard.reason,
        )
    await ws_manager.broadcast_dashboard()
    return {"guard": guard.__dict__, "dashboard": store.get_dashboard()}


@app.post("/api/security/blocklist")
async def add_blocked_package(payload: CustomBlockRequest) -> dict:
    pkg = payload.package_name.strip().lower()
    store.add_custom_blocked_package(pkg)
    store.add_audit("Custom Security Rule Added", pkg, "LOCKED", "Added to local zero-trust package blocklist.")
    await ws_manager.broadcast_dashboard()
    return {"dashboard": store.get_dashboard()}


@app.post("/api/vault/secrets")
async def save_vault_secrets(payload: VaultSecretsRequest) -> dict:
    updated: list[str] = []
    for name, value in payload.secrets.items():
        if name not in SUPPORTED_SECRET_KEYS:
            raise HTTPException(status_code=400, detail=f"Unsupported secret key: {name}")
        store.set_secret(name, value)
        updated.append(name)

    store.add_audit(
        event="Encrypted Key Vault Updated",
        target=", ".join(updated) or "Vault",
        outcome="ENCRYPTED",
        detail="API credentials encrypted with Fernet AES-128-CBC + HMAC-SHA256 in SQLite vault.",
    )
    await ws_manager.broadcast_dashboard()
    return {"secrets_status": store.get_secret_status(), "dashboard": store.get_dashboard()}


@app.post("/api/memory")
async def create_memory(payload: MemoryCreateRequest) -> dict:
    guard = evaluate_access(text=payload.fact, custom_blocked_packages=store.custom_blocked_packages)
    if not guard.allowed:
        raise HTTPException(status_code=403, detail=guard.reason)
    mem = store.add_memory(payload.category, guard.sanitized_text)
    store.add_audit("Personal Memory Encrypted", mem["category"], "STORED", "Saved encrypted memory node.")
    await ws_manager.broadcast_dashboard()
    return {"memory": mem, "dashboard": store.get_dashboard()}


@app.delete("/api/memory/{memory_id}")
async def remove_memory(memory_id: str) -> dict:
    deleted = store.delete_memory(memory_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Memory item not found")
    store.add_audit("Personal Memory Purged", memory_id, "DELETED", "User purged personal memory node.")
    await ws_manager.broadcast_dashboard()
    return {"dashboard": store.get_dashboard()}


@app.post("/api/settings")
async def update_settings(payload: ProviderSettingsRequest) -> dict:
    if payload.provider is not None:
        store.provider = payload.provider
    if payload.autonomy_mode is not None:
        store.autonomy_mode = payload.autonomy_mode
    if payload.wake_word_enabled is not None:
        store.wake_word_enabled = payload.wake_word_enabled
    if payload.call_screening_enabled is not None:
        store.call_screening_enabled = payload.call_screening_enabled
    store.add_audit(
        event="Policy Updated",
        target=f"Provider={store.provider}, Mode={store.autonomy_mode}",
        outcome="APPLIED",
        detail="Executive agent policy persisted to SQLite.",
    )
    await ws_manager.broadcast_dashboard()
    return {"dashboard": store.get_dashboard()}


@app.post("/api/twilio/voice")
def twilio_voice_webhook() -> Response:
    """Ready-to-connect TwiML webhook for real VoIP call forwarding."""
    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        "<Response>"
        '<Say voice="Polly.Matthew-Neural">'
        "Hello. You have reached Aegis, the personal executive assistant. "
        "Please state your name and the purpose of your call after the tone."
        "</Say>"
        '<Record maxLength="45" playBeep="true" />'
        "</Response>"
    )
    return Response(content=twiml, media_type="application/xml")
