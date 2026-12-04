package com.inkless.merahisaab.echo

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import java.util.Locale

/**
 * The phone's own text-to-speech engine (an Android WebView has no speechSynthesis).
 * For each language it prefers an installed, offline, high-quality female voice; Google's voices are named
 * like "hi-in-x-hia-local": the a/c variants are female, d/e male.
 */
class Speaker(context: Context, private val onEvent: (id: String, type: String, error: String?) -> Unit) {
    private var ready = false
    private val pending = ArrayList<() -> Unit>()
    private val tts: TextToSpeech = TextToSpeech(context.applicationContext) { status ->
        ready = status == TextToSpeech.SUCCESS
        if (ready) {
            tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String) = onEvent(utteranceId, "start", null)
                override fun onDone(utteranceId: String) = onEvent(utteranceId, "end", null)
                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String) = onEvent(utteranceId, "error", "synthesis")
                override fun onError(utteranceId: String, errorCode: Int) = onEvent(utteranceId, "error", "code-$errorCode")
                override fun onStop(utteranceId: String, interrupted: Boolean) = onEvent(utteranceId, "error", "interrupted")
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
        val locale = Locale.forLanguageTag(langTag)
        val voice = runCatching { tts.voices }.getOrNull()?.let { all ->
            all.firstOrNull { it.name == voiceName } ?: best(all, locale)
        }
        if (voice != null) tts.voice = voice else {
            val r = tts.setLanguage(locale)
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                onEvent(id, "error", "no-voice"); return@whenReady
            }
        }
        tts.setSpeechRate(rate)
        tts.setPitch(pitch)
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id)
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
