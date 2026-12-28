package com.hctresearch.chatbot.translate

import com.google.android.gms.tasks.Task
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.languageid.LanguageIdentificationOptions
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine

/** Google's ML Kit: translator, language identification, reading of Latin script. Main thread only. */
class MlKit : Engine, TextFinder {
    private class Entry(val translator: Translator) {
        var users = 0
        var dropped = false
    }

    // The last few pairs stay ready (a conversation needs two).
    private val translators = LinkedHashMap<Pair<String, String>, Entry>(8, 0.75f, true)
    private val identifier by lazy {
        LanguageIdentification.getClient(LanguageIdentificationOptions.Builder().setConfidenceThreshold(0.35f).build())
    }
    private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
    private var identifierUsed = false
    private var recognizerUsed = false

    override val languages: Set<String> by lazy { TranslateLanguage.getAllLanguages().toSet() }

    override suspend fun downloaded(): Set<String> =
        RemoteModelManager.getInstance().getDownloadedModels(TranslateRemoteModel::class.java).await()
            .mapTo(HashSet()) { it.language }

    override suspend fun download(from: String, to: String) {
        // Also over mobile data: the person wants the translation now.
        use(from, to) { it.downloadModelIfNeeded(DownloadConditions.Builder().build()).await() }
    }

    override suspend fun translate(from: String, to: String, text: String): String =
        use(from, to) { it.translate(text).await() }

    override suspend fun delete(language: String) {
        translators.keys.filter { it.first == language || it.second == language }.forEach { drop(it) }
        RemoteModelManager.getInstance().deleteDownloadedModel(TranslateRemoteModel.Builder(language).build()).await()
    }

    override suspend fun identify(text: String): String {
        identifierUsed = true
        return identifier.identifyLanguage(text).await()
    }

    override suspend fun find(image: android.graphics.Bitmap): List<List<OcrLine>> {
        recognizerUsed = true
        val text = recognizer.process(InputImage.fromBitmap(image, 0)).await()
        fun points(corners: Array<android.graphics.Point>?) = corners.orEmpty().map { Pt(it.x.toDouble(), it.y.toDouble()) }
        return text.textBlocks.map { block ->
            block.lines.map { line ->
                OcrLine(line.text, points(line.cornerPoints), line.elements.map { OcrWord(it.text, points(it.cornerPoints)) })
            }
        }
    }

    private suspend fun <T> use(from: String, to: String, work: suspend (Translator) -> T): T {
        val entry = translators.getOrPut(from to to) {
            Entry(
                Translation.getClient(TranslatorOptions.Builder().setSourceLanguage(from).setTargetLanguage(to).build()),
            )
        }
        entry.users++
        try {
            return work(entry.translator)
        } finally {
            entry.users--
            if (entry.dropped && entry.users == 0) entry.translator.close()
            // The oldest ones go.
            translators.keys.toList().dropLast(KEPT).forEach { if (translators.getValue(it).users == 0) drop(it) }
        }
    }

    // A translator in use is closed when its work is done.
    private fun drop(pair: Pair<String, String>) {
        val entry = translators.remove(pair) ?: return
        entry.dropped = true
        if (entry.users == 0) entry.translator.close()
    }

    override fun close() {
        translators.keys.toList().forEach { drop(it) }
        if (identifierUsed) identifier.close()
        if (recognizerUsed) recognizer.close()
    }

    private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { waiting ->
        addOnSuccessListener { waiting.resume(it) }
        addOnFailureListener { waiting.resumeWithException(it) }
        addOnCanceledListener { waiting.cancel() }
    }

    private companion object {
        const val KEPT = 3
    }
}
