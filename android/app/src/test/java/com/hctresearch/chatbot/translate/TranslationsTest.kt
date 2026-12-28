package com.hctresearch.chatbot.translate

import java.io.IOException
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

class FakeEngine : Engine {
    override val languages = setOf("de", "en", "es", "fr", "he", "ru")
    val packs = mutableSetOf<String>()
    var tag = "es"
    var broken: Exception? = null
    var slow = 0L
    val translated = mutableListOf<String>()

    override suspend fun downloaded() = packs.toSet()
    override suspend fun download(from: String, to: String) {
        delay(slow)
        broken?.let { throw it }
        packs += listOf(from, to)
    }
    override suspend fun translate(from: String, to: String, text: String): String {
        translated += text
        return "$to:$text"
    }
    override suspend fun delete(language: String) {
        packs -= language
    }
    override suspend fun identify(text: String) = tag
    override fun close() = Unit
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class TranslationsTest {
    private val engine = FakeEngine()
    private val sent = mutableListOf<JSONObject>()
    private var online = true
    private val translations = Translations(engine, { online }, { sent += it })

    private fun JSONObject.strings(key: String) = getJSONArray(key).let { list -> List(list.length()) { list.getString(it) } }

    private suspend fun problem(work: suspend () -> Unit): String {
        try {
            work()
        } catch (e: Problem) {
            return e.message!!
        }
        fail("no problem")
        return ""
    }

    @Test
    fun saysThatItLoadsAndKeepsLinesAndNumbers() = runTest {
        translations.translate(7, listOf("Hola\n12,50 €\n\nAdiós", ""), "es", "de")
        assertEquals(listOf("tr.downloading", "tr.translated"), sent.map { it.getString("type") })
        assertEquals(listOf("es", "de"), sent[0].strings("langs"))
        assertEquals(listOf("de:Hola\n12,50 €\n\nde:Adiós", ""), sent[1].strings("texts"))
        assertEquals("es", sent[1].getString("from"))
        assertEquals(7, sent[1].getInt("id"))
        assertEquals(listOf("Hola", "Adiós"), engine.translated)
        sent.clear()
        translations.translate(8, listOf("Sí"), "es", "de") // already there
        assertEquals(listOf("tr.translated"), sent.map { it.getString("type") })
    }

    @Test
    fun englishNeedsNoPackAndTheSameLanguageNoWork() = runTest {
        translations.translate(1, listOf("Hello"), "en", "de")
        assertEquals(listOf("de"), sent[0].strings("langs"))
        sent.clear()
        translations.translate(2, listOf("Hallo"), "de", "de")
        assertEquals(listOf("Hallo"), sent.single().strings("texts"))
    }

    @Test
    fun findsOutTheLanguageByItself() = runTest {
        engine.tag = "iw"
        translations.translate(1, listOf("שלום"), "", "de")
        assertEquals("he", sent.last().getString("from"))
        for (unsure in listOf("und", "ru-Latn", "xx")) {
            engine.tag = unsure
            assertEquals(Translations.UNKNOWN_LANGUAGE, problem { translations.translate(2, listOf("abc"), "", "de") })
        }
        engine.tag = "es"
        assertEquals(Translations.UNKNOWN_LANGUAGE, problem { translations.translate(3, listOf("12,50"), "", "de") })
    }

    @Test
    fun explainsWhyAPackDidNotCome() = runTest {
        online = false
        assertTrue(problem { translations.translate(1, listOf("Hola"), "es", "de") }.contains("Internet"))
        assertTrue(sent.isEmpty())
        online = true
        engine.slow = Translations.DOWNLOAD_LIMIT + 1
        assertTrue(problem { translations.translate(2, listOf("Hola"), "es", "de") }.contains("zu lange"))
        engine.slow = 0
        engine.broken = IOException("not enough space")
        assertTrue(problem { translations.translate(3, listOf("Hola"), "es", "de") }.contains("Platz"))
        engine.broken = IOException("boom")
        assertTrue(problem { translations.translate(4, listOf("Hola"), "es", "de") }.contains("Sprachpaket"))
        assertTrue(problem { translations.translate(5, listOf("Hola"), "tlh", "de") }.contains("nicht übersetzen"))
    }

    @Test
    fun listsAndDeletesPacksButNeverEnglish() = runTest {
        engine.packs += listOf("de", "es")
        translations.langs(1)
        assertEquals(engine.languages.sorted(), sent.last().strings("all"))
        assertEquals(listOf("de", "en", "es"), sent.last().strings("downloaded"))
        translations.delete(2, "es")
        translations.delete(3, "en")
        assertEquals("tr.langs", sent.last().getString("type"))
        assertEquals(listOf("de", "en"), sent.last().strings("downloaded"))
    }
}
