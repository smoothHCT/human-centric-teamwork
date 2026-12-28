package com.hctresearch.chatbot

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.time.Clock
import java.time.LocalDate
import org.json.JSONObject

/**
 * Friend mode's message of the day. The page decides what it says and when; here
 * at most one waits for its time, and at most one a day is shown. Nothing
 * repeats by itself: after it, nothing comes until the page plans the next one.
 */
class CheckIn(private val context: Context, private val clock: Clock = Clock.systemDefaultZone()) {
    private val store = context.getSharedPreferences("checkin", Context.MODE_PRIVATE)
    private val alarms = context.getSystemService(AlarmManager::class.java)
    private val notifications = context.getSystemService(NotificationManager::class.java)

    /**
     * [request] is {at, title, text} and replaces what waits; without "at" nothing
     * waits any more. A time that has passed changes nothing. False if the
     * message could not be shown because notifications are blocked.
     */
    fun plan(request: JSONObject): Boolean {
        // Under 18 there is none, and one that was waiting goes.
        if (request.isNull("at") || Minor.isSet(context)) {
            cancel()
            return true
        }
        val at = request.optLong("at")
        if (at <= clock.millis()) return true
        if (!allowed()) {
            cancel() // the older one must not turn up later instead
            return false
        }
        channel() // so that it is in the phone's settings from now on
        store.edit()
            .putLong(AT, at)
            .putString(TITLE, request.optString("title"))
            .putString(TEXT, request.optString("text"))
            .apply()
        schedule(at)
        return true
    }

    fun allowed() = notifications.areNotificationsEnabled() &&
        notifications.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE

    /** What the page is told. */
    fun answer(): String = JSONObject().put("type", "checkin").put("allowed", allowed()).toString()

    /** The alarm rang: shows what waits, unless today has had its message. */
    fun show() {
        val at = store.getLong(AT, 0)
        // Not due: an alarm that was on its way while a later message replaced its own.
        if (at == 0L || at > clock.millis()) return
        val title = store.getString(TITLE, "")
        val text = store.getString(TEXT, "")
        forget()
        if (Minor.isSet(context)) return
        val today = LocalDate.now(clock).toString()
        if (store.getString(SHOWN, null) == today || !allowed()) return
        channel()
        // Like the icon on the home screen: comes back to the one open chat.
        val open = Intent(context, MainActivity::class.java)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        notifications.notify(
            ID,
            Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_checkin)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(Notification.BigTextStyle().bigText(text))
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(PendingIntent.getActivity(context, 0, open, FLAGS))
                .setAutoCancel(true)
                .build(),
        )
        store.edit().putString(SHOWN, today).apply()
    }

    /** A restart of the phone drops all alarms. One whose time passed meanwhile is let go. */
    fun restore() {
        val at = store.getLong(AT, 0)
        if (at > clock.millis()) schedule(at) else forget()
    }

    // Inexact, so it needs no permission for exact alarms; also while the phone dozes.
    private fun schedule(at: Long) = alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm())

    // Always the same one, so that a new time replaces the old.
    private fun alarm() = PendingIntent.getBroadcast(context, 0, Intent(context, CheckInReceiver::class.java), FLAGS)

    private fun cancel() {
        alarms.cancel(alarm())
        forget()
    }

    private fun forget() = store.edit().remove(AT).remove(TITLE).remove(TEXT).apply()

    private fun channel() {
        val channel = NotificationChannel(CHANNEL, "Nachricht am Tag", NotificationManager.IMPORTANCE_DEFAULT)
        channel.description = "Im Freund-Modus: höchstens eine Nachricht am Tag."
        channel.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        notifications.createNotificationChannel(channel) // leaves the person's own settings alone
    }

    private companion object {
        const val CHANNEL = "checkin"
        const val ID = 1
        const val AT = "at"
        const val TITLE = "title"
        const val TEXT = "text"
        const val SHOWN = "shown" // the day of the last one
        const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    }
}

/** Woken by the alarm, or by the phone having restarted. */
class CheckInReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val checkIn = CheckIn(context)
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) checkIn.restore() else checkIn.show()
    }
}
