package com.hctresearch.chatbot

import android.content.Context
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * The voice model (Supertonic 3, about 145 MB), fetched once on request.
 * Every file is checked against its published checksum.
 */
class VoiceStore(private val context: Context) {
    private data class Part(val name: String, val size: Long, val sha256: String)

    val folder: File
        get() = File(context.getExternalFilesDir(null) ?: error("Kein Speicher verfügbar."), "voice")

    val isComplete get() = PARTS.all { File(folder, it.name).length() == it.size }

    fun path(name: String) = File(folder, name).path

    /** Blocking. Finished files are kept, so an interrupted download continues with the next one. */
    fun download(progress: (Double) -> Unit) {
        folder.mkdirs()
        check(folder.usableSpace > TOTAL + 100_000_000) { "Zu wenig Speicher für die Stimme." }
        var done = 0L
        for (part in PARTS) {
            val file = File(folder, part.name)
            if (file.length() != part.size) fetch(part, file) { progress((done + it).toDouble() / TOTAL) }
            done += part.size
            progress(done.toDouble() / TOTAL)
        }
    }

    private fun fetch(part: Part, file: File, progress: (Long) -> Unit) {
        val temporary = File(folder, "${part.name}.part")
        val connection = URL(BASE + part.name).openConnection() as HttpURLConnection
        connection.connectTimeout = 20_000
        connection.readTimeout = 30_000
        try {
            check(connection.responseCode == 200) { "Download fehlgeschlagen (HTTP ${connection.responseCode})." }
            val digest = MessageDigest.getInstance("SHA-256")
            connection.inputStream.use { input ->
                temporary.outputStream().use { output ->
                    val buffer = ByteArray(1 shl 18)
                    var total = 0L
                    var reported = 0L
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        output.write(buffer, 0, count)
                        digest.update(buffer, 0, count)
                        total += count
                        if (total - reported > 1_000_000) {
                            reported = total
                            progress(total)
                        }
                    }
                }
            }
            val actual = digest.digest().joinToString("") { "%02x".format(it) }
            check(actual == part.sha256 && temporary.renameTo(file)) { "Die Stimme wurde beschädigt geladen." }
        } finally {
            temporary.delete()
            connection.disconnect()
        }
    }

    private companion object {
        const val BASE = "https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/" +
            "resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/"
        val PARTS = listOf(
            Part("duration_predictor.int8.onnx", 3_700_147, "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"),
            Part("text_encoder.int8.onnx", 36_416_150, "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"),
            Part("vector_estimator.int8.onnx", 78_400_833, "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd"),
            Part("vocoder.int8.onnx", 25_991_073, "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152"),
            Part("tts.json", 8_253, "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"),
            Part("unicode_indexer.bin", 262_144, "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30"),
            Part("voice.bin", 517_168, "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8"),
        )
        val TOTAL = PARTS.sumOf { it.size }
    }
}
