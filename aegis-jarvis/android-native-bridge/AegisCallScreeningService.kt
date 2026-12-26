package com.aegis.os.services

import android.os.Build
import android.telecom.Call
import android.telecom.CallScreeningService
import androidx.annotation.RequiresApi

/**
 * Official Android CallScreeningService for spam blocking & VoIP call-forwarding triage.
 */
@RequiresApi(Build.VERSION_CODES.N)
class AegisCallScreeningService : CallScreeningService() {

    override fun onScreenCall(callDetails: Call.Details) {
        val number = callDetails.handle?.schemeSpecificPart.orEmpty()
        val isKnownSpamPrefix = number.startsWith("140")

        val response = CallResponse.Builder()
            .setDisallowCall(isKnownSpamPrefix)
            .setRejectCall(isKnownSpamPrefix)
            .setSilenceCall(false)
            .setSkipCallLog(false)
            .setSkipNotification(isKnownSpamPrefix)
            .build()

        respondToCall(callDetails, response)
    }
}
