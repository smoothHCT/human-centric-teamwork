package com.hctresearch.chatbot.translate

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import java.io.Closeable
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject

/** An opened PDF: its pages as pictures. */
interface Pages : Closeable {
    val count: Int

    fun draw(index: Int): Bitmap
}

/**
 * tr.pdf: the text of a PDF for a notebook. Each page is drawn and read like a
 * photo (tr.page tells which one), the text comes back in tr.pdftext. The file
 * comes from anywhere and is not trusted: its size, pages and text are limited,
 * and no copy of it stays on the phone.
 */
class PdfText(
    private val finder: TextFinder,
    private val cache: File,
    private val send: (JSONObject) -> Unit,
    private val work: kotlin.coroutines.CoroutineContext = Dispatchers.Default,
    private val open: (ByteArray, File) -> Pages = ::render,
) {
    suspend fun read(id: Int, data: String) {
        val pages = withContext(work) { open(decode(data), cache) }
        val text = StringBuilder()
        var done = 0
        var cut = false
        var total = 0
        try {
            total = pages.count
            if (total <= 0) throw Problem(BROKEN)
            val wanted = minOf(total, MAX_PAGES)
            while (done < wanted && !cut) {
                currentCoroutineContext().ensureActive()
                send(Translations.message("tr.page", id).put("page", done + 1).put("pages", wanted))
                val page = done
                val words = withContext(work) { wordsOf(pages.draw(page)) }
                done++
                if (words.isEmpty()) continue
                if (text.isNotEmpty()) text.append("\n\n")
                text.append(words)
                if (text.length > MAX_TEXT) {
                    text.setLength(max(text.lastIndexOf(" ", MAX_TEXT), MAX_TEXT / 2))
                    cut = true
                }
            }
        } finally {
            pages.close()
        }
        if (text.isBlank()) {
            throw Problem("In dieser PDF habe ich keinen Text gefunden. Lesen kann ich nur lateinische Schrift.")
        }
        send(
            Translations.message("tr.pdftext", id)
                .put("text", text.toString())
                .put("read", done)
                .put("total", total)
                .put("cut", cut),
        )
    }

    // The bitmap is given back only after it was read: if the reading is given
    // up, ML Kit may still be looking at it.
    private suspend fun wordsOf(bitmap: Bitmap): String {
        val blocks = try {
            withTimeoutOrNull(LIMIT) { finder.find(bitmap) } ?: throw Problem(FAILED)
        } catch (e: Problem) {
            throw e
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            throw Problem(FAILED)
        }
        bitmap.recycle()
        return blocks.map { block -> paragraph(block.map { it.text.trim() }.filter { it.isNotEmpty() }) }
            .filter { it.isNotEmpty() }
            .joinToString("\n\n")
    }

    companion object {
        const val MAX_BYTES = 10 * 1024 * 1024
        const val MAX_PAGES = 20
        const val MAX_TEXT = 60_000 // characters, as a source of a notebook holds
        const val SIDE = 2000 // pixels, the longer side of a drawn page
        private const val LIMIT = 30_000L
        private const val BROKEN = "Diese PDF lässt sich nicht öffnen. Vielleicht ist sie beschädigt."
        private const val LOCKED = "Diese PDF ist mit einem Passwort geschützt. Speichere sie ohne Passwort oder fotografiere die Seiten."
        private const val FAILED = "Eine Seite konnte ich nicht lesen. Versuche es noch einmal."
        private val LIST_MARK = Regex("^(?:[-*•–]|\\d{1,3}[.)])\\s")

        /** The lines of one block as one paragraph; list entries stay apart. */
        fun paragraph(lines: List<String>): String {
            val out = StringBuilder()
            for (line in lines) {
                val hyphen = out.length > 1 && out.last() == '-' && out[out.length - 2].isLetter() && line.first().isLowerCase()
                when {
                    out.isEmpty() -> Unit
                    LIST_MARK.containsMatchIn(line) -> out.append('\n')
                    // "Foto-" / "synthese", but "Ein-" / "und Ausgang".
                    hyphen && !Regex("^(?:und|oder|bzw)\\b").containsMatchIn(line) -> out.setLength(out.length - 1)
                    else -> out.append(' ')
                }
                out.append(line)
            }
            return out.toString()
        }

        fun decode(data: String): ByteArray {
            val comma = data.indexOf(',')
            if (!data.startsWith("data:") || comma < 0) throw Problem(BROKEN)
            // (Base64 is a third longer than what it holds.)
            if (data.length - comma > MAX_BYTES / 3 * 4 + 8) {
                throw Problem("Die PDF ist zu groß (höchstens 10 MB). Teile sie oder fotografiere die Seiten.")
            }
            val bytes = runCatching { Base64.decode(data.substring(comma + 1), Base64.DEFAULT) }
                .getOrElse { throw Problem(BROKEN) }
            // The mark of a PDF, near the start of the file.
            if (!String(bytes, 0, minOf(bytes.size, 1024), Charsets.ISO_8859_1).contains("%PDF-")) throw Problem(BROKEN)
            return bytes
        }

        /**
         * Android's own reader wants a file. It is deleted as soon as it is open:
         * the reader keeps its hold on it, and nothing stays behind.
         */
        fun render(bytes: ByteArray, cache: File): Pages {
            val file = File.createTempFile("quelle", ".pdf", cache)
            val handle = try {
                file.writeBytes(bytes)
                ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
            } finally {
                file.delete()
            }
            val renderer = try {
                PdfRenderer(handle)
            } catch (e: SecurityException) {
                handle.close()
                throw Problem(LOCKED)
            } catch (e: Exception) {
                handle.close()
                throw Problem(BROKEN)
            }
            return object : Pages {
                override val count = renderer.pageCount

                override fun draw(index: Int): Bitmap = try {
                    renderer.openPage(index).use { page ->
                        val scale = SIDE.toDouble() / max(1, max(page.width, page.height))
                        val bitmap = Bitmap.createBitmap(
                            (page.width * scale).roundToInt().coerceIn(1, SIDE),
                            (page.height * scale).roundToInt().coerceIn(1, SIDE),
                            Bitmap.Config.ARGB_8888,
                        )
                        bitmap.eraseColor(Color.WHITE) // a page has no paper of its own
                        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        bitmap
                    }
                } catch (e: Exception) {
                    throw Problem(BROKEN)
                }

                override fun close() = renderer.close() // closes the handle too
            }
        }
    }
}
