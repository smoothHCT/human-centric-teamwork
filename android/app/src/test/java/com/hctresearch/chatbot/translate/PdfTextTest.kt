package com.hctresearch.chatbot.translate

import android.graphics.Bitmap
import android.util.Base64
import java.io.File
import java.nio.file.Files
import kotlin.coroutines.EmptyCoroutineContext
import kotlinx.coroutines.test.runTest
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

// The pages themselves are drawn by Android (not available here): a stand-in
// hands out pictures, and the reading, the limits and the messages are tested.
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PdfTextTest {
    private val sent = mutableListOf<JSONObject>()
    private var blocks = listOf<List<String>>()
    private var closed = 0
    private var total = 3
    private val finder = object : TextFinder {
        override suspend fun find(image: Bitmap) = blocks.map { lines -> lines.map { OcrLine(it, emptyList()) } }
    }
    private val cache: File = Files.createTempDirectory("cache").toFile()
    private val pdf = PdfText(finder, cache, { sent += it }, EmptyCoroutineContext) { _, _ ->
        object : Pages {
            override val count = total

            override fun draw(index: Int) = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)

            override fun close() {
                closed++
            }
        }
    }

    private fun data(content: String) = "data:application/pdf;base64," + Base64.encodeToString(content.toByteArray(), Base64.NO_WRAP)

    @Test
    fun readsPageByPageAndTellsWhere() = runTest {
        blocks = listOf(listOf("Die Foto-", "synthese braucht", "Licht."), listOf("- Wasser", "- Luft"))
        pdf.read(7, data("%PDF-1.7 ..."))
        assertEquals(listOf("tr.page", "tr.page", "tr.page", "tr.pdftext"), sent.map { it.getString("type") })
        assertEquals(2, sent[1].getInt("page"))
        assertEquals(3, sent[1].getInt("pages"))
        val answer = sent.last()
        assertTrue(answer.getString("text").startsWith("Die Fotosynthese braucht Licht.\n\n- Wasser\n- Luft\n\n"))
        assertEquals(3, answer.getInt("read"))
        assertEquals(3, answer.getInt("total"))
        assertEquals(false, answer.getBoolean("cut"))
        assertEquals(1, closed)
    }

    @Test
    fun stopsAtTheLimits() = runTest {
        total = 57
        blocks = listOf(listOf("Ein Satz."))
        pdf.read(1, data("%PDF-1.4"))
        assertEquals(PdfText.MAX_PAGES, sent.last().getInt("read"))
        assertEquals(57, sent.last().getInt("total"))

        sent.clear()
        blocks = listOf(listOf("wort ".repeat(5000)))
        pdf.read(2, data("%PDF-1.4"))
        val answer = sent.last()
        assertEquals(true, answer.getBoolean("cut"))
        assertTrue(answer.getString("text").length <= PdfText.MAX_TEXT)
        assertTrue(answer.getInt("read") < PdfText.MAX_PAGES)
    }

    @Test
    fun saysWhenThereIsNothingOrNoPdf() = runTest {
        val empty = runCatching { pdf.read(1, data("%PDF-1.4")) }.exceptionOrNull()
        assertTrue(empty is Problem && empty.message!!.contains("keinen Text"))
        assertEquals(1, closed)
        assertThrows(Problem::class.java) { PdfText.decode("data:application/pdf;base64,!!!!") }
        assertThrows(Problem::class.java) { PdfText.decode(data("PK not a pdf")) }
        assertThrows(Problem::class.java) { PdfText.decode("https://example.org/a.pdf") }
        val huge = "data:application/pdf;base64," + "A".repeat(PdfText.MAX_BYTES / 3 * 4 + 12)
        val tooBig = assertThrows(Problem::class.java) { PdfText.decode(huge) }
        assertTrue(tooBig.message!!.contains("zu groß"))
    }
}
