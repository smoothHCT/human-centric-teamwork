package com.hctresearch.chatbot

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Log
import com.k2fsa.sherpa.onnx.GenerationConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsSupertonicModelConfig
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.sqrt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The figure's voice. Sentences are synthesized one ahead of playback, so there
 * are no long pauses between them. Main thread only.
 */
class Voice(context: Context, private val send: (String) -> Unit) {
    private class Line(val epoch: Int, val text: String, val speed: Float)
    private class Clip(val epoch: Int, val samples: FloatArray, val rate: Int)

    private val scope = MainScope()
    private val store = VoiceStore(context)
    private val lines = Channel<Line>(Channel.UNLIMITED)
    private val clips = Channel<Clip>(1)
    private val pending = AtomicInteger()

    @Volatile
    private var epoch = 0 // raised to silence everything queued before

    private var state = status(if (runCatching { store.isComplete }.getOrDefault(false)) "ready" else "missing")
    private var downloading = false

    init {
        scope.launch(Dispatchers.Default) { synthesize() }
        scope.launch(Dispatchers.IO) { play() }
    }

    fun report() = send(state)

    fun load() {
        if (downloading || store.isComplete) return
        downloading = true
        show(status("downloading"))
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    store.download { fraction -> scope.launch { if (downloading) show(status("downloading", fraction)) } }
                }
                downloading = false
                show(status("ready"))
            } catch (e: Exception) {
                Log.e(TAG, "voice download failed", e)
                downloading = false
                show(status("error", detail = e.message.orEmpty()))
            }
        }
    }

    fun say(text: String, speed: Float) {
        if (text.isBlank() || !store.isComplete) return
        pending.incrementAndGet()
        lines.trySend(Line(epoch, text, speed))
    }

    fun hush() {
        epoch++
    }

    /** Lets running native calls finish before the model is freed. */
    fun close() {
        hush()
        lines.close()
    }

    private suspend fun synthesize() {
        var tts: OfflineTts? = null
        try {
            for (line in lines) {
                var clip: Clip? = null
                if (line.epoch == epoch) {
                    try {
                        val engine = tts ?: start().also { tts = it }
                        val config = GenerationConfig(
                            sid = SPEAKER,
                            speed = line.speed,
                            numSteps = 8,
                            extra = mapOf("lang" to "de"),
                        )
                        val audio = engine.generateWithConfig(line.text, config)
                        clip = Clip(line.epoch, audio.samples, audio.sampleRate)
                    } catch (e: Exception) {
                        Log.e(TAG, "speech synthesis failed", e)
                    }
                }
                if (clip != null) clips.send(clip) else finished()
            }
        } finally {
            tts?.release()
            clips.close()
        }
    }

    private fun start(): OfflineTts {
        val model = OfflineTtsSupertonicModelConfig(
            durationPredictor = store.path("duration_predictor.int8.onnx"),
            textEncoder = store.path("text_encoder.int8.onnx"),
            vectorEstimator = store.path("vector_estimator.int8.onnx"),
            vocoder = store.path("vocoder.int8.onnx"),
            ttsJson = store.path("tts.json"),
            unicodeIndexer = store.path("unicode_indexer.bin"),
            voiceStyle = store.path("voice.bin"),
        )
        val threads = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(2, 4)
        return OfflineTts(null, OfflineTtsConfig(OfflineTtsModelConfig(supertonic = model, numThreads = threads)))
    }

    // Writes the audio in short slices and reports how loud each one is, for the figure.
    private suspend fun play() {
        var track: AudioTrack? = null
        try {
            for (clip in clips) {
                try {
                    if (clip.epoch == epoch) {
                        val output = track ?: createTrack(clip.rate).also { track = it }
                        write(output, clip)
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "playback failed", e)
                    track?.release()
                    track = null
                }
                finished()
            }
        } finally {
            track?.release()
        }
    }

    private fun write(output: AudioTrack, clip: Clip) {
        output.play()
        var at = 0
        while (at < clip.samples.size && clip.epoch == epoch) {
            val count = minOf(SLICE, clip.samples.size - at)
            var sum = 0f
            for (i in at until at + count) sum += clip.samples[i] * clip.samples[i]
            level(sqrt(sum / count))
            if (output.write(clip.samples, at, count, AudioTrack.WRITE_BLOCKING) <= 0) break
            at += count
        }
        if (clip.epoch == epoch) {
            output.stop() // plays out what is buffered
        } else {
            output.pause()
            output.flush()
        }
    }

    private fun createTrack(rate: Int): AudioTrack {
        val format = AudioFormat.Builder()
            .setSampleRate(rate)
            .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()
        val buffer = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT)
        return AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
            )
            .setAudioFormat(format)
            .setBufferSizeInBytes(maxOf(buffer, SLICE * 4 * 2))
            .build()
    }

    private fun level(rms: Float) {
        val json = JSONObject().put("type", "level").put("level", minOf(1.0, rms * 5.0))
        scope.launch { send(json.toString()) }
    }

    private fun finished() {
        if (pending.decrementAndGet() == 0) scope.launch { send(JSONObject().put("type", "spoken").toString()) }
    }

    private fun status(state: String, progress: Double = 0.0, detail: String = "") = JSONObject()
        .put("type", "voice")
        .put("state", state)
        .put("progress", progress)
        .put("detail", detail)
        .toString()

    private fun show(status: String) {
        state = status
        send(status)
    }

    private companion object {
        const val TAG = "Chatbot"
        const val SPEAKER = 4 // "F5", the soft female voice
        const val SLICE = 2048
    }
}
