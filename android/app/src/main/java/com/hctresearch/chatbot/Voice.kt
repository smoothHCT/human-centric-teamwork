package com.hctresearch.chatbot

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.media.PlaybackParams
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import java.io.File
import java.io.IOException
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
 * otherwise the speech model on the phone, one for German and one for English.
 * Sound is played while it is still being made. Main thread only.
 */
class Voice(
    private val context: Context,
    private val send: (String) -> Unit,
    // The English voice on the phone, a download of its own, only for learning.
    private val englishStore: VoiceStore = VoiceStore(context, english = true),
    private val elevenLabs: (String) -> ElevenLabs = { ElevenLabs(it) },
) {
    // epoch -1: only loads the model
    private class Line(
        val epoch: Int,
        val text: String,
        val voice: String,
        val online: ElevenLabs? = null,
        val english: Boolean = false,
        val speed: Float = 1f,
    )

    // no samples: line finished
    private class Chunk(val epoch: Int, val samples: FloatArray?, val rate: Int, val speed: Float = 1f)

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

    private val englishTrial = Guard(context, prefs, "english")
    private var englishState = if (englishComplete()) "ready" else "missing"
    private var englishProgress = 0.0
    private var englishProblem = ""
    private var englishAsked = false // the page wants to hear of changes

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
        if (englishState == "ready" && englishTrial.broken) {
            englishState = "error"
            englishProblem = "Die englische Stimme hat die App beendet."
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

    // Under 18 ElevenLabs is not contacted, and with a key entered she is silent:
    // the phone's own voice does not stand in for it.
    private val restricted get() = Minor.isSet(context)
    private val silent get() = hasKey && restricted

    /** The restriction was set or lifted: signs out, or in again. */
    fun restrict() = connect(key)

    /** Takes the ElevenLabs key, or forgets it if [newKey] is empty. */
    fun connect(newKey: String) {
        hush(tell = true) // the page waits for the end of what was being said
        key = cleanKey(newKey)
        prefs.edit().putString(KEY, key).apply()
        online = null
        speakers = emptyList()
        onlineError = ""
        signingIn = false
        report()
        tellEnglish()
        if (key.isNotEmpty() && !restricted) signIn()
    }

    // Fetches the account's voices. Until that works, the phone's own voice speaks.
    private fun signIn(quietly: Boolean = false) {
        if (signingIn || restricted) return
        signingIn = true
        val service = elevenLabs(key)
        val asked = key
        scope.launch {
            try {
                val found = withContext(Dispatchers.IO) { service.voices() }
                if (found.isEmpty()) throw OnlineError("ElevenLabs: keine Frauenstimme im Konto.")
                if (asked != key || restricted) return@launch
                online = service
                speakers = found
                speaker = found.indexOfFirst { it.id == prefs.getString(ONLINE_CHOICE, null) }.coerceAtLeast(0)
                onlineError = ""
                report()
                tellEnglish()
            } catch (e: Exception) {
                Log.w(TAG, "ElevenLabs not usable", e)
                if (asked != key) return@launch
                onlineError = explain("ElevenLabs", e).take(160)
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

    /** Tells the page how things stand with the English voice. */
    fun reportEnglish() {
        englishAsked = true
        // An earlier screen's download may have finished meanwhile.
        if (englishState == "missing" && englishComplete()) englishState = "ready"
        // ElevenLabs speaks English too.
        val now = if (silent) "unavailable" else if (online != null) "ready" else englishState
        val status = JSONObject().put("type", "english").put("state", now)
        if (now == "downloading") {
            status.put("received", (englishProgress * englishStore.size).toLong()).put("total", englishStore.size)
        }
        if (now == "error") status.put("text", englishProblem)
        send(status.toString())
    }

    /** Downloads the English voice: only when the person asks for it. */
    fun loadEnglish() {
        englishAsked = true
        if (silent || online != null || englishState == "downloading") return reportEnglish()
        englishTrial.reset() // asked for by hand: try again
        if (englishComplete()) return showEnglish("ready")
        showEnglish("downloading")
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    englishStore.download { fraction ->
                        scope.launch { if (englishState == "downloading") showEnglish("downloading", fraction) }
                    }
                }
                showEnglish("ready")
            } catch (e: Exception) {
                Log.e(TAG, "English voice download failed", e)
                showEnglish(
                    "error",
                    problem = when (e) {
                        is IllegalStateException -> e.message.orEmpty() // already in German
                        is IOException -> explain("Download", e)
                        else -> "Die englische Stimme ließ sich nicht laden."
                    },
                )
            }
        }
    }

    private fun englishComplete() = runCatching { englishStore.isComplete }.getOrDefault(false)

    private fun tellEnglish() {
        if (englishAsked) reportEnglish()
    }

    private fun showEnglish(state: String, progress: Double = 0.0, problem: String = "") {
        englishState = state
        englishProgress = progress
        englishProblem = problem
        tellEnglish()
    }

    // While she speaks, music lowers itself. A call, another app that wants the
    // sound, or pulled headphones end what she is saying.
    private val audio = context.getSystemService(AudioManager::class.java)
    private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(speech())
        .setOnAudioFocusChangeListener(
            { change ->
                // (Ducking for a short sound is done by the phone itself.)
                if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                    hush(tell = true)
                    letGo()
                }
            },
            Handler(Looper.getMainLooper()),
        )
        .build()
    private val unplugged = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = hush(tell = true)
    }
    private var claimed = false

    private fun speech() = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()

    /** False if the phone does not allow sound just now, as during a call. */
    private fun claim(): Boolean {
        if (claimed) return true
        if (audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_FAILED) return false
        claimed = true
        ContextCompat.registerReceiver(
            context, unplugged, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        return true
    }

    private fun letGo() {
        if (!claimed) return
        claimed = false
        audio.abandonAudioFocusRequest(focus)
        context.unregisterReceiver(unplugged)
    }

    // Not at once: the next sentence may be on its way, and music must not jump
    // up and down between two sentences.
    private fun letGoSoon() {
        scope.launch {
            delay(1500)
            if (pending == 0) letGo()
        }
    }

    /**
     * Says [text]. English is only ever said by ElevenLabs or the English model,
     * and may be said slower; without either, the page is told that it is over.
     */
    fun say(text: String, english: Boolean = false, speed: Float = 1f) {
        if (silent) {
            if (pending == 0) scope.launch { spoken() } // the page waits for the end
            return
        }
        // The network may be back.
        if (hasKey && online == null) signIn(quietly = true)
        val service = online
        if (english && englishState == "missing" && englishComplete()) englishState = "ready"
        val ready = service != null || (if (english) englishState else state) == "ready"
        if (text.isBlank() || !ready) {
            if (english && pending == 0) scope.launch { spoken() } // the page waits for the end
            return
        }
        if (!claim()) {
            if (pending == 0) scope.launch { spoken() } // the page waits for the end
            return
        }
        pending++
        val voice = if (service != null) speakers[speaker].id else VOICES[chosen].first
        lines.trySend(Line(epoch, text, voice, service, english, if (english) speed.coerceIn(SLOWEST, FASTEST) else 1f))
    }

    /** [tell] the page, unless it asked for this itself. */
    fun hush(tell: Boolean = false) {
        val talking = pending > 0
        epoch++
        pending = 0
        // Do not sit out a stalled stream: the next sentence waits behind it.
        if (talking) online?.receiving?.let { stalled -> scope.launch(Dispatchers.IO) { runCatching { stalled.disconnect() } } }
        track?.let { runCatching { it.pause(); it.flush() } }
        if (talking && tell) spoken()
        if (talking) letGoSoon()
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
        letGo()
        lines.close()
    }

    // Loading takes a moment; do it before the first reply needs it.
    private fun warmUp() {
        lines.trySend(Line(-1, "", VOICES[chosen].first))
    }

    private suspend fun synthesize() {
        var engine: PocketTts? = null
        var speaksEnglish = false // the language of the model that is loaded
        val loaded = HashMap<String, PocketTts.Speaker>()
        val spokenBefore = HashSet<Boolean>() // the languages that have worked
        fun unload() {
            loaded.values.forEach { it.close() }
            loaded.clear()
            engine?.close()
            engine = null
        }
        try {
            for (line in lines) {
                var voice = line.voice
                var local = true
                val service = line.online
                if (service != null && line.epoch == epoch) {
                    try {
                        service.speak(line.voice, line.text, { line.epoch != epoch }, if (line.english) "en" else "de") {
                            chunks.trySend(Chunk(line.epoch, it, ONLINE_RATE, line.speed))
                        }
                        local = false
                    } catch (e: Exception) { // no network, no credits left, wrong key
                        if (line.epoch != epoch) {
                            local = false // cut off because it was stopped
                        } else {
                            Log.w(TAG, "online speech failed", e)
                            val message = explain("ElevenLabs", e).take(160)
                            scope.launch { notice(message) }
                            voice = VOICES[chosen].first // fall back to the phone's own model
                            local = runCatching {
                                if (line.english) englishStore.isComplete && !englishTrial.broken else store.isComplete
                            }.getOrDefault(false)
                        }
                    }
                }
                try {
                    if (local && (line.epoch == -1 || line.epoch == epoch)) {
                        // Only one of the two models is kept in memory: each is large.
                        if (speaksEnglish != line.english) {
                            unload()
                            speaksEnglish = line.english
                        }
                        val first = line.english !in spokenBefore
                        val guard = if (line.english) englishTrial else trial
                        if (first) guard.begin()
                        val folder = if (line.english) englishStore.folder else store.folder
                        val tts = engine ?: PocketTts(folder, THREADS).also { engine = it }
                        val speaker = loaded.getOrPut(voice) { tts.speaker(voice) }
                        // A first short sentence proves that speaking works.
                        if (first) {
                            tts.speak(if (line.english) "Hello." else "Hallo.", speaker, { false }) {}
                            guard.success()
                            spokenBefore.add(line.english)
                        }
                        if (line.text.isNotEmpty()) {
                            val pacer = Pacer(line.text.length / LETTERS_PER_SECOND, tts.sampleRate, { sound ->
                                chunks.trySend(Chunk(line.epoch, sound, tts.sampleRate, line.speed))
                            })
                            tts.speak(line.text, speaker, { line.epoch != epoch }, pacer::add)
                            pacer.finish()
                        }
                    }
                } catch (e: Throwable) { // also a missing native library or too little memory
                    Log.e(TAG, "speech synthesis failed", e)
                    (if (line.english) englishTrial else trial).end() // it did not crash
                    val message = "Stimme: ${e.message ?: e.javaClass.simpleName}".take(120)
                    scope.launch {
                        if (line.english) showEnglish("error", problem = "Englische $message")
                        else show("error", detail = message)
                    }
                }
                chunks.trySend(Chunk(line.epoch, null, 0))
            }
        } finally {
            unload()
            chunks.close()
        }
    }

    private var pacedTrack: AudioTrack? = null // the one whose speed was set, and to what
    private var paced = 1f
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
                        val speed = pace(output, chunk.speed)
                        output.play()
                        write(output, samples, chunk.rate, chunk.epoch, speed)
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

    // Slower without sounding deeper. German is always played as it was made.
    // Returns the speed the track really plays at.
    private fun pace(output: AudioTrack, speed: Float): Float {
        if (output !== pacedTrack) { // a new track plays as made
            pacedTrack = output
            paced = 1f
        }
        if (speed != paced) {
            runCatching { output.playbackParams = PlaybackParams().allowDefaults().setSpeed(speed) }
                .onSuccess { paced = speed }
                .onFailure { Log.w(TAG, "playback speed not supported", it) }
        }
        return paced
    }

    private fun write(output: AudioTrack, samples: FloatArray, rate: Int, of: Int, speed: Float) {
        var at = 0
        while (at < samples.size && of == epoch) {
            val count = minOf(SLICE, samples.size - at)
            shape(samples, at, count, rate, of, speed)
            val written = output.write(samples, at, count, AudioTrack.WRITE_BLOCKING)
            if (written < 0) { // a dead track would keep her silent until a restart
                output.release()
                track = null
            }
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
            .setAudioAttributes(speech())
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
        if (--pending == 0) {
            spoken()
            letGoSoon()
        }
    }

    // The writing runs ahead of the sound by what the buffer holds. So each shape goes to the
    // page with the time until its sound leaves the speaker.
    private fun shape(samples: FloatArray, at: Int, count: Int, rate: Int, of: Int, speed: Float) {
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
        val json = JSONObject().put("type", "mouth").put("in", heardUntil - now)
            .put("step", count * 1000.0 / rate / shapes / speed)
            .put("open", open).put("wide", wide).put("loud", loud).toString()
        heardUntil += (count * 1000L / rate / speed).toLong()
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
        const val SLOWEST = 0.7f // for English; beyond these it no longer sounds natural
        const val FASTEST = 1.2f
        val VOICES = listOf("anna" to "Anna", "mary" to "Mary") // file name to label
        val THREADS = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(2, 4)
    }
}
