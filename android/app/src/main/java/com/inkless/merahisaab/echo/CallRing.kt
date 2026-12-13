package com.inkless.merahisaab.echo

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.media.AudioManager
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.inkless.merahisaab.MainActivity

/**
 * The "call back" about voice notes kept while there was no internet: a ringing, call-style notification with
 * Answer, "In 30 min" and Reject. Answer opens the app, which reads each note back for her yes; the other two never
 * open it. "In 30 min" rings again by itself (an alarm), even if the app was closed.
 */
object CallRing {
    private const val CHANNEL = "callback_ring"
    private const val ID = 4242
    const val ACTION_LATER = "com.inkless.merahisaab.CALL_LATER"
    const val ACTION_REJECT = "com.inkless.merahisaab.CALL_REJECT"
    const val ACTION_RING = "com.inkless.merahisaab.CALL_RING"
    const val ACTION_ONLINE = "com.inkless.merahisaab.CALL_ONLINE"
    const val EXTRA = "callAction"

    /** The running app (the plugin): true when it took the action ("answer" / "later" / "reject"). */
    @Volatile var listener: ((String) -> Boolean)? = null
    /** The app is on screen: it rings on the page itself, not as a notification. */
    @Volatile var inFront = false
    /** The Echo Pod rings with the phone (set by the plugin while the app runs: the pod is connected through it). */
    @Volatile var podRinger: ((Boolean) -> Unit)? = null

    private fun prefs(ctx: Context) = ctx.getSharedPreferences("echo_call", Context.MODE_PRIVATE)

    /** The words on the call, in her language (the app sends them each time it rings). */
    fun save(ctx: Context, title: String, text: String, answer: String, later: String, reject: String) {
        prefs(ctx).edit().putString("title", title).putString("text", text).putString("answer", answer)
            .putString("later", later).putString("reject", reject).apply()
    }

    /**
     * Voice notes are waiting for the internet: Android tells us when it is back, even with the app closed (a
     * network callback that outlives the app), and the phone rings. 0 notes: stop watching.
     */
    fun waiting(ctx: Context, count: Int) {
        prefs(ctx).edit().putInt("waiting", count).apply()
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val pi = onlineIntent(ctx)
        runCatching { cm.unregisterNetworkCallback(pi) }
        if (count <= 0) { cancelLater(ctx); return }
        val req = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) // really online, not a Wi-Fi with no internet
            .build()
        runCatching { cm.registerNetworkCallback(req, pi) }
    }

    private fun onlineIntent(ctx: Context) = PendingIntent.getBroadcast(ctx, 45,
        Intent(ctx, CallActionReceiver::class.java).setAction(ACTION_ONLINE),
        PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0))

    /** The internet is back (from Android, the app may be closed): ring, unless the page does it or she said "later". */
    fun online(ctx: Context) {
        val p = prefs(ctx)
        if (p.getInt("waiting", 0) <= 0) { waiting(ctx, 0); return }
        if (inFront) return
        val now = System.currentTimeMillis()
        if (now < p.getLong("snoozeUntil", 0)) return // "in 30 min": the alarm rings then
        if (now - p.getLong("rangAt", 0) < 10 * 60_000L) return // a flaky line: not again and again
        show(ctx)
    }

    /** Rang within the last minute (by Android's callback or by the page): don't ring twice. */
    fun rangRecently(ctx: Context) = System.currentTimeMillis() - prefs(ctx).getLong("rangAt", 0) < 60_000L

    fun show(ctx: Context) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val p = prefs(ctx)
        p.edit().putLong("rangAt", System.currentTimeMillis()).apply()
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val ring = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Call backs", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "The app calls you about voice notes kept while there was no internet"
                setSound(ring, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 900, 700, 900, 700, 900)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            })
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val open = Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA, "answer")
        val piOpen = PendingIntent.getActivity(ctx, 41, open, flags)
        val piLater = PendingIntent.getBroadcast(ctx, 42, Intent(ctx, CallActionReceiver::class.java).setAction(ACTION_LATER), flags)
        val piReject = PendingIntent.getBroadcast(ctx, 43, Intent(ctx, CallActionReceiver::class.java).setAction(ACTION_REJECT), flags)
        @Suppress("DEPRECATION")
        val n = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_phone_call)
            .setContentTitle(p.getString("title", "Mera Hisaab"))
            .setContentText(p.getString("text", ""))
            .setStyle(NotificationCompat.BigTextStyle().bigText(p.getString("text", "")))
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(piOpen)
            .addAction(0, p.getString("answer", "Answer"), piOpen)
            .addAction(0, p.getString("later", "In 30 min"), piLater)
            .addAction(0, p.getString("reject", "Reject"), piReject)
            .setSound(ring, AudioManager.STREAM_RING) // Android 7 and older; newer ones use the channel's sound
            .setVibrate(longArrayOf(0, 900, 700, 900, 700, 900))
            .setOngoing(true)
            .setAutoCancel(true)
            .setTimeoutAfter(45_000) // unanswered: it stops ringing, the notes stay on Today
            .build()
        n.flags = n.flags or Notification.FLAG_INSISTENT // rings until she picks something, like a call
        nm.notify(ID, n)
        podRinger?.invoke(true)
    }

    fun cancel(ctx: Context) {
        (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(ID)
        podRinger?.invoke(false)
    }

    private fun ringIntent(ctx: Context) = PendingIntent.getBroadcast(ctx, 44,
        Intent(ctx, CallActionReceiver::class.java).setAction(ACTION_RING), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    /** Rings again in [minutes], even with the app closed and the phone asleep. */
    fun later(ctx: Context, minutes: Int) {
        cancel(ctx)
        prefs(ctx).edit().putLong("snoozeUntil", System.currentTimeMillis() + minutes * 60_000L - 5_000L).apply()
        alarm(ctx, System.currentTimeMillis() + minutes * 60_000L)
    }

    private fun alarm(ctx: Context, at: Long) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ringIntent(ctx))
    }

    /** Android forgets the watch and the alarm when the phone restarts or the app is updated: set them again. */
    fun restore(ctx: Context) {
        val count = prefs(ctx).getInt("waiting", 0)
        if (count <= 0) return
        val until = prefs(ctx).getLong("snoozeUntil", 0)
        if (until > System.currentTimeMillis()) alarm(ctx, until + 5_000L)
        waiting(ctx, count)
    }

    fun cancelLater(ctx: Context) {
        (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(ringIntent(ctx))
    }

    /** What she chose on the call: to the app now if it runs, else kept for when it opens. */
    fun chose(ctx: Context, what: String) {
        if (listener?.invoke(what) == true) return
        prefs(ctx).edit().putString("action", what).putLong("actionAt", System.currentTimeMillis()).apply()
    }

    /** The choice made while the app was not running (once, and only if recent). */
    fun take(ctx: Context): String? {
        val p = prefs(ctx)
        val what = p.getString("action", null) ?: return null
        val fresh = System.currentTimeMillis() - p.getLong("actionAt", 0) < 15 * 60_000L
        p.edit().remove("action").remove("actionAt").apply()
        return if (fresh) what else null
    }
}

/** After a restart of the phone or an update of the app. */
class CallBootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) CallRing.restore(ctx)
    }
}

/** "In 30 min" and Reject on the ringing call, and the alarm that rings again: none of them opens the app. */
class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        when (intent.action) {
            CallRing.ACTION_LATER -> { CallRing.later(ctx, 30); CallRing.chose(ctx, "later") }
            // Rejected: no more calls about these notes (they stay on Today to check by hand).
            CallRing.ACTION_REJECT -> { CallRing.cancel(ctx); CallRing.waiting(ctx, 0); CallRing.chose(ctx, "reject") }
            // The 30 minutes are up: ring again (on screen, the page rings itself).
            CallRing.ACTION_RING -> if (!CallRing.inFront && ctx.getSharedPreferences("echo_call", Context.MODE_PRIVATE).getInt("waiting", 0) > 0) CallRing.show(ctx)
            CallRing.ACTION_ONLINE -> CallRing.online(ctx)
        }
    }
}
