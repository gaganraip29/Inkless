package com.inkless.merahisaab.echo

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.util.Log
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.provider.Settings
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

private const val GOOGLE_SPEECH = "com.google.android.tts" // Speech services by Google

/**
 * Native features the WebView cannot provide, exposed to the web app as the "Echo" plugin:
 *  - speech recognition with the phone microphone (Android SpeechRecognizer, hi-IN / mr-IN / en-IN)
 *  - speech output (Android TextToSpeech)
 *  - the Echo Pod: Bluetooth LE scan, connect, auto-reconnect, and voice input from the pod's microphone
 *    (hold the pod button, speak, release -> the text arrives in the app as if spoken to the phone).
 *  - Test lab (testers only, while test mode is on): recordings of phone-mic and pod turns, re-running a
 *    recording through one engine, and sharing the export ZIP.
 */
@CapacitorPlugin(
    name = "Echo",
    permissions = [
        Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO]),
        Permission(alias = "bluetooth", strings = [Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT]),
        Permission(alias = "location", strings = [Manifest.permission.ACCESS_FINE_LOCATION]),
    ],
)
class EchoPlugin : Plugin() {
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private lateinit var pod: PodManager
    private lateinit var speaker: Speaker
    private lateinit var transcriber: PcmTranscriber

    @Volatile private var langTag = "hi-IN"
    @Volatile private var sarvamKey: String? = null
    @Volatile private var keyterms: List<String> = emptyList()
    // Test lab: keep the recording of each pod / phone-mic turn and send it to the app
    @Volatile private var capturePod = false
    @Volatile private var capturePhone = false
    // Logged in (Sarvam through our server): pod audio goes to the app, which sends it to the server like the
    // phone mic's audio. Without this, Android 12 phones (no audio-source recognizer) can't use pod voice at all.
    @Volatile private var podAudioToApp = false
    /** The reply playing on the pod speaker (phone voice or a cloud clip); cancelling it stops the pod at once. */
    private var podJob: Job? = null

    override fun load() {
        val ctx = context
        pod = PodManager(ctx)
        // Speaker replies and volume survive "forget pod" (kept apart from the remembered pod).
        settings().let { pod.desiredSpeakerMode = it.getBoolean("speaker", true); pod.desiredVolume = it.getInt("volume", 70) }
        transcriber = PcmTranscriber(ctx)
        speaker = Speaker(ctx) { id, type, error ->
            notifyListeners("tts", JSObject().put("id", id).put("type", type).put("error", error))
        }
        scope.launch { pod.state.collect { notifyListeners("podState", stateJson()); keepAlive(it) } }
        scope.launch {
            pod.found.collect { list ->
                val arr = JSArray()
                list.forEach { arr.put(JSObject().put("address", it.address).put("name", it.name).put("rssi", it.rssi)) }
                notifyListeners("podFound", JSObject().put("devices", arr))
            }
        }
        scope.launch { pod.events.collect { onPodEvent(it) } }
        // The "call back" about voice notes: what she picks on the ringing notification reaches the page.
        CallRing.listener = { what -> if (hasListeners("callAction")) { notifyListeners("callAction", JSObject().put("action", what)); true } else false }
        CallRing.podRinger = { on -> ringPod(on) }
        activity.intent?.getStringExtra(CallRing.EXTRA)?.let { what -> CallRing.cancel(context); CallRing.chose(context, what); activity.intent.removeExtra(CallRing.EXTRA) }
        // Android's back button: the page decides (close the conversation, go back a page, or leave). Without this
        // the activity simply finished, and back on any page closed the whole app.
        activity.onBackPressedDispatcher.addCallback(activity, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = bridge.webView
                when {
                    hasListeners("backButton") -> notifyListeners("backButton", JSObject().put("canGoBack", wv.canGoBack()))
                    wv.canGoBack() -> wv.goBack()
                    else -> activity.moveTaskToBack(true)
                }
            }
        })
        // With the screen off the page that understands her words keeps its priority: otherwise Android treats its
        // process as "not on screen" and may stop it while the pod is in her pocket.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) runCatching {
            val wv = bridge.webView
            wv.post { runCatching { wv.setRendererPriorityPolicy(android.webkit.WebView.RENDERER_PRIORITY_IMPORTANT, false) } }
        }
        debugTranscribeFromIntent()
        // Reconnect to the pod used last time (if any) as soon as the app opens.
        prefs().getString("address", null)?.let { addr ->
            if (pod.hasPermissions()) pod.connect(addr, prefs().getString("name", "Echo Pod") ?: "Echo Pod")
        }
    }

    /**
     * Debug builds only: run a 16 kHz mono WAV through the exact pod transcription path, without a pod.
     *   adb push test.wav /sdcard/Download/test.wav
     *   adb shell am start -n com.inkless.merahisaab/.MainActivity --es echoTestWav /sdcard/Download/test.wav --es echoTestLang en-IN
     *   adb logcat -s EchoTest
     */
    private fun debugTranscribeFromIntent() {
        val debuggable = (context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (!debuggable) return
        val intent = activity?.intent ?: return
        val say = intent.getStringExtra("echoTestSay")
        val path = intent.getStringExtra("echoTestWav") ?: if (say != null) java.io.File(context.filesDir, "say.wav").path else return
        val lang = intent.getStringExtra("echoTestLang") ?: langTag
        scope.launch {
            if (say != null) {
                // Android TTS speaks the sentence into a file: a stand-in for a person talking into the pod.
                val ok = kotlinx.coroutines.CompletableDeferred<Boolean>()
                var engine: android.speech.tts.TextToSpeech? = null
                engine = android.speech.tts.TextToSpeech(context) { st ->
                    val e = engine ?: return@TextToSpeech
                    if (st != android.speech.tts.TextToSpeech.SUCCESS) { ok.complete(false); return@TextToSpeech }
                    e.language = java.util.Locale.forLanguageTag(lang)
                    e.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                        override fun onStart(id: String?) {}
                        override fun onDone(id: String?) { ok.complete(true) }
                        @Deprecated("Deprecated in Java") override fun onError(id: String?) { ok.complete(false) }
                    })
                    e.synthesizeToFile(say, null, java.io.File(path), "t")
                }
                val made = kotlinx.coroutines.withTimeoutOrNull(30_000) { ok.await() } ?: false
                engine?.shutdown()
                android.util.Log.i("EchoTest", "synthesized \"$say\" ($lang): $made")
                if (!made) return@launch
            }
            val pcm = runCatching { readWav16k(java.io.File(path).readBytes()) }
                .getOrElse { android.util.Log.e("EchoTest", "cannot read $path", it); return@launch }
            android.util.Log.i("EchoTest", "transcribing ${pcm.size / 16000.0}s of audio in $lang (sdk ${Build.VERSION.SDK_INT})")
            val r = transcriber.transcribe(pcm, lang, sarvamKey, keyterms)
            android.util.Log.i("EchoTest", "RESULT engine=${r.engine} error=${r.error} text=\"${r.text}\"")
            if (intent.getBooleanExtra("echoTestToApp", false) && r.error == null) {
                delay(2_000) // the page is loaded and listening by now
                notifyListeners("podSpeech", JSObject().put("phase", "done").put("text", r.text).put("engine", r.engine)
                    .apply { if (capturePod) put("audio", Base64.encodeToString(PcmTranscriber.wav(pcm), Base64.NO_WRAP)) })
            }
        }
    }

    /** Mono 16-bit WAV at any rate -> 16 kHz (linear resampling; debug test only). */
    private fun readWav16k(bytes: ByteArray): ShortArray {
        fun le32(o: Int) = (bytes[o].toInt() and 0xFF) or ((bytes[o + 1].toInt() and 0xFF) shl 8) or ((bytes[o + 2].toInt() and 0xFF) shl 16) or ((bytes[o + 3].toInt() and 0xFF) shl 24)
        val rate = le32(24)
        var o = 12
        while (o + 8 <= bytes.size && String(bytes, o, 4) != "data") o += 8 + le32(o + 4)
        val start = o + 8
        val n = (bytes.size - start) / 2
        val src = ShortArray(n) { i -> ((bytes[start + 2 * i].toInt() and 0xFF) or (bytes[start + 2 * i + 1].toInt() shl 8)).toShort() }
        if (rate == 16_000) return src
        val outN = (n.toLong() * 16_000 / rate).toInt()
        return ShortArray(outN) { i ->
            val p = i.toDouble() * rate / 16_000
            val a = p.toInt().coerceAtMost(n - 1)
            val b = (a + 1).coerceAtMost(n - 1)
            (src[a] + (src[b] - src[a]) * (p - a)).toInt().toShort()
        }
    }

    /** While a pod is connected (or being looked for again), the app stays alive with a quiet notification. */
    /** The pod said its battery is empty and switched itself off: until it is back, the notification says so. */
    private var podEmpty = false
    private fun keepAlive(s: PodState) {
        val saved = prefs().getString("address", null) != null
        if (s is PodState.Connected) podEmpty = s.status?.emptyOff == true
        when {
            saved && podEmpty && s !is PodState.Connected -> PodKeepAlive.update(context, "Echo Pod switched off: battery empty. Plug it in to charge.")
            s is PodState.Connected -> PodKeepAlive.show(context, "Echo Pod connected" + when {
                s.status?.charging == true -> " · charging"           // the % read while charging is not the charge
                s.battery != null -> " · ${s.battery}% battery"
                else -> ""
            })
            saved && (s is PodState.Connecting || s is PodState.Scanning) -> PodKeepAlive.show(context, "Echo Pod: reconnecting…")
            saved && s is PodState.Off -> PodKeepAlive.update(context, "Echo Pod: Bluetooth is off")
            else -> PodKeepAlive.stop(context) // forgotten, or not trying to connect: nothing to keep alive
        }
    }

    /**
     * With the screen off the phone's processor sleeps between events: a pod press wakes it, but each later step
     * (turning speech into words over the internet, the reply, the "Sahi hai?" answer) could wait seconds for the
     * next wake-up (measured: a 1 s timer fired after 7 s). While a pod turn is going on the processor stays awake,
     * for at most a minute after the last pod activity.
     */
    private val podWake by lazy {
        (context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager)
            .newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "MeraHisaab:podTurn").apply { setReferenceCounted(false) }
    }
    private fun stayAwake(ms: Long = 60_000) {
        runCatching { podWake.acquire(ms) }
        keepPageAwake()
        // Some phones tell the page "hidden" again later in the turn: say "visible" again every few seconds, for as
        // long as the processor is kept awake for this turn.
        if (pageKeeper?.isActive != true) pageKeeper = scope.launch {
            while (runCatching { podWake.isHeld }.getOrDefault(false)) { delay(3_000); keepPageAwake() }
        }
    }
    private var pageKeeper: Job? = null

    /**
     * The page that understands her words has to run with the screen off: tell its web view the window is visible
     * and let its timers run (see handleOnStop). Only while a pod is paired; with the screen on it changes nothing.
     */
    private fun keepPageAwake() {
        if (prefs().getString("address", null) == null) return
        val wv = runCatching { bridge.webView }.getOrNull() ?: return
        wv.post {
            if (activity?.isFinishing == false) runCatching {
                wv.dispatchWindowVisibilityChanged(android.view.View.VISIBLE)
                wv.resumeTimers()
            }
        }
    }

    /**
     * With the screen off (or the app behind another), Android tells the web view its window is hidden, and the
     * page then stops all its timers after a while: a pod press reached the page, but every step that waits on a
     * timer stalled until the phone was unlocked (measured on the vivo: a 0.5 s timer never fired in 25 s).
     * While a pod is paired the page is told its window is still visible, so pod turns run in a pocket.
     * Android's own "hidden" message arrives just after onStop, hence the short delays.
     */
    override fun handleOnStop() {
        super.handleOnStop()
        if (prefs().getString("address", null) == null) return
        val wv = runCatching { bridge.webView }.getOrNull() ?: return
        for (ms in longArrayOf(300, 1_500)) wv.postDelayed({
            if (activity?.isFinishing == false) runCatching { wv.dispatchWindowVisibilityChanged(android.view.View.VISIBLE) }
        }, ms)
    }

    override fun handleOnResume() { super.handleOnResume(); CallRing.inFront = true; CallRing.cancel(context) }
    override fun handleOnPause() { super.handleOnPause(); CallRing.inFront = false }

    /** Answer on the ringing "call back" notification opened the app. */
    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        intent.getStringExtra(CallRing.EXTRA)?.let { what -> CallRing.cancel(context); CallRing.chose(context, what) }
    }

    override fun handleOnDestroy() {
        CallRing.listener = null
        CallRing.podRinger = null
        ringPod(false)
        runCatching { if (podWake.isHeld) podWake.release() }
        PodKeepAlive.stop(context) // the app was closed: nothing to keep alive
        stopMic(discard = true)
        scope.cancel()
        runCatching { phoneRecognizer?.destroy() }
        speaker.shutdown()
    }

    private fun prefs() = context.getSharedPreferences("echo_pod", Context.MODE_PRIVATE)
    private fun settings() = context.getSharedPreferences("echo_pod_settings", Context.MODE_PRIVATE)

    // ------------------------------------------------------------------ info / options

    @PluginMethod
    fun getInfo(call: PluginCall) {
        val onDevice = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        call.resolve(
            JSObject()
                .put("native", true)
                .put("sdk", Build.VERSION.SDK_INT)
                .put("recognition", SpeechRecognizer.isRecognitionAvailable(context))
                .put("onDeviceRecognition", onDevice)
                .put("podVoice", Build.VERSION.SDK_INT >= 33 || !sarvamKey.isNullOrBlank()),
        )
    }

    /** Language for recognition (phone and pod) and the optional Sarvam key for pod audio. */
    @PluginMethod
    fun setOptions(call: PluginCall) {
        call.getString("lang")?.let { langTag = it }
        if (call.data.has("sarvamKey")) sarvamKey = call.getString("sarvamKey")?.takeIf { it.isNotBlank() }
        call.getArray("keyterms")?.let { arr -> keyterms = (0 until arr.length()).mapNotNull { arr.optString(it).takeIf(String::isNotBlank) } }
        call.getBoolean("capturePod")?.let { capturePod = it }
        call.getBoolean("capturePhone")?.let { capturePhone = it }
        call.getBoolean("podAudioToApp")?.let { podAudioToApp = it }
        call.resolve()
    }

    // ------------------------------------------------------------------ phone microphone recognition

    private var phoneRecognizer: SpeechRecognizer? = null

    @PluginMethod
    fun startRecognition(call: PluginCall) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermsDone")
            return
        }
        beginRecognition(call)
    }

    @PermissionCallback
    private fun micPermsDone(call: PluginCall) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) beginRecognition(call)
        else call.reject("not-allowed", "not-allowed")
    }

    private fun beginRecognition(call: PluginCall) {
        val lang = call.getString("lang") ?: langTag
        val preferOffline = call.getBoolean("preferOffline") ?: false
        main.post {
            runCatching { phoneRecognizer?.destroy() }
            stopMic(discard = true)
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                call.reject("service-not-allowed", "service-not-allowed"); return@post
            }
            // No internet: Android 12+'s on-device recognizer when the phone has one, else the usual one told
            // to prefer its offline language pack (EXTRA_PREFER_OFFLINE below).
            val onDevice = preferOffline && Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
            val rec = if (onDevice) SpeechRecognizer.createOnDeviceSpeechRecognizer(context) else SpeechRecognizer.createSpeechRecognizer(context)
            phoneRecognizer = rec
            // Test lab (Android 13+): the app records the mic itself and hands the same sound to the same
            // recognizer through a pipe, so the recording is exactly what the recognizer heard.
            val source = if (capturePhone && Build.VERSION.SDK_INT >= 33) openMic() else null
            rec.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) = emit("start")
                override fun onPartialResults(partialResults: Bundle?) {
                    val t = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                    if (t.isNotBlank()) emit("partial", t)
                }
                override fun onResults(results: Bundle?) {
                    val t = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                    emit("final", t); endPhoneTurn()
                }
                override fun onError(error: Int) {
                    val name = PcmTranscriber.errorName(error)
                    emit("error", error = if (name == "no-match") "no-speech" else name); endPhoneTurn()
                }
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
                if (preferOffline) putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                if (source != null && Build.VERSION.SDK_INT >= 33) {
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, source)
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                    putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16_000)
                }
            }
            rec.startListening(intent)
            call.resolve()
        }
    }

    /** End of a phone-mic turn: the Test lab recording first (when there is one), then "end". */
    private fun endPhoneTurn() {
        if (micRecord == null) { emit("end"); return }
        Thread {
            val pcm = stopMic(discard = false)
            if (pcm != null && pcm.size >= 3_200) {
                notifyListeners("recognition", JSObject().put("type", "audio").put("audio", Base64.encodeToString(PcmTranscriber.wavFromBytes(pcm), Base64.NO_WRAP)))
            }
            emit("end")
        }.start()
    }

    // ------------------------------------------------------------------ Test lab: phone-mic recording

    @Volatile private var micRecord: AudioRecord? = null
    @Volatile private var micOn = false
    private var micThread: Thread? = null
    private var micRead: ParcelFileDescriptor? = null
    private val micPcm = java.io.ByteArrayOutputStream()

    /** Starts recording 16 kHz mono and returns the pipe the recognizer reads (null: record normally). */
    @SuppressLint("MissingPermission") // only reached after RECORD_AUDIO was granted
    private fun openMic(): ParcelFileDescriptor? = try {
        val min = AudioRecord.getMinBufferSize(16_000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val ar = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16_000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, 6_400) * 2)
        if (ar.state != AudioRecord.STATE_INITIALIZED) { ar.release(); null } else {
            val pipe = ParcelFileDescriptor.createPipe()
            // Never block on a recognizer that stops reading: extra sound is dropped, the recording goes on.
            runCatching { android.system.Os.fcntlInt(pipe[1].fileDescriptor, android.system.OsConstants.F_SETFL, android.system.OsConstants.O_NONBLOCK) }
            synchronized(micPcm) { micPcm.reset() }
            micRecord = ar
            micRead = pipe[0]
            micOn = true
            ar.startRecording()
            micThread = Thread {
                val buf = ByteArray(3_200) // 100 ms
                try {
                    ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]).use { out ->
                        while (micOn) {
                            val n = ar.read(buf, 0, buf.size)
                            if (n < 0) break
                            if (n == 0) continue
                            synchronized(micPcm) { if (micPcm.size() < 16_000 * 2 * 30) micPcm.write(buf, 0, n) }
                            try { out.write(buf, 0, n) } catch (_: java.io.IOException) { /* recognizer finished or busy */ }
                        }
                    }
                } catch (e: Exception) {
                    Log.w("EchoPlugin", "test-lab recording stopped", e)
                } finally {
                    runCatching { ar.stop() }
                    ar.release()
                }
            }.also { it.start() }
            pipe[0]
        }
    } catch (e: Exception) {
        Log.w("EchoPlugin", "test-lab recording unavailable; recognizing normally", e)
        null
    }

    /** Stops the Test lab recording; returns the 16-bit PCM it holds (null when nothing was recording). */
    private fun stopMic(discard: Boolean): ByteArray? {
        if (micRecord == null) return null
        micOn = false
        runCatching { micThread?.join(1_000) }
        micThread = null
        micRecord = null
        runCatching { micRead?.close() }
        micRead = null
        val bytes = synchronized(micPcm) { micPcm.toByteArray().also { micPcm.reset() } }
        return if (discard) null else bytes
    }

    private fun emit(type: String, text: String? = null, error: String? = null) {
        notifyListeners("recognition", JSObject().put("type", type).put("text", text).put("error", error))
    }

    @PluginMethod
    fun stopRecognition(call: PluginCall) {
        micOn = false // Test lab: stop feeding; the end of the pipe tells the recognizer the sentence is over
        main.post { phoneRecognizer?.stopListening() }
        call.resolve()
    }

    @PluginMethod
    fun abortRecognition(call: PluginCall) {
        main.post { runCatching { phoneRecognizer?.cancel(); phoneRecognizer?.destroy() }; phoneRecognizer = null }
        if (micRecord != null) Thread { stopMic(discard = true) }.start()
        call.resolve()
    }

    // ------------------------------------------------------------------ speech output

    @PluginMethod
    fun getVoices(call: PluginCall) {
        speaker.voices { list ->
            val arr = JSArray()
            list.forEach { v ->
                arr.put(
                    JSObject().put("name", v.name).put("lang", v.locale.toLanguageTag()).put("local", !v.isNetworkConnectionRequired)
                        .put("installed", !v.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)),
                )
            }
            call.resolve(JSObject().put("voices", arr))
        }
    }

    @PluginMethod
    fun speak(call: PluginCall) {
        val id = call.getString("id") ?: "u${System.nanoTime()}"
        val text = call.getString("text").orEmpty()
        val lang = call.getString("lang") ?: langTag
        val voice = call.getString("voice")
        val rate = call.getFloat("rate") ?: 1f
        val pitch = call.getFloat("pitch") ?: 1f
        if (pod.canSpeak && !phoneOnly) speakOnPod(id, text, lang, voice, rate, pitch)
        else speaker.speak(id, text, lang, voice, rate, pitch)
        call.resolve(JSObject().put("id", id))
    }

    @PluginMethod
    fun stopSpeaking(call: PluginCall) { stopPod(); speaker.stop(); call.resolve() }

    // ------------------------------------------------------------------ replies on the Echo Pod speaker

    private fun tts(id: String, type: String, error: String? = null) =
        notifyListeners("tts", JSObject().put("id", id).put("type", type).put("error", error))

    /** Cancels the reply playing on the pod (the pod stops at once). */
    private fun stopPod() {
        val j = podJob ?: return
        podJob = null
        j.cancel()
    }

    /**
     * The phone's voice, played on the pod: the sentence is rendered to a file, made loud and clear for the
     * small speaker and streamed. Same "tts" start / end events as the phone speaker, so the app can't tell
     * the difference. Anything that goes wrong before the first sound falls back to the phone speaker.
     */
    private fun speakOnPod(id: String, text: String, lang: String, voice: String?, rate: Float, pitch: Float) {
        stopPod(); speaker.stop()
        podJob = scope.launch {
            val file = java.io.File(context.cacheDir, "pod_tts_$id.wav")
            var started = false
            try {
                val pcm = if (speaker.renderToFile(text, lang, voice, rate, pitch, file)) {
                    withContext(Dispatchers.Default) {
                        PodAudio.readWav(file.readBytes())?.let { (s, r) -> PodAudio.loudForSmallSpeaker(PodAudio.to16k(s, r)) }
                    }
                } else null
                if (pcm == null || pcm.isEmpty() || !pod.isConnected) {
                    speaker.speak(id, text, lang, voice, rate, pitch)   // phone speaker after all
                    return@launch
                }
                started = true
                tts(id, "start")
                playOnPod(pcm)
                tts(id, "end")
            } catch (e: CancellationException) {
                if (started) tts(id, "error", "interrupted")
                throw e
            } catch (e: Exception) {
                Log.w("EchoPlugin", "pod speech failed", e)
                if (started) tts(id, "error", "pod") else speaker.speak(id, text, lang, voice, rate, pitch)
            } finally {
                file.delete()
            }
        }
    }

    /** Streams to the pod and returns once the pod has finished playing (not just received) the audio. */
    private suspend fun playOnPod(pcm: ShortArray) {
        stayAwake(pcm.size / 16L + 30_000) // the clip's length + time for her answer
        pod.speak(pcm)
        // The pod plays ~0.4 s behind the stream; it reports "playing" in its status until it's done.
        delay(300)
        withTimeoutOrNull(2_500) { while (pod.isConnected && pod.status?.playing == true) delay(50) }
    }

    /** A reply clip from the app (the natural Sarvam voice): base64 WAV, played on the pod. */
    @PluginMethod
    fun podPlay(call: PluginCall) {
        val b64 = call.getString("audio") ?: return call.reject("audio missing", "bad-audio")
        if (!pod.isConnected) return call.reject("Echo Pod is not connected", "not-connected")
        stopPod(); speaker.stop()
        podJob = scope.launch {
            try {
                val pcm = withContext(Dispatchers.Default) {
                    PodAudio.readWav(Base64.decode(b64, Base64.NO_WRAP))?.let { (s, r) -> PodAudio.loudForSmallSpeaker(PodAudio.to16k(s, r)) }
                }
                if (pcm == null || pcm.isEmpty()) { call.reject("Not a WAV clip", "bad-audio"); return@launch }
                playOnPod(pcm)
                call.resolve(JSObject().put("played", true))
            } catch (e: CancellationException) {
                call.resolve(JSObject().put("played", false).put("stopped", true))
                throw e
            } catch (e: Exception) {
                call.reject(e.message ?: "pod playback failed", "pod-failed")
            }
        }
    }

    @PluginMethod
    fun podStopPlayback(call: PluginCall) { stopPod(); call.resolve() }

    /** Pod settings from the app: replies on the pod speaker, and its volume (0-100). Kept for next time. */
    @PluginMethod
    fun podSettings(call: PluginCall) {
        val e = settings().edit()
        call.getBoolean("speaker")?.let { pod.setSpeakerMode(it); e.putBoolean("speaker", it) }
        call.getInt("volume")?.let { v -> pod.setVolume(v); e.putInt("volume", v.coerceIn(0, 100)) }
        e.apply()
        call.resolve(stateJson())
    }

    /** A short tune on the pod speaker (to check the sound and the volume). */
    @PluginMethod
    fun podChime(call: PluginCall) {
        if (!pod.isConnected) return call.reject("Echo Pod is not connected", "not-connected")
        pod.playChime(); call.resolve()
    }

    /** Opens Android's own voice screens so she (or the person setting up the phone) can download offline voices. */
    @PluginMethod
    fun openVoiceSetup(call: PluginCall) {
        val intents = when (call.getString("what")) {
            "tts-install" -> listOf(
                Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).setPackage("com.google.android.tts"),
                Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA),
                Intent("com.android.settings.TTS_SETTINGS"),
            )
            // Offline listening: the "add offline languages" screen of Speech services by Google (the phone's
            // recognizer on most phones, e.g. Xiaomi), then its language settings, then Android's voice input.
            "voice-input" -> listOf(
                Intent().setClassName(GOOGLE_SPEECH, "com.google.android.libraries.speech.modelmanager.languagepack.settings.AddLanguagesActivity"),
                Intent("com.google.android.libraries.speech.modelmanager.languagepack.settings.SettingsActivity").setPackage(GOOGLE_SPEECH),
                Intent(Settings.ACTION_VOICE_INPUT_SETTINGS),
                Intent(Settings.ACTION_INPUT_METHOD_SETTINGS),
            )
            else -> listOf(Intent("com.android.settings.TTS_SETTINGS"))
        }
        val activity = activity
        val opened = intents.any { i ->
            runCatching {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                if (i.resolveActivity(context.packageManager) == null) return@runCatching false
                (activity ?: context).startActivity(i); true
            }.getOrDefault(false)
        }
        call.resolve(JSObject().put("opened", opened))
    }

    // ------------------------------------------------------------------ Echo Pod

    private fun podPermissionAliases(): Array<String> =
        if (Build.VERSION.SDK_INT >= 31) arrayOf("bluetooth", "microphone") else arrayOf("location", "microphone")

    private fun podPermissionsGranted() = pod.hasPermissions()

    @PluginMethod
    fun podScan(call: PluginCall) {
        if (!podPermissionsGranted()) { requestPermissionForAliases(podPermissionAliases(), call, "scanPermsDone"); return }
        startScan(call)
    }

    @PermissionCallback
    private fun scanPermsDone(call: PluginCall) {
        if (podPermissionsGranted()) startScan(call) else call.reject("Bluetooth permission was not given", "not-allowed")
    }

    private fun startScan(call: PluginCall) {
        if (!pod.bluetoothOn()) {
            // Show Android's own "Turn on Bluetooth?" prompt; the user taps Scan again afterwards.
            runCatching { activity.startActivity(Intent(android.bluetooth.BluetoothAdapter.ACTION_REQUEST_ENABLE)) }
            call.reject("Bluetooth is off", "bluetooth-off"); return
        }
        pod.startScan()
        call.resolve()
    }

    @PluginMethod
    fun podStopScan(call: PluginCall) { pod.stopScan(); call.resolve() }

    @PluginMethod
    fun podConnect(call: PluginCall) {
        val address = call.getString("address") ?: return call.reject("address missing")
        val name = call.getString("name") ?: "Echo Pod"
        if (!podPermissionsGranted()) return call.reject("Bluetooth permission was not given", "not-allowed")
        prefs().edit().putString("address", address).putString("name", name).apply()
        pod.connect(address, name)
        call.resolve()
    }

    @PluginMethod
    fun podDisconnect(call: PluginCall) {
        prefs().edit().clear().apply() // "forget": no auto-reconnect next time
        pod.disconnect()
        call.resolve()
    }

    @PluginMethod
    fun podGetState(call: PluginCall) = call.resolve(stateJson())

    /**
     * The app listens through the pod: its "talk through the pod" button, or the answer to a question it just
     * asked (auto: stops by itself when she has finished speaking, or after noSpeechMs of silence).
     */
    @PluginMethod
    fun podListen(call: PluginCall) {
        if (!pod.isConnected) return call.reject("Echo Pod is not connected", "not-connected")
        startCapture(CaptureMode.App, auto = call.getBoolean("auto") ?: false, noSpeechMs = call.getInt("noSpeechMs") ?: 6_000)
        call.resolve()
    }

    /** Stop listening: the words so far are turned into text (discard: thrown away, nothing reported). */
    @PluginMethod
    fun podStopListen(call: PluginCall) {
        if (call.getBoolean("discard") == true) discardCapture() else finishCapture()
        call.resolve()
    }

    @PluginMethod
    fun podFind(call: PluginCall) { pod.findPod(); call.resolve() }

    // ------------------------------------------------------------------ voice notes: the "call back"

    /** A call answered on the phone: the phone's own voice stays on the phone speaker, not the pod. */
    @Volatile private var phoneOnly = false

    @PluginMethod
    fun audioRoute(call: PluginCall) { phoneOnly = call.getBoolean("phoneOnly") ?: false; call.resolve() }

    /** The pod rings with the phone: its "find me" tune and buzz every 4 s, for 45 s or until answered / stopped. */
    @Volatile private var podRinging = false
    private var podRingUntil = 0L
    private val ringHandler = Handler(Looper.getMainLooper())
    private val podRingTune = object : Runnable {
        override fun run() {
            if (!podRinging) return
            if (System.currentTimeMillis() > podRingUntil || !pod.isConnected) { ringPod(false); return }
            pod.findPod()
            ringHandler.postDelayed(this, 4_000)
        }
    }

    private fun ringPod(on: Boolean) {
        ringHandler.post {
            if (on) {
                if (!pod.isConnected) return@post
                stayAwake(50_000)
                podRingUntil = System.currentTimeMillis() + 45_000
                if (!podRinging) { podRinging = true; podRingTune.run() }
            } else if (podRinging) {
                podRinging = false
                ringHandler.removeCallbacks(podRingTune)
                runCatching { pod.stopPlayback() } // the tune stops at once
            }
        }
    }

    @PluginMethod
    fun podRing(call: PluginCall) { ringPod(call.getBoolean("on") ?: false); call.resolve() }

    /** Rings like a call (the app is not on screen) about voice notes kept with no internet; on screen, the page rings. */
    @PluginMethod
    fun ringCall(call: PluginCall) {
        saveCallWords(call)
        val front = activity?.lifecycle?.currentState?.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED) == true
        if (!front && !CallRing.rangRecently(context)) CallRing.show(context)
        call.resolve(JSObject().put("shown", !front))
    }

    private fun saveCallWords(call: PluginCall) {
        CallRing.save(context, call.getString("title") ?: "Mera Hisaab", call.getString("text") ?: "",
            call.getString("answer") ?: "Answer", call.getString("later") ?: "In 30 min", call.getString("reject") ?: "Reject")
    }

    /** Notes kept with no internet (count): Android rings when the internet is back, even with the app closed. */
    @PluginMethod
    fun notesWaiting(call: PluginCall) {
        if (call.getString("title") != null) saveCallWords(call)
        CallRing.waiting(context, call.getInt("count") ?: 0)
        call.resolve()
    }

    @PluginMethod
    fun stopRing(call: PluginCall) { CallRing.cancel(context); CallRing.cancelLater(context); call.resolve() }

    /** "In 30 min" chosen in the app: ring again then, even if the app is closed by then. */
    @PluginMethod
    fun ringLater(call: PluginCall) { CallRing.later(context, call.getInt("minutes") ?: 30); call.resolve() }

    /** A choice made on the call while the app was not running (Answer opened it). */
    @PluginMethod
    fun takeCallAction(call: PluginCall) { call.resolve(JSObject().put("action", CallRing.take(context))) }

    /** Android 13+: the call needs notifications; Android asks her once (she answers in Android's dialog). */
    @PluginMethod
    fun allowCalls(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= 33 && androidx.core.content.ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            androidx.core.app.ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4243)
        }
        call.resolve()
    }

    /** Back on Today: leave the app like the home button does (it keeps running, so the pod still works). */
    @PluginMethod
    fun exitApp(call: PluginCall) { activity.runOnUiThread { activity.moveTaskToBack(true) }; call.resolve() }

    /** Whether Android's battery saver leaves the app running with the screen off (pod commands in a pocket). */
    @PluginMethod
    fun podBackground(call: PluginCall) { call.resolve(JSObject().put("unrestricted", unrestricted())) }

    /**
     * Android's own question "let this app run in the background?" (she answers it in Android's dialog; the app
     * never does). Phones that hide that question get the app's settings page (Battery: allow background activity).
     */
    @SuppressLint("BatteryLife")
    @PluginMethod
    fun podAllowBackground(call: PluginCall) {
        if (unrestricted()) { call.resolve(JSObject().put("unrestricted", true)); return }
        val pkg = android.net.Uri.parse("package:${context.packageName}")
        val asked = runCatching { activity.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg)) }.isSuccess ||
            runCatching { activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)) }.isSuccess
        call.resolve(JSObject().put("unrestricted", false).put("asked", asked))
    }

    private fun unrestricted(): Boolean =
        (context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(context.packageName)

    private fun stateJson(): JSObject {
        val o = JSObject()
        when (val s = pod.state.value) {
            PodState.Off -> o.put("state", "bluetooth-off")
            PodState.Idle -> o.put("state", "idle")
            PodState.Scanning -> o.put("state", "scanning")
            is PodState.Connecting -> o.put("state", "connecting").put("name", s.name)
            is PodState.Connected -> {
                o.put("state", "connected").put("name", s.name).put("address", s.address).put("linkOk", s.linkOk)
                s.status?.let { st ->
                    o.put("battery", if (st.battery in 0..100) st.battery else null).put("charging", st.charging).put("micFault", st.micFault)
                        .put("firmware", st.firmware).put("playing", st.playing)
                }
                o.put("speakerMode", s.status?.speakerMode ?: pod.desiredSpeakerMode)
                o.put("volume", s.status?.volume ?: pod.desiredVolume)
            }
        }
        o.put("saved", prefs().getString("address", null) != null)
        if (podEmpty) o.put("batteryEmpty", true)
        return o
    }

    // Voice input from the pod. Three ways in:
    //  - Hold: she holds the button and speaks; the pod streams until she lets go.
    //  - Click: one press starts listening (1 buzz), it stops by itself when she has finished (2 buzzes),
    //    or with another press.
    //  - App: the app listens through the pod (its "talk" button, or the answer to a question it just asked).
    // The audio is then turned into words in the chosen language and handed to the app.
    private enum class CaptureMode { Hold, Click, App }
    private val chunks = ArrayList<ShortArray>()
    private var capture: Job? = null
    private var capturing = false
    private var captureMode = CaptureMode.Hold
    private var captureAuto = false
    private var vad: PodAudio.Vad? = null
    private var captureLimit: Job? = null
    /** When a listen last stopped by itself (she finished speaking). A press right after it means "stop", not "listen again". */
    private var autoEndedAt = 0L

    private fun onPodEvent(e: PodEvent) {
        stayAwake() // she pressed the pod: the turn that follows runs at full speed with the screen off
        // The call back is ringing: a press on the pod answers it there (the call then runs on the pod).
        if (podRinging && (e == PodEvent.RecordToggle || e == PodEvent.StopSpeaking || e == PodEvent.AskStart)) {
            ringPod(false)
            if (e == PodEvent.RecordToggle) pod.stopMic() // answers the press (no "phone didn't answer" buzz)
            if (e == PodEvent.AskStart) pod.audioBusy("hold", false)
            CallRing.cancel(context)
            CallRing.cancelLater(context)
            CallRing.chose(context, "answer-pod")
            return
        }
        if (e == PodEvent.RecordToggle && !capturing && android.os.SystemClock.elapsedRealtime() - autoEndedAt < 1_500) {
            pod.stopMic() // answers the press (no "phone didn't answer" buzz); the listen already ended
            return
        }
        when (e) {
            PodEvent.AskStart -> { button("hold"); startCapture(CaptureMode.Hold, auto = false) }
            PodEvent.AskEnd -> { button("release"); if (captureMode == CaptureMode.Hold) finishCapture() }
            PodEvent.RecordToggle -> { button("click"); if (capturing) finishCapture() else startCapture(CaptureMode.Click, auto = true) }
            PodEvent.Bookmark -> { button("double"); pod.bookmarkAck() }   // the app replays its last answer
            PodEvent.StopSpeaking -> { stopPod(); speaker.stop(); button("stop") }
            is PodEvent.SpeakerModeChanged -> { settings().edit().putBoolean("speaker", e.on).apply(); button("speaker-mode") }
        }
    }

    private fun button(kind: String) = notifyListeners("podButton", JSObject().put("type", kind))

    private fun startCapture(mode: CaptureMode, auto: Boolean, noSpeechMs: Int = 6_000) {
        stayAwake()
        stopPod(); speaker.stop()
        if (capturing) stopPodMic(captureMode)   // a new way in replaces the old one
        capture?.cancel()
        synchronized(chunks) { chunks.clear() }
        capturing = true
        captureMode = mode
        captureAuto = auto
        val v = if (auto) PodAudio.Vad(noSpeechMs = noSpeechMs) else null
        vad = v
        when (mode) {
            CaptureMode.Click -> pod.startMic()       // 1 buzz: "listening"
            CaptureMode.App -> pod.listen()           // 1 soft tick: "speak now"
            CaptureMode.Hold -> pod.audioBusy("hold", true) // the pod streams while held: fast link for the audio
        }
        capture = scope.launch {
            pod.liveAudio.collect { pcm ->
                synchronized(chunks) { chunks.add(pcm) }
                val r = v?.feed(pcm)
                if (r != null && capturing && vad === v) { autoEndedAt = android.os.SystemClock.elapsedRealtime(); finishCapture(nothingSaid = r == "none") }
            }
        }
        notifyListeners("podSpeech", JSObject().put("phase", "listening").put("by", if (mode == CaptureMode.App) "app" else "pod"))
        captureLimit?.cancel()
        captureLimit = scope.launch { delay(20_000); if (capturing) finishCapture() } // never listen forever
    }

    private fun stopPodMic(mode: CaptureMode) = when (mode) {
        CaptureMode.Click -> pod.stopMic()           // 2 buzzes: "got it"
        CaptureMode.App -> pod.stopListening()
        CaptureMode.Hold -> pod.audioBusy("hold", false) // the pod stops streaming after the release itself
    }

    /** Stops listening and throws the audio away (the app moved on). */
    private fun discardCapture() {
        if (!capturing) return
        capturing = false
        captureLimit?.cancel()
        vad = null
        capture?.cancel(); capture = null
        stopPodMic(captureMode)
        synchronized(chunks) { chunks.clear() }
    }

    private fun finishCapture(nothingSaid: Boolean = false) {
        if (!capturing) return
        stayAwake() // the words still have to be found, and answered
        capturing = false
        captureLimit?.cancel()
        val mode = captureMode
        val auto = captureAuto
        val heard = vad?.heardSpeech ?: true
        vad = null
        scope.launch {
            if (!nothingSaid) delay(350) // the pod sends the tail of the last word after release
            capture?.cancel(); capture = null
            stopPodMic(mode)
            val pcm = synchronized(chunks) {
                val total = chunks.sumOf { it.size }
                ShortArray(total).also { out -> var o = 0; chunks.forEach { c -> c.copyInto(out, o); o += c.size }; chunks.clear() }
            }
            // Test lab: the recording goes with the result, so a tester can hear what the pod sent.
            val audio = if (capturePod && pcm.size >= 1_600) Base64.encodeToString(PcmTranscriber.wav(pcm), Base64.NO_WRAP) else null
            if (auto && (nothingSaid || !heard)) {
                // Hands-free and nothing was said: the app decides (ask once more, or stop), like the phone mic.
                notifyListeners("podSpeech", JSObject().put("phase", "done").put("text", "").put("engine", "none").put("auto", true))
                return@launch
            }
            if (podAudioToApp && sarvamKey.isNullOrBlank() && pcm.size >= 16_000 / 4) {
                // Logged in: the app sends it to Sarvam through our server (the key never leaves the server).
                val wav = audio ?: Base64.encodeToString(PcmTranscriber.wav(pcm), Base64.NO_WRAP)
                notifyListeners("podSpeech", JSObject().put("phase", "audio").put("audio", wav).put("seconds", pcm.size / 16_000.0).put("auto", auto))
                return@launch
            }
            notifyListeners("podSpeech", JSObject().put("phase", "transcribing").put("seconds", pcm.size / 16_000.0))
            val r = transcriber.transcribe(pcm, langTag, sarvamKey, keyterms)
            if (r.error == null) {
                notifyListeners("podSpeech", JSObject().put("phase", "done").put("text", r.text).put("engine", r.engine).apply { if (audio != null) put("audio", audio) })
            } else {
                notifyListeners("podSpeech", JSObject().put("phase", "error").put("error", r.error).put("engine", r.engine).apply { if (audio != null) put("audio", audio) })
            }
        }
    }

    // ------------------------------------------------------------------ Test lab: re-run and export

    /** Runs a recording (base64 16 kHz mono WAV) through one engine: android | android-on-device | sarvam | auto. */
    @PluginMethod
    fun transcribeAudio(call: PluginCall) {
        val b64 = call.getString("audio") ?: return call.reject("audio missing")
        val lang = call.getString("lang") ?: langTag
        val engine = call.getString("engine") ?: "auto"
        scope.launch {
            val t0 = System.currentTimeMillis()
            val r = try {
                transcriber.transcribeWith(engine, readWav16k(Base64.decode(b64, Base64.NO_WRAP)), lang, sarvamKey, keyterms)
            } catch (e: Exception) {
                Log.w("EchoPlugin", "re-run failed", e)
                PcmTranscriber.Result("", engine, "bad-audio")
            }
            call.resolve(JSObject().put("text", r.text).put("engine", r.engine).put("error", r.error).put("ms", System.currentTimeMillis() - t0))
        }
    }

    private fun exportFile(name: String): java.io.File {
        val dir = java.io.File(context.cacheDir, "exports").apply { mkdirs() }
        return java.io.File(dir, name.replace(Regex("[^A-Za-z0-9._-]"), "_"))
    }

    /** Writes (or appends) a base64 piece of an export file in the app's cache. */
    @PluginMethod
    fun fileWrite(call: PluginCall) {
        val name = call.getString("name") ?: return call.reject("name missing")
        try {
            val f = exportFile(name)
            val append = call.getBoolean("append") ?: false
            if (!append) f.parentFile?.listFiles()?.forEach { if (it != f) it.delete() } // keep one export at a time
            java.io.FileOutputStream(f, append).use { it.write(Base64.decode(call.getString("data") ?: "", Base64.NO_WRAP)) }
            call.resolve()
        } catch (e: Exception) {
            call.reject("Could not write the file: ${e.message}", "write-failed")
        }
    }

    /** Opens Android's share sheet for an export file (WhatsApp, Drive, Gmail, Files...). */
    @PluginMethod
    fun fileShare(call: PluginCall) {
        val f = exportFile(call.getString("name") ?: return call.reject("name missing"))
        if (!f.exists()) return call.reject("The file is missing", "missing")
        val uri = androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", f)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = call.getString("mime") ?: "application/octet-stream"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, f.name)
            clipData = ClipData.newRawUri(f.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(send, call.getString("title") ?: f.name).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        activity.runOnUiThread {
            try { activity.startActivity(chooser); call.resolve() } catch (e: Exception) { call.reject("Could not share: ${e.message}", "share-failed") }
        }
    }

    /**
     * Opens WhatsApp straight in one person's chat with the message typed in; she only taps Send.
     * phone: digits with the country code (e.g. 919876543210). WhatsApp first, then WhatsApp Business, then
     * whatever opens wa.me links (the browser), so it still works when neither app is installed.
     */
    @PluginMethod
    fun openWhatsApp(call: PluginCall) {
        val phone = (call.getString("phone") ?: "").filter { it.isDigit() }
        val text = call.getString("text") ?: ""
        val uri = android.net.Uri.parse("https://api.whatsapp.com/send?phone=$phone&text=" + android.net.Uri.encode(text))
        val pm = context.packageManager
        val installed = listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { pkg ->
            try { pm.getPackageInfo(pkg, 0); true } catch (e: Exception) { false }
        }
        val view = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (installed != null) view.setPackage(installed)
        activity.runOnUiThread {
            try {
                activity.startActivity(view)
                call.resolve(JSObject().put("app", installed ?: "browser"))
            } catch (e: Exception) {
                call.reject("Could not open WhatsApp: ${e.message}", "no-whatsapp")
            }
        }
    }

    /** Android's own contact picker (no contacts permission: the picker hands over only the one number she taps). */
    @PluginMethod
    fun pickContact(call: PluginCall) {
        val pick = Intent(Intent.ACTION_PICK, android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
        try { startActivityForResult(call, pick, "pickedContact") } catch (e: Exception) { call.reject("No contacts app", "no-picker") }
    }

    @com.getcapacitor.annotation.ActivityCallback
    private fun pickedContact(call: PluginCall?, result: androidx.activity.result.ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != android.app.Activity.RESULT_OK || uri == null) return call.resolve(JSObject().put("cancelled", true))
        try {
            val cols = arrayOf(
                android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER,
                android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            )
            context.contentResolver.query(uri, cols, null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    return call.resolve(JSObject().put("phone", c.getString(0) ?: "").put("name", c.getString(1) ?: ""))
                }
            }
            call.resolve(JSObject().put("cancelled", true))
        } catch (e: Exception) {
            call.reject("Could not read the contact: ${e.message}", "read-failed")
        }
    }
}
