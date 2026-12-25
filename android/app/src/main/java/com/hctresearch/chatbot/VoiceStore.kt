package com.hctresearch.chatbot

import android.content.Context
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * The voice model (Pocket TTS, German) and two voices, about 140 MB, fetched
 * once on request. Every file is checked against its known checksum.
 */
class VoiceStore(private val context: Context) {
    private data class Part(val name: String, val url: String, val size: Long, val sha256: String)

    val folder: File
        get() = File(context.getExternalFilesDir(null) ?: error("Kein Speicher verfügbar."), "pocket")

    val isComplete get() = PARTS.all { File(folder, it.name).length() == it.size }

    /** Blocking. Finished files are kept, so an interrupted download continues with the next one. */
    fun download(progress: (Double) -> Unit) = synchronized(DOWNLOAD) { fetchAll(progress) }

    // A second screen waits here and then finds the files in place.
    private fun fetchAll(progress: (Double) -> Unit) {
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
        val connection = URL(part.url).openConnection() as HttpURLConnection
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
        val DOWNLOAD = Any()
        const val MODEL = "https://huggingface.co/KevinAHM/pocket-tts-onnx/resolve/" +
            "58a6d00cf13d239b6748cb0769f35c580a8f606c/onnx/german/"
        const val VOICES = "https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/" +
            "e041936c75475d350b405bc870bcf7c22da4e9e6/languages/german/embeddings/"

        private fun model(name: String, size: Long, sha256: String) = Part(name, MODEL + name, size, sha256)
        private fun voice(name: String, size: Long, sha256: String) = Part(name, VOICES + name, size, sha256)

        val PARTS = listOf(
            model("bundle.json", 24_362, "7f032e4df0db3a02e24871dfa496e2b7ffa095dd98640bfcf12c04b8671ac60e"),
            model("tokenizer.model", 59_837, "389079b9c67cd17ff1c565d53bc695df390b4ca8abf2300947e659585edd9d2a"),
            model("text_conditioner.onnx", 16_388_344, "a004c74047bc1c4208f6ca150c6337fb541ab03e154493f456d43baa0fd469f1"),
            model("flow_lm_main_int8.onnx", 76_341_079, "3d5e9cd303ecd26fc75b91e2766bce6de3d274d397d3ee9a392f6299366681ef"),
            model("flow_lm_flow_int8.onnx", 9_962_530, "2b0eb8381c49672ac1050c50221db02033b5dc6c346ab45c67bd05344257f06c"),
            model("mimi_decoder_int8.onnx", 22_684_077, "3fe868810d66fa0c26bb3ae0d5ee65cae83028c0fe83398bcf3d96478f68083b"),
            voice("anna.safetensors", 7_816_440, "6aa8e46421e4a8a602976918ed407fde55e7603b313acbe2e4432905b8bee7bc"),
            voice("mary.safetensors", 6_194_424, "476f100e38206c5dff2cb22d582857241b7b718376f65d0ac69b9b0ea9dc1ebb"),
        )
        val TOTAL = PARTS.sumOf { it.size }
    }
}
