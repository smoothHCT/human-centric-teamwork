package com.hctresearch.chatbot

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import java.io.File
import java.util.Locale
import kotlin.random.Random
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import android.speech.tts.Voice as SystemVoice

/**
 * The figure's voice: the phone's own speech output, using only German voices
 * that work on the device. It starts almost at once. Main thread only.
 */
class Voice(private val context: Context, private val send: (String) -> Unit) {
    // voice is null if an engine does not list its voices
    private class Option(val id: String, val engine: TextToSpeech, val voice: SystemVoice?)

    private val scope = MainScope()
    private val prefs = context.getSharedPreferences("voice", Context.MODE_PRIVATE)
    private val engines = mutableListOf<Pair<String, TextToSpeech>>() // package to engine
    private var options = emptyList<Option>()
    private var chosen = 0
    private var opening = 0 // engines still starting

    private var epoch = 0 // raised to ignore callbacks of silenced speech
    private var count = 0
    private var pending = 0
    private var ticker: Job? = null

    init {
        // Version 1.2 downloaded a voice model of its own; free that space.
        scope.launch(Dispatchers.IO) {
            context.getExternalFilesDir(null)?.let { File(it, "voice").deleteRecursively() }
        }
        open(null)
    }

    fun report() = send(
        JSONObject()
            .put("type", "voice")
            .put(
                "state",
                when {
                    options.isNotEmpty() -> "ready"
                    opening == 0 && engines.isNotEmpty() -> "missing"
                    else -> "unavailable"
                },
            )
            .put("index", chosen + 1)
            .put("count", options.size)
            .toString(),
    )

    fun say(text: String, speed: Float) {
        val option = options.getOrNull(chosen) ?: return
        val engine = option.engine
        if (option.voice != null) engine.voice = option.voice else engine.language = Locale.GERMANY
        engine.setSpeechRate(speed)
        val id = "$epoch:${count++}"
        pending++
        if (engine.speak(text, TextToSpeech.QUEUE_ADD, null, id) != TextToSpeech.SUCCESS) done(id)
    }

    /** [tell] the page, unless it asked for this itself. */
    fun hush(tell: Boolean = false) {
        val talking = pending > 0
        epoch++
        pending = 0
        stopTicker()
        engines.forEach { it.second.stop() }
        if (talking && tell) spoken()
    }

    fun next() {
        if (options.isEmpty()) return
        hush()
        chosen = (chosen + 1) % options.size
        prefs.edit().putString(CHOICE, options[chosen].id).apply()
        report()
    }

    /** Opens the system's dialog to install German speech data. */
    fun install() {
        for (action in listOf(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA, "com.android.settings.TTS_SETTINGS")) {
            val opened = runCatching {
                context.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }.isSuccess
            if (opened) return
        }
    }

    /** Voices may have been installed while the app was in the background. */
    fun rescan() {
        if (opening == 0 && options.isEmpty()) scan()
    }

    fun close() {
        scope.cancel()
        engines.forEach { it.second.shutdown() }
    }

    private fun open(name: String?) {
        opening++
        lateinit var engine: TextToSpeech
        // Posted, because the callback can run before the constructor returns.
        engine = TextToSpeech(context, { status -> scope.launch { opened(name, engine, status) } }, name)
    }

    private fun opened(name: String?, engine: TextToSpeech, status: Int) {
        opening--
        if (status == TextToSpeech.SUCCESS) {
            engine.setOnUtteranceProgressListener(progress)
            engine.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
            )
            val own = name ?: engine.defaultEngine.orEmpty()
            engines += own to engine
            // Google's voices are usually the most natural; offer them too if the
            // phone's default is another engine (Samsung phones, for example).
            if (name == null && own != GOOGLE && engine.engines.any { it.name == GOOGLE }) open(GOOGLE)
        } else {
            Log.w(TAG, "speech engine ${name ?: "(default)"} failed to start: $status")
            engine.shutdown()
        }
        if (opening == 0) scan()
    }

    private fun scan() {
        options = engines
            .sortedByDescending { it.first == GOOGLE }
            .flatMap { (name, engine) -> voicesOf(name, engine) }
        chosen = options.indexOfFirst { it.id == prefs.getString(CHOICE, null) }.coerceAtLeast(0)
        report()
    }

    private fun voicesOf(name: String, engine: TextToSpeech): List<Option> {
        if (engine.isLanguageAvailable(Locale.GERMANY) < TextToSpeech.LANG_AVAILABLE) return emptyList()
        val all = runCatching { engine.voices }.getOrNull().orEmpty()
        if (all.isEmpty()) return listOf(Option("$name/", engine, null))
        return all
            .filter {
                it.locale.language in GERMAN &&
                    !it.isNetworkConnectionRequired && // nothing leaves the phone
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty()
            }
            .sortedWith(compareBy({ rank(it.name) }, { it.name }))
            .map { Option("$name/${it.name}", engine, it) }
    }

    // Android does not tell whether a voice is female. These are tried first; the
    // person can switch in the app.
    private fun rank(name: String) = PREFERRED.indexOf(name).let { if (it < 0) PREFERRED.size else it }

    private val progress = object : UtteranceProgressListener() {
        // Called on the engine's own thread.
        override fun onStart(id: String) {
            scope.launch { if (isCurrent(id)) startTicker() }
        }

        override fun onDone(id: String) {
            scope.launch { done(id) }
        }

        @Deprecated("Deprecated in Java")
        override fun onError(id: String) {
            scope.launch { done(id) }
        }

        override fun onStop(id: String, interrupted: Boolean) {
            scope.launch { done(id) }
        }
    }

    private fun isCurrent(id: String) = id.substringBefore(':') == epoch.toString()

    private fun done(id: String) {
        if (!isCurrent(id) || pending == 0) return
        if (--pending == 0) {
            stopTicker()
            spoken()
        }
    }

    // The engine gives no loudness, so the figure moves in a speech-like rhythm.
    private fun startTicker() {
        if (ticker != null) return
        ticker = scope.launch {
            while (true) {
                send(JSONObject().put("type", "level").put("level", 0.3 + Random.nextDouble() * 0.6).toString())
                delay(130)
            }
        }
    }

    private fun stopTicker() {
        ticker?.cancel()
        ticker = null
    }

    private fun spoken() = send(JSONObject().put("type", "spoken").toString())

    private companion object {
        const val TAG = "Chatbot"
        const val CHOICE = "choice"
        const val GOOGLE = "com.google.android.tts"
        val GERMAN = setOf("de", "deu")
        val PREFERRED = listOf("de-de-x-nfh-local", "de-de-x-dea-local", "de-DE-language")
    }
}
