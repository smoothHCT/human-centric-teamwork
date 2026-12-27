package com.hctresearch.chatbot

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import androidx.webkit.JavaScriptReplyProxy
import java.time.Clock
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class CheckInTest {
    private val app = RuntimeEnvironment.getApplication()
    private val notifications = app.getSystemService(NotificationManager::class.java)
    private val alarms get() = shadowOf(app.getSystemService(AlarmManager::class.java)).scheduledAlarms
    private val shown get() = shadowOf(notifications).allNotifications
    private val title get() = shown.single().extras.getString(Notification.EXTRA_TITLE)

    @Before
    fun grownUp() {
        Minor.set(app, false) // a grown-up has answered the age question
    }

    // A phone's clock standing at this local time.
    private fun at(day: Int, hour: Int): Clock {
        val zone = ZoneId.of("Europe/Berlin")
        return Clock.fixed(LocalDateTime.of(2030, 3, day, hour, 0).atZone(zone).toInstant(), zone)
    }

    private fun message(at: Long, title: String = "Mia", text: String = "Wie war dein Tag?") =
        JSONObject().put("type", "checkin").put("at", at).put("title", title).put("text", text)

    // Planned by the page at [from], for one hour later.
    private fun plan(from: Clock, title: String = "Mia") =
        CheckIn(app, from).plan(message(from.millis() + HOUR, title))

    private fun ring(clock: Clock) = CheckIn(app, clock).show()

    @Test
    fun waitsWithOneInexactAlarmThatTheNextReplaces() {
        val now = at(1, 9)
        assertTrue(CheckIn(app, now).plan(message(now.millis() + HOUR, "alt")))
        assertTrue(CheckIn(app, now).plan(message(now.millis() + 2 * HOUR, "neu")))
        val alarm = alarms.single()
        assertEquals(now.millis() + 2 * HOUR, alarm.triggerAtMs)
        assertEquals(AlarmManager.RTC_WAKEUP, alarm.type)
        assertTrue(alarm.isAllowWhileIdle)
        ring(at(1, 11))
        assertEquals("neu", title)
    }

    @Test
    fun isCancelledWithoutATime() {
        plan(at(1, 9))
        assertTrue(CheckIn(app, at(1, 9)).plan(JSONObject("""{"type":"checkin"}""")))
        assertTrue(alarms.isEmpty())
        ring(at(1, 12))
        assertTrue(shown.isEmpty())
    }

    @Test
    fun ignoresATimeThatHasPassed() {
        val now = at(1, 9)
        assertTrue(CheckIn(app, now).plan(message(now.millis() - 1, "zu spät")))
        assertTrue(alarms.isEmpty())
        plan(now)
        CheckIn(app, now).plan(message(now.millis(), "zu spät"))
        assertEquals(1, alarms.size)
        ring(at(1, 10))
        assertEquals("Mia", title)
    }

    @Test
    fun showsAPrivateNotificationThatOpensTheApp() {
        plan(at(1, 9))
        ring(at(1, 10))
        val note = shown.single()
        assertEquals("Mia", note.extras.getString(Notification.EXTRA_TITLE))
        assertEquals("Wie war dein Tag?", note.extras.getCharSequence(Notification.EXTRA_TEXT).toString())
        assertEquals(R.drawable.ic_checkin, note.smallIcon.resId)
        assertNotNull(app.getDrawable(R.drawable.ic_checkin))
        assertEquals(Notification.VISIBILITY_PRIVATE, note.visibility)
        assertTrue(note.flags and Notification.FLAG_AUTO_CANCEL != 0)
        assertEquals("Nachricht am Tag", notifications.getNotificationChannel(note.channelId).name.toString())
        note.contentIntent.send()
        val opened = shadowOf(app).nextStartedActivity
        assertEquals(MainActivity::class.java.name, opened.component!!.className)
        assertNull(Incoming.read(opened))
    }

    @Test
    fun comesOnlyOnceAndOnlyOnceADay() {
        plan(at(1, 9))
        ring(at(1, 10))
        notifications.cancelAll()
        ring(at(1, 11)) // nothing waits any more
        assertTrue(shown.isEmpty())
        plan(at(1, 12), "noch eine")
        ring(at(1, 13))
        assertTrue(shown.isEmpty())
        ring(at(2, 13)) // and it is not put off to another day
        assertTrue(shown.isEmpty())
        plan(at(2, 14), "am nächsten Tag")
        ring(at(2, 15))
        assertEquals("am nächsten Tag", title)
    }

    @Test
    fun anAlarmOfAReplacedMessageDoesNotShowTheNewOneEarly() {
        CheckIn(app, at(1, 9)).plan(message(at(1, 18).millis()))
        ring(at(1, 10))
        assertTrue(shown.isEmpty())
        ring(at(1, 18))
        assertEquals("Mia", title)
    }

    @Test
    fun theAlarmReachesTheReceiver() {
        // Planned by a clock in the past, so that it is due by the real one.
        val due = System.currentTimeMillis() - 1000
        CheckIn(app, Clock.fixed(Instant.ofEpochMilli(due - HOUR), ZoneId.systemDefault())).plan(message(due))
        // The simulated Android does not deliver this itself: hand it over.
        val wake = shadowOf(alarms.single().operation).savedIntent
        assertEquals(CheckInReceiver::class.java.name, wake.component!!.className)
        CheckInReceiver().onReceive(app, wake)
        assertEquals("Mia", title)
    }

    @Test
    fun isSetAgainAfterARestartOfThePhone() {
        val now = System.currentTimeMillis()
        CheckIn(app).plan(message(now + HOUR))
        app.getSystemService(AlarmManager::class.java).cancel(alarms.single().operation!!) // as a restart does
        CheckInReceiver().onReceive(app, Intent(Intent.ACTION_BOOT_COMPLETED))
        assertEquals(now + HOUR, alarms.single().triggerAtMs)

        val registered = app.packageManager.queryBroadcastReceivers(Intent(Intent.ACTION_BOOT_COMPLETED).setPackage(app.packageName), 0)
        assertEquals(CheckInReceiver::class.java.name, registered.single().activityInfo.name)
        val permissions = app.packageManager.getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS).requestedPermissions!!
        assertTrue(Manifest.permission.RECEIVE_BOOT_COMPLETED in permissions)
        assertTrue(Manifest.permission.POST_NOTIFICATIONS in permissions)
        assertFalse("android.permission.SCHEDULE_EXACT_ALARM" in permissions)
    }

    @Test
    fun isDroppedIfItsTimePassedWhileThePhoneWasOff() {
        plan(at(1, 9))
        app.getSystemService(AlarmManager::class.java).cancel(alarms.single().operation!!)
        CheckIn(app, at(1, 11)).restore()
        assertTrue(alarms.isEmpty())
        ring(at(1, 12))
        assertTrue(shown.isEmpty())
    }

    @Test
    fun saysSoWhenNotificationsAreBlocked() {
        plan(at(1, 9))
        shadowOf(notifications).setNotificationsEnabled(false)
        assertFalse(plan(at(1, 9)))
        assertTrue(alarms.isEmpty()) // the older one is gone too
        assertEquals("""{"type":"checkin","allowed":false}""", CheckIn(app).answer())
        shadowOf(notifications).setNotificationsEnabled(true)
        assertEquals("""{"type":"checkin","allowed":true}""", CheckIn(app).answer())
    }

    @Test
    fun respectsTheChannelBeingSwitchedOff() {
        notifications.createNotificationChannel(NotificationChannel("checkin", "x", NotificationManager.IMPORTANCE_NONE))
        assertFalse(CheckIn(app).allowed())
        assertFalse(plan(at(1, 9)))
        assertTrue(alarms.isEmpty())
    }

    @Test
    fun showsNothingIfBlockedByTheTimeItIsDue() {
        plan(at(1, 9))
        shadowOf(notifications).setNotificationsEnabled(false)
        ring(at(1, 10))
        assertTrue(shown.isEmpty())
    }

    @Test
    @Config(sdk = [26])
    fun worksOnTheOldestAndroid() {
        plan(at(1, 9))
        ring(at(1, 10))
        assertEquals("Mia", title)
    }

    // The activity's part. Its web view does not exist here, so the page's
    // messages go straight to the handler and its answers are collected.
    private class Screen {
        val answers = mutableListOf<String>()
        val activity: MainActivity = Robolectric.buildActivity(MainActivity::class.java).create().get()

        init {
            val page = object : JavaScriptReplyProxy() {
                override fun postMessage(message: String) {
                    answers += message
                }

                override fun postMessage(arrayBuffer: ByteArray) = Unit
            }
            MainActivity::class.java.getDeclaredField("page").apply { isAccessible = true }.set(activity, page)
        }

        fun send(message: JSONObject) {
            val handle = MainActivity::class.java.getDeclaredMethod("handle", String::class.java)
            handle.isAccessible = true
            handle.invoke(activity, message.toString())
        }
    }

    private val permission = JSONObject().put("type", "checkinPermission")

    @Test
    fun asksForThePermissionAndAnswersOnlyWithThePersonsChoice() {
        shadowOf(notifications).setNotificationsEnabled(false) // as before the question
        val screen = Screen()
        screen.send(permission)
        val asked = shadowOf(screen.activity).lastRequestedPermission
        assertEquals(Manifest.permission.POST_NOTIFICATIONS, asked.requestedPermissions.single())
        // The page plans right behind its question: that is no "blocked" yet.
        screen.send(message(System.currentTimeMillis() + HOUR))
        assertTrue(screen.answers.isEmpty())

        shadowOf(notifications).setNotificationsEnabled(true)
        screen.activity.onRequestPermissionsResult(
            asked.requestCode, asked.requestedPermissions, intArrayOf(PackageManager.PERMISSION_GRANTED),
        )
        assertEquals(listOf("""{"type":"checkin","allowed":true}"""), screen.answers)
    }

    @Test
    fun tellsThePageAboutARefusalAndAboutBlockedPlans() {
        shadowOf(notifications).setNotificationsEnabled(false)
        val screen = Screen()
        screen.send(permission)
        val asked = shadowOf(screen.activity).lastRequestedPermission
        screen.activity.onRequestPermissionsResult(
            asked.requestCode, asked.requestedPermissions, intArrayOf(PackageManager.PERMISSION_DENIED),
        )
        screen.send(message(System.currentTimeMillis() + HOUR))
        screen.send(JSONObject().put("type", "checkin")) // cancelling needs no answer
        assertEquals(List(2) { """{"type":"checkin","allowed":false}""" }, screen.answers)
    }

    @Test
    fun answersAtOnceWhenAlreadyAllowed() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        val screen = Screen()
        screen.send(permission)
        screen.send(message(System.currentTimeMillis() + HOUR))
        assertNull(shadowOf(screen.activity).lastRequestedPermission)
        assertEquals(listOf("""{"type":"checkin","allowed":true}"""), screen.answers)
        assertEquals(1, alarms.size)
    }

    @Test
    @Config(sdk = [30])
    fun asksNothingBeforeAndroid13() {
        val screen = Screen()
        screen.send(permission)
        assertNull(shadowOf(screen.activity).lastRequestedPermission)
        assertEquals(listOf("""{"type":"checkin","allowed":true}"""), screen.answers)
    }

    private companion object {
        const val HOUR = 3_600_000L
    }
}
