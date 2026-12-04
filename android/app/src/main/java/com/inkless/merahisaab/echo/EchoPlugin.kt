package com.inkless.merahisaab.echo

import android.Manifest
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Native features the WebView cannot provide, exposed to the web app as the "Echo" plugin:
 *  - speech recognition with the phone microphone (Android SpeechRecognizer, hi-IN / mr-IN / en-IN)
 *  - speech output (Android TextToSpeech)
 *  - the Echo Pod: Bluetooth LE scan, connect, auto-reconnect, and voice input from the pod's microphone
 *    (hold the pod button, speak, release -> the text arrives in the app as if spoken to the phone).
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

    override fun load() {
        val ctx = context
        pod = PodManager(ctx)
        transcriber = PcmTranscriber(ctx)
        speaker = Speaker(ctx) { id, type, error ->
            notifyListeners("tts", JSObject().put("id", id).put("type", type).put("error", error))
        }
        scope.launch { pod.state.collect { notifyListeners("podState", stateJson()) } }
        scope.launch {
            pod.found.collect { list ->
                val arr = JSArray()
                list.forEach { arr.put(JSObject().put("address", it.address).put("name", it.name).put("rssi", it.rssi)) }
                notifyListeners("podFound", JSObject().put("devices", arr))
            }
        }
        scope.launch { pod.events.collect { onPodEvent(it) } }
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
                notifyListeners("podSpeech", JSObject().put("phase", "done").put("text", r.text).put("engine", r.engine))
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

    override fun handleOnDestroy() {
        scope.cancel()
        runCatching { phoneRecognizer?.destroy() }
        speaker.shutdown()
    }

    private fun prefs() = context.getSharedPreferences("echo_pod", Context.MODE_PRIVATE)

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
        main.post {
            runCatching { phoneRecognizer?.destroy() }
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                call.reject("service-not-allowed", "service-not-allowed"); return@post
            }
            val rec = SpeechRecognizer.createSpeechRecognizer(context)
            phoneRecognizer = rec
            rec.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) = emit("start")
                override fun onPartialResults(partialResults: Bundle?) {
                    val t = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                    if (t.isNotBlank()) emit("partial", t)
                }
                override fun onResults(results: Bundle?) {
                    val t = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                    emit("final", t); emit("end")
                }
                override fun onError(error: Int) {
                    val name = PcmTranscriber.errorName(error)
                    emit("error", error = if (name == "no-match") "no-speech" else name); emit("end")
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
            }
            rec.startListening(intent)
            call.resolve()
        }
    }

    private fun emit(type: String, text: String? = null, error: String? = null) {
        notifyListeners("recognition", JSObject().put("type", type).put("text", text).put("error", error))
    }

    @PluginMethod
    fun stopRecognition(call: PluginCall) { main.post { phoneRecognizer?.stopListening() }; call.resolve() }

    @PluginMethod
    fun abortRecognition(call: PluginCall) {
        main.post { runCatching { phoneRecognizer?.cancel(); phoneRecognizer?.destroy() }; phoneRecognizer = null }
        call.resolve()
    }

    // ------------------------------------------------------------------ speech output

    @PluginMethod
    fun getVoices(call: PluginCall) {
        speaker.voices { list ->
            val arr = JSArray()
            list.forEach { v ->
                arr.put(JSObject().put("name", v.name).put("lang", v.locale.toLanguageTag()).put("local", !v.isNetworkConnectionRequired))
            }
            call.resolve(JSObject().put("voices", arr))
        }
    }

    @PluginMethod
    fun speak(call: PluginCall) {
        val id = call.getString("id") ?: "u${System.nanoTime()}"
        speaker.speak(
            id, call.getString("text").orEmpty(), call.getString("lang") ?: langTag, call.getString("voice"),
            (call.getFloat("rate") ?: 1f), (call.getFloat("pitch") ?: 1f),
        )
        call.resolve(JSObject().put("id", id))
    }

    @PluginMethod
    fun stopSpeaking(call: PluginCall) { speaker.stop(); call.resolve() }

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

    /** The app's own "talk through the pod" button: start / stop the pod microphone. */
    @PluginMethod
    fun podListen(call: PluginCall) {
        if (!pod.isConnected) return call.reject("Echo Pod is not connected", "not-connected")
        startCapture(appInitiated = true)
        call.resolve()
    }

    @PluginMethod
    fun podStopListen(call: PluginCall) { finishCapture(); call.resolve() }

    @PluginMethod
    fun podFind(call: PluginCall) { pod.findPod(); call.resolve() }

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
                }
            }
        }
        o.put("saved", prefs().getString("address", null) != null)
        return o
    }

    // Voice input from the pod: audio between "hold" and "release" (or the app's start / stop) is collected,
    // then transcribed in the chosen language and handed to the app.
    private val chunks = ArrayList<ShortArray>()
    private var capture: Job? = null
    private var capturing = false
    private var appCapture = false
    private var captureLimit: Job? = null

    private fun onPodEvent(e: PodEvent) {
        when (e) {
            PodEvent.AskStart -> { button("hold"); startCapture(appInitiated = false) }
            PodEvent.AskEnd -> { button("release"); finishCapture() }
            PodEvent.RecordToggle -> { button("click"); if (capturing) finishCapture() else startCapture(appInitiated = true) }
            PodEvent.Bookmark -> button("double")
            PodEvent.StopSpeaking -> { button("stop"); speaker.stop() }
            is PodEvent.SpeakerModeChanged -> button("speaker-mode")
        }
    }

    private fun button(kind: String) = notifyListeners("podButton", JSObject().put("type", kind))

    private fun startCapture(appInitiated: Boolean) {
        speaker.stop()
        capture?.cancel()
        synchronized(chunks) { chunks.clear() }
        capturing = true
        appCapture = appInitiated
        if (appInitiated) pod.listen() // the pod streams only while held, unless asked to listen
        capture = scope.launch { pod.liveAudio.collect { pcm -> synchronized(chunks) { chunks.add(pcm) } } }
        notifyListeners("podSpeech", JSObject().put("phase", "listening"))
        captureLimit?.cancel()
        captureLimit = scope.launch { delay(20_000); if (capturing) finishCapture() } // never listen forever
    }

    private fun finishCapture() {
        if (!capturing) return
        capturing = false
        captureLimit?.cancel()
        val wasApp = appCapture
        scope.launch {
            delay(350) // the pod sends the tail of the last word after release
            capture?.cancel(); capture = null
            if (wasApp) pod.stopListening()
            val pcm = synchronized(chunks) {
                val total = chunks.sumOf { it.size }
                ShortArray(total).also { out -> var o = 0; chunks.forEach { c -> c.copyInto(out, o); o += c.size }; chunks.clear() }
            }
            notifyListeners("podSpeech", JSObject().put("phase", "transcribing").put("seconds", pcm.size / 16_000.0))
            val r = transcriber.transcribe(pcm, langTag, sarvamKey, keyterms)
            if (r.error == null) {
                notifyListeners("podSpeech", JSObject().put("phase", "done").put("text", r.text).put("engine", r.engine))
            } else {
                notifyListeners("podSpeech", JSObject().put("phase", "error").put("error", r.error).put("engine", r.engine))
            }
        }
    }
}
