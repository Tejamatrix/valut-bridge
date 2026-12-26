from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable

# Immutable Zero-Trust package blocklist: financial, UPI, banking, password & auth apps.
IMMUTABLE_BLOCKED_PACKAGES: dict[str, dict[str, str]] = {
    "com.phonepe.app": {"name": "PhonePe", "category": "UPI & Payments"},
    "com.google.android.apps.nbu.paisa.user": {"name": "Google Pay (GPay)", "category": "UPI & Payments"},
    "net.one97.paytm": {"name": "Paytm", "category": "UPI & Payments"},
    "in.org.npci.upiapp": {"name": "BHIM UPI", "category": "UPI & Payments"},
    "com.dreamplug.androidapp": {"name": "CRED", "category": "Credit & Payments"},
    "com.amazon.mShop.android.shopping": {"name": "Amazon Pay / Shopping", "category": "Commerce & Pay"},
    "com.csam.icici.bank.imobile": {"name": "iMobile Pay (ICICI)", "category": "Banking"},
    "com.sbi.lotusintouch": {"name": "YONO SBI", "category": "Banking"},
    "com.snapwork.hdfc": {"name": "HDFC Bank", "category": "Banking"},
    "com.axis.mobile": {"name": "Axis Mobile", "category": "Banking"},
    "com.google.android.apps.authenticator2": {"name": "Google Authenticator", "category": "2FA / Security"},
    "com.authy.authy": {"name": "Twilio Authy", "category": "2FA / Security"},
    "com.x8bit.bitwarden": {"name": "Bitwarden", "category": "Password Vault"},
    "com.onepassword.android": {"name": "1Password", "category": "Password Vault"},
}

FINANCIAL_KEYWORDS = (
    "upi pin",
    "mpin",
    "cvv",
    "debit card",
    "credit card",
    "netbanking",
    "bank account",
    "ifsc",
    "send money",
    "pay ₹",
    "transfer ₹",
    "gpay",
    "phonepe",
    "paytm",
)

OTP_PATTERN = re.compile(
    r"(?i)\b((?:otp|verification\s*code|passcode|pin|auth\s*code)\s*(?:is|:|-)?\s*)(\d{4,8})\b"
)
REVERSE_OTP_PATTERN = re.compile(
    r"(?i)\b(\d{4,8})(\s*(?:is\s+your|is\s+the)\s+(?:otp|verification\s*code|pin|code))\b"
)
CARD_PATTERN = re.compile(r"\b(?:\d[ -]*?){13,19}\b")
UPI_ID_PATTERN = re.compile(
    r"\b[a-zA-Z0-9._-]+@(?:okaxis|okhdfcbank|okicici|oksbi|ybl|ibl|axl|paytm|upi|apl)\b",
    re.IGNORECASE,
)


@dataclass
class GuardEvaluation:
    allowed: bool
    reason: str
    risk_level: str  # "safe" | "sanitized" | "blocked"
    sanitized_text: str
    redactions_count: int
    blocked_app_name: str | None = None


def sanitize_sensitive_text(text: str) -> tuple[str, int]:
    """Redact OTPs, payment handles, and card numbers before any LLM invocation."""
    if not text:
        return "", 0

    redactions = 0

    def _sub_otp(match: re.Match[str]) -> str:
        nonlocal redactions
        redactions += 1
        return f"{match.group(1)}[REDACTED-OTP]"

    def _sub_rev_otp(match: re.Match[str]) -> str:
        nonlocal redactions
        redactions += 1
        return f"[REDACTED-OTP]{match.group(2)}"

    def _sub_card(match: re.Match[str]) -> str:
        nonlocal redactions
        digits = re.sub(r"\D", "", match.group(0))
        if 13 <= len(digits) <= 19:
            redactions += 1
            return f"[REDACTED-CARD-****{digits[-4:]}]"
        return match.group(0)

    def _sub_upi(_: re.Match[str]) -> str:
        nonlocal redactions
        redactions += 1
        return "[REDACTED-UPI-ID]"

    cleaned = OTP_PATTERN.sub(_sub_otp, text)
    cleaned = REVERSE_OTP_PATTERN.sub(_sub_rev_otp, cleaned)
    cleaned = UPI_ID_PATTERN.sub(_sub_upi, cleaned)
    cleaned = CARD_PATTERN.sub(_sub_card, cleaned)
    return cleaned, redactions


def evaluate_access(
    package_name: str | None = None,
    text: str = "",
    flag_secure: bool = False,
    has_password_field: bool = False,
    custom_blocked_packages: Iterable[str] = (),
) -> GuardEvaluation:
    """Enforce the zero-trust boundary around payment, banking, and secure screens."""
    pkg = (package_name or "").strip().lower()
    custom_set = {p.strip().lower() for p in custom_blocked_packages if p.strip()}

    if flag_secure or has_password_field:
        return GuardEvaluation(
            allowed=False,
            reason="Screen marked FLAG_SECURE or contains protected password/PIN input.",
            risk_level="blocked",
            sanitized_text="",
            redactions_count=0,
            blocked_app_name=pkg or "Secure Screen",
        )

    if pkg in IMMUTABLE_BLOCKED_PACKAGES:
        meta = IMMUTABLE_BLOCKED_PACKAGES[pkg]
        return GuardEvaluation(
            allowed=False,
            reason=f"Zero-Trust Shield: {meta['name']} ({meta['category']}) is permanently locked from agent access.",
            risk_level="blocked",
            sanitized_text="",
            redactions_count=0,
            blocked_app_name=meta["name"],
        )

    if pkg and pkg in custom_set:
        return GuardEvaluation(
            allowed=False,
            reason=f"User Security Policy blocked package '{pkg}'.",
            risk_level="blocked",
            sanitized_text="",
            redactions_count=0,
            blocked_app_name=pkg,
        )

    lowered = text.lower()
    for kw in FINANCIAL_KEYWORDS:
        if kw in lowered:
            return GuardEvaluation(
                allowed=False,
                reason=f"Financial intent/keyword '{kw}' detected. Payment & transfer execution is strictly disabled.",
                risk_level="blocked",
                sanitized_text="",
                redactions_count=0,
                blocked_app_name="Payment Guard",
            )

    sanitized, count = sanitize_sensitive_text(text)
    return GuardEvaluation(
        allowed=True,
        reason="Passed Zero-Trust Pre-LLM Sanitizer." if count == 0 else f"Sanitized {count} sensitive token(s) before AI processing.",
        risk_level="sanitized" if count > 0 else "safe",
        sanitized_text=sanitized,
        redactions_count=count,
    )
