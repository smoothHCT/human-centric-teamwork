package com.hctresearch.chatbot

import android.app.AlarmManager
import android.app.NotificationManager
import android.os.Looper
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Under 18 the app keeps to the phone, also before the page has said anything. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class MinorTest {
    private val context = RuntimeEnvironment.getApplication()
    private val sent = mutableListOf<JSONObject>()
    private var services = 0 // online models and voices asked for

    @Before
    fun entered() {
        context.getSharedPreferences("keys", 0).edit()
            .putString("deepseek", "k").putString("provider", "deepseek").putString("tavily", "t").commit()
        context.getSharedPreferences("voice", 0).edit().putString("elevenlabs", "e").commit()
    }

    private fun settle() = repeat(20) { shadowOf(Looper.getMainLooper()).idle(); Thread.sleep(5) }

    private fun controller() = ChatController(context, { _, _, _ ->
        services++
        throw AssertionError("asked an online model")
    }) { sent += JSONObject(it) }

    private fun last(type: String) = sent.last { it.getString("type") == type }

    @Test
    fun beforeTheAgeIsKnownNothingGoesOnlineAndNothingIsAnnounced() {
        val chat = controller() // before the page has said anything
        val voice = Voice(context, { sent += JSONObject(it) }) {
            services++
            ElevenLabs(it, "http://127.0.0.1:1")
        }
        chat.handle("""{"type":"generate","id":1,"system":"s","history":[],"text":"Hallo"}""")
        chat.handle("""{"type":"search","id":2,"query":"Wetter"}""")
        voice.say("Hallo")
        CheckIn(context).plan(JSONObject().put("at", System.currentTimeMillis() + 60_000).put("title", "Mia"))
        settle()
        assertEquals(0, services)
        assertTrue(last("results").has("error"))
        assertTrue(shadowOf(context.getSystemService(AlarmManager::class.java)).scheduledAlarms.isEmpty())
        // The answer "18 or older" gives back what was chosen before.
        chat.handle("""{"type":"restrict","minor":false}""")
        settle()
        assertEquals("deepseek", last("keys").getString("provider"))
    }

    @Test
    fun noOnlineModelNoSearchAndItStaysSoAfterARestart() {
        val grownUp = controller()
        grownUp.handle("""{"type":"restrict","minor":false}""")
        grownUp.handle("""{"type":"restrict","minor":true}""")
        settle()
        assertEquals("gemma", last("keys").getString("provider"))

        val again = controller() // the app started anew
        again.handle("""{"type":"status"}""")
        again.handle("""{"type":"generate","id":1,"system":"s","history":[],"text":"Hallo"}""")
        again.handle("""{"type":"search","id":2,"query":"Wetter"}""")
        settle()
        assertEquals(0, services)
        assertEquals("gemma", last("keys").getString("provider"))
        assertTrue(last("results").has("error"))
        // What was chosen is still there for a grown-up.
        again.handle("""{"type":"restrict","minor":false}""")
        settle()
        assertEquals("deepseek", last("keys").getString("provider"))
    }

    @Test
    fun withAnElevenLabsKeyTheFigureIsSilentAndNothingIsSent() {
        Minor.set(context, true)
        val voice = Voice(context, { sent += JSONObject(it) }) {
            services++
            ElevenLabs(it, "http://127.0.0.1:1")
        }
        voice.say("Hallo")
        voice.say("Hello", english = true)
        voice.load()
        voice.reportEnglish()
        settle()
        assertEquals(0, services)
        assertEquals("unavailable", last("english").getString("state"))
        assertEquals(2, sent.count { it.getString("type") == "spoken" })
        assertTrue(sent.none { it.getString("type") == "mouth" })
    }

    @Test
    fun theWaitingMessageNeverShows() {
        val notifications = shadowOf(context.getSystemService(NotificationManager::class.java))
        val alarms = shadowOf(context.getSystemService(AlarmManager::class.java))
        val at = System.currentTimeMillis() + 60_000
        val message = JSONObject().put("at", at).put("title", "Mia").put("text", "Wie war es?")
        Minor.set(context, false)
        assertTrue(CheckIn(context).plan(message))
        assertEquals(1, alarms.scheduledAlarms.size)

        Minor.set(context, true)
        CheckIn(context).plan(message)
        assertTrue(alarms.scheduledAlarms.isEmpty())
        CheckIn(context).show()
        assertTrue(notifications.allNotifications.isEmpty())
    }
}
