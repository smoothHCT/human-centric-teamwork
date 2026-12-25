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
 * The figure's voice: ElevenLabs online if the person has entered a key,
 * otherwise the speech model on the phone. Sound is played while it is still
 * being made. Main thread only.
 */
class Voice(
    private val context: Context,
    private val send: (String) -> Unit,
    private val elevenLabs: (String) -> ElevenLabs = { ElevenLabs(it) },
) {
    // epoch -1: only loads the model
    private class Line(val epoch: Int, val text: String, val voice: String, val online: ElevenLabs? = null)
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

    // Set while ElevenLabs is in use.
    private var online: ElevenLabs? = null
    private var speakers = emptyList<ElevenLabs.Speaker>()
    private var speaker = 0
    private var key = ""
    private var onlineError = "" // why ElevenLabs is not in use
    private var signingIn = false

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
        if (state == "ready" && prefs.getString(KEY, "").isNullOrEmpty()) warmUp()
        connect(prefs.getString(KEY, "").orEmpty())
    }

    val hasKey get() = key.isNotEmpty()

    /** Takes the ElevenLabs key, or forgets it if [newKey] is empty. */
    fun connect(newKey: String) {
        hush(tell = true) // the page waits for the end of what was being said
        key = newKey.trim()
        prefs.edit().putString(KEY, key).apply()
        online = null
        speakers = emptyList()
        onlineError = ""
        signingIn = false
        report()
        if (key.isNotEmpty()) signIn()
    }

    // Fetches the account's voices. Until that works, the phone's own voice speaks.
    private fun signIn(quietly: Boolean = false) {
        if (signingIn) return
        signingIn = true
        val service = elevenLabs(key)
        val asked = key
        scope.launch {
            try {
                val found = withContext(Dispatchers.IO) { service.voices() }
                check(found.isNotEmpty()) { "ElevenLabs: keine Frauenstimme im Konto." }
                if (asked != key) return@launch
                online = service
                speakers = found
                speaker = found.indexOfFirst { it.id == prefs.getString(ONLINE_CHOICE, null) }.coerceAtLeast(0)
                onlineError = ""
                report()
            } catch (e: Exception) {
                Log.w(TAG, "ElevenLabs not usable", e)
                if (asked != key) return@launch
                onlineError = (e.message ?: "Keine Verbindung.").take(120)
                if (!quietly && state == "ready") notice(onlineError)
                report()
            } finally {
                if (asked == key) signingIn = false
            }
        }
    }

    private fun notice(text: String) = send(JSONObject().put("type", "notice").put("text", text).toString())

    fun report() {
        // Without any voice, the reason and a button to try again are shown.
        val failed = online == null && onlineError.isNotEmpty() && state != "ready" && state != "downloading"
        val status = JSONObject()
            .put("type", "voice")
            .put("state", if (online != null) "ready" else if (failed) "error" else state)
            .put("progress", progress)
            .put("detail", if (failed) onlineError else detail)
        if (online != null) {
            status.put("index", speaker + 1).put("count", speakers.size).put("name", speakers[speaker].name)
        } else {
            status.put("index", chosen + 1).put("count", VOICES.size).put("name", VOICES[chosen].second)
        }
        send(status.toString())
    }

    fun load() {
        // After a failed connection, "try again" means: connect to ElevenLabs again.
        if (hasKey && online == null && onlineError.isNotEmpty()) return signIn()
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
        // The network may be back.
        if (hasKey && online == null) signIn(quietly = true)
        val service = online
        if (text.isBlank() || (service == null && state != "ready")) return
        pending++
        lines.trySend(Line(epoch, text, if (service != null) speakers[speaker].id else VOICES[chosen].first, service))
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
        if (online != null) {
            speaker = (speaker + 1) % speakers.size
            prefs.edit().putString(ONLINE_CHOICE, speakers[speaker].id).apply()
        } else {
            chosen = (chosen + 1) % VOICES.size
            prefs.edit().putInt(CHOICE, chosen).apply()
        }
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
        val loaded = HashMap<String, PocketTts.Speaker>()
        try {
            for (line in lines) {
                var voice = line.voice
                var local = true
                val service = line.online
                if (service != null && line.epoch == epoch) {
                    try {
                        service.speak(line.voice, line.text, { line.epoch != epoch }) {
                            chunks.trySend(Chunk(line.epoch, it, ONLINE_RATE))
                        }
                        local = false
                    } catch (e: Exception) { // no network, no credits left, wrong key
                        Log.w(TAG, "online speech failed", e)
                        val message = (e.message ?: "ElevenLabs nicht erreichbar.").take(120)
                        scope.launch { notice(message) }
                        voice = VOICES[chosen].first // fall back to the phone's own model
                        local = runCatching { store.isComplete }.getOrDefault(false)
                    }
                }
                try {
                    if (local && (line.epoch == -1 || line.epoch == epoch)) {
                        val first = engine == null
                        if (first) prefs.edit().putBoolean(TRIAL, true).commit()
                        val tts = engine ?: PocketTts(store.folder, THREADS).also { engine = it }
                        val speaker = loaded.getOrPut(voice) { tts.speaker(voice) }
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
            loaded.values.forEach { it.close() }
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
        const val KEY = "elevenlabs"
        const val ONLINE_CHOICE = "elevenlabsVoice"
        const val ONLINE_RATE = 24000
        const val SLICE = 2048
        const val LETTERS_PER_SECOND = 14.0 // how fast the voices talk
        val VOICES = listOf("anna" to "Anna", "mary" to "Mary") // file name to label
        val THREADS = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(2, 4)
    }
}
