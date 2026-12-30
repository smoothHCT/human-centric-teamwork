package com.hctresearch.chatbot.translate

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.util.Base64
import java.io.ByteArrayInputStream
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject

interface TextFinder {
    /** Blocks of lines, in the image's pixels. */
    suspend fun find(image: Bitmap): List<List<OcrLine>>
}

/** tr.read: finds the text in a photo (tr.found) and translates it (tr.translated). */
class Reader(
    private val finder: TextFinder,
    private val translations: Translations,
    private val send: (JSONObject) -> Unit,
    private val work: kotlin.coroutines.CoroutineContext = Dispatchers.Default,
) {
    /** `width` and `height` are those of the picture the page sent; `scale` leads back to them. */
    class Picture(val bitmap: Bitmap, val width: Int, val height: Int, val scale: Double)

    suspend fun read(id: Int, image: String, from: String, to: String) {
        if (from in OTHER_SCRIPTS) throw Problem(onlyLatin(from))
        val picture = withContext(work) { decode(image) }
        val pieces = try {
            val blocks = try {
                withTimeoutOrNull(LIMIT) { finder.find(picture.bitmap) } ?: throw Problem(FAILED)
            } catch (e: Problem) {
                throw e
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                throw Problem(FAILED)
            }
            Layout.pieces(blocks)
        } finally {
            picture.bitmap.recycle()
        }
        if (pieces.isEmpty()) {
            throw Problem("Auf dem Foto habe ich keinen Text gefunden. Geh näher heran und sorge für gutes Licht.")
        }
        val source = from.ifEmpty { translations.detect(pieces.joinToString("\n") { it.text }) }
        if (source in OTHER_SCRIPTS) throw Problem(onlyLatin(source))
        fun scaled(value: Int) = (value * picture.scale).roundToInt()
        val units = JSONArray()
        for (piece in pieces) {
            units.put(
                JSONObject()
                    .put("text", piece.text)
                    .put("price", piece.price)
                    .put("box", JSONArray(listOf(scaled(piece.x), scaled(piece.y), scaled(piece.width), scaled(piece.height))))
                    .put("angle", piece.angle)
                    .put("kind", piece.kind),
            )
        }
        send(
            Translations.message("tr.found", id)
                .put("from", source)
                .put("width", picture.width)
                .put("height", picture.height)
                .put("units", units),
        )
        translations.translate(id, pieces.map { if (source == to) it.text else calm(it.text) }, source, to)
    }

    /** Only reading, for a photo in the chat: tr.scanned with each line and its four corners. */
    suspend fun scan(id: Int, image: String) {
        val picture = withContext(work) { decode(image) }
        val found = try {
            withTimeoutOrNull(LIMIT) { finder.find(picture.bitmap) } ?: throw Problem(FAILED)
        } catch (e: Problem) {
            throw e
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            throw Problem(FAILED)
        } finally {
            picture.bitmap.recycle()
        }
        val lines = JSONArray()
        for (line in found.flatten()) {
            if (line.text.isBlank() || line.corners.size != 4) continue
            val quad = line.corners.map { JSONArray(listOf((it.x * picture.scale).roundToInt(), (it.y * picture.scale).roundToInt())) }
            lines.put(JSONObject().put("text", line.text.trim()).put("quad", JSONArray(quad)))
        }
        send(
            Translations.message("tr.scanned", id)
                .put("width", picture.width)
                .put("height", picture.height)
                .put("lines", lines),
        )
    }

    companion object {
        private const val LIMIT = 30_000L
        const val MAX_SIDE = 2560
        private const val MAX_DATA = 40 * 1024 * 1024
        private const val MAX_PIXELS = 200_000_000L
        private const val FAILED = "Den Text auf dem Foto konnte ich nicht lesen. Versuche es noch einmal."
        private const val BROKEN = "Dieses Bild lässt sich nicht öffnen."

        private val OTHER_SCRIPTS =
            setOf("ar", "be", "bg", "bn", "el", "fa", "gu", "he", "hi", "ja", "ka", "kn", "ko", "mk", "mr", "ru", "ta", "te", "th", "uk", "ur", "zh")

        private fun onlyLatin(code: String) =
            "Auf Fotos kann ich nur lateinische Schrift lesen, ${Translations.germanName(code)} also nicht. " +
                "Tippe oder sprich den Text stattdessen."

        // HEADLINES IN CAPITALS are often left as they are by the translator.
        fun calm(text: String): String {
            if (text.count(Char::isLetter) < 5 || text.any(Char::isLowerCase)) return text
            val small = text.lowercase(Locale.ROOT)
            val first = small.indexOfFirst(Char::isLetter)
            return small.substring(0, first) + small[first].uppercaseChar() + small.substring(first + 1)
        }

        /** A data URL as an upright bitmap of at most MAX_SIDE pixels a side. */
        fun decode(image: String): Picture {
            val comma = image.indexOf(',')
            if (!image.startsWith("data:image/") || comma < 0 || image.length > MAX_DATA) throw Problem(BROKEN)
            val bytes = runCatching { Base64.decode(image.substring(comma + 1), Base64.DEFAULT) }
                .getOrElse { throw Problem(BROKEN) }
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            val longest = max(bounds.outWidth, bounds.outHeight)
            if (longest <= 0 || bounds.outWidth.toLong() * bounds.outHeight > MAX_PIXELS) throw Problem(BROKEN)
            var sample = 1
            while (longest / sample > MAX_SIDE) sample *= 2
            var bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
                ?: throw Problem(BROKEN)
            // The page shows a photo the way its camera noted it: turn it the same way.
            val turn = turning(bytes)
            if (!turn.isIdentity) {
                val upright = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, turn, true)
                if (upright !== bitmap) bitmap.recycle()
                bitmap = upright
            }
            val sideways = orientation(bytes) >= ExifInterface.ORIENTATION_TRANSPOSE
            val width = if (sideways) bounds.outHeight else bounds.outWidth
            val height = if (sideways) bounds.outWidth else bounds.outHeight
            return Picture(bitmap, width, height, width.toDouble() / bitmap.width)
        }

        private fun orientation(bytes: ByteArray) = runCatching {
            ExifInterface(ByteArrayInputStream(bytes))
                .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)

        private fun turning(bytes: ByteArray) = Matrix().apply {
            when (orientation(bytes)) {
                ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> postScale(-1f, 1f)
                ExifInterface.ORIENTATION_ROTATE_180 -> postRotate(180f)
                ExifInterface.ORIENTATION_FLIP_VERTICAL -> postScale(1f, -1f)
                ExifInterface.ORIENTATION_TRANSPOSE -> { postRotate(90f); postScale(-1f, 1f) }
                ExifInterface.ORIENTATION_ROTATE_90 -> postRotate(90f)
                ExifInterface.ORIENTATION_TRANSVERSE -> { postRotate(270f); postScale(-1f, 1f) }
                ExifInterface.ORIENTATION_ROTATE_270 -> postRotate(270f)
            }
        }
    }
}
