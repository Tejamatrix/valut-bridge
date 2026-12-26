package com.aegis.os.services

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import com.aegis.os.guard.AegisSecurityGuard

/**
 * Accessibility-based hands-free assistant controller.
 * Hard-suspends immediately whenever a financial, banking, or password screen enters foreground.
 */
class AegisAccessibilityService : AccessibilityService() {

    @Volatile
    var isSuspendedBySecurityGuard: Boolean = false
        private set

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString()
        val root = rootInActiveWindow

        if (AegisSecurityGuard.isPackageBlocked(pkg) ||
            AegisSecurityGuard.containsSensitivePasswordNode(root)
        ) {
            isSuspendedBySecurityGuard = true
            return
        }

        isSuspendedBySecurityGuard = false
        // Allowed context only: safe to expose sanitized UI structure for confirmed voice actions.
    }

    override fun onInterrupt() {
        isSuspendedBySecurityGuard = true
    }
}
