package com.inkless.merahisaab.echo

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Keeps Mera Hisaab running while the Echo Pod is connected, so its button works with the phone in a pocket.
 * Android, and phone makers' battery savers (vivo's stopped the app a minute after the screen went off), close an
 * app soon after it leaves the screen; a "connected device" service with a quiet notification is how Android
 * lets an app keep talking to its Bluetooth accessory.
 *
 * Started when the pod connects (the app is on screen then), updated in place, stopped on "forget pod" or when
 * the app is closed.
 */
class PodKeepAlive : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            running = false
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }
        try {
            channel(this)
            val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE else 0
            ServiceCompat.startForeground(this, ID, notification(this, text), type)
            running = true
        } catch (e: Exception) {
            Log.w(TAG, "can't keep the pod link in the foreground", e)
            running = false
            stopSelf()
        }
        // Not sticky: without the app's screen there is no pod link to keep, so Android need not restart it alone.
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        super.onDestroy()
    }

    companion object {
        private const val TAG = "PodKeepAlive"
        private const val ID = 4201
        private const val CHANNEL = "echo_pod"
        private const val ACTION_STOP = "com.inkless.merahisaab.POD_KEEPALIVE_STOP"
        @Volatile private var running = false
        @Volatile private var text = "Echo Pod connected"

        /** Show (start) or update the notification. Starting works while the app is on screen. */
        fun show(context: Context, line: String) {
            if (update(context, line)) return
            // A connected-device service needs the Bluetooth permission (Android 12+); without it Android would
            // refuse startForeground and close the app, so don't start at all.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                ContextCompat.checkSelfPermission(context, android.Manifest.permission.BLUETOOTH_CONNECT) != android.content.pm.PackageManager.PERMISSION_GRANTED) return
            runCatching { ContextCompat.startForegroundService(context, Intent(context, PodKeepAlive::class.java)) }
                .onFailure { Log.w(TAG, "couldn't start the pod link", it) }
        }

        /** New text on the notification if it is showing (never starts it). True when it is showing. */
        fun update(context: Context, line: String): Boolean {
            val changed = line != text
            text = line
            if (!running) return false
            // The pod's state changes often (playing, streaming): only a new line is worth a notification update.
            if (changed && canNotify(context)) runCatching { NotificationManagerCompat.from(context).notify(ID, notification(context, line)) }
            return true
        }

        fun stop(context: Context) {
            if (!running) return
            runCatching { context.startService(Intent(context, PodKeepAlive::class.java).setAction(ACTION_STOP)) }
                .onFailure { running = false }
        }

        private fun canNotify(context: Context) = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED

        private fun channel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val nm = context.getSystemService(NotificationManager::class.java) ?: return
            if (nm.getNotificationChannel(CHANNEL) != null) return
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Echo Pod", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Shown while the Echo Pod is connected, so its button works with the phone in your pocket."
                setShowBadge(false)
            })
        }

        private fun notification(context: Context, line: String): Notification {
            val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
                ?.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_NEW_TASK)
            val open = launch?.let { PendingIntent.getActivity(context, 42, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
            return NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
                .setContentTitle(line)
                .setContentText("Hold the pod button and speak. Mera Hisaab writes it down.")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .apply { if (open != null) setContentIntent(open) }
                .build()
        }
    }
}
