package com.hctresearch.chatbot.translate

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Looper
import android.provider.CalendarContract
import android.webkit.PermissionRequest
import com.hctresearch.chatbot.MainActivity
import java.time.ZoneId
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PhoneTest {
    private val origin = "https://appassets.androidplatform.net"
    private val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
    private val sent = mutableListOf<JSONObject>()
    private var quiet = 0
    private val phone = PhoneTranslator(activity, origin, { quiet++ }) { sent += JSONObject(it) }

    private fun handle(type: String, more: JSONObject.() -> Unit = {}) = phone.handle(JSONObject().put("type", type).apply(more))

    private class Request(private val from: String, private vararg val wanted: String) : PermissionRequest() {
        var granted: List<String>? = null
        var denied = false
        override fun getOrigin(): Uri = Uri.parse(from)
        override fun getResources(): Array<String> = arrayOf(*wanted)
        override fun grant(resources: Array<out String>) {
            granted = resources.toList()
        }
        override fun deny() {
            denied = true
        }
    }

    @Test
    fun onlyOurPageGetsTheCameraAndOnlyThePicture() {
        val video = PermissionRequest.RESOURCE_VIDEO_CAPTURE
        val sound = PermissionRequest.RESOURCE_AUDIO_CAPTURE
        val early = Request("$origin/", video)
        phone.webPermission(early)
        assertTrue(early.denied) // the person has not allowed it
        shadowOf(activity.application).grantPermissions(Manifest.permission.CAMERA)
        val own = Request("$origin/", video, sound)
        phone.webPermission(own)
        assertEquals(listOf(video), own.granted)
        for (other in listOf(Request("https://example.org/", video), Request("http://appassets.androidplatform.net/", video), Request("$origin/", sound))) {
            phone.webPermission(other)
            assertTrue(other.denied)
        }
    }

    @Test
    fun asksForTheCameraOnceAndAnswersEveryQuestion() {
        handle("tr.camera") { put("id", 1) }
        handle("tr.camera") { put("id", 2) }
        assertTrue(sent.isEmpty())
        assertEquals(listOf(Manifest.permission.CAMERA), shadowOf(activity).lastRequestedPermission.requestedPermissions.toList())
        shadowOf(activity.application).grantPermissions(Manifest.permission.CAMERA)
        phone.permission(PhoneTranslator.CAMERA)
        assertEquals(listOf(1, 2), sent.map { it.getInt("id") })
        assertTrue(sent.all { it.getString("type") == "tr.camera" && it.getBoolean("granted") })
    }

    @Test
    fun tellsThePageToOpenOnceItListens() {
        val tile = Intent(PhoneTranslator.ACTION_OPEN)
        assertTrue(phone.open(tile))
        assertTrue(sent.isEmpty())
        handle("tr.ready")
        assertEquals("tr.open", sent.single().getString("type"))
        assertFalse(phone.open(tile)) // only once
        assertTrue(phone.open(Intent(PhoneTranslator.ACTION_OPEN)))
        assertEquals(2, sent.size)
        phone.open(Intent(PhoneTranslator.ACTION_OPEN).addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY))
        assertEquals(2, sent.size)
    }

    @Test
    fun theTileHandsOverToTheOneChat() {
        val trampoline = Robolectric.buildActivity(TranslateActivity::class.java).setup().get()
        val next = shadowOf(trampoline).nextStartedActivity
        assertEquals(MainActivity::class.java.name, next.component!!.className)
        assertEquals(PhoneTranslator.ACTION_OPEN, next.action)
        assertTrue(next.flags and Intent.FLAG_ACTIVITY_SINGLE_TOP != 0)
        assertTrue(trampoline.isFinishing)
    }

    @Test
    fun fillsInTheCalendarEntry() {
        val zone = ZoneId.of("Europe/Berlin")
        val timed = PhoneExtras.calendarIntent("Elternabend", "2027-05-14", "10:30", zone)
        assertEquals("Elternabend", timed.getStringExtra(CalendarContract.Events.TITLE))
        assertEquals(1810283400000L, timed.getLongExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, 0))
        val day = PhoneExtras.calendarIntent("Frist", "2027-05-14", null, zone)
        assertTrue(day.getBooleanExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, false))
        assertEquals(1810252800000L, day.getLongExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, 0))
    }

    @Test
    fun aFileNameNeverBecomesAPath() {
        assertEquals("_.._shared_prefs_keys.xml", PhoneExtras.safeName("../../shared_prefs/keys.xml"))
        assertEquals("Datei", PhoneExtras.safeName(" .. "))
        assertEquals(80, PhoneExtras.safeName("a".repeat(200) + ".docx").length)
        assertTrue(PhoneExtras.safeName("a".repeat(200) + ".docx").endsWith(".docx"))
    }

    @Test
    fun sharesAFileThroughOurProvider() {
        handle("tr.sharefile") { put("name", "Brief.txt").put("mime", "text/plain").put("data", "SGFsbG8=") }
        @Suppress("DEPRECATION")
        val share = shadowOf(activity).nextStartedActivity.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)!!
        @Suppress("DEPRECATION")
        val uri = share.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)!!
        assertEquals("com.hctresearch.chatbot.photos", uri.authority)
        assertEquals("Hallo", java.io.File(activity.cacheDir, "share/Brief.txt").readText())
    }

    @Test
    fun savesWhereThePersonChooses() {
        handle("tr.save") { put("id", 5).put("name", "Protokoll.txt").put("mime", "text/plain").put("data", "SGFsbG8=") }
        val asked = shadowOf(activity).nextStartedActivityForResult
        assertEquals(Intent.ACTION_CREATE_DOCUMENT, asked.intent.action)
        assertEquals("Protokoll.txt", asked.intent.getStringExtra(Intent.EXTRA_TITLE))
        val target = Uri.parse("content://documents/1")
        val out = java.io.ByteArrayOutputStream()
        shadowOf(activity.contentResolver).registerOutputStream(target, out)
        assertTrue(phone.result(asked.requestCode, Activity.RESULT_OK, Intent().setData(target)))
        val deadline = System.currentTimeMillis() + 5000
        while (sent.isEmpty() && System.currentTimeMillis() < deadline) {
            Thread.sleep(10)
            shadowOf(Looper.getMainLooper()).idle()
        }
        assertEquals("tr.saved", sent.single().getString("type"))
        assertEquals("Hallo", out.toString())
        sent.clear()
        handle("tr.save") { put("id", 6).put("name", "x").put("data", "SGFsbG8=") }
        phone.result(PhoneExtras.SAVE, Activity.RESULT_CANCELED, null)
        assertEquals("tr.error", sent.single().getString("type"))
    }
}
