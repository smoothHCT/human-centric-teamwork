package com.hctresearch.chatbot

import android.content.Intent
import android.net.Uri
import java.io.ByteArrayInputStream
import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ToolsTest {
    private val context = RuntimeEnvironment.getApplication()

    @Test
    fun worksOutTheSha256OfAStream() {
        assertEquals(
            "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
            Checksum.sha256(ByteArrayInputStream("test".toByteArray())),
        )
        var read = 0L
        Checksum.sha256(ByteArrayInputStream(ByteArray(200_000)), progress = { read = it })
        assertEquals(200_000L, read)
        assertNull(Checksum.sha256(ByteArrayInputStream(ByteArray(10)), stopped = { true }))
    }

    @Test
    fun takesOnlyFilesAnotherAppGrants() {
        assertTrue(Checksum.allowed(Uri.parse("content://downloads/1")))
        assertFalse(Checksum.allowed(Uri.parse("file:///data/data/com.hctresearch.chatbot/shared_prefs/keys.xml")))
        assertFalse(Checksum.allowed(Uri.parse("content://com.hctresearch.chatbot.photos/share/x")))
        assertFalse(Checksum.allowed(Uri.parse("content://0@com.hctresearch.chatbot.photos/share/x")))
    }

    @Test
    fun aShareIsHandedToTheChatAndAnOwnFileIsNot() {
        fun share(uri: String) = Intent(Intent.ACTION_SEND).setType("application/octet-stream")
            .putExtra(Intent.EXTRA_STREAM, Uri.parse(uri))
        val taken = Checksum.forward(context, share("content://downloads/1"))
        assertEquals(Checksum.ACTION, taken.action)
        assertEquals("content://downloads/1", taken.data.toString())
        assertNull(Checksum.forward(context, share("content://com.hctresearch.chatbot.photos/share/x")).action)
        // Before the page listens it waits, and it is taken only once.
        val checksum = Checksum(context) {}
        assertTrue(checksum.open(taken))
        assertFalse(checksum.open(taken))
    }

    @Test
    fun asksOpenRouterWhetherAModelSees() {
        val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        var asked = 0
        val body = """{"data":[{"id":"a/sees","architecture":{"input_modalities":["text","image"]}},
            {"id":"a/reads","architecture":{"input_modalities":["text"]}}]}"""
        thread(isDaemon = true) {
            while (true) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                socket.use {
                    val lines = it.getInputStream().bufferedReader()
                    while (!lines.readLine().isNullOrEmpty()) Unit
                    asked++
                    it.getOutputStream().write(
                        "HTTP/1.1 200 OK\r\nContent-Length: ${body.toByteArray().size}\r\nConnection: close\r\n\r\n$body".toByteArray(),
                    )
                }
            }
        }
        val sight = Sight("http://127.0.0.1:${server.localPort}")
        try {
            assertEquals(true, sight.openRouter("a/sees"))
            assertEquals(false, sight.openRouter("a/reads"))
            assertNull(sight.openRouter("a/unknown"))
            assertEquals(true, sight.openRouter("a/sees"))
            assertEquals(3, asked) // what is known is not asked again
        } finally {
            server.close()
        }
        assertNull(Sight("http://127.0.0.1:9").openRouter("a/sees"))
    }
}
