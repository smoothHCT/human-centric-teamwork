package com.hctresearch.chatbot

import android.app.Activity
import android.content.Intent
import android.provider.AlarmClock
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ClockTest {
    private val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
    private val clock = PhoneClock(activity)
    private fun started(): Intent = shadowOf(activity).nextStartedActivity

    @Test
    fun setsATimer() {
        assertEquals("", clock.set(JSONObject("""{"kind":"timer","seconds":600,"label":"Pizza"}""")))
        val intent = started()
        assertEquals(AlarmClock.ACTION_SET_TIMER, intent.action)
        assertEquals(600, intent.getIntExtra(AlarmClock.EXTRA_LENGTH, 0))
        assertEquals("Pizza", intent.getStringExtra(AlarmClock.EXTRA_MESSAGE))
        assertEquals(true, intent.getBooleanExtra(AlarmClock.EXTRA_SKIP_UI, false))
    }

    @Test
    fun setsAnAlarmWithoutALabel() {
        assertEquals("", clock.set(JSONObject("""{"kind":"alarm","hour":6,"minute":30,"label":""}""")))
        val intent = started()
        assertEquals(AlarmClock.ACTION_SET_ALARM, intent.action)
        assertEquals(6, intent.getIntExtra(AlarmClock.EXTRA_HOUR, -1))
        assertEquals(30, intent.getIntExtra(AlarmClock.EXTRA_MINUTES, -1))
        assertFalse(intent.hasExtra(AlarmClock.EXTRA_MESSAGE))
    }

    @Test
    fun opensTheList() {
        clock.show(timers = false)
        assertEquals(AlarmClock.ACTION_SHOW_ALARMS, started().action)
        clock.show(timers = true)
        assertEquals(AlarmClock.ACTION_SHOW_TIMERS, started().action)
    }
}
