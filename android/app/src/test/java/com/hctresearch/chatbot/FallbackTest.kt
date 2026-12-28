package com.hctresearch.chatbot

import android.os.Looper
import java.io.File
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class FallbackTest {
    private val context = RuntimeEnvironment.getApplication()
    private val sent = mutableListOf<JSONObject>()
    @Volatile private var up = false
    private var asked = 0
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))

    @Before
    fun start() {
        Minor.set(context, false) // a grown-up has answered the age question
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                socket.use {
                    val input = it.getInputStream().bufferedReader()
                    while (input.readLine().orEmpty().isNotEmpty()) Unit // request headers
                    asked++
                    val body = if (up) {
                        """{"voices":[{"voice_id":"d","name":"Lena","labels":{"gender":"female"}}]}"""
                    } else {
                        """{"detail":{"message":"missing the permission voices_read"}}"""
                    }.toByteArray()
                    val status = if (up) "200 OK" else "401 Unauthorized"
                    it.getOutputStream().apply {
                        write("HTTP/1.1 $status\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n".toByteArray())
                        write(body)
                        flush()
                    }
                }
            }
        }
        context.getSharedPreferences("voice", 0).edit().putString("elevenlabs", "k").commit()
    }

    @After
    fun stop() = server.close()

    private fun voice() = Voice(context, { sent += JSONObject(it) }) {
        ElevenLabs(it, "http://127.0.0.1:${server.localPort}")
    }

    private fun status() = sent.last { it.getString("type") == "voice" }
    private fun notices() = sent.filter { it.getString("type") == "notice" }

    private fun waitFor(what: () -> Boolean) {
        repeat(300) {
            shadowOf(Looper.getMainLooper()).idle()
            if (what()) return
            Thread.sleep(10)
        }
        throw AssertionError("timed out: $sent")
    }

    private fun settle() {
        repeat(40) { shadowOf(Looper.getMainLooper()).idle(); Thread.sleep(10) }
    }

    // Files of the right size make the phone's voice count as downloaded.
    private fun downloadedVoice() {
        val field = VoiceStore::class.java.getDeclaredField("PARTS").apply { isAccessible = true }
        val folder = File(context.getExternalFilesDir(null), "pocket").apply { mkdirs() }
        for (part in field.get(null) as List<*>) {
            fun read(name: String) = part!!.javaClass.getDeclaredField(name).apply { isAccessible = true }.get(part)
            RandomAccessFile(File(folder, read("name") as String), "rw").use { it.setLength(read("size") as Long) }
        }
    }

    @Test
    fun phoneVoiceStaysWhenElevenLabsFails() {
        downloadedVoice()
        val voice = voice()
        waitFor { notices().isNotEmpty() }
        settle()
        assertEquals("ready", status().getString("state"))
        assertEquals("Anna", status().getString("name"))
        assertTrue("voices_read" in notices().single().getString("text"))
    }

    @Test
    fun withoutAnyVoiceTheReasonAndARetryAreShown() {
        val voice = voice()
        waitFor { sent.any { it.optString("state") == "error" } }
        assertTrue("voices_read" in status().getString("detail"))
        assertTrue(notices().isEmpty())
        up = true // the permission was added; the person taps the message
        voice.load()
        waitFor { status().getString("state") == "ready" }
        assertEquals("Lena", status().getString("name"))
    }

    @Test
    fun connectsByItselfWithTheNextReply() {
        val voice = voice()
        waitFor { sent.any { it.optString("state") == "error" } }
        up = true
        voice.say("Hallo")
        waitFor { status().getString("state") == "ready" }
        assertEquals("Lena", status().getString("name"))
        val before = asked
        voice.next()
        settle()
        assertEquals("connected: nothing more is fetched", before, asked)
    }

    @Test
    fun removingTheKeyLeavesNoError() {
        val voice = voice()
        waitFor { sent.any { it.optString("state") == "error" } }
        voice.connect("")
        assertEquals("missing", status().getString("state"))
        assertEquals("", status().getString("detail"))
    }
}
