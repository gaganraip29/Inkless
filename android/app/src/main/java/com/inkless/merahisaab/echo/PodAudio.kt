package com.inkless.merahisaab.echo

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tanh

/**
 * Audio for the Echo Pod speaker: WAV in any rate / channel count -> 16 kHz mono, made loud and clear for a
 * small speaker. Ported from Echo Notes (com.echonotes.pod.PodVoice.loudForSmallSpeaker), plus a gate that keeps
 * the pauses quiet (the loudness lift is up to 40x, which used to turn faint background noise into hiss).
 */
object PodAudio {
    const val RATE = 16_000

    /** 16-bit PCM WAV -> mono samples at the file's own rate. Null if it isn't a WAV this can read. */
    fun readWav(bytes: ByteArray): Pair<ShortArray, Int>? {
        if (bytes.size < 44 || String(bytes, 0, 4, Charsets.US_ASCII) != "RIFF" || String(bytes, 8, 4, Charsets.US_ASCII) != "WAVE") return null
        fun le16(o: Int) = (bytes[o].toInt() and 0xFF) or ((bytes[o + 1].toInt() and 0xFF) shl 8)
        fun le32(o: Int) = le16(o) or (le16(o + 2) shl 16)
        var channels = 1; var rate = RATE; var bits = 16; var format = 1
        var o = 12
        while (o + 8 <= bytes.size) {
            val id = String(bytes, o, 4, Charsets.US_ASCII)
            val size = le32(o + 4)
            if (id == "fmt " && o + 24 <= bytes.size) {
                format = le16(o + 8); channels = le16(o + 10).coerceAtLeast(1); rate = le32(o + 12); bits = le16(o + 22)
            } else if (id == "data") {
                if (bits != 16 || (format != 1 && format != 0xFFFE) || rate <= 0) return null
                val start = o + 8
                val end = minOf(bytes.size, if (size > 0) start + size else bytes.size)
                val frames = (end - start) / (2 * channels)
                val out = ShortArray(frames) { f ->
                    var sum = 0
                    for (c in 0 until channels) {
                        val p = start + 2 * (f * channels + c)
                        sum += ((bytes[p].toInt() and 0xFF) or (bytes[p + 1].toInt() shl 8))
                    }
                    (sum / channels).toShort()
                }
                return out to rate
            }
            o += 8 + size + (size and 1)
        }
        return null
    }

    /** Any rate -> 16 kHz, as floats in -1..1. Going down (22.05 / 24 / 48 kHz voices) it first smooths
     *  away what 16 kHz can't hold, so it doesn't fold back as a metallic edge. */
    fun to16k(src: ShortArray, rate: Int): FloatArray {
        if (src.isEmpty()) return FloatArray(0)
        val x = FloatArray(src.size) { src[it] / 32768f }
        if (rate == RATE) return x
        val y = if (rate > RATE) {
            // Box filter about one output sample wide: a cheap low-pass near 8 kHz.
            val w = (rate / RATE.toFloat()).toInt().coerceAtLeast(1)
            if (w == 1) {
                FloatArray(x.size) { i -> (x[i] + x[maxOf(0, i - 1)]) * 0.5f }
            } else FloatArray(x.size) { i ->
                var s = 0f
                for (k in 0 until w) s += x[maxOf(0, i - k)]
                s / w
            }
        } else x
        val n = (y.size.toLong() * RATE / rate).toInt()
        return FloatArray(n) { i ->
            val p = i.toDouble() * rate / RATE
            val a = p.toInt().coerceAtMost(y.size - 1)
            val b = (a + 1).coerceAtMost(y.size - 1)
            (y[a] + (y[b] - y[a]) * (p - a)).toFloat()
        }
    }

    /**
     * Phone and cloud voices are mastered quietly (speech around -20 dBFS). The pod's small speaker needs it as
     * loud as possible: high-pass (it can't play bass anyway), a presence lift around 2.5 kHz, the average level
     * raised to about -10 dBFS with the peaks soft-limited, and the pauses between words kept quiet.
     */
    fun loudForSmallSpeaker(f: FloatArray): ShortArray {
        if (f.isEmpty()) return ShortArray(0)
        // 1st-order high-pass at ~250 Hz
        val y = FloatArray(f.size)
        var px = 0f; var py = 0f
        val a = 0.91f
        for (i in f.indices) { py = a * (py + f[i] - px); px = f[i]; y[i] = py }
        // Presence boost (+5 dB around 2.5 kHz): RBJ peaking biquad, Q 0.9, fs 16 kHz.
        run {
            val w0 = 2.0 * PI * 2500.0 / RATE
            val alpha = sin(w0) / (2 * 0.9)
            val amp = Math.pow(10.0, 5.0 / 40.0)
            val b0 = 1 + alpha * amp; val b1 = -2 * cos(w0); val b2 = 1 - alpha * amp
            val a0 = 1 + alpha / amp; val a1 = -2 * cos(w0); val a2 = 1 - alpha / amp
            var x1 = 0.0; var x2 = 0.0; var y1 = 0.0; var y2 = 0.0
            for (i in y.indices) {
                val x0 = y[i].toDouble()
                val o = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
                x2 = x1; x1 = x0; y2 = y1; y1 = o
                y[i] = o.toFloat()
            }
        }
        // RMS of 20 ms frames; the voiced level is the louder quarter.
        val frame = 320
        val frames = ((y.size + frame - 1) / frame).coerceAtLeast(1)
        val rms = FloatArray(frames) { k ->
            var sum = 0.0
            val from = k * frame; val to = minOf(y.size, from + frame)
            for (i in from until to) sum += y[i] * y[i]
            sqrt(sum / maxOf(1, to - from)).toFloat()
        }
        val voiced = rms.sortedArray()[(frames * 3) / 4].coerceAtLeast(1e-4f)
        // Gate: frames more than ~24 dB under the speech are pauses; they get -20 dB instead of the full lift.
        // One frame of hold on each side keeps soft word beginnings and endings.
        val open = BooleanArray(frames) { rms[it] >= voiced * 0.06f }
        val gate = FloatArray(frames) { k ->
            if (open[k] || (k > 0 && open[k - 1]) || (k + 1 < frames && open[k + 1])) 1f else 0.1f
        }
        val gain = (0.36f / voiced).coerceIn(1f, 40f)
        val kLim = 1.8f
        val norm = tanh(kLim)
        return ShortArray(y.size) { i ->
            // Gate value interpolated between frame centres: no steps, no clicks.
            val pos = (i - frame / 2f) / frame
            val k0 = pos.toInt().coerceIn(0, frames - 1)
            val k1 = (k0 + 1).coerceAtMost(frames - 1)
            val t = (pos - k0).coerceIn(0f, 1f)
            val g = gate[k0] + (gate[k1] - gate[k0]) * t
            val v = tanh(kLim * y[i] * gain * g) / norm
            (v * 32000f).toInt().coerceIn(-32768, 32767).toShort()
        }
    }

    /** 16 kHz mono PCM -> 16-bit WAV bytes. */
    fun wav(pcm: ShortArray): ByteArray = PcmTranscriber.wav(pcm)

    /**
     * End-of-speech detector for hands-free listening through the pod (one 30 ms packet at a time).
     * Speech = clearly above the room's own noise; she has finished after [endMs] of quiet that follows speech.
     */
    class Vad(private val endMs: Int = 1_300, private val noSpeechMs: Int = 6_000) {
        private var floor = 0f
        private var floorFrames = 0
        private var speechMs = 0
        private var quietMs = 0
        private var totalMs = 0
        var heardSpeech = false
            private set

        /** Feeds one packet; returns "end" (she finished), "none" (nothing said in time) or null (keep listening). */
        fun feed(pcm: ShortArray): String? {
            if (pcm.isEmpty()) return null
            val ms = pcm.size * 1000 / RATE
            totalMs += ms
            var sum = 0.0
            for (s in pcm) sum += s.toDouble() * s
            val r = sqrt(sum / pcm.size).toFloat()
            // The pod sends exact zeros while its buzz or speaker mutes the mics: not information about the room.
            if (r < 1f) return if (!heardSpeech && totalMs >= noSpeechMs) "none" else null
            if (floorFrames < 10) { floor = if (floorFrames == 0) r else minOf(floor, r); floorFrames++ }
            else if (r < floor * 1.5f) floor = floor * 0.95f + r * 0.05f   // follows a slowly changing room
            val speechAt = (floor * 3.5f).coerceIn(150f, 1_500f)
            if (r >= speechAt) {
                speechMs += ms; quietMs = 0
                if (speechMs >= 120) heardSpeech = true
            } else {
                if (!heardSpeech) speechMs = 0
                quietMs += ms
            }
            if (heardSpeech && quietMs >= endMs) return "end"
            if (!heardSpeech && totalMs >= noSpeechMs) return "none"
            return null
        }
    }
}
