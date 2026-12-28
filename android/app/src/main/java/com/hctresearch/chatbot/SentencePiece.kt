package com.hctresearch.chatbot

import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * The part of SentencePiece the voice model needs: a unigram model without text
 * normalisation, with byte fallback for unknown characters.
 */
class SentencePiece(model: ByteArray) {
    private val ids = HashMap<String, Int>()
    private val scores = ArrayList<Float>()
    private val bytes = IntArray(256)
    private var longest = 0
    private var lowest = 0f

    init {
        val file = ByteBuffer.wrap(model).order(ByteOrder.LITTLE_ENDIAN)
        while (file.hasRemaining()) {
            val key = varint(file)
            if (key shr 3 == 1) addPiece(slice(file)) else skip(file, key and 7)
        }
    }

    fun encode(text: String): LongArray {
        val input = SPACE + text.replace(" ", SPACE)
        val n = input.length
        val best = DoubleArray(n + 1) { Double.NEGATIVE_INFINITY }
        val start = IntArray(n + 1)
        val piece = IntArray(n + 1)
        best[0] = 0.0

        fun consider(from: Int, to: Int, id: Int, score: Double) {
            if (best[from] + score > best[to]) {
                best[to] = best[from] + score
                start[to] = from
                piece[to] = id
            }
        }

        var at = 0
        while (at < n) {
            val next = at + Character.charCount(input.codePointAt(at))
            var single = false
            var end = next
            while (end <= n && end - at <= longest) {
                ids[input.substring(at, end)]?.let { id ->
                    consider(at, end, id, scores[id].toDouble())
                    if (end == next) single = true
                }
                if (end == n) break
                end += Character.charCount(input.codePointAt(end))
            }
            if (!single) consider(at, next, UNKNOWN, lowest - 10.0)
            at = next
        }

        val result = ArrayList<Long>()
        var to = n
        while (to > 0) {
            val from = start[to]
            if (piece[to] == UNKNOWN) {
                input.substring(from, to).toByteArray().reversed().forEach { result.add(bytes[it.toInt() and 255].toLong()) }
            } else {
                result.add(piece[to].toLong())
            }
            to = from
        }
        result.reverse()
        return result.toLongArray()
    }

    private fun addPiece(data: ByteBuffer) {
        var text = ""
        var score = 0f
        var type = NORMAL
        while (data.hasRemaining()) {
            val key = varint(data)
            when (key shr 3) {
                1 -> text = slice(data).let { part -> ByteArray(part.remaining()).also { part.get(it) }.decodeToString() }
                2 -> score = data.float
                3 -> type = varint(data)
                else -> skip(data, key and 7)
            }
        }
        val id = scores.size
        scores.add(score)
        if (type == NORMAL) {
            ids[text] = id
            longest = maxOf(longest, text.length)
            lowest = minOf(lowest, score)
        } else if (type == BYTE) {
            bytes[text.substring(3, 5).toInt(16)] = id // "<0x41>"
        }
    }

    private fun varint(data: ByteBuffer): Int {
        var value = 0L
        var shift = 0
        while (true) {
            val byte = data.get().toInt()
            value = value or ((byte and 127).toLong() shl shift)
            if (byte and 128 == 0) return value.toInt()
            shift += 7
        }
    }

    private fun slice(data: ByteBuffer): ByteBuffer {
        val length = varint(data)
        val part = data.slice().order(ByteOrder.LITTLE_ENDIAN)
        part.limit(length)
        data.position(data.position() + length)
        return part
    }

    private fun skip(data: ByteBuffer, wireType: Int) {
        when (wireType) {
            0 -> varint(data)
            1 -> data.position(data.position() + 8)
            2 -> slice(data)
            5 -> data.position(data.position() + 4)
            else -> error("Unbekanntes Tokenizer-Format.")
        }
    }

    private companion object {
        const val SPACE = "\u2581"
        const val NORMAL = 1
        const val BYTE = 6
        const val UNKNOWN = -1
    }
}
