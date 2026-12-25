package com.hctresearch.chatbot

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.SystemClock
import android.util.Log
import java.io.File
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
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
    private val trial = Guard(context, prefs, "voice")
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
        if (state == "ready" && trial.broken) {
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
        trial.reset() // asked for by hand: try again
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
                        if (first) trial.begin()
                        val tts = engine ?: PocketTts(store.folder, THREADS).also { engine = it }
                        val speaker = loaded.getOrPut(voice) { tts.speaker(voice) }
                        // A first short sentence proves that speaking works.
                        if (first) tts.speak("Hallo.", speaker, { false }) {}
                        if (first) trial.success()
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
                    trial.end() // it did not crash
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

    private var mouth: Mouth? = null
    private var mouthRate = 0
    private var heardUntil = 0L // when what has been written so far will have been heard
    private var heardEpoch = -1

    // Writes the audio in short slices and tells the figure what its mouth does with each one.
    private suspend fun play() {
        try {
            for (chunk in chunks) {
                try {
                    val samples = chunk.samples
                    if (samples == null) {
                        if (chunk.epoch == epoch) track?.stop() // plays out what is buffered
                        val left = if (chunk.epoch == heardEpoch) heardUntil - SystemClock.elapsedRealtime() else 0L
                        scope.launch {
                            if (left > 0) delay(left) // not before it has been heard
                            done(chunk.epoch)
                        }
                    } else if (chunk.epoch == epoch) {
                        val output = track ?: createTrack(chunk.rate).also { track = it }
                        output.play()
                        write(output, samples, chunk.rate, chunk.epoch)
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

    private fun write(output: AudioTrack, samples: FloatArray, rate: Int, of: Int) {
        var at = 0
        while (at < samples.size && of == epoch) {
            val count = minOf(SLICE, samples.size - at)
            shape(samples, at, count, rate, of)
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
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
            )
            .setAudioFormat(format)
            .setBufferSizeInBytes(maxOf(minimum, SLICE * 4 * 4))
            .build()
        // Left alone, playing starts only once the whole buffer is full, later than the
        // mouth assumes.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) runCatching { track.setStartThresholdInFrames(SLICE * 2) }
        return track
    }

    private fun done(of: Int) {
        if (of != epoch || pending == 0) return
        if (--pending == 0) spoken()
    }

    // The writing runs ahead of the sound by what the buffer holds. So each shape goes to the
    // page with the time until its sound leaves the speaker.
    private fun shape(samples: FloatArray, at: Int, count: Int, rate: Int, of: Int) {
        val analysis = mouth?.takeIf { mouthRate == rate } ?: Mouth(rate).also {
            mouth = it
            mouthRate = rate
        }
        val now = SystemClock.elapsedRealtime()
        if (of != heardEpoch || heardUntil < now + OUTPUT_MS) { // a fresh start
            heardEpoch = of
            heardUntil = now + OUTPUT_MS
        }
        val hop = rate * STEP_MS / 1000
        val open = JSONArray()
        val wide = JSONArray()
        val loud = JSONArray()
        val shapes = maxOf(1, (count + hop / 2) / hop)
        val width = count / shapes
        repeat(shapes) {
            val shape = analysis.shape(samples, at + it * width + width / 2)
            open.put((shape.open * 100).roundToInt() / 100.0)
            wide.put((shape.wide * 100).roundToInt() / 100.0)
            loud.put((shape.loud * 100).roundToInt() / 100.0)
        }
        val json = JSONObject().put("type", "mouth").put("in", heardUntil - now).put("step", count * 1000.0 / rate / shapes)
            .put("open", open).put("wide", wide).put("loud", loud).toString()
        heardUntil += count * 1000L / rate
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
        const val KEY = "elevenlabs"
        const val ONLINE_CHOICE = "elevenlabsVoice"
        const val ONLINE_RATE = 24000
        const val SLICE = 2048
        const val STEP_MS = 20
        const val OUTPUT_MS = 80L // about how long a phone takes from buffer to speaker
        const val LETTERS_PER_SECOND = 14.0 // how fast the voices talk
        val VOICES = listOf("anna" to "Anna", "mary" to "Mary") // file name to label
        val THREADS = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(2, 4)
    }
}
