package com.hctresearch.chatbot

import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Looking things up against a small stand-in for Wikipedia. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class WikipediaTest {
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    private val asked = mutableListOf<String>() // the first line and the User-Agent
    private val answers = ArrayDeque<Pair<Int, String>>()

    private val wikipedia = Wikipedia("http://127.0.0.1:${server.localPort}/w/api.php")

    init {
        thread(isDaemon = true) {
            while (!server.isClosed) {
                val socket = runCatching { server.accept() }.getOrNull() ?: break
                socket.use {
                    val input = it.getInputStream().bufferedReader()
                    var request = input.readLine().orEmpty()
                    while (true) {
                        val line = input.readLine().orEmpty()
                        if (line.isEmpty()) break
                        if (line.startsWith("User-Agent:", true)) request += " | " + line.substringAfter(':').trim()
                    }
                    asked += request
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

    private fun page(id: Int, index: Int, title: String, extract: String) =
        """{"pageid":$id,"index":$index,"title":"$title","fullurl":"https://de.wikipedia.org/wiki/$title","extract":"$extract"}"""

    @Test
    fun theWordsNotTheQuestionAreLookedFor() {
        assertEquals("Angela Merkel", Wikipedia.terms("Wer ist Angela Merkel?"))
        assertEquals("Kloster Weltenburg", Wikipedia.terms("Was weißt du über das Kloster Weltenburg?"))
        assertEquals("Zettelkasten von Luhmann", Wikipedia.terms("Schlag in Wikipedia nach: Zettelkasten von Luhmann"))
        assertEquals("Wer ist er?", Wikipedia.terms("Wer ist er?")) // nothing would be left
    }

    @Test
    fun findsInTheOrderOfTheRankAndSaysWhoAsks() {
        answers += 200 to """{"batchcomplete":true,"query":{"pages":[${page(2, 2, "B", "Zweiter.")},${page(1, 1, "A", "Erster.")}]}}"""
        val found = wikipedia.search("Was ist ein Quasar?")
        assertEquals("A", found.getJSONObject(0).getString("title"))
        assertEquals("Erster.", found.getJSONObject(0).getString("content"))
        assertEquals("https://de.wikipedia.org/wiki/B", found.getJSONObject(1).getString("url"))
        assertFalse(found.getJSONObject(0).has("text"))
        assertTrue(asked.single(), "gsrsearch=Quasar&" in asked.single() && asked.single().endsWith("| ${Wikipedia.AGENT}"))
    }

    @Test
    fun aWholeArticleWithoutItsListsForANotebook() {
        answers += 200 to """{"query":{"pages":[${page(7, 1, "Lava", "Lava ist heiß.")}]}}"""
        answers += 200 to """{"query":{"pages":[{"pageid":7,"extract":"Lava ist heiß.\n\n== Arten ==\nEs gibt mehrere.\n\n== Literatur ==\nEin Buch."}]}}"""
        val text = wikipedia.search("Lava", true).getJSONObject(0).getString("text")
        assertTrue(text, "Es gibt mehrere." in text && "Ein Buch." !in text)
        assertTrue(asked.last(), "pageids=7" in asked.last())
    }

    @Test
    fun deepResearchAsksForManyAndReadsOneWholeArticle() {
        answers += 200 to """{"query":{"pages":[${page(1, 1, "Lava", "Kurz.")}]}}"""
        assertEquals(1, wikipedia.search("Lava", asked = 50).length())
        assertTrue(asked.last(), "gsrlimit=10&" in asked.last())
        val long = "Lava ist heiß. ".repeat(3_000) + "Ganz am Ende."
        answers += 200 to """{"query":{"pages":[{"pageid":7,"title":"Lava","extract":"$long\n\n== Weblinks ==\nEin Link."}]}}"""
        val article = wikipedia.read("https://de.wikipedia.org/wiki/Gro%C3%9Fe_Lava")
        assertEquals(long, article.getString("text")) // all of it, without the lists at its end
        assertTrue(asked.last(), "titles=Gro%C3%9Fe+Lava&redirects=1" in asked.last())
        assertThrows(OnlineError::class.java) { wikipedia.read("https://example.org/wiki/Lava") }
        assertEquals(2, asked.size)
    }

    @Test
    fun nothingFoundTriesTheNamesAloneAndStops() {
        answers += 200 to """{"batchcomplete":true}"""
        answers += 200 to """{"batchcomplete":true}"""
        assertEquals(0, wikipedia.search("Wo liegt Hinterzarten").length())
        assertEquals(2, asked.size)
        assertTrue(asked.last(), "gsrsearch=Hinterzarten&" in asked.last())
    }

    @Test
    fun tooManyRequestsAreSaidPlainly() {
        answers += 429 to "You are making too many requests."
        val error = assertThrows(OnlineError::class.java) { wikipedia.search("Lava") }
        assertTrue(error.message, "Zu viele Anfragen" in error.message.orEmpty())
    }
}
