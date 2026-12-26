package com.aegis.os.services

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.aegis.os.guard.AegisSecurityGuard

/**
 * Streams allowed chat notifications (WhatsApp, Slack, Telegram, SMS) to Aegis
 * after scrubbing OTPs/UPI handles locally and dropping financial packages.
 */
class AegisNotificationListener : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val pkg = sbn?.packageName ?: return
        if (AegisSecurityGuard.isPackageBlocked(pkg)) {
            // Zero-Trust: silently ignore all UPI, banking, and 2FA notifications.
            return
        }

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence("android.title")?.toString().orEmpty()
        val body = extras.getCharSequence("android.text")?.toString().orEmpty()
        val sanitizedBody = AegisSecurityGuard.sanitizeBeforeAi(body)

        // Forward (pkg, title, sanitizedBody) to local Aegis event bus / backend bridge.
    }
}
