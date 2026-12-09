package com.crafzio.sgbconnect.sgbconnect

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.telecom.Call
import android.telecom.CallAudioState
import android.telecom.InCallService
import android.telecom.VideoProfile

class SgbInCallService : InCallService() {

    companion object {
        var instance: SgbInCallService? = null
        var currentCall: Call? = null
        var onCallStateChanged: ((Map<String, Any?>) -> Unit)? = null

        fun getCallStateMap(call: Call?): Map<String, Any?> {
            if (call == null) {
                return mapOf("state" to "idle")
            }
            val stateStr = when (call.state) {
                Call.STATE_RINGING -> "ringing"
                Call.STATE_DIALING -> "dialing"
                Call.STATE_CONNECTING -> "connecting"
                Call.STATE_ACTIVE -> "active"
                Call.STATE_DISCONNECTING -> "disconnecting"
                Call.STATE_DISCONNECTED -> "disconnected"
                Call.STATE_HOLDING -> "holding"
                else -> "unknown"
            }
            val handle = call.details?.handle?.schemeSpecificPart ?: ""
            val callerName = call.details?.callerDisplayName ?: ""
            val isIncoming = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                call.details?.callDirection == Call.Details.DIRECTION_INCOMING
            } else {
                call.state == Call.STATE_RINGING
            }
            return mapOf(
                "state" to stateStr,
                "phone" to handle,
                "callerName" to callerName,
                "isIncoming" to isIncoming,
            )
        }

        fun answerCall() {
            currentCall?.answer(VideoProfile.STATE_AUDIO_ONLY)
        }

        fun rejectOrDisconnectCall() {
            val call = currentCall ?: return
            if (call.state == Call.STATE_RINGING) {
                call.reject(false, null)
            } else {
                call.disconnect()
            }
        }

        fun setSpeaker(enabled: Boolean) {
            val route = if (enabled) {
                CallAudioState.ROUTE_SPEAKER
            } else {
                CallAudioState.ROUTE_EARPIECE
            }
            instance?.setAudioRoute(route)
        }

        fun setMute(muted: Boolean) {
            instance?.setMuted(muted)
        }

        fun playDtmf(digit: String) {
            val ch = digit.firstOrNull() ?: return
            currentCall?.playDtmfTone(ch)
            currentCall?.stopDtmfTone()
        }
    }

    private val callCallback = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) {
            super.onStateChanged(call, state)
            onCallStateChanged?.invoke(getCallStateMap(call))
            if (state == Call.STATE_DISCONNECTED) {
                if (currentCall == call) {
                    currentCall = null
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    override fun onDestroy() {
        super.onDestroy()
        if (instance == this) {
            instance = null
        }
    }

    private val notificationChannelId = "sgb_ongoing_call"
    private val notificationId = 9009

    private fun showOngoingCallNotification(call: Call) {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                notificationChannelId,
                "Ongoing Calls",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Shows active or incoming SGB Connect calls"
            }
            manager.createNotificationChannel(channel)
        }

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("open_in_app_call", true)
        }
        val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pendingIntent = PendingIntent.getActivity(this, 0, intent, pendingFlags)

        val phone = call.details?.handle?.schemeSpecificPart ?: "Customer"
        val name = call.details?.callerDisplayName
        val title = if (!name.isNullOrBlank()) name else phone

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, notificationChannelId)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }

        val notification = builder
            .setSmallIcon(android.R.drawable.sym_action_call)
            .setContentTitle("SGB Connect Call: $title")
            .setContentText("Tap to return to call screen")
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_CALL)
            .setContentIntent(pendingIntent)
            .build()

        manager.notify(notificationId, notification)
    }

    private fun cancelOngoingCallNotification() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        manager.cancel(notificationId)
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        currentCall = call
        call.registerCallback(callCallback)
        onCallStateChanged?.invoke(getCallStateMap(call))
        showOngoingCallNotification(call)

        // Bring SGB Connect to foreground so the in-app call screen is shown
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra("open_in_app_call", true)
        }
        startActivity(intent)
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
        call.unregisterCallback(callCallback)
        if (currentCall == call) {
            currentCall = null
        }
        cancelOngoingCallNotification()
        onCallStateChanged?.invoke(mapOf("state" to "disconnected"))
    }
}
