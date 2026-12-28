package com.hctresearch.chatbot

import android.content.Context
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * The voice model (Pocket TTS) and two voices, about 140 MB for each language,
 * German or English, fetched once on request. Every file is checked against its
 * known checksum.
 */
class VoiceStore(
    private val context: Context,
    private val english: Boolean = false,
    private val address: (String) -> String = { it }, // another server, in tests
) {
    private data class Part(val name: String, val url: String, val size: Long, val sha256: String)

    val folder: File
        get() = File(
            context.getExternalFilesDir(null) ?: error("Kein Speicher verfügbar."),
            if (english) "pocket-en" else "pocket",
        )

    private val parts get() = if (english) ENGLISH_PARTS else PARTS

    /** Bytes to download in all. */
    val size get() = parts.sumOf { it.size }

    val isComplete get() = parts.all { File(folder, it.name).length() == it.size }

    /** Blocking. Finished files are kept, so an interrupted download continues with the next one. */
    fun download(progress: (Double) -> Unit) =
        synchronized(if (english) ENGLISH_DOWNLOAD else DOWNLOAD) { fetchAll(progress) }

    // A second screen waits here and then finds the files in place.
    private fun fetchAll(progress: (Double) -> Unit) {
        folder.mkdirs()
        val total = size
        check(folder.usableSpace > total + 100_000_000) { "Zu wenig Speicher für die Stimme." }
        var done = 0L
        for (part in parts) {
            val file = File(folder, part.name)
            if (file.length() != part.size) fetch(part, file) { progress((done + it).toDouble() / total) }
            done += part.size
            progress(done.toDouble() / total)
        }
    }

    private fun fetch(part: Part, file: File, progress: (Long) -> Unit) {
        val temporary = File(folder, "${part.name}.part")
        val connection = URL(address(part.url)).openConnection() as HttpURLConnection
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
        val ENGLISH_DOWNLOAD = Any() // neither language waits for the other
        const val MODEL = "https://huggingface.co/KevinAHM/pocket-tts-onnx/resolve/" +
            "58a6d00cf13d239b6748cb0769f35c580a8f606c/onnx/"
        const val VOICES = "https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/" +
            "e041936c75475d350b405bc870bcf7c22da4e9e6/languages/"

        private fun model(name: String, size: Long, sha256: String) = Part(name, "${MODEL}german/$name", size, sha256)
        private fun voice(name: String, size: Long, sha256: String) =
            Part(name, "${VOICES}german/embeddings/$name", size, sha256)

        // The English model of April 2026, with the same two voices.
        private fun englishModel(name: String, size: Long, sha256: String) =
            Part(name, "${MODEL}english_2026-04/$name", size, sha256)
        private fun englishVoice(name: String, size: Long, sha256: String) =
            Part(name, "${VOICES}english_2026-04/embeddings/$name", size, sha256)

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
        val ENGLISH_PARTS = listOf(
            englishModel("bundle.json", 24_381, "bab643150f437f37df080a710520ff39ed9ebd9a339f8ebdc739f7eddfc28b3f"),
            englishModel("tokenizer.model", 59_339, "d461765ae179566678c93091c5fa6f2984c31bbe990bf1aa62d92c64d91bc3f6"),
            englishModel("text_conditioner.onnx", 16_388_344, "4ecee995fb69f85c7a7493d11f7b5ee15d9950facc7ab3f5c9c49ef1e03847bb"),
            englishModel("flow_lm_main_int8.onnx", 76_341_079, "f9bd8106b79a0192c1c43399ab938fb24900a95c1c599870d75a884e99000116"),
            englishModel("flow_lm_flow_int8.onnx", 9_962_530, "3dd781ee5abee9e195320bf0106bebd6372a852b3b36352524ee78b40554635d"),
            englishModel("mimi_decoder_int8.onnx", 22_684_077, "3630450a3297a101792a6ac66619ebc70ab916b265e6220c2afaef8b1673f925"),
            englishVoice("anna.safetensors", 7_816_440, "5ea82f78db006c9fd34e32ddd5aae82674b5b32646097977436458d00af80dfa"),
            englishVoice("mary.safetensors", 6_194_424, "a8f2adf260cab966fe0a113d6b549d6efdeaa79de544ae0ff34b5b6a41445a59"),
        )
    }
}
