package com.hctresearch.chatbot

/**
 * Holds the start of a sentence back just long enough that playback does not run
 * dry if the phone makes the sound more slowly than it is played.
 * [expected] is the likely length of the sentence in seconds.
 */
class Pacer(
    private val expected: Double,
    private val rate: Int,
    private val play: (FloatArray) -> Unit,
    private val nanos: () -> Long = System::nanoTime,
) {
    private val waiting = ArrayList<FloatArray>()
    private var held = 0.0 // seconds of sound not yet handed on
    private var first = 0.0
    private var since = 0L
    private var started = false

    fun add(samples: FloatArray) {
        if (started) return play(samples)
        val seconds = samples.size.toDouble() / rate
        if (waiting.isEmpty()) {
            first = seconds
            since = nanos()
        }
        waiting.add(samples)
        held += seconds
        if (held < ENOUGH) return
        // Seconds of sound made per second, measured after the first piece.
        val speed = (held - first) / maxOf((nanos() - since) / 1e9, 1e-3)
        val missing = expected * maxOf(0.0, 1.0 - speed / MARGIN)
        if (held >= ENOUGH + missing) finish()
    }

    /** Hands on whatever is still waiting. */
    fun finish() {
        started = true
        waiting.forEach(play)
        waiting.clear()
    }

    private companion object {
        const val ENOUGH = 0.4 // seconds
        const val MARGIN = 1.1 // to be on the safe side
    }
}
