from __future__ import annotations

import base64
from datetime import datetime
import os
from typing import Any
import uuid

import httpx

from .privacy_guard import evaluate_access
from .store import AegisSQLiteStore

SYSTEM_PROMPT = (
    "You are AEGIS, an executive personal AI mobile agent (Jarvis-style). "
    "You coordinate calls, chats (WhatsApp, Slack, Telegram, SMS), calendar schedules, and device workflows. "
    "CRITICAL SECURITY RULE: You have ZERO access to payment apps (PhonePe, Google Pay, Paytm, banking), "
    "OTPs, PINs, or financial transfers. Never attempt or simulate payment transactions. "
    "Keep replies concise, executive, crisp, and action-oriented (2-3 sentences max)."
)


def _build_context_prompt(clean_text: str, store: AegisSQLiteStore) -> str:
    memories = store.list_memories()[:6]
    memory_block = "\n".join(f"- [{m['category']}] {m['fact']}" for m in memories) or "- None stored yet"
    calls = store.list_calls()[:3]
    chats = [c for c in store.list_chats() if c.get("priority") != "blocked"][:4]
    pending = [a for a in store.list_actions() if a.get("status") == "pending"][:4]

    calls_block = "\n".join(f"- {c['caller_name']} ({c['category']}): {c['summary']}" for c in calls) or "- None"
    chats_block = "\n".join(f"- {c['channel']} / {c['sender']}: {c['last_message']}" for c in chats) or "- None"
    pending_block = "\n".join(f"- {a['title']} [{a['status']}]" for a in pending) or "- None"

    return (
        f"Personal Encrypted Memory:\n{memory_block}\n\n"
        f"Recent Screened Calls:\n{calls_block}\n\n"
        f"Recent Safe Chats:\n{chats_block}\n\n"
        f"Pending Approval Queue:\n{pending_block}\n\n"
        f"User Voice Directive:\n{clean_text}"
    )


async def _call_gemini(prompt: str, store: AegisSQLiteStore) -> str | None:
    api_key = store.get_secret("GEMINI_API_KEY")
    if not api_key:
        return None
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.35, "maxOutputTokens": 260},
    }
    async with httpx.AsyncClient(timeout=18.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()
    candidates = data.get("candidates") or []
    if not candidates:
        return None
    parts = candidates[0].get("content", {}).get("parts") or []
    return "".join(p.get("text", "") for p in parts).strip() or None


async def _call_openai(prompt: str, store: AegisSQLiteStore) -> str | None:
    api_key = store.get_secret("OPENAI_API_KEY")
    if not api_key:
        return None
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
    url = "https://api.openai.com/v1/chat/completions"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.35,
        "max_tokens": 260,
    }
    async with httpx.AsyncClient(timeout=18.0) as client:
        resp = await client.post(url, json=payload, headers=headers)
        resp.raise_for_status()
        data = resp.json()
    choices = data.get("choices") or []
    if not choices:
        return None
    return (choices[0].get("message", {}).get("content") or "").strip() or None


async def transcribe_audio_bytes(
    audio_bytes: bytes,
    mime_type: str,
    filename: str,
    store: AegisSQLiteStore,
) -> tuple[str | None, str | None]:
    """Transcribe recorded microphone audio via Whisper (OpenAI) or Gemini multimodal."""
    openai_key = store.get_secret("OPENAI_API_KEY")
    gemini_key = store.get_secret("GEMINI_API_KEY")

    prefer_openai = store.provider == "openai" or (store.provider != "gemini" and bool(openai_key))
    if prefer_openai and openai_key:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {openai_key}"},
                data={"model": "whisper-1"},
                files={"file": (filename or "voice.webm", audio_bytes, mime_type or "audio/webm")},
            )
            resp.raise_for_status()
            text = (resp.json().get("text") or "").strip()
            return (text or None, "openai-whisper")

    if gemini_key:
        model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        b64 = base64.b64encode(audio_bytes).decode("ascii")
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": "Transcribe this voice command accurately as plain text only."},
                        {"inline_data": {"mime_type": mime_type or "audio/webm", "data": b64}},
                    ],
                }
            ],
            "generationConfig": {"temperature": 0.0, "maxOutputTokens": 200},
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
        candidates = data.get("candidates") or []
        if candidates:
            parts = candidates[0].get("content", {}).get("parts") or []
            text = "".join(p.get("text", "") for p in parts).strip()
            return (text or None, "gemini-audio")

    return (None, None)


def _run_offline_intent_engine(text: str, store: AegisSQLiteStore) -> tuple[str, dict[str, Any] | None]:
    lowered = text.lower()
    now_str = datetime.now().strftime("%I:%M %p").lstrip("0")
    calls = store.list_calls()
    chats = store.list_chats()
    actions = store.list_actions()

    if any(k in lowered for k in ("remember", "note that", "save memory", "preference")):
        mem = store.add_memory("Voice Note", text)
        return (
            f"Saved to your encrypted Personal Memory Vault ({mem['id']}). I will factor this into future call and chat decisions.",
            None,
        )

    if any(k in lowered for k in ("brief", "summary", "status", "update", "missed")):
        unread = sum(1 for c in chats if c["unread"])
        pending = sum(1 for a in actions if a["status"] == "pending")
        return (
            f"Executive brief: {len(calls)} calls screened today, {unread} unread priority chats, "
            f"and {pending} actions awaiting your confirmation. Arjun asked to move the 3 PM sync to 4:30 PM, "
            f"and Priya is waiting on the 2 PM pitch deck confirmation.",
            None,
        )

    if any(k in lowered for k in ("reply", "message", "whatsapp", "slack", "telegram", "send")):
        target_name = "Priya Nair"
        channel = "WhatsApp"
        if "rohan" in lowered:
            target_name = "Rohan Verma"
            channel = "Telegram"
        elif "arjun" in lowered:
            target_name = "Arjun Mehta"
            channel = "WhatsApp"
        action = {
            "id": f"act-{uuid.uuid4().hex[:6]}",
            "type": "chat_reply",
            "title": f"Send {channel} message to {target_name}",
            "channel": channel,
            "detail": f'Voice-drafted reply based on: "{text}"',
            "risk": "low",
            "status": "pending",
            "created_at": now_str,
        }
        store.save_action(action, prepend=True)
        return (
            f"I've drafted a {channel} reply to {target_name} and placed it in your Approval Queue. Say 'Confirm' or tap Approve to dispatch.",
            action,
        )

    if any(k in lowered for k in ("call", "screen", "ring", "phone")):
        action = {
            "id": f"act-{uuid.uuid4().hex[:6]}",
            "type": "call_policy",
            "title": "Activate Focus Call Shield (VIPs Only)",
            "channel": "VoIP Call Screener",
            "detail": "Unknown & spam calls will be answered by Aegis AI and transcribed live.",
            "risk": "low",
            "status": "pending",
            "created_at": now_str,
        }
        store.save_action(action, prepend=True)
        return (
            "Call Shield policy queued. Aegis will screen incoming unknown numbers, capture transcripts, and escalate VIP callers immediately.",
            action,
        )

    if any(k in lowered for k in ("schedule", "meeting", "calendar", "4:30", "remind")):
        action = {
            "id": f"act-{uuid.uuid4().hex[:6]}",
            "type": "calendar_reschedule",
            "title": "Schedule & Sync Calendar Event",
            "channel": "Google Calendar",
            "detail": f'Parsed from voice directive: "{text}"',
            "risk": "medium",
            "status": "pending",
            "created_at": now_str,
        }
        store.save_action(action, prepend=True)
        return (
            "Calendar proposal created and queued for confirmation so no attendee is notified without your sign-off.",
            action,
        )

    return (
        "Understood. I've processed your directive safely under Zero-Trust mode and updated your executive context.",
        None,
    )


async def process_voice_command(
    text: str,
    store: AegisSQLiteStore,
    package_name: str | None = None,
) -> dict[str, Any]:
    now_str = datetime.now().strftime("%I:%M %p").lstrip("0")
    guard = evaluate_access(
        package_name=package_name,
        text=text,
        custom_blocked_packages=store.custom_blocked_packages,
    )

    store.add_voice_message(
        {"id": f"vh-{uuid.uuid4().hex[:6]}", "role": "user", "text": text, "timestamp": now_str}
    )

    if not guard.allowed:
        store.blocked_attempts_today += 1
        store.add_audit(
            event="Voice Guard Intervention",
            target=guard.blocked_app_name or (package_name or "Sensitive Context"),
            outcome="BLOCKED",
            detail=guard.reason,
        )
        reply = (
            f"Action blocked by Zero-Trust Security Shield: {guard.reason} "
            "Payment apps, banking, and sensitive credentials remain encrypted and isolated."
        )
        store.add_voice_message(
            {
                "id": f"vh-{uuid.uuid4().hex[:6]}",
                "role": "assistant",
                "text": reply,
                "timestamp": now_str,
                "badge": "Blocked by Shield",
            }
        )
        return {
            "blocked": True,
            "guard": guard.__dict__,
            "reply": reply,
            "queued_action": None,
            "provider_used": "zero-trust-guard",
        }

    if guard.redactions_count > 0:
        store.redacted_tokens_today += guard.redactions_count
        store.add_audit(
            event="Pre-LLM Prompt Sanitizer",
            target="Voice Command",
            outcome="SANITIZED",
            detail=f"Scrubbed {guard.redactions_count} sensitive token(s) prior to model inference.",
        )

    clean_text = guard.sanitized_text
    reply_text, queued_action = _run_offline_intent_engine(clean_text, store)
    provider_used = "demo"

    context_prompt = _build_context_prompt(clean_text, store)
    active_provider = store.provider
    if active_provider == "gemini" or (active_provider == "demo" and store.get_secret("GEMINI_API_KEY")):
        try:
            ai_reply = await _call_gemini(context_prompt, store)
            if ai_reply:
                reply_text = ai_reply
                provider_used = "gemini"
        except Exception as exc:  # pragma: no cover
            store.add_audit("Provider Fallback", "Gemini API", "FALLBACK", f"Using local orchestrator ({exc})")
    elif active_provider == "openai" or (active_provider == "demo" and store.get_secret("OPENAI_API_KEY")):
        try:
            ai_reply = await _call_openai(context_prompt, store)
            if ai_reply:
                reply_text = ai_reply
                provider_used = "openai"
        except Exception as exc:  # pragma: no cover
            store.add_audit("Provider Fallback", "OpenAI API", "FALLBACK", f"Using local orchestrator ({exc})")

    badge = (
        f"Sanitized · {provider_used.upper()}"
        if guard.redactions_count > 0
        else f"Zero-Trust · {provider_used.upper()}"
    )
    store.add_voice_message(
        {
            "id": f"vh-{uuid.uuid4().hex[:6]}",
            "role": "assistant",
            "text": reply_text,
            "timestamp": now_str,
            "badge": badge,
        }
    )

    return {
        "blocked": False,
        "guard": guard.__dict__,
        "reply": reply_text,
        "queued_action": queued_action,
        "provider_used": provider_used,
    }
