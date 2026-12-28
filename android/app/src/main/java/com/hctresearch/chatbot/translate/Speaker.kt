package com.hctresearch.chatbot.translate

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import org.json.JSONObject

/**
 * Reads translations aloud with the phone's own voices (tr.say, tr.hush). One
 * text at a time; every tr.say gets its tr.said. Main thread only.
 */
class Speaker(
    private val context: Context,
    private val send: (JSONObject) -> Unit,
    private val create: (Context, TextToSpeech.OnInitListener) -> TextToSpeech = ::TextToSpeech,
) {
    private class Say(val id: Int, val turn: Int, val text: String, val language: String) {
        var last = "" // the utterance that ends it
    }

    private val main = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var ready = false
    private var current: Say? = null
    private var turns = 0
    private val tooLong = Runnable { if (!ready) fail(NOT_STARTED) }

    fun say(id: Int, text: String, language: String) {
        hush()
        val say = Say(id, ++turns, text.trim(), language)
        current = say
        if (say.text.isEmpty()) return done("")
        when {
            engine == null -> start()
            ready -> speak(say)
        } // otherwise it is spoken when the engine is ready
    }

    fun hush() {
        if (current == null) return
        if (ready) engine?.stop()
        done("")
    }

    fun close() {
        hush()
        drop()
    }

    private fun start() {
        ready = false
        var started: TextToSpeech? = null
        var status: Int? = null
        fun begin() {
            val tts = started ?: return
            if (engine !== tts) return
            main.removeCallbacks(tooLong)
            if (status != TextToSpeech.SUCCESS) return fail(NOT_STARTED)
            ready = true
            tts.setOnUtteranceProgressListener(listener)
            current?.let(::speak)
        }
        // onInit may come before the constructor returns.
        val tts = create(context) { result ->
            status = result
            main.post { begin() }
        }
        started = tts
        engine = tts
        main.postDelayed(tooLong, START_LIMIT)
    }

    private fun drop() {
        main.removeCallbacks(tooLong)
        engine?.shutdown()
        engine = null
        ready = false
    }

    // The next tr.say tries again.
    private fun fail(words: String) {
        drop()
        done(words)
    }

    private fun speak(say: Say) {
        val tts = engine ?: return
        val locale = Locale.forLanguageTag(say.language)
        if (tts.setLanguage(locale) < TextToSpeech.LANG_AVAILABLE) {
            val name = locale.getDisplayLanguage(Locale.GERMAN).ifEmpty { say.language }
            return done(
                "Dein Handy hat keine Stimme für $name. Du kannst sie in den Android-Einstellungen unter " +
                    "„Sprachausgabe“ installieren.",
            )
        }
        val parts = parts(say.text, TextToSpeech.getMaxSpeechInputLength())
        say.last = "${say.turn}:${parts.lastIndex}"
        parts.forEachIndexed { i, part ->
            val mode = if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
            if (tts.speak(part, mode, null, "${say.turn}:$i") != TextToSpeech.SUCCESS) return fail(FAILED)
        }
    }

    private val listener = object : UtteranceProgressListener() {
        override fun onStart(utteranceId: String?) = Unit

        override fun onDone(utteranceId: String?) {
            main.post { if (utteranceId == current?.last) done("") }
        }

        @Deprecated("Deprecated in Java")
        override fun onError(utteranceId: String?) {
            main.post { if (utteranceId?.substringBefore(':') == current?.turn.toString()) done(FAILED) }
        }
    }

    private fun done(error: String) {
        val say = current ?: return
        current = null
        val answer = Translations.message("tr.said", say.id)
        if (error.isNotEmpty()) answer.put("error", error)
        send(answer)
    }

    companion object {
        private const val START_LIMIT = 10_000L
        private const val NOT_STARTED = "Die Sprachausgabe deines Handys lässt sich nicht starten."
        private const val FAILED = "Das Vorlesen hat nicht geklappt."

        // The engine takes only so much at once: cut after sentences.
        fun parts(text: String, limit: Int): List<String> {
            val parts = mutableListOf<String>()
            var rest = text
            while (rest.length > limit) {
                val window = rest.substring(0, limit)
                val sentence = window.indexOfLast { it in ".!?。\n" }
                val cut = when {
                    sentence >= limit / 2 -> sentence + 1
                    window.lastIndexOf(' ') > 0 -> window.lastIndexOf(' ')
                    else -> limit
                }
                parts += rest.substring(0, cut).trim()
                rest = rest.substring(cut).trim()
            }
            if (rest.isNotEmpty()) parts += rest
            return parts
        }
    }
}
