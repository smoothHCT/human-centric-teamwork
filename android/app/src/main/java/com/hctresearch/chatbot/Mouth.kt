package com.hctresearch.chatbot

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * What a mouth does, read from the sound of the voice itself: how far it is open (an "a" wide,
 * an "i" or "u" a little), whether the lips are spread (i, e) or rounded (o, u), and that it
 * shuts in silence and on a hum like m.
 *
 * The vowels are told apart by their two lowest resonances (formants), found by linear
 * prediction.
 */
class Mouth(private val rate: Int) {
    /** [open] 0…1, [wide] -1 (round) … 1 (spread), [loud] 0…1. */
    class Shape(val open: Float, val wide: Float, val loud: Float)

    private var peak = QUIETEST_PEAK // how loud this voice gets
    private val step = maxOf(1, rate / 12000) // formants need no more than half of 12 kHz
    private val span = rate * WINDOW_MS / 1000 / step
    private val window = DoubleArray(span) { 0.54 - 0.46 * cos(2 * PI * it / (span - 1)) }
    private val sound = DoubleArray(span)

    /** The shape for the sound around sample [at]. */
    fun shape(samples: FloatArray, at: Int): Shape {
        val from = (at - span * step / 2).coerceIn(0, maxOf(0, samples.size - span * step))
        var energy = 0.0
        var crossings = 0
        var last = 0f
        for (i in from until min(samples.size, from + span * step)) {
            val x = samples[i]
            energy += x * x
            if (x * last < 0) crossings++
            if (x != 0f) last = x
        }
        val rms = sqrt(energy / (span * step)).toFloat()
        peak = maxOf(rms, peak * 0.998f, QUIETEST_PEAK)
        val loud = min(1f, rms * 5)
        val heard = smooth(0.05f, 0.25f, rms / peak)
        if (heard == 0f) return Shape(0f, 0f, loud)
        // A hiss (s, sch, f): teeth close together.
        if (crossings * 1000 / WINDOW_MS > HISS) return Shape(0.18f * heard, 0.15f, loud)

        // Half the sampling rate, a little more weight on the high end, soft edges.
        var before = 0.0
        for (i in 0 until span) {
            var x = 0.0
            for (k in 0 until step) x += samples.getOrElse(from + i * step + k) { 0f }
            x /= step
            sound[i] = (x - 0.97 * before) * window[i]
            before = x
        }
        val envelope = envelope(predict() ?: return Shape(0f, 0f, loud))

        val f1 = peakIn(envelope, 200, 1100) ?: return Shape(0.3f * heard, 0f, loud)
        val f2 = peakIn(envelope, f1 + 200, TOP)
        // m and n: a low hum with next to nothing above it.
        val low = strongest(envelope, BOTTOM, 500)
        val high = strongest(envelope, 700, TOP)
        if (f1 < 420 && high < low * HUM) return Shape(0f, 0f, loud)

        val open = between(f1.toFloat(), 250f to 0.22f, 380f to 0.36f, 520f to 0.62f, 660f to 0.88f, 780f to 1f)
        val wide = when {
            f2 == null -> if (f1 < 600) -0.6f else 0f
            f2 > 1750 -> ((f2 - 1750) / 600f).coerceIn(0f, 1f)
            f2 < 1250 && f1 < 650 -> -((1350 - f2) / 450f).coerceIn(0f, 1f)
            else -> 0f
        }
        return Shape(open * heard, wide, loud)
    }

    // Levinson-Durbin: the filter that predicts each sample from the ones before it.
    private fun predict(): DoubleArray? {
        val r = DoubleArray(ORDER + 1) { lag -> (lag until span).sumOf { sound[it] * sound[it - lag] } }
        if (r[0] <= 1e-9) return null
        val a = DoubleArray(ORDER + 1).also { it[0] = 1.0 }
        var error = r[0] * 1.0001
        for (i in 1..ORDER) {
            var sum = r[i]
            for (j in 1 until i) sum += a[j] * r[i - j]
            val k = -sum / error
            val old = a.copyOf()
            for (j in 1 until i) a[j] = old[j] + k * old[i - j]
            a[i] = k
            error *= 1 - k * k
            if (error <= 0) return null
        }
        return a
    }

    // How strongly the mouth that made this sound lets each frequency through.
    private fun envelope(a: DoubleArray) = DoubleArray((TOP - BOTTOM) / GRID + 1) { n ->
        val w = 2 * PI * (BOTTOM + n * GRID) * step / rate
        var re = 0.0
        var im = 0.0
        for (k in a.indices) {
            re += a[k] * cos(w * k)
            im -= a[k] * sin(w * k)
        }
        1 / maxOf(1e-9, hypot(re, im))
    }

    private fun peakIn(envelope: DoubleArray, from: Int, to: Int): Int? {
        for (n in 1 until envelope.size - 1) {
            val frequency = BOTTOM + n * GRID
            if (frequency in from..to && envelope[n] >= envelope[n - 1] && envelope[n] > envelope[n + 1]) return frequency
        }
        return null
    }

    private fun strongest(envelope: DoubleArray, from: Int, to: Int) =
        envelope.indices.filter { BOTTOM + it * GRID in from..to }.maxOf { abs(envelope[it]) }

    private fun smooth(from: Float, to: Float, x: Float): Float {
        val t = ((x - from) / (to - from)).coerceIn(0f, 1f)
        return t * t * (3 - 2 * t)
    }

    // Straight lines between the given points.
    private fun between(x: Float, vararg points: Pair<Float, Float>): Float {
        if (x <= points.first().first) return points.first().second
        for ((low, high) in points.asList().zipWithNext()) {
            if (x <= high.first) return low.second + (high.second - low.second) * (x - low.first) / (high.first - low.first)
        }
        return points.last().second
    }

    private companion object {
        const val WINDOW_MS = 30
        const val ORDER = 14
        const val BOTTOM = 150
        const val TOP = 3200
        const val GRID = 25
        const val HISS = 4200 // zero crossings per second
        const val HUM = 0.16
        const val QUIETEST_PEAK = 0.03f
    }
}
