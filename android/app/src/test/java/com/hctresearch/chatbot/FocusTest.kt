package com.hctresearch.chatbot

import android.content.Intent
import android.media.AudioManager
import android.os.Looper
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.net.InetAddress
import java.net.ServerSocket
import java.time.Duration
import kotlin.concurrent.thread

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class FocusTest {
    private val context = RuntimeEnvironment.getApplication()
    private val sent = mutableListOf<JSONObject>()
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun waitFor(what: () -> Boolean) {
        repeat(300) { idle(); if (what()) return; Thread.sleep(10) }
        throw AssertionError("timed out: $sent")
    }

    @Test
    fun soundIsClaimedAndGivenBack() {
        Minor.set(context, false) // a grown-up has answered the age question
        // Lists one voice; speech requests hang, as a long sentence would.
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                thread(isDaemon = true) {
                    val input = socket.getInputStream().bufferedReader()
                    val first = input.readLine().orEmpty()
                    while (input.readLine().orEmpty().isNotEmpty()) Unit
                    val out = socket.getOutputStream()
                    if ("voices" in first) {
                        val body = """{"voices":[{"voice_id":"d","name":"Lena","labels":{"gender":"female"}}]}""".toByteArray()
                        out.write("HTTP/1.1 200 OK\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n".toByteArray())
                        out.write(body)
                        socket.close()
                    } else {
                        Thread.sleep(20_000)
                        socket.close()
                    }
                }
            }
        }
        context.getSharedPreferences("voice", 0).edit().putString("elevenlabs", "k").commit()
        val voice = Voice(context, { sent += JSONObject(it) }) { ElevenLabs(it, "http://127.0.0.1:${server.localPort}") }
        waitFor { sent.any { it.optString("type") == "voice" && it.optString("state") == "ready" } }
        val audio = shadowOf(context.getSystemService(AudioManager::class.java))

        voice.say("Ein langer Satz.")
        idle()
        assertNotNull("focus asked for", audio.lastAudioFocusRequest)
        sent.clear()
        context.sendBroadcast(Intent(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
        idle()
        assertEquals("headphones pulled: she stops and the page is told", "spoken", sent.last().getString("type"))
        assertNull("not given back at once", audio.lastAbandonedAudioFocusRequest)
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(2))
        assertNotNull("given back afterwards", audio.lastAbandonedAudioFocusRequest)

        audio.setNextFocusRequestResponse(AudioManager.AUDIOFOCUS_REQUEST_FAILED)
        sent.clear()
        voice.say("Während eines Anrufs.")
        idle()
        assertEquals("refused: nothing is said and the page is not left waiting", "spoken", sent.last().getString("type"))
        voice.close()
        server.close()
    }
}
