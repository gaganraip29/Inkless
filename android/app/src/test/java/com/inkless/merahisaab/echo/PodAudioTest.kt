package com.inkless.merahisaab.echo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import kotlin.math.sqrt

class PodAudioTest {
    private fun wav(samples: ShortArray, rate: Int, channels: Int): ByteArray {
        val data = ByteArrayOutputStream()
        for (s in samples) { data.write(s.toInt() and 0xFF); data.write(s.toInt() shr 8 and 0xFF) }
        val d = data.toByteArray()
        val out = ByteArrayOutputStream()
        fun s4(v: String) = out.write(v.toByteArray(Charsets.US_ASCII))
        fun le32(v: Int) { for (i in 0 until 4) out.write(v shr (8 * i) and 0xFF) }
        fun le16(v: Int) { out.write(v and 0xFF); out.write(v shr 8 and 0xFF) }
        s4("RIFF"); le32(36 + d.size); s4("WAVE")
        s4("fmt "); le32(16); le16(1); le16(channels); le32(rate); le32(rate * channels * 2); le16(channels * 2); le16(16)
        s4("data"); le32(d.size); out.write(d)
        return out.toByteArray()
    }

    private fun rms(x: ShortArray, from: Int = 0, to: Int = x.size): Double {
        var s = 0.0
        for (i in from until to) s += x[i].toDouble() * x[i]
        return sqrt(s / maxOf(1, to - from))
    }

    @Test fun readsStereoWavAsMono() {
        // interleaved L, R: (1000, 3000), (-2000, 0)
        val r = PodAudio.readWav(wav(shortArrayOf(1000, 3000, -2000, 0), 24_000, 2))
        assertNotNull(r)
        val (mono, rate) = r!!
        assertEquals(24_000, rate)
        assertEquals(listOf<Short>(2000, -1000), mono.toList())
    }

    @Test fun rejectsWhatIsNotAWav() {
        assertNull(PodAudio.readWav(ByteArray(100)))
    }

    @Test fun resamplesTo16kKeepingSpeechBand() {
        val n = 24_000
        val tone = ShortArray(n) { (8000 * sin(2 * PI * 1000 * it / 24_000.0)).toInt().toShort() }
        val out = PodAudio.to16k(tone, 24_000)
        assertEquals(16_000, out.size)
        val peak = out.drop(100).maxOf { abs(it) }
        assertTrue("1 kHz keeps its level, was $peak", peak in 0.22f..0.26f)
    }

    @Test fun makesSpeechLoudButKeepsPausesQuiet() {
        val rate = 16_000
        // 0.5 s of quiet room noise, 1 s of "speech" (a 1 kHz tone at -26 dBFS), 0.5 s of quiet again
        val rnd = java.util.Random(1)
        val f = FloatArray(rate * 2) { i ->
            val noise = (rnd.nextGaussian() * 0.001).toFloat()
            if (i in rate / 2 until rate * 3 / 2) (0.05 * sin(2 * PI * 1000 * i / rate)).toFloat() + noise else noise
        }
        val out = PodAudio.loudForSmallSpeaker(f)
        val speech = rms(out, rate / 2 + 800, rate * 3 / 2 - 800)
        val pause = rms(out, 0, rate / 2 - 800)
        assertTrue("speech lifted, rms $speech", speech > 8_000)
        assertTrue("pause stays quiet, rms $pause", pause < 100)
    }

    @Test fun vadEndsAfterSpeechThenQuiet() {
        val vad = PodAudio.Vad(endMs = 1_300, noSpeechMs = 6_000)
        val packet = 472 // ~30 ms, as the pod sends them
        fun pkt(level: Int, seed: Int) = ShortArray(packet) { (level * sin(it * 0.3 + seed)).toInt().toShort() }
        val zeros = ShortArray(packet)
        var t = 0
        var result: String? = null
        // the pod's start buzz mutes the mics (exact zeros), then the room, then speech, then quiet
        repeat(10) { assertNull(vad.feed(zeros)); t++ }
        repeat(10) { assertNull(vad.feed(pkt(60, it))); t++ }
        repeat(35) { assertNull(vad.feed(pkt(3_000, it))); t++ }
        while (result == null && t < 400) { result = vad.feed(pkt(60, t)); t++ }
        assertEquals("end", result)
        assertTrue(vad.heardSpeech)
    }

    @Test fun vadGivesUpWhenNothingIsSaid() {
        val vad = PodAudio.Vad(endMs = 1_300, noSpeechMs = 3_000)
        var result: String? = null
        var n = 0
        while (result == null && n < 500) { result = vad.feed(ShortArray(472) { (60 * sin(it * 0.3)).toInt().toShort() }); n++ }
        assertEquals("none", result)
    }
}
