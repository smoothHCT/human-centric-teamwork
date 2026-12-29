package com.hctresearch.chatbot

import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Deep research against a small stand-in for the search service. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ResearchTest {
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    private val asked = mutableListOf<String>()
    private val answers = ArrayDeque<Pair<Int, String>>()

    private val tavily = Tavily("key", "http://127.0.0.1:${server.localPort}")

    init {
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                socket.use {
                    val input = it.getInputStream().bufferedReader()
                    val first = input.readLine().orEmpty()
                    var length = 0
                    while (true) {
                        val line = input.readLine().orEmpty()
                        if (line.isEmpty()) break
                        if (line.startsWith("Content-Length:", true)) length = line.substringAfter(':').trim().toInt()
                    }
                    val body = CharArray(length).also { chars -> if (length > 0) input.read(chars) }
                    asked += "$first ${String(body)}"
                    val (code, text) = answers.removeFirst()
                    val bytes = text.toByteArray()
                    it.getOutputStream().write(
                        "HTTP/1.1 $code X\r\nContent-Type: application/json\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray() + bytes,
                    )
                }
            }
        }
    }

    @After
    fun stop() = server.close()

    @Test
    fun startsWaitsAndReads() {
        answers += 201 to """{"request_id":"abc-123-def-456","status":"pending"}"""
        assertEquals("abc-123-def-456", tavily.startResearch("Vulkane", false))
        assert(asked.last().startsWith("POST /research ")) { asked.last() }
        assert("\"model\":\"mini\"" in asked.last()) { asked.last() }

        answers += 202 to """{"request_id":"abc-123-def-456","status":"in_progress"}"""
        assertEquals("in_progress", tavily.research("abc-123-def-456").getString("status"))
        assert(asked.last().startsWith("GET /research/abc-123-def-456 ")) { asked.last() }

        answers += 200 to """{"status":"completed","content":"# Vulkane","sources":[{"title":"A","url":"https://a.example/x","favicon":"f"}]}"""
        val done = tavily.research("abc-123-def-456")
        assertEquals("# Vulkane", done.getString("report"))
        assertEquals("https://a.example/x", done.getJSONArray("sources").getJSONObject(0).getString("url"))

        answers += 200 to """{"results":[{"url":"https://a.example/x","raw_content":"Ein Text."}],"failed_results":[]}"""
        assertEquals("Ein Text.", tavily.pages(listOf("https://a.example/x")).getJSONObject(0).getString("text"))
        assert(asked.last().startsWith("POST /extract ")) { asked.last() }
    }

    @Test
    fun aRefusalIsSaidAndAStrangeJobNumberIsNotSent() {
        answers += 432 to """{"detail":{"error":"This request exceeds your plan's set usage limit."}}"""
        val refused = assertThrows(OnlineError::class.java) { tavily.startResearch("x", true) }
        assert("Kontingent" in refused.message!!) { refused.message!! }
        assert("\"model\":\"pro\"" in asked.last()) { asked.last() }
        assertThrows(IllegalArgumentException::class.java) { tavily.research("../search") }
        assertEquals(1, asked.size)
    }
}
