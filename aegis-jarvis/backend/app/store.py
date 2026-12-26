from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import threading
from typing import Any
import uuid

from .crypto_vault import CryptoVault
from .privacy_guard import IMMUTABLE_BLOCKED_PACKAGES

SUPPORTED_SECRET_KEYS = (
    "GEMINI_API_KEY",
    "OPENAI_API_KEY",
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_PHONE_NUMBER",
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _now_label() -> str:
    return datetime.now().strftime("%I:%M %p").lstrip("0")


class AegisSQLiteStore:
    """Persistent SQLite + Fernet-encrypted state store for AEGIS OS."""

    def __init__(self, db_path: Path | None = None, vault: CryptoVault | None = None) -> None:
        default_db = Path(__file__).resolve().parent.parent / "data" / "aegis.db"
        env_db = os.getenv("AEGIS_DB_PATH", "").strip()
        self.db_path = Path(env_db) if env_db else (db_path or default_db)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

        self.vault = vault or CryptoVault(key_path=self.db_path.parent / ".master.key")
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()
        self._seed_if_empty()

    def _init_schema(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            cur.executescript(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS encrypted_secrets (
                    name TEXT PRIMARY KEY,
                    ciphertext TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS calls (
                    id TEXT PRIMARY KEY,
                    seq INTEGER NOT NULL,
                    data_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS chats (
                    id TEXT PRIMARY KEY,
                    seq INTEGER NOT NULL,
                    data_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS pending_actions (
                    id TEXT PRIMARY KEY,
                    seq INTEGER NOT NULL,
                    data_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id TEXT PRIMARY KEY,
                    seq INTEGER NOT NULL,
                    data_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS voice_history (
                    id TEXT PRIMARY KEY,
                    seq INTEGER NOT NULL,
                    data_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS blocked_packages (
                    package_name TEXT PRIMARY KEY
                );
                CREATE TABLE IF NOT EXISTS personal_memory (
                    id TEXT PRIMARY KEY,
                    category TEXT NOT NULL,
                    ciphertext TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            self._conn.commit()

    def _get_setting(self, key: str, default: str) -> str:
        with self._lock:
            row = self._conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
            return row["value"] if row else default

    def _set_setting(self, key: str, value: str) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT INTO settings(key, value) VALUES(?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (key, value),
            )
            self._conn.commit()

    @property
    def provider(self) -> str:
        return self._get_setting("provider", os.getenv("AEGIS_PROVIDER", "demo"))

    @provider.setter
    def provider(self, val: str) -> None:
        self._set_setting("provider", val)

    @property
    def voice_persona(self) -> str:
        return self._get_setting("voice_persona", "Aegis Executive (Calm & Direct)")

    @property
    def autonomy_mode(self) -> str:
        return self._get_setting("autonomy_mode", "confirm_outbound")

    @autonomy_mode.setter
    def autonomy_mode(self, val: str) -> None:
        self._set_setting("autonomy_mode", val)

    @property
    def wake_word_enabled(self) -> bool:
        return self._get_setting("wake_word_enabled", "1") == "1"

    @wake_word_enabled.setter
    def wake_word_enabled(self, val: bool) -> None:
        self._set_setting("wake_word_enabled", "1" if val else "0")

    @property
    def call_screening_enabled(self) -> bool:
        return self._get_setting("call_screening_enabled", "1") == "1"

    @call_screening_enabled.setter
    def call_screening_enabled(self, val: bool) -> None:
        self._set_setting("call_screening_enabled", "1" if val else "0")

    @property
    def redacted_tokens_today(self) -> int:
        return int(self._get_setting("redacted_tokens_today", "14"))

    @redacted_tokens_today.setter
    def redacted_tokens_today(self, val: int) -> None:
        self._set_setting("redacted_tokens_today", str(val))

    @property
    def blocked_attempts_today(self) -> int:
        return int(self._get_setting("blocked_attempts_today", "3"))

    @blocked_attempts_today.setter
    def blocked_attempts_today(self, val: int) -> None:
        self._set_setting("blocked_attempts_today", str(val))

    @property
    def custom_blocked_packages(self) -> list[str]:
        with self._lock:
            rows = self._conn.execute("SELECT package_name FROM blocked_packages ORDER BY package_name").fetchall()
            return [r["package_name"] for r in rows]

    def add_custom_blocked_package(self, pkg: str) -> None:
        norm = pkg.strip().lower()
        if not norm:
            return
        with self._lock:
            self._conn.execute("INSERT OR IGNORE INTO blocked_packages(package_name) VALUES(?)", (norm,))
            self._conn.commit()

    def _next_seq(self, table: str, descending_insert: bool = False) -> int:
        with self._lock:
            if descending_insert:
                row = self._conn.execute(f"SELECT COALESCE(MIN(seq), 1000) AS m FROM {table}").fetchone()
                return int(row["m"]) - 1
            row = self._conn.execute(f"SELECT COALESCE(MAX(seq), 0) AS m FROM {table}").fetchone()
            return int(row["m"]) + 1

    def _read_items(self, table: str, limit: int | None = None) -> list[dict[str, Any]]:
        with self._lock:
            q = f"SELECT data_json FROM {table} ORDER BY seq ASC"
            if limit:
                q += f" LIMIT {int(limit)}"
            rows = self._conn.execute(q).fetchall()
            return [json.loads(r["data_json"]) for r in rows]

    def _upsert_item(self, table: str, item: dict[str, Any], prepend: bool = False) -> None:
        with self._lock:
            existing = self._conn.execute(f"SELECT seq FROM {table} WHERE id = ?", (item["id"],)).fetchone()
            seq = int(existing["seq"]) if existing else self._next_seq(table, descending_insert=prepend)
            self._conn.execute(
                f"INSERT INTO {table}(id, seq, data_json) VALUES(?, ?, ?) "
                "ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json",
                (item["id"], seq, json.dumps(item)),
            )
            self._conn.commit()

    # Secret Vault API
    def set_secret(self, name: str, raw_value: str) -> None:
        if name not in SUPPORTED_SECRET_KEYS:
            raise ValueError(f"Unsupported secret key: {name}")
        with self._lock:
            cleaned = raw_value.strip()
            if not cleaned:
                self._conn.execute("DELETE FROM encrypted_secrets WHERE name = ?", (name,))
            else:
                ct = self.vault.encrypt(cleaned)
                self._conn.execute(
                    "INSERT INTO encrypted_secrets(name, ciphertext, updated_at) VALUES(?, ?, ?) "
                    "ON CONFLICT(name) DO UPDATE SET ciphertext = excluded.ciphertext, updated_at = excluded.updated_at",
                    (name, ct, _now_iso()),
                )
            self._conn.commit()

    def get_secret(self, name: str) -> str:
        with self._lock:
            row = self._conn.execute(
                "SELECT ciphertext FROM encrypted_secrets WHERE name = ?", (name,)
            ).fetchone()
            if row:
                decrypted = self.vault.decrypt(row["ciphertext"])
                if decrypted:
                    return decrypted
        return os.getenv(name, "").strip()

    def get_secret_status(self) -> dict[str, dict[str, Any]]:
        status: dict[str, dict[str, Any]] = {}
        for name in SUPPORTED_SECRET_KEYS:
            val = self.get_secret(name)
            status[name] = {
                "configured": bool(val),
                "masked": self.vault.mask(val) if val else "",
            }
        return status

    # Personal Encrypted Memory API
    def add_memory(self, category: str, fact: str) -> dict[str, Any]:
        entry_id = f"mem-{uuid.uuid4().hex[:6]}"
        created_at = _now_label()
        ct = self.vault.encrypt(fact.strip())
        with self._lock:
            self._conn.execute(
                "INSERT INTO personal_memory(id, category, ciphertext, created_at) VALUES(?, ?, ?, ?)",
                (entry_id, category.strip() or "Preference", ct, created_at),
            )
            self._conn.commit()
        return {"id": entry_id, "category": category, "fact": fact.strip(), "created_at": created_at}

    def list_memories(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, category, ciphertext, created_at FROM personal_memory ORDER BY rowid DESC"
            ).fetchall()
        items: list[dict[str, Any]] = []
        for r in rows:
            fact = self.vault.decrypt(r["ciphertext"])
            if fact:
                items.append(
                    {
                        "id": r["id"],
                        "category": r["category"],
                        "fact": fact,
                        "created_at": r["created_at"],
                    }
                )
        return items

    def delete_memory(self, memory_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM personal_memory WHERE id = ?", (memory_id,))
            self._conn.commit()
            return cur.rowcount > 0

    # Domain operations
    def list_calls(self) -> list[dict[str, Any]]:
        return self._read_items("calls")

    def add_call(self, call: dict[str, Any]) -> None:
        self._upsert_item("calls", call, prepend=True)

    def list_chats(self) -> list[dict[str, Any]]:
        return self._read_items("chats")

    def get_chat(self, chat_id: str) -> dict[str, Any] | None:
        return next((c for c in self.list_chats() if c["id"] == chat_id), None)

    def save_chat(self, chat: dict[str, Any]) -> None:
        self._upsert_item("chats", chat, prepend=False)

    def list_actions(self) -> list[dict[str, Any]]:
        return self._read_items("pending_actions")

    def get_action(self, action_id: str) -> dict[str, Any] | None:
        return next((a for a in self.list_actions() if a["id"] == action_id), None)

    def save_action(self, action: dict[str, Any], prepend: bool = False) -> None:
        self._upsert_item("pending_actions", action, prepend=prepend)

    def add_voice_message(self, msg: dict[str, Any]) -> None:
        self._upsert_item("voice_history", msg, prepend=False)

    def list_voice_history(self, limit: int = 20) -> list[dict[str, Any]]:
        items = self._read_items("voice_history")
        return items[-limit:]

    def add_audit(self, event: str, target: str, outcome: str, detail: str) -> dict[str, Any]:
        entry = {
            "id": f"log-{uuid.uuid4().hex[:6]}",
            "timestamp": _now_label(),
            "event": event,
            "target": target,
            "outcome": outcome,
            "detail": detail,
            "iso": _now_iso(),
        }
        self._upsert_item("audit_logs", entry, prepend=True)
        return entry

    def get_dashboard(self) -> dict[str, Any]:
        calls = self.list_calls()
        chats = self.list_chats()
        actions = self.list_actions()
        audit_logs = self._read_items("audit_logs", limit=25)
        memories = self.list_memories()

        blocked_catalog = [
            {"package_name": pkg, **meta, "immutable": True}
            for pkg, meta in IMMUTABLE_BLOCKED_PACKAGES.items()
        ]
        for pkg in self.custom_blocked_packages:
            if pkg not in IMMUTABLE_BLOCKED_PACKAGES:
                blocked_catalog.append(
                    {"package_name": pkg, "name": pkg, "category": "Custom Policy", "immutable": False}
                )

        return {
            "agent": {
                "name": "AEGIS OS",
                "status": "armed",
                "provider": self.provider,
                "voice_persona": self.voice_persona,
                "autonomy_mode": self.autonomy_mode,
                "wake_word_enabled": self.wake_word_enabled,
                "call_screening_enabled": self.call_screening_enabled,
            },
            "metrics": {
                "calls_screened": len(calls),
                "unread_priority_chats": sum(1 for c in chats if c["unread"]),
                "pending_approvals": sum(1 for a in actions if a["status"] == "pending"),
                "blocked_financial_attempts": self.blocked_attempts_today,
                "redacted_tokens_today": self.redacted_tokens_today,
            },
            "calls": calls,
            "chats": chats,
            "pending_actions": actions,
            "audit_logs": audit_logs,
            "blocked_packages": blocked_catalog,
            "voice_history": self.list_voice_history(16),
            "secrets_status": self.get_secret_status(),
            "memories": memories,
        }

    def _seed_if_empty(self) -> None:
        with self._lock:
            count = self._conn.execute("SELECT COUNT(*) AS c FROM calls").fetchone()["c"]
            if count > 0:
                return

        self.add_custom_blocked_package("com.zerodha.kite3")

        seed_calls = [
            {
                "id": "call-101",
                "caller_name": "Arjun Mehta",
                "caller_number": "+91 98204 11490",
                "category": "VIP Client",
                "status": "screened",
                "duration_sec": 42,
                "timestamp": "10:14 AM",
                "summary": "Requested moving the Q4 Architecture Sync from 3:00 PM to 4:30 PM today.",
                "ai_action_taken": "Held politely, logged schedule change request, queued calendar update.",
                "transcript": [
                    {"speaker": "Aegis AI", "text": "Hello, you've reached Aegis on behalf of Karthik. Who is calling and how can I help?"},
                    {"speaker": "Arjun Mehta", "text": "Hi, Arjun here. Can we push our 3 PM architecture sync to 4:30 PM today?"},
                    {"speaker": "Aegis AI", "text": "Got it, Arjun. I've noted 4:30 PM and flagged it for immediate confirmation."},
                ],
            },
            {
                "id": "call-102",
                "caller_name": "BlueDart Express",
                "caller_number": "+91 80455 29100",
                "category": "Delivery",
                "status": "handled",
                "duration_sec": 28,
                "timestamp": "09:41 AM",
                "summary": "Courier arriving at main gate in 15 mins; asked to leave parcel with security.",
                "ai_action_taken": "Provided gate drop-off instructions; OTP never requested or shared.",
                "transcript": [
                    {"speaker": "Aegis AI", "text": "Aegis assistant speaking. Is this a delivery or appointment?"},
                    {"speaker": "BlueDart Express", "text": "Delivery for Karthik, arriving at the gate shortly."},
                    {"speaker": "Aegis AI", "text": "Please leave it at Reception Desk B. Thank you."},
                ],
            },
            {
                "id": "call-103",
                "caller_name": "Unknown Telemarketer",
                "caller_number": "+91 14090 88212",
                "category": "Spam",
                "status": "blocked",
                "duration_sec": 9,
                "timestamp": "09:05 AM",
                "summary": "Automated loan promotion detected within 4 seconds.",
                "ai_action_taken": "Politely terminated call and added prefix to spam watch.",
                "transcript": [
                    {"speaker": "Aegis AI", "text": "Please state your name and purpose for calling."},
                    {"speaker": "Caller", "text": "Congratulations! You are pre-approved for an instant personal loan..."},
                    {"speaker": "Aegis AI", "text": "No promotional calls are accepted. Goodbye."},
                ],
            },
        ]
        for c in reversed(seed_calls):
            self.add_call(c)

        seed_chats = [
            {
                "id": "chat-201",
                "channel": "WhatsApp",
                "sender": "Priya Nair",
                "avatar_initials": "PN",
                "unread": True,
                "priority": "high",
                "timestamp": "10:21 AM",
                "last_message": "Hey, did you review the enterprise pitch deck? Investor call starts at 2 PM.",
                "ai_summary": "Needs confirmation on pitch deck review before 2:00 PM investor call.",
                "suggested_reply": "Yes, reviewed and added two slides on Zero-Trust security. Ready for 2 PM!",
                "package_name": "com.whatsapp",
            },
            {
                "id": "chat-202",
                "channel": "Slack",
                "sender": "DevOps #prod-alerts",
                "avatar_initials": "DO",
                "unread": True,
                "priority": "medium",
                "timestamp": "10:08 AM",
                "last_message": "API Gateway p95 latency normalized to 48ms after autoscaler scale-out.",
                "ai_summary": "Production latency alert resolved automatically; no action required.",
                "suggested_reply": "Acknowledged — thanks for the quick confirmation.",
                "package_name": "com.slack",
            },
            {
                "id": "chat-203",
                "channel": "Telegram",
                "sender": "Rohan Verma",
                "avatar_initials": "RV",
                "unread": False,
                "priority": "low",
                "timestamp": "09:30 AM",
                "last_message": "Let's grab coffee near Indiranagar around 6:30 PM if you wrap up early.",
                "ai_summary": "Casual evening meetup suggestion at 6:30 PM.",
                "suggested_reply": "Sounds great, I'll confirm once my 4:30 PM sync wraps up.",
                "package_name": "org.telegram.messenger",
            },
            {
                "id": "chat-204",
                "channel": "SMS",
                "sender": "HDFC-BANK (Sanitized)",
                "avatar_initials": "HD",
                "unread": False,
                "priority": "blocked",
                "timestamp": "08:52 AM",
                "last_message": "Your verification [REDACTED-OTP] was auto-scrubbed by Pre-LLM Guard.",
                "ai_summary": "Sensitive financial SMS locked in local enclave; never sent to AI.",
                "suggested_reply": None,
                "package_name": "com.google.android.apps.messaging",
            },
        ]
        for ch in seed_chats:
            self.save_chat(ch)

        seed_actions = [
            {
                "id": "act-301",
                "type": "calendar_reschedule",
                "title": "Move Q4 Architecture Sync to 4:30 PM",
                "channel": "Calendar + WhatsApp",
                "detail": "Triggered by Arjun Mehta's screened call. Will update Google Calendar and notify 3 attendees.",
                "risk": "medium",
                "status": "pending",
                "created_at": "10:15 AM",
            },
            {
                "id": "act-302",
                "type": "chat_reply",
                "title": "Reply to Priya Nair on WhatsApp",
                "channel": "WhatsApp",
                "detail": 'Draft: "Yes, reviewed and added two slides on Zero-Trust security. Ready for 2 PM!"',
                "risk": "low",
                "status": "pending",
                "created_at": "10:22 AM",
            },
        ]
        for act in seed_actions:
            self.save_action(act)

        self.add_audit(
            "Zero-Trust App Lock",
            "Google Pay (com.google.android.apps.nbu.paisa.user)",
            "BLOCKED",
            "FLAG_SECURE & UPI package guard prevented voice injection.",
        )
        self.add_audit(
            "Pre-LLM OTP Scrub",
            "SMS Notification Stream",
            "SANITIZED",
            "Redacted 6-digit OTP token locally before context indexing.",
        )
        self.add_audit(
            "Zero-Trust App Lock",
            "PhonePe (com.phonepe.app)",
            "BLOCKED",
            "Accessibility & screen reader auto-suspended on foreground launch.",
        )

        self.add_voice_message(
            {
                "id": "vh-1",
                "role": "user",
                "text": "Aegis, brief me on missed calls and urgent chats.",
                "timestamp": "10:22 AM",
            }
        )
        self.add_voice_message(
            {
                "id": "vh-2",
                "role": "assistant",
                "text": "You have 1 VIP call from Arjun Mehta asking to move the 3 PM sync to 4:30 PM, and an urgent WhatsApp from Priya about the 2 PM investor deck. Both drafts are queued for your one-tap approval.",
                "timestamp": "10:22 AM",
                "badge": "Zero-Trust Verified",
            }
        )

        self.add_memory("Schedule", "Prefer deep-work blocks before 12:00 PM; route non-VIP calls to Aegis.")
        self.add_memory("Delivery", "Instruct couriers to leave parcels at Reception Desk B without sharing OTPs.")


store = AegisSQLiteStore()
