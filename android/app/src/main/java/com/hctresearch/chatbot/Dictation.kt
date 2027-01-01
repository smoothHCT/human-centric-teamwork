package com.hctresearch.chatbot

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import org.json.JSONObject

/**
 * Writes down what is said for many minutes (the page's „Aufnehmen“). The sound
 * itself is never stored: the phone's speech recognition gets it and hands back
 * words. Only the recognizer on the device is used, unless the person has
 * agreed to the other one ([start] with online), which may send the sound away.
 *
 * Android's recognizer is made for one sentence at a time, so it is started
 * again after each. Between two of them a few words can get lost.
 *
 * Main thread only. Tells the page {type: "rec.state", state, onDevice, error},
 * {type: "rec.part", text}, {type: "rec.partial", text} and {type: "rec.level", level}.
 */
class Dictation(private val context: Context, private val send: (String) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var running = false
    private var stopping = false
    private var online = false // the person agreed to the recognizer that may send the sound away
    private var onDevice = false
    private var partial = "" // what the current sentence is so far
    private var failures = 0 // in a row
    private var toldLevel = 0L
    private val again = Runnable { segment() }
    private val giveUp = Runnable { finish() }

    fun start(allowOnline: Boolean) {
        drop()
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            return state("error", "Dieses Handy hat keine Spracherkennung. Installiere oder aktualisiere die Google-App.")
        }
        onDevice = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        online = allowOnline
        if (!onDevice && !online) return state("needsOnline")
        running = true
        stopping = false
        failures = 0
        segment()
        if (running) state("listening")
    }

    /** The person is done: the last words still come. */
    fun stop() {
        if (!running) return
        stopping = true
        main.removeCallbacks(again)
        val current = recognizer ?: return finish()
        current.stopListening()
        main.postDelayed(giveUp, LAST_WORDS)
    }

    /** The app leaves the screen: what was heard is kept, and it is over. */
    fun abandon() {
        if (!running) return
        finish("Die Aufnahme endete, weil die App nicht mehr zu sehen war.")
    }

    val active get() = running

    private fun finish(error: String = "") {
        if (!running) return
        keep(partial)
        drop()
        state("done", error)
    }

    private fun drop() {
        running = false
        stopping = false
        partial = ""
        main.removeCallbacks(again)
        main.removeCallbacks(giveUp)
        release()
    }

    private fun release() {
        val current = recognizer ?: return
        recognizer = null
        runCatching { current.cancel() }
        runCatching { current.destroy() }
    }

    private fun segment() {
        if (!running || stopping) return
        var current = recognizer
        if (current == null) {
            current = if (onDevice && Build.VERSION.SDK_INT >= 31) {
                SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
            } else {
                SpeechRecognizer.createSpeechRecognizer(context)
            }
            recognizer = current
            current.setRecognitionListener(listener(current))
        }
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Ears.GERMAN)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        if (Build.VERSION.SDK_INT >= 33) {
            // One long session where the phone can do that (fewer gaps), and with full stops and commas.
            intent.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, SILENCE)
                .putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
        }
        current.startListening(intent)
    }

    private fun next(delay: Long) {
        main.removeCallbacks(again)
        main.postDelayed(again, delay)
    }

    private fun keep(text: String) {
        partial = ""
        if (text.isNotBlank()) send(JSONObject().put("type", "rec.part").put("text", text.trim()).toString())
    }

    // Only the recognizer in use is listened to.
    private fun listener(own: SpeechRecognizer) = object : RecognitionListener {
        private fun current() = running && recognizer === own

        override fun onRmsChanged(rmsdB: Float) {
            val now = SystemClock.uptimeMillis()
            if (!current() || now - toldLevel < 100) return
            toldLevel = now
            val level = ((rmsdB + 2) / 12).toDouble().coerceIn(0.0, 1.0)
            send(JSONObject().put("type", "rec.level").put("level", level).toString())
        }

        override fun onPartialResults(partialResults: Bundle?) {
            if (!current()) return
            val text = words(partialResults) ?: return
            partial = text
            failures = 0
            send(JSONObject().put("type", "rec.partial").put("text", text).toString())
        }

        // A sentence within one long session (Android 13 and later).
        override fun onSegmentResults(segmentResults: Bundle) {
            if (!current()) return
            failures = 0
            keep(words(segmentResults) ?: partial)
        }

        override fun onEndOfSegmentedSession() {
            if (!current()) return
            keep(partial)
            if (stopping) finish() else next(0)
        }

        override fun onResults(results: Bundle?) {
            if (!current()) return
            failures = 0
            keep(words(results) ?: partial)
            if (stopping) finish() else next(0)
        }

        override fun onError(error: Int) {
            if (!current()) return
            keep(partial)
            if (stopping) return finish()
            if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                return finish("Ohne die Erlaubnis für das Mikrofon kann ich dich nicht hören.")
            }
            if (error == ERROR_LANGUAGE_NOT_SUPPORTED || error == ERROR_LANGUAGE_UNAVAILABLE) {
                release()
                if (onDevice && online) {
                    onDevice = false
                    state("listening")
                    return next(0)
                }
                // Never quietly: the other recognizer may send the sound away.
                drop()
                return if (online) state("error", "Dein Handy kann gerade kein Deutsch erkennen.") else state("needsOnline")
            }
            // Silence is no failure: it just listens on.
            if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) return next(100)
            failures += 1
            if (failures >= MOST_FAILURES) {
                val why = if (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) {
                    "Die Spracherkennung braucht gerade Internet."
                } else {
                    "Das Zuhören hat aufgehört (Fehler $error)."
                }
                return finish(why)
            }
            release() // a fresh one
            next(300L * failures)
        }

        override fun onReadyForSpeech(params: Bundle?) = Unit
        override fun onBeginningOfSpeech() = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }

    private fun words(results: Bundle?) =
        results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() }

    private fun state(state: String, error: String = "") =
        send(JSONObject().put("type", "rec.state").put("state", state).put("onDevice", onDevice).put("error", error).toString())

    private companion object {
        const val SILENCE = 1500 // ms that end a sentence
        const val LAST_WORDS = 2500L
        const val MOST_FAILURES = 5
        const val ERROR_LANGUAGE_NOT_SUPPORTED = 12 // (constants of Android 12)
        const val ERROR_LANGUAGE_UNAVAILABLE = 13
    }
}
