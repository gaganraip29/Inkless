package com.inkless.merahisaab.echo

import android.content.Context
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/**
 * The phone's own text-to-speech engine (an Android WebView has no speechSynthesis).
 * For each language it prefers an installed, offline, high-quality female voice; Google's voices are named
 * like "hi-in-x-hia-local": the a/c variants are female, d/e male.
 */
class Speaker(context: Context, private val onEvent: (id: String, type: String, error: String?) -> Unit) {
    private var ready = false
    private val pending = ArrayList<() -> Unit>()
    /** Sentences being rendered into a file for the Echo Pod (not played on the phone): id -> finished OK? */
    private val renders = ConcurrentHashMap<String, CompletableDeferred<Boolean>>()
    private val tts: TextToSpeech = TextToSpeech(context.applicationContext) { status ->
        ready = status == TextToSpeech.SUCCESS
        if (ready) {
            tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String) { if (!renders.containsKey(utteranceId)) onEvent(utteranceId, "start", null) }
                override fun onDone(utteranceId: String) { renders.remove(utteranceId)?.complete(true) ?: onEvent(utteranceId, "end", null) }
                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String) { renders.remove(utteranceId)?.complete(false) ?: onEvent(utteranceId, "error", "synthesis") }
                override fun onError(utteranceId: String, errorCode: Int) { renders.remove(utteranceId)?.complete(false) ?: onEvent(utteranceId, "error", "code-$errorCode") }
                override fun onStop(utteranceId: String, interrupted: Boolean) { renders.remove(utteranceId)?.complete(false) ?: onEvent(utteranceId, "error", "interrupted") }
            })
        }
        synchronized(pending) { pending.forEach { it() }; pending.clear() }
    }

    private fun whenReady(fn: () -> Unit) {
        synchronized(pending) { if (!ready) { pending += fn; return } }
        fn()
    }

    fun voices(cb: (List<Voice>) -> Unit) = whenReady { cb(runCatching { tts.voices?.toList() }.getOrNull().orEmpty()) }

    fun speak(id: String, text: String, langTag: String, voiceName: String?, rate: Float, pitch: Float) = whenReady {
        if (!ready) { onEvent(id, "error", "no-engine"); return@whenReady }
        if (!useVoice(langTag, voiceName)) { onEvent(id, "error", "no-voice"); return@whenReady }
        tts.setSpeechRate(rate)
        tts.setPitch(pitch)
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id)
    }

    /** Picks the voice (or at least the language). False when the phone has no voice for it. */
    private fun useVoice(langTag: String, voiceName: String?): Boolean {
        val locale = Locale.forLanguageTag(langTag)
        val voice = runCatching { tts.voices }.getOrNull()?.let { all ->
            all.firstOrNull { it.name == voiceName } ?: best(all, locale)
        }
        if (voice != null) { tts.voice = voice; return true }
        val r = tts.setLanguage(locale)
        return r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
    }

    /**
     * The same voice, written to a WAV file instead of played (for the Echo Pod speaker).
     * Returns false when the phone has no voice for the language or the engine failed.
     */
    suspend fun renderToFile(text: String, langTag: String, voiceName: String?, rate: Float, pitch: Float, file: File): Boolean {
        val id = "pod-${System.nanoTime()}"
        val done = CompletableDeferred<Boolean>()
        val started = CompletableDeferred<Boolean>()
        whenReady {
            if (!ready || !useVoice(langTag, voiceName)) { started.complete(false); return@whenReady }
            tts.setSpeechRate(rate)
            tts.setPitch(pitch)
            renders[id] = done
            val r = tts.synthesizeToFile(text.take(TextToSpeech.getMaxSpeechInputLength() - 1), Bundle(), file, id)
            if (r != TextToSpeech.SUCCESS) { renders.remove(id); started.complete(false) } else started.complete(true)
        }
        return try {
            withTimeoutOrNull(5_000) { started.await() } == true && withTimeoutOrNull(30_000) { done.await() } == true
        } finally {
            renders.remove(id)
        }
    }

    fun stop() { if (ready) tts.stop() }

    fun shutdown() = tts.shutdown()

    companion object {
        fun best(all: Collection<Voice>, locale: Locale): Voice? {
            val same = all.filter { it.locale.language == locale.language && !it.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) }
            if (same.isEmpty()) return null
            return same.maxByOrNull { score(it, locale) }
        }

        private fun score(v: Voice, locale: Locale): Int {
            var s = 0
            if (v.locale.country.equals(locale.country, true)) s += 100
            if (!v.isNetworkConnectionRequired) s += 40              // works offline, starts at once
            s += v.quality / 10                                      // QUALITY_VERY_HIGH = 500
            val n = v.name.lowercase()
            if (Regex("-x-..[ac]-").containsMatchIn(n) || "female" in n) s += 30
            if (Regex("-x-..[de]-").containsMatchIn(n) || Regex("(^|[^e])male").containsMatchIn(n)) s -= 30
            return s
        }
    }
}
