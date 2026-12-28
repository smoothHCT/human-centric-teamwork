package com.hctresearch.chatbot

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.util.Locale
import org.json.JSONObject

/**
 * Hears what the person says, with the phone's speech recognition: the one that
 * stays on the device where there is one. Main thread only. Tells the page
 * {type: "mic", state, onDevice, level, error} and {type: "heard", text, final}.
 */
class Ears(private val context: Context, private val send: (String) -> Unit) {
    private var recognizer: SpeechRecognizer? = null
    private var onDevice = false
    private val deviceFailed = HashSet<String>() // languages it cannot do here
    private var toldLevel = 0L

    fun listen(language: String = GERMAN) {
        stop()
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            return off("Dieses Handy hat keine Spracherkennung. Installiere oder aktualisiere die Google-App.")
        }
        onDevice = language !in deviceFailed && Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        val next = if (onDevice && Build.VERSION.SDK_INT >= 31) {
            SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
        } else {
            SpeechRecognizer.createSpeechRecognizer(context)
        }
        recognizer = next
        next.setRecognitionListener(listener(next, language))
        next.startListening(
            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true),
        )
    }

    /** The person is done: the result of what was said still comes. */
    fun finish() {
        recognizer?.stopListening()
    }

    /** Stops listening without a result. */
    fun stop() {
        val current = recognizer ?: return
        recognizer = null
        current.cancel()
        current.destroy()
    }

    /** Stops listening and tells the page, which did not ask for it. */
    fun abandon() {
        if (recognizer == null) return
        stop()
        off()
    }

    fun refused() = off("Ohne die Erlaubnis für das Mikrofon kann ich dich nicht hören.")

    // Only the recognizer in use is listened to.
    private fun listener(own: SpeechRecognizer, language: String) = object : RecognitionListener {
        private fun current() = recognizer === own

        override fun onReadyForSpeech(params: Bundle?) {
            if (current()) send(mic("listening").toString())
        }

        override fun onRmsChanged(rmsdB: Float) {
            val now = SystemClock.uptimeMillis()
            if (!current() || now - toldLevel < 100) return
            toldLevel = now
            send(mic("listening").put("level", ((rmsdB + 2) / 12).toDouble().coerceIn(0.0, 1.0)).toString())
        }

        override fun onPartialResults(partialResults: Bundle?) {
            if (current()) words(partialResults)?.let { heard(it, final = false) }
        }

        override fun onResults(results: Bundle?) {
            if (!current()) return
            val text = words(results).orEmpty()
            stop()
            heard(text, final = true)
            off()
        }

        override fun onError(error: Int) {
            if (!current()) return
            stop()
            // The language is not installed for the on-device one: use the other.
            val noLanguage = error == ERROR_LANGUAGE_NOT_SUPPORTED || error == ERROR_LANGUAGE_UNAVAILABLE
            if (onDevice && noLanguage) {
                deviceFailed.add(language)
                return listen(language)
            }
            val noNetwork = error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT
            off(
                when {
                    error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "" // silence
                    error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                        "Ohne die Erlaubnis für das Mikrofon kann ich dich nicht hören."
                    language.startsWith("en") && (noLanguage || noNetwork) -> NO_ENGLISH
                    noNetwork && language.startsWith("de") -> "Die Spracherkennung braucht gerade Internet."
                    noLanguage || noNetwork -> cannot(language)
                    else -> "Das Zuhören hat nicht geklappt (Fehler $error)."
                },
            )
        }

        override fun onBeginningOfSpeech() = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }

    // Any other language the translator listens to.
    private fun cannot(language: String): String {
        val name = Locale.forLanguageTag(language).getDisplayLanguage(Locale.GERMAN).ifEmpty { language }
        return "$name kann dein Handy gerade nicht erkennen. Geh online oder lade die Sprache in den " +
            "Einstellungen der Spracherkennung herunter. Tippen geht immer."
    }

    private fun words(results: Bundle?) =
        results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() }

    private fun mic(state: String) = JSONObject().put("type", "mic").put("state", state).put("onDevice", onDevice)

    private fun off(error: String = "") = send(mic("off").put("error", error).toString())

    private fun heard(text: String, final: Boolean) =
        send(JSONObject().put("type", "heard").put("text", text).put("final", final).toString())

    companion object {
        const val GERMAN = "de-DE"

        private const val NO_ENGLISH = "Englisch kann dein Handy gerade nicht erkennen. Geh online oder lade in den " +
            "Einstellungen der Spracherkennung „Englisch (Vereinigtes Königreich)“ herunter. Tippen geht immer."

        // SpeechRecognizer's constants of these names came with Android 12.
        private const val ERROR_LANGUAGE_NOT_SUPPORTED = 12
        private const val ERROR_LANGUAGE_UNAVAILABLE = 13
    }
}
