package com.hctresearch.chatbot

import android.os.Looper
import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ProviderTest {
    private val context = RuntimeEnvironment.getApplication()
    private val sent = mutableListOf<JSONObject>()
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    @Volatile private var mode = "ok"
    private val release = CountDownLatch(1)

    @Before
    fun start() {
        Minor.set(context, false) // a grown-up has answered the age question
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                thread(isDaemon = true) {
                    socket.use {
                        val input = it.getInputStream().bufferedReader()
                        var length = 0
                        while (true) {
                            val line = input.readLine().orEmpty()
                            if (line.isEmpty()) break
                            if (line.startsWith("Content-Length:", true)) length = line.substringAfter(':').trim().toInt()
                        }
                        repeat(length) { _ -> input.read() }
                        val out = it.getOutputStream()
                        fun write(t: String) { out.write(t.toByteArray()); out.flush() }
                        if (mode == "refuse") {
                            write("HTTP/1.1 401 Unauthorized\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}")
                        } else {
                            write("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n")
                            write("data: {\"choices\":[{\"delta\":{\"content\":\"Hallo\"}}]}\n\n")
                            if (mode == "slow") release.await(20, TimeUnit.SECONDS)
                            runCatching {
                                write("data: {\"choices\":[{\"delta\":{\"content\":\" du\"}}]}\n\n")
                                write("data: [DONE]\n\n")
                            }
                        }
                    }
                }
            }
        }
    }

    @After
    fun stop() {
        release.countDown()
        server.close()
    }

    private val asked = mutableListOf<String>()

    private fun controller() = ChatController(context, { provider, key, model ->
        asked += "$provider $key $model"
        val base = "http://127.0.0.1:${server.localPort}"
        if (provider == "openrouter") CloudModel.openRouter(key, model, base) else CloudModel.deepSeek(key, base)
    }) {
        sent += JSONObject(it)
    }

    private fun await(what: () -> Boolean) {
        val end = System.currentTimeMillis() + 10_000
        while (!what()) {
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(20)
            check(System.currentTimeMillis() < end) { "timed out: $sent" }
        }
    }

    private fun last(type: String) = sent.last { it.getString("type") == type }
    private fun status() = last("status").let { "${it.getString("state")} ${it.getString("engine")}" }
    private fun ask(chat: ChatController, id: Int) = chat.handle(
        JSONObject().put("type", "generate").put("id", id).put("system", "s").put("text", "Hi").put("history", org.json.JSONArray()).toString(),
    )
    private fun ended(id: Int) = sent.any { it.optInt("id") == id && it.getString("type") in listOf("done", "error") }
    private fun words(id: Int) = sent.filter { it.optInt("id") == id && it.getString("type") == "token" }.joinToString("") { it.getString("text") }

    @Test
    fun switchesBetweenPhoneAndDeepSeek() {
        val chat = controller()
        chat.handle("""{"type":"status"}""")
        assertEquals("missing gemma", status())

        chat.handle("""{"type":"keys","deepseek":" k-secret "}""")
        assertEquals("gemma", last("keys").getString("provider"))
        assertEquals(true, last("keys").getBoolean("deepseek"))

        chat.handle("""{"type":"keys","provider":"deepseek"}""")
        assertEquals("ready deepseek", status())
        assertEquals("deepseek", last("keys").getString("provider"))

        ask(chat, 1)
        await { ended(1) }
        assertEquals("Hallo du", words(1))
        assertEquals("done", sent.last { it.optInt("id") == 1 }.getString("type"))

        mode = "refuse"
        ask(chat, 2)
        await { ended(2) }
        assertEquals("DeepSeek: Der Schlüssel ist ungültig. (HTTP 401)", sent.last { it.optInt("id") == 2 }.getString("message"))

        mode = "slow"
        ask(chat, 3)
        await { words(3) == "Hallo" }
        chat.handle("""{"type":"stop","id":3}""")
        await { ended(3) }
        assertEquals("done", sent.last { it.optInt("id") == 3 }.getString("type"))
        assertEquals("Hallo", words(3))

        // OpenRouter next to it: its own key, a model that can be changed.
        mode = "ok"
        chat.handle("""{"type":"keys","openrouter":"or-secret","provider":"openrouter"}""")
        assertEquals("ready openrouter", status())
        assertEquals("google/gemma-4-31b-it:free", last("keys").getString("openrouterModel"))
        ask(chat, 4)
        await { ended(4) }
        assertEquals("Hallo du", words(4))
        chat.handle("""{"type":"keys","openrouterModel":"~deepseek/deepseek-flash-latest"}""")
        ask(chat, 5)
        await { ended(5) }
        assertEquals(listOf("openrouter or-secret google/gemma-4-31b-it:free", "openrouter or-secret ~deepseek/deepseek-flash-latest"), asked.takeLast(2))
        chat.handle("""{"type":"keys","openrouter":""}""")
        assertEquals("missing gemma", status())
        chat.handle("""{"type":"keys","provider":"deepseek"}""")
        assertEquals("ready deepseek", status())

        // A restart keeps the choice; the page never sees the key.
        val again = controller()
        again.handle("""{"type":"status"}""")
        assertEquals("ready deepseek", status())
        assertFalse(sent.any { "k-secret" in it.toString() || "or-secret" in it.toString() })

        again.handle("""{"type":"keys","provider":"gemma"}""")
        assertEquals("missing gemma", status())
        again.handle("""{"type":"keys","provider":"deepseek"}""")
        again.handle("""{"type":"keys","deepseek":""}""")
        assertEquals("missing gemma", status())
        assertEquals("gemma", last("keys").getString("provider"))
    }
}
