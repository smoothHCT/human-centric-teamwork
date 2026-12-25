package com.hctresearch.chatbot

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.provider.AlarmClock
import org.json.JSONObject

/**
 * Alarms and timers are set in the phone's own clock app: they ring even when
 * this app is closed, and the person sees and deletes them where they expect.
 */
class PhoneClock(private val context: Context) {
    /** [request] is {kind: "timer", seconds} or {kind: "alarm", hour, minute}, with a label. Returns why not, or "". */
    fun set(request: JSONObject): String {
        val intent = if (request.getString("kind") == "timer") {
            Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, request.getInt("seconds"))
        } else {
            Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, request.getInt("hour"))
                .putExtra(AlarmClock.EXTRA_MINUTES, request.getInt("minute"))
        }
        val label = request.optString("label")
        if (label.isNotEmpty()) intent.putExtra(AlarmClock.EXTRA_MESSAGE, label)
        return start(intent.putExtra(AlarmClock.EXTRA_SKIP_UI, true))
    }

    /** Opens the clock app's list. */
    fun show(timers: Boolean) = start(Intent(if (timers) AlarmClock.ACTION_SHOW_TIMERS else AlarmClock.ACTION_SHOW_ALARMS))

    private fun start(intent: Intent) = try {
        context.startActivity(intent)
        ""
    } catch (e: ActivityNotFoundException) {
        "Auf diesem Handy habe ich keine Uhr-App gefunden, die das kann."
    } catch (e: SecurityException) {
        "Die Uhr-App lässt das nicht zu."
    }
}
