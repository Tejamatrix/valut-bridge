package com.aegis.os.guard

import android.view.accessibility.AccessibilityNodeInfo

/**
 * Immutable Zero-Trust Guard enforcing strict isolation of payment, UPI,
 * banking, 2FA, and password-protected screens.
 */
object AegisSecurityGuard {

    val IMMUTABLE_BLOCKED_PACKAGES: Set<String> = setOf(
        "com.phonepe.app",                        // PhonePe
        "com.google.android.apps.nbu.paisa.user", // Google Pay (GPay)
        "net.one97.paytm",                        // Paytm
        "in.org.npci.upiapp",                     // BHIM UPI
        "com.dreamplug.androidapp",               // CRED
        "com.csam.icici.bank.imobile",            // iMobile Pay
        "com.sbi.lotusintouch",                   // YONO SBI
        "com.snapwork.hdfc",                      // HDFC Bank
        "com.axis.mobile",                        // Axis Mobile
        "com.google.android.apps.authenticator2", // Google Authenticator
        "com.authy.authy",                        // Authy
        "com.x8bit.bitwarden",                    // Bitwarden
        "com.onepassword.android"                 // 1Password
    )

    private val OTP_REGEX = Regex(
        "(?i)\\b((?:otp|verification\\s*code|passcode|pin)\\s*(?:is|:|-)?\\s*)(\\d{4,8})\\b"
    )
    private val UPI_REGEX = Regex(
        "\\b[a-zA-Z0-9._-]+@(?:okaxis|okhdfcbank|okicici|oksbi|ybl|ibl|axl|paytm|upi|apl)\\b",
        RegexOption.IGNORE_CASE
    )

    fun isPackageBlocked(packageName: String?, customBlocklist: Set<String> = emptySet()): Boolean {
        val normalized = packageName?.trim()?.lowercase() ?: return true
        return IMMUTABLE_BLOCKED_PACKAGES.contains(normalized) || customBlocklist.contains(normalized)
    }

    fun containsSensitivePasswordNode(root: AccessibilityNodeInfo?): Boolean {
        if (root == null) return false
        if (root.isPassword) return true
        for (i in 0 until root.childCount) {
            if (containsSensitivePasswordNode(root.getChild(i))) return true
        }
        return false
    }

    fun sanitizeBeforeAi(text: String): String {
        val noOtp = OTP_REGEX.replace(text) { "${it.groupValues[1]}[REDACTED-OTP]" }
        return UPI_REGEX.replace(noOtp, "[REDACTED-UPI-ID]")
    }
}
