from pathlib import Path

from fastapi.testclient import TestClient

from app.crypto_vault import CryptoVault
from app.main import app
from app.privacy_guard import evaluate_access, sanitize_sensitive_text
from app.store import AegisSQLiteStore

client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_phonepe_and_gpay_hard_blocked():
    gpay = evaluate_access(package_name="com.google.android.apps.nbu.paisa.user", text="open gpay")
    phonepe = evaluate_access(package_name="com.phonepe.app", text="check balance")
    assert gpay.allowed is False
    assert gpay.risk_level == "blocked"
    assert phonepe.allowed is False
    assert phonepe.risk_level == "blocked"


def test_otp_and_upi_sanitization():
    cleaned, count = sanitize_sensitive_text("Your OTP is 492810 and send to karthik@okaxis")
    assert "[REDACTED-OTP]" in cleaned
    assert "[REDACTED-UPI-ID]" in cleaned
    assert "492810" not in cleaned
    assert "karthik@okaxis" not in cleaned
    assert count == 2


def test_voice_command_blocks_payment_intent():
    res = client.post(
        "/api/voice/command",
        json={"text": "Open PhonePe and pay ₹500 using UPI PIN"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["result"]["blocked"] is True
    assert "Zero-Trust" in data["result"]["reply"]


def test_voice_command_queues_action_and_resolves():
    res = client.post(
        "/api/voice/command",
        json={"text": "Reply to Priya on WhatsApp that I am ready"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["result"]["blocked"] is False
    action = data["result"]["queued_action"]
    assert action is not None

    resolve = client.post(f"/api/actions/{action['id']}/resolve", json={"decision": "approved"})
    assert resolve.status_code == 200
    assert resolve.json()["action"]["status"] == "approved"


def test_encrypted_sqlite_persistence_and_key_vault(tmp_path: Path):
    db_file = tmp_path / "test_aegis.db"
    vault = CryptoVault(key_path=tmp_path / ".master.key")

    s1 = AegisSQLiteStore(db_path=db_file, vault=vault)
    s1.set_secret("GEMINI_API_KEY", "AIzaSyTestSecretKey9876")
    mem = s1.add_memory("VIP", "Always escalate calls from board members immediately.")

    status = s1.get_secret_status()
    assert status["GEMINI_API_KEY"]["configured"] is True
    assert "AIzaSyTestSecretKey9876" not in status["GEMINI_API_KEY"]["masked"]
    assert status["GEMINI_API_KEY"]["masked"].endswith("9876")

    # Re-open from disk and confirm encrypted values survive restart
    s2 = AegisSQLiteStore(db_path=db_file, vault=vault)
    assert s2.get_secret("GEMINI_API_KEY") == "AIzaSyTestSecretKey9876"
    assert any(m["id"] == mem["id"] for m in s2.list_memories())


def test_memory_crud_and_websocket_sync():
    res = client.post("/api/memory", json={"category": "Travel", "fact": "Prefer aisle seats on flights."})
    assert res.status_code == 200
    mem_id = res.json()["memory"]["id"]

    with client.websocket_connect("/ws/live") as ws:
        msg = ws.receive_json()
        assert msg["type"] == "dashboard_sync"
        assert any(m["id"] == mem_id for m in msg["dashboard"]["memories"])

    del_res = client.delete(f"/api/memory/{mem_id}")
    assert del_res.status_code == 200
    assert not any(m["id"] == mem_id for m in del_res.json()["dashboard"]["memories"])


def test_audio_upload_requires_key_when_unconfigured():
    res = client.post(
        "/api/voice/audio",
        files={"file": ("voice.webm", b"dummy-audio-bytes", "audio/webm")},
    )
    # Without live Gemini/OpenAI keys in test environment, endpoint cleanly returns 422
    assert res.status_code == 422
