package com.hctresearch.chatbot

import ai.onnxruntime.OnnxJavaType
import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Random
import kotlin.math.ceil
import kotlin.math.sqrt
import org.json.JSONArray
import org.json.JSONObject

/**
 * Kyutai's Pocket TTS (German), run with ONNX Runtime. Follows the reference
 * code of the ONNX export: https://huggingface.co/KevinAHM/pocket-tts-onnx
 */
class PocketTts(private val folder: File, threads: Int) : AutoCloseable {
    private class Slot(val name: String, val key: String, val module: String, val type: String, val fill: String, val shape: LongArray)

    /** The model's memory after listening to a voice. */
    class Speaker(val state: Map<String, OnnxTensor>) : AutoCloseable {
        override fun close() = state.values.forEach { it.close() }
    }

    private val env = OrtEnvironment.getEnvironment()
    private val meta = JSONObject(File(folder, "bundle.json").readText())
    private val latentSize = meta.getInt("latent_dim")
    private val textSize = meta.getInt("conditioning_dim").toLong()
    private val frameRate = meta.getDouble("frame_rate")
    private val maxTokens = meta.getInt("max_token_per_chunk")
    val sampleRate = meta.getInt("sample_rate")

    private val tokenizer = SentencePiece(File(folder, "tokenizer.model").readBytes())
    private val options = OrtSession.SessionOptions().apply { setIntraOpNumThreads(threads) }
    private val conditioner = open("text_conditioner.onnx")
    private val flowMain = open("flow_lm_main_int8.onnx")
    private val flowStep = open("flow_lm_flow_int8.onnx")
    private val decoder = open("mimi_decoder_int8.onnx")
    private val flowSlots = slots(meta.getJSONArray("flow_lm_state_manifest"))
    private val decoderSlots = slots(meta.getJSONArray("mimi_state_manifest"))
    private val random = Random()

    fun speaker(name: String): Speaker {
        val file = File(folder, "$name.safetensors").readBytes()
        val headerSize = ByteBuffer.wrap(file).order(ByteOrder.LITTLE_ENDIAN).long.toInt()
        val header = JSONObject(String(file, 8, headerSize))
        fun entry(name: String): Pair<ByteBuffer, JSONArray>? {
            val info = header.optJSONObject(name) ?: return null
            val offsets = info.getJSONArray("data_offsets")
            val from = 8 + headerSize + offsets.getInt(0)
            val data = ByteBuffer.wrap(file, from, offsets.getInt(1) - offsets.getInt(0)).slice()
            return data.order(ByteOrder.LITTLE_ENDIAN) to info.getJSONArray("shape")
        }

        val state = flowSlots.associate { slot ->
            var tensor: OnnxTensor? = null
            if (slot.key == "cache") {
                entry("${slot.module}/cache")?.let { (data, shape) -> tensor = cache(slot, data, shape.getInt(2)) }
            } else if (slot.key == "step") {
                (entry("${slot.module}/step") ?: entry("${slot.module}/offset"))?.let { (data, _) ->
                    tensor = longs(longArrayOf(data.long), slot.shape)
                }
            }
            slot.name to (tensor ?: initial(slot))
        }
        return Speaker(state)
    }

    /** Speaks [text], handing over the sound piece by piece while it is made. */
    fun speak(text: String, speaker: Speaker, stopped: () -> Boolean, play: (FloatArray) -> Unit) {
        for (piece in split(text)) {
            if (stopped()) return
            generate(piece, speaker, stopped, play)
        }
    }

    override fun close() {
        listOf(conditioner, flowMain, flowStep, decoder).forEach { it.close() }
        options.close()
    }

    private fun generate(text: String, speaker: Speaker, stopped: () -> Boolean, play: (FloatArray) -> Unit) {
        val prompt = prompt(text)
        val words = prompt.trim().split(' ').size
        // How long the model keeps going after it thinks the sentence is over.
        val tail = meta.optInt("model_recommended_frames_after_eos", if (words <= 4) 5 else 3)
        val ids = tokenizer.encode(prompt)
        val limit = ceil((ids.size / 3.0 + 2.0) * frameRate).toInt()

        val noSound = floats(FloatArray(0), 1, 0, latentSize.toLong())
        val noText = floats(FloatArray(0), 1, 0, textSize)
        val start = floats(FloatArray(1) { 0f }, 1, 1)
        val end = floats(FloatArray(1) { 1f }, 1, 1)
        val silence = decoderSlots.associate { it.name to initial(it) }
        val flow = Stateful(flowMain, flowSlots, speaker.state, outputsBefore = 2)
        val mimi = Stateful(decoder, decoderSlots, silence, outputsBefore = 1)
        var latent = floats(FloatArray(latentSize) { Float.NaN }, 1, 1, latentSize.toLong())
        val waiting = ArrayList<FloatArray>()
        var block = 2 // frames per piece of sound: small at first, to start early

        fun decode() {
            val data = FloatArray(waiting.size * latentSize)
            waiting.forEachIndexed { i, frame -> frame.copyInto(data, i * latentSize) }
            floats(data, 1, waiting.size.toLong(), latentSize.toLong()).use { input ->
                val audio = (mimi.run(mapOf("latent" to input))[0] as OnnxTensor).floatBuffer
                play(FloatArray(audio.remaining()).also { audio.get(it) })
            }
            waiting.clear()
            block = 3
        }

        try {
            longs(ids, longArrayOf(1, ids.size.toLong())).use { tokens ->
                conditioner.run(mapOf("token_ids" to tokens)).use { result ->
                    flow.run(mapOf("sequence" to noSound, "text_embeddings" to result[0] as OnnxTensor))
                }
            }
            var over = -1
            for (step in 0 until limit) {
                if (stopped()) return
                val output = flow.run(mapOf("sequence" to latent, "text_embeddings" to noText))
                if (over < 0 && (output[1] as OnnxTensor).floatBuffer.get(0) > -4f) over = step
                if (over >= 0 && step >= over + tail) break

                val frame = FloatArray(latentSize) { (random.nextGaussian() * sqrt(TEMPERATURE)).toFloat() }
                floats(frame, 1, latentSize.toLong()).use { noise ->
                    val inputs = mapOf("c" to output[0] as OnnxTensor, "s" to start, "t" to end, "x" to noise)
                    flowStep.run(inputs).use { result ->
                        val change = (result[0] as OnnxTensor).floatBuffer
                        for (i in frame.indices) frame[i] += change.get(i)
                    }
                }
                latent.close()
                latent = floats(frame, 1, 1, latentSize.toLong())
                waiting.add(frame)
                if (waiting.size >= block) decode()
            }
            if (waiting.isNotEmpty()) decode()
        } finally {
            flow.close()
            mimi.close()
            silence.values.forEach { it.close() }
            listOf(noSound, noText, start, end, latent).forEach { it.close() }
        }
    }

    /** A model whose state outputs are the inputs of its next run. */
    private class Stateful(
        private val session: OrtSession,
        private val slots: List<Slot>,
        private var state: Map<String, OnnxTensor>,
        private val outputsBefore: Int,
    ) : AutoCloseable {
        private var last: OrtSession.Result? = null // owns the current state

        fun run(inputs: Map<String, OnnxTensor>): OrtSession.Result {
            val result = session.run(inputs + state)
            state = slots.indices.associate { slots[it].name to result[outputsBefore + it] as OnnxTensor }
            last?.close()
            last = result
            return result
        }

        override fun close() {
            last?.close()
        }
    }

    // Long sentences are cut at punctuation, so that each part fits the model.
    private fun split(text: String): List<String> {
        if (text.isBlank()) return emptyList()
        fun fits(part: String) = tokenizer.encode(prompt(part)).size <= maxTokens
        val units = text.trim().split(Regex("(?<=[.!?…,;:])\\s+")).flatMap { unit ->
            if (fits(unit)) listOf(unit) else unit.split(' ').filter { it.isNotBlank() }
        }
        val parts = ArrayList<String>()
        for (unit in units) {
            val joined = parts.lastOrNull()?.let { "$it $unit" }
            if (joined != null && fits(joined)) parts[parts.lastIndex] = joined else parts.add(unit)
        }
        return parts
    }

    private fun prompt(text: String): String {
        var result = text.trim().replace(Regex("\\s+"), " ")
        if (meta.optBoolean("remove_semicolons")) result = result.replace(';', ',')
        result = result.replaceFirstChar { it.uppercaseChar() }
        if (result.lastOrNull()?.isLetterOrDigit() == true) result += "."
        if (meta.optBoolean("pad_with_spaces_for_short_inputs") && result.split(' ').size < 5) {
            result = " ".repeat(8) + result
        }
        return result
    }

    private fun open(name: String) = env.createSession(File(folder, name).path, options)

    private fun slots(manifest: JSONArray) = List(manifest.length()) { i ->
        val entry = manifest.getJSONObject(i)
        val shape = entry.getJSONArray("shape")
        Slot(
            entry.getString("input_name"), entry.optString("key"), entry.optString("module"),
            entry.getString("dtype"), entry.getString("fill"),
            LongArray(shape.length()) { shape.getLong(it) },
        )
    }

    private fun direct(size: Int) = ByteBuffer.allocateDirect(size).order(ByteOrder.nativeOrder())

    private fun floats(data: FloatArray, vararg shape: Long): OnnxTensor {
        val buffer = direct(data.size * 4).asFloatBuffer()
        buffer.put(data).rewind()
        return OnnxTensor.createTensor(env, buffer, shape)
    }

    private fun longs(data: LongArray, shape: LongArray): OnnxTensor {
        val buffer = direct(data.size * 8).asLongBuffer()
        buffer.put(data).rewind()
        return OnnxTensor.createTensor(env, buffer, shape)
    }

    private fun initial(slot: Slot): OnnxTensor {
        val size = slot.shape.fold(1L, Long::times).toInt()
        return when (slot.type) {
            "bool" -> {
                val buffer = direct(size)
                repeat(size) { buffer.put(if (slot.fill == "ones") 1 else 0) }
                buffer.rewind()
                OnnxTensor.createTensor(env, buffer, slot.shape, OnnxJavaType.BOOL)
            }
            "int64" -> longs(LongArray(size) { if (slot.fill == "ones") 1L else 0L }, slot.shape)
            else -> {
                val value = when (slot.fill) {
                    "nan" -> Float.NaN
                    "ones" -> 1f
                    else -> 0f
                }
                val buffer = direct(size * 4).asFloatBuffer()
                repeat(size) { buffer.put(value) }
                buffer.rewind()
                OnnxTensor.createTensor(env, buffer, slot.shape)
            }
        }
    }

    // The voice file holds [2, 1, used, ...]; the model wants [2, 1, capacity, ...].
    private fun cache(slot: Slot, source: ByteBuffer, used: Int): OnnxTensor {
        val size = slot.shape.fold(1L, Long::times).toInt()
        val outer = (slot.shape[0] * slot.shape[1]).toInt()
        val capacity = slot.shape[2].toInt()
        val inner = size / (outer * capacity)
        val buffer = direct(size * 4).asFloatBuffer()
        repeat(size) { buffer.put(Float.NaN) }
        val from = source.asFloatBuffer()
        val row = FloatArray(minOf(used, capacity) * inner)
        for (i in 0 until outer) {
            from.position(i * used * inner)
            from.get(row)
            buffer.position(i * capacity * inner)
            buffer.put(row)
        }
        buffer.rewind()
        return OnnxTensor.createTensor(env, buffer, slot.shape)
    }

    private companion object {
        const val TEMPERATURE = 0.7
    }
}
