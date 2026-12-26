from __future__ import annotations

import os
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken


class CryptoVault:
    """Symmetric Fernet (AES-128-CBC + HMAC-SHA256) vault for API keys and personal memory."""

    def __init__(self, key_path: Path | None = None) -> None:
        env_key = os.getenv("AEGIS_MASTER_KEY", "").strip()
        if env_key:
            self._fernet = Fernet(env_key.encode("utf-8"))
            return

        target = key_path or (Path(__file__).resolve().parent.parent / "data" / ".master.key")
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            raw_key = target.read_bytes().strip()
        else:
            raw_key = Fernet.generate_key()
            target.write_bytes(raw_key)
        self._fernet = Fernet(raw_key)

    def encrypt(self, plaintext: str) -> str:
        if not plaintext:
            return ""
        return self._fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")

    def decrypt(self, ciphertext: str) -> str:
        if not ciphertext:
            return ""
        try:
            return self._fernet.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
        except InvalidToken:
            return ""

    @staticmethod
    def mask(plaintext: str) -> str:
        val = plaintext.strip()
        if not val:
            return ""
        if len(val) <= 8:
            return "••••" + val[-2:]
        return f"{val[:4]}••••••••{val[-4:]}"
