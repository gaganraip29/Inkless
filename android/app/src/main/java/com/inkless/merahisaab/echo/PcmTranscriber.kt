package com.inkless.merahisaab.echo

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Turns audio recorded by the Echo Pod (16 kHz mono PCM) into text, in Hindi, Marathi or Indian English.
 *
 *  1. Sarvam saaras:v4 (cloud), when the user entered a Sarvam key in Settings: the most accurate engine for
 *     Hindi, Marathi and code-mixed Indian speech, told to expect the household names (keyterms).
 *  2. Android's own speech recognizer, fed the pod audio through a pipe (RecognizerIntent.EXTRA_AUDIO_SOURCE,
 *     Android 13+). On-device first (works offline when the language pack is installed), then the regular
 *     recognizer service.
 *
 * Returns the text and which engine produced it, or an error code the app shows in plain words.
 */
class PcmTranscriber(private val context: Context) {

    data class Result(val text: String, val engine: String, val error: String? = null)

    suspend fun transcribe(pcm: ShortArray, langTag: String, sarvamKey: String?, keyterms: List<String> = emptyList()): Result {
        if (pcm.size < 16_000 / 4) return Result("", "none", "too-short") // under 0.25 s: a tap, not speech
        var lastError = "unsupported"
        if (!sarvamKey.isNullOrBlank()) {
            val r = sarvam(pcm, langTag, sarvamKey, keyterms)
            if (r.error == null) return r
            lastError = r.error // no connection or a bad key: the phone's own recognizer still gets a go
        }
        if (Build.VERSION.SDK_INT >= 33) {
            if (SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
                val r = runPlatform(pcm, langTag, onDevice = true)
                if (r.error == null && r.text.isNotBlank()) return r
                lastError = r.error ?: "no-match"
            }
            if (SpeechRecognizer.isRecognitionAvailable(context)) {
                val r = runPlatform(pcm, langTag, onDevice = false)
                if (r.error == null && r.text.isNotBlank()) return r
                lastError = r.error ?: "no-match"
            }
        }
        return Result("", "none", lastError)
    }

    /** Test lab: one engine only, to compare engines on the same recording. */
    suspend fun transcribeWith(engine: String, pcm: ShortArray, langTag: String, sarvamKey: String?, keyterms: List<String>): Result = when (engine) {
        "android" ->
            if (Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isRecognitionAvailable(context)) runPlatform(pcm, langTag, onDevice = false)
            else Result("", engine, "unsupported")
        "android-on-device" ->
            if (Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) runPlatform(pcm, langTag, onDevice = true)
            else Result("", engine, "unsupported")
        "sarvam" -> if (!sarvamKey.isNullOrBlank()) sarvam(pcm, langTag, sarvamKey, keyterms) else Result("", engine, "no-key")
        else -> transcribe(pcm, langTag, sarvamKey, keyterms)
    }

    // ------------------------------------------------------------------ Android recognizer (audio from a pipe)

    private val main = Handler(Looper.getMainLooper())

    private suspend fun runPlatform(pcm: ShortArray, langTag: String, onDevice: Boolean): Result {
        if (Build.VERSION.SDK_INT < 33) return Result("", "android", "unsupported")
        val done = CompletableDeferred<Result>()
        val engine = if (onDevice) "android-on-device" else "android"
        var recognizer: SpeechRecognizer? = null
        var lastPartial = ""
        var writer: Thread? = null
        main.post {
            try {
                val rec = if (onDevice) SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
                else SpeechRecognizer.createSpeechRecognizer(context)
                recognizer = rec
                val pipe = ParcelFileDescriptor.createPipe()
                val read = pipe[0]
                val write = pipe[1]
                rec.setRecognitionListener(object : RecognitionListener {
                    override fun onResults(results: Bundle?) {
                        val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                            .ifBlank { lastPartial }
                        Log.i(TAG, "$engine result: \"$text\"")
                        done.complete(Result(text, engine, if (text.isBlank()) "no-match" else null))
                    }
                    override fun onError(error: Int) {
                        Log.i(TAG, "$engine error ${errorName(error)} (partial \"$lastPartial\")")
                        done.complete(if (lastPartial.isNotBlank()) Result(lastPartial, engine) else Result("", engine, errorName(error)))
                    }
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onPartialResults(partialResults: Bundle?) {
                        partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                            ?.takeIf { it.isNotBlank() }?.let { lastPartial = it }
                    }
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, langTag)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, read)
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16_000)
                    // The whole utterance is already recorded: do not cut it at the first pause.
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L)
                }
                rec.startListening(intent)
                // Feed the audio at real-time pace (the recognizer's speech detection expects a live stream),
                // then 1 s of silence so it knows the sentence ended.
                writer = Thread {
                    try {
                        ParcelFileDescriptor.AutoCloseOutputStream(write).use { out ->
                            val bytes = ByteArray(16_000 * 2 / 5) + toBytes(pcm) + ByteArray(16_000 * 2)
                            val chunk = 3_200 // 100 ms
                            var i = 0
                            while (i < bytes.size) {
                                val n = minOf(chunk, bytes.size - i)
                                out.write(bytes, i, n)
                                i += n
                                Thread.sleep(100)
                            }
                        }
                    } catch (_: InterruptedException) {
                        // the recognizer already finished: nothing more to feed
                    } catch (e: Exception) {
                        Log.w(TAG, "feeding audio failed", e)
                    }
                }.also { it.start() }
            } catch (e: Throwable) {
                Log.w(TAG, "recognizer could not start ($engine)", e)
                done.complete(Result("", engine, "start-failed"))
            }
        }
        val result = withTimeoutOrNull(15_000L + pcm.size / 16L) { done.await() } ?: Result("", engine, "timeout")
        main.post { runCatching { recognizer?.destroy() } }
        writer?.interrupt()
        return result
    }

    // ------------------------------------------------------------------ Sarvam (optional, with the user's key)

    private suspend fun sarvam(pcm: ShortArray, langTag: String, key: String, keyterms: List<String>): Result = withContext(Dispatchers.IO) {
        try {
            val boundary = "----merahisaab${System.currentTimeMillis()}"
            val conn = (URL("https://api.sarvam.ai/speech-to-text").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 10_000
                readTimeout = 20_000
                setRequestProperty("api-subscription-key", key)
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            }
            DataOutputStream(conn.outputStream).use { out ->
                fun field(name: String, value: String) {
                    // UTF-8: keyterms can be in Devanagari (writeBytes would drop the high byte)
                    out.write("--$boundary\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray(Charsets.UTF_8))
                }
                field("model", SARVAM_STT_MODEL)
                field("language_code", langTag)
                field("mode", "transcribe")
                if (keyterms.isNotEmpty()) field("keyterms", org.json.JSONArray(keyterms.take(50)).toString())
                out.writeBytes("--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"pod.wav\"\r\nContent-Type: audio/wav\r\n\r\n")
                out.write(wav(trimSilence(pcm))) // Sarvam bills per second: send the speech, not the pauses
                out.writeBytes("\r\n--$boundary--\r\n")
            }
            val code = conn.responseCode
            if (code !in 200..299) return@withContext Result("", "sarvam", "sarvam-$code")
            val body = conn.inputStream.bufferedReader().readText()
            val text = JSONObject(body).optString("transcript").trim()
            Result(text, "sarvam", if (text.isBlank()) "no-match" else null)
        } catch (e: Exception) {
            Log.w(TAG, "Sarvam failed", e)
            Result("", "sarvam", "network")
        }
    }

    companion object {
        private const val TAG = "PcmTranscriber"
        /** Sarvam's newest and most accurate speech-to-text model (saarika:v2.5 is retired). */
        const val SARVAM_STT_MODEL = "saaras:v4"

        /**
         * The speech in a 16 kHz recording, with 300 ms kept before and 500 ms after, and the silence around
         * it cut (the same rule as speechBounds in src/lib/audio.ts). Unchanged when no clear speech is
         * found or less than half a second would go.
         */
        fun trimSilence(pcm: ShortArray, rate: Int = 16_000): ShortArray {
            val frame = rate / 50 // 20 ms
            val n = pcm.size / frame
            if (n < 3) return pcm
            val rms = FloatArray(n) { i ->
                var sum = 0.0
                for (j in i * frame until (i + 1) * frame) { val x = pcm[j] / 32768.0; sum += x * x }
                Math.sqrt(sum / frame).toFloat()
            }
            val sorted = rms.sortedArray()
            val noise = sorted[(n * 0.1).toInt()]
            val peak = sorted[n - 1]
            val threshold = maxOf(0.012f, noise * 3, minOf(0.04f, peak * 0.1f))
            if (peak < threshold) return pcm
            var first = 0
            while (first < n && rms[first] < threshold) first++
            var last = n - 1
            while (last > first && rms[last] < threshold) last--
            val start = maxOf(0, first * frame - rate * 300 / 1000)
            val end = minOf(pcm.size, (last + 1) * frame + rate * 500 / 1000)
            return if (pcm.size - (end - start) < rate / 2) pcm else pcm.copyOfRange(start, end)
        }

        fun toBytes(pcm: ShortArray): ByteArray {
            val b = ByteArray(pcm.size * 2)
            for (i in pcm.indices) {
                val v = pcm[i].toInt()
                b[2 * i] = (v and 0xFF).toByte()
                b[2 * i + 1] = (v shr 8 and 0xFF).toByte()
            }
            return b
        }

        /** 16 kHz mono 16-bit WAV. */
        fun wav(pcm: ShortArray): ByteArray = wavFromBytes(toBytes(pcm))

        /** 16 kHz mono WAV around little-endian 16-bit PCM bytes. */
        fun wavFromBytes(data: ByteArray): ByteArray {
            val out = ByteArrayOutputStream(44 + data.size)
            fun le32(v: Int) { out.write(v and 0xFF); out.write(v shr 8 and 0xFF); out.write(v shr 16 and 0xFF); out.write(v shr 24 and 0xFF) }
            fun le16(v: Int) { out.write(v and 0xFF); out.write(v shr 8 and 0xFF) }
            out.write("RIFF".toByteArray()); le32(36 + data.size); out.write("WAVE".toByteArray())
            out.write("fmt ".toByteArray()); le32(16); le16(1); le16(1); le32(16_000); le32(32_000); le16(2); le16(16)
            out.write("data".toByteArray()); le32(data.size); out.write(data)
            return out.toByteArray()
        }

        fun errorName(code: Int): String = when (code) {
            SpeechRecognizer.ERROR_AUDIO -> "audio"
            SpeechRecognizer.ERROR_CLIENT -> "client"
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "network"
            SpeechRecognizer.ERROR_NO_MATCH -> "no-match"
            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "busy"
            SpeechRecognizer.ERROR_SERVER, SpeechRecognizer.ERROR_SERVER_DISCONNECTED -> "server"
            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-speech"
            SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> "language-not-supported"
            SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "language-unavailable"
            SpeechRecognizer.ERROR_TOO_MANY_REQUESTS -> "too-many-requests"
            else -> "error-$code"
        }
    }
}
