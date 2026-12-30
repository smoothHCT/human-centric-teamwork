package com.hctresearch.chatbot.translate

import android.graphics.Bitmap
import android.util.Base64
import java.io.ByteArrayOutputStream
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
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
@GraphicsMode(GraphicsMode.Mode.NATIVE) // real decoding
class ReaderTest {
    private val engine = FakeEngine()
    private val sent = mutableListOf<JSONObject>()
    private var lines = listOf<OcrLine>()
    private var looked = 0 to 0
    private val finder = object : TextFinder {
        override suspend fun find(image: Bitmap): List<List<OcrLine>> {
            looked = image.width to image.height
            return listOf(lines)
        }
    }
    private val reader =
        Reader(finder, Translations(engine, { true }, { sent += it }), { sent += it }, EmptyCoroutineContext)

    private fun jpeg(width: Int, height: Int): String {
        val out = ByteArrayOutputStream()
        Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 80, out)
        return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    private fun line(text: String, width: Double) =
        OcrLine(text, listOf(Pt(10.0, 20.0), Pt(10 + width, 20.0), Pt(10 + width, 40.0), Pt(10.0, 40.0)))

    @Test
    fun answersInThePixelsOfThePictureThePageSent() = runTest {
        lines = listOf(line("SOPA DEL DIA 5,00 €", 190.0))
        reader.read(4, jpeg(4000, 3000), "", "de")
        assertEquals(2000 to 1500, looked) // made smaller for reading
        assertEquals(listOf("tr.found", "tr.downloading", "tr.translated"), sent.map { it.getString("type") })
        val found = sent[0]
        assertEquals("es", found.getString("from"))
        assertEquals(4000 to 3000, found.getInt("width") to found.getInt("height"))
        val unit = found.getJSONArray("units").getJSONObject(0)
        assertEquals("SOPA DEL DIA", unit.getString("text"))
        assertEquals("5,00 €", unit.getString("price"))
        assertEquals("[20,40,240,40]", unit.getJSONArray("box").toString())
        assertEquals("line", unit.getString("kind"))
        assertEquals("de:Sopa del dia", sent[2].getJSONArray("texts").getString(0))
    }

    @Test
    fun scansForTheChatWithoutTranslating() = runTest {
        lines = listOf(line("SOPA DEL DIA", 190.0))
        reader.scan(-3, jpeg(4000, 3000))
        val answer = sent.single()
        assertEquals("tr.scanned", answer.getString("type"))
        assertEquals(-3, answer.getInt("id"))
        val found = answer.getJSONArray("lines").getJSONObject(0)
        assertEquals("SOPA DEL DIA", found.getString("text"))
        assertEquals("[[20,40],[400,40],[400,80],[20,80]]", found.getJSONArray("quad").toString())

        sent.clear()
        lines = emptyList()
        reader.scan(-4, jpeg(100, 100))
        assertEquals(0, sent.single().getJSONArray("lines").length())
    }

    @Test
    fun saysWhenThereIsNothingToRead() = runTest {
        val message = runCatching { reader.read(1, jpeg(100, 100), "es", "de") }.exceptionOrNull()
        assertTrue(message is Problem && message.message!!.contains("keinen Text"))
        val russian = runCatching { reader.read(2, jpeg(100, 100), "ru", "de") }.exceptionOrNull()
        assertTrue(russian is Problem && russian.message!!.contains("lateinische Schrift"))
        assertTrue(sent.isEmpty())
        assertThrows(Problem::class.java) { Reader.decode("data:,") }
        assertThrows(Problem::class.java) { Reader.decode("data:image/jpeg;base64,AAAA") }
        assertThrows(Problem::class.java) { Reader.decode("https://example.org/x.jpg") }
    }
}
