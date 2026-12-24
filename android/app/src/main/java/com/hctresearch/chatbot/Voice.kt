package com.hctresearch.chatbot

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Log
import java.io.File
import kotlin.math.sqrt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The figure's voice. The speech model runs on the phone; sound is played
 * while it is still being made. Main thread only.
 */
class Voice(private val context: Context, private val send: (String) -> Unit) {
    // epoch -1: only loads the model
    private class Line(val epoch: Int, val text: String, val voice: String)
    private class Chunk(val epoch: Int, val samples: FloatArray?, val rate: Int) // no samples: line finished

    private val scope = MainScope()
    private val prefs = context.getSharedPreferences("voice", Context.MODE_PRIVATE)
    private val store = VoiceStore(context)
    private val lines = Channel<Line>(Channel.UNLIMITED)
    private val chunks = Channel<Chunk>(Channel.UNLIMITED)
    private var chosen = prefs.getInt(CHOICE, 0).coerceIn(VOICES.indices)
    private var pending = 0

    @Volatile
    private var epoch = 0 // raised to silence everything queued before

    @Volatile
    private var track: AudioTrack? = null

    private var state = if (runCatching { store.isComplete }.getOrDefault(false)) "ready" else "missing"
    private var progress = 0.0
    private var detail = ""

    init {
        // Still set: the app died while the voice was loading or first speaking.
        if (state == "ready" && prefs.getBoolean(TRIAL, false)) {
            state = "error"
            detail = "Die Stimme hat die App beendet."
        }
        // Version 1.2 downloaded another voice model; free that space.
        scope.launch(Dispatchers.IO) {
            context.getExternalFilesDir(null)?.let { File(it, "voice").deleteRecursively() }
        }
        scope.launch(Dispatchers.Default) { synthesize() }
        scope.launch(Dispatchers.IO) { play() }
        if (state == "ready") warmUp()
    }

    fun report() = send(
        JSONObject()
            .put("type", "voice")
            .put("state", state)
            .put("progress", progress)
            .put("detail", detail)
            .put("index", chosen + 1)
            .put("count", VOICES.size)
            .put("name", VOICES[chosen].second)
            .toString(),
    )

    fun load() {
        if (state == "downloading") return
        prefs.edit().putBoolean(TRIAL, false).apply() // asked for by hand: try again
        if (store.isComplete) {
            show("ready")
            warmUp()
            return
        }
        show("downloading")
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    store.download { fraction ->
                        scope.launch { if (state == "downloading") show("downloading", fraction) }
                    }
                }
                show("ready")
                warmUp()
            } catch (e: Exception) {
                Log.e(TAG, "voice download failed", e)
                show("error", detail = e.message.orEmpty())
            }
        }
    }

    fun say(text: String) {
        if (text.isBlank() || state != "ready") return
        pending++
        lines.trySend(Line(epoch, text, VOICES[chosen].first))
    }

    /** [tell] the page, unless it asked for this itself. */
    fun hush(tell: Boolean = false) {
        val talking = pending > 0
        epoch++
        pending = 0
        track?.let { runCatching { it.pause(); it.flush() } }
        if (talking && tell) spoken()
    }

    fun next() {
        hush()
        chosen = (chosen + 1) % VOICES.size
        prefs.edit().putInt(CHOICE, chosen).apply()
        report()
    }

    /** Lets running native calls finish before the model is freed. */
    fun close() {
        hush()
        lines.close()
    }

    // Loading takes a moment; do it before the first reply needs it.
    private fun warmUp() {
        lines.trySend(Line(-1, "", VOICES[chosen].first))
    }

    private suspend fun synthesize() {
        var engine: PocketTts? = null
        val speakers = HashMap<String, PocketTts.Speaker>()
        try {
            for (line in lines) {
                try {
                    if (line.epoch == -1 || line.epoch == epoch) {
                        val first = engine == null
                        if (first) prefs.edit().putBoolean(TRIAL, true).commit()
                        val tts = engine ?: PocketTts(store.folder, THREADS).also { engine = it }
                        val speaker = speakers.getOrPut(line.voice) { tts.speaker(line.voice) }
                        // A first short sentence proves that speaking works.
                        if (first) tts.speak("Hallo.", speaker, { false }) {}
                        if (first) prefs.edit().putBoolean(TRIAL, false).commit()
                        if (line.text.isNotEmpty()) {
                            val pacer = Pacer(line.text.length / LETTERS_PER_SECOND, tts.sampleRate, { sound ->
                                chunks.trySend(Chunk(line.epoch, sound, tts.sampleRate))
                            })
                            tts.speak(line.text, speaker, { line.epoch != epoch }, pacer::add)
                            pacer.finish()
                        }
                    }
                } catch (e: Throwable) { // also a missing native library or too little memory
                    Log.e(TAG, "speech synthesis failed", e)
                    prefs.edit().putBoolean(TRIAL, false).apply() // it did not crash
                    val message = "Stimme: ${e.message ?: e.javaClass.simpleName}"
                    scope.launch { show("error", detail = message.take(120)) }
                }
                chunks.trySend(Chunk(line.epoch, null, 0))
            }
        } finally {
            speakers.values.forEach { it.close() }
            engine?.close()
            chunks.close()
        }
    }

    // Writes the audio in short slices and reports how loud each one is, for the figure.
    private suspend fun play() {
        try {
            for (chunk in chunks) {
                try {
                    val samples = chunk.samples
                    if (samples == null) {
                        if (chunk.epoch == epoch) track?.stop() // plays out what is buffered
                        scope.launch { done(chunk.epoch) }
                    } else if (chunk.epoch == epoch) {
                        val output = track ?: createTrack(chunk.rate).also { track = it }
                        output.play()
                        write(output, samples, chunk.epoch)
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "playback failed", e)
                    track?.release()
                    track = null
                }
            }
        } finally {
            track?.release()
            track = null
        }
    }

    private fun write(output: AudioTrack, samples: FloatArray, of: Int) {
        var at = 0
        while (at < samples.size && of == epoch) {
            val count = minOf(SLICE, samples.size - at)
            var sum = 0f
            for (i in at until at + count) sum += samples[i] * samples[i]
            level(sqrt(sum / count))
            val written = output.write(samples, at, count, AudioTrack.WRITE_BLOCKING)
            if (written <= 0) break
            at += written
        }
    }

    private fun createTrack(rate: Int): AudioTrack {
        val format = AudioFormat.Builder()
            .setSampleRate(rate)
            .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()
        val minimum = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT)
        return AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
            )
            .setAudioFormat(format)
            .setBufferSizeInBytes(maxOf(minimum, SLICE * 4 * 4))
            .build()
    }

    private fun done(of: Int) {
        if (of != epoch || pending == 0) return
        if (--pending == 0) spoken()
    }

    private fun level(rms: Float) {
        val json = JSONObject().put("type", "level").put("level", minOf(1.0, rms * 5.0)).toString()
        scope.launch { send(json) }
    }

    private fun spoken() = send(JSONObject().put("type", "spoken").toString())

    private fun show(state: String, progress: Double = 0.0, detail: String = "") {
        this.state = state
        this.progress = progress
        this.detail = detail
        report()
    }

    private companion object {
        const val TAG = "Chatbot"
        const val CHOICE = "pocket"
        const val TRIAL = "trying"
        const val SLICE = 2048
        const val LETTERS_PER_SECOND = 14.0 // how fast the voices talk
        val VOICES = listOf("anna" to "Anna", "mary" to "Mary") // file name to label
        val THREADS = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(2, 4)
    }
}
