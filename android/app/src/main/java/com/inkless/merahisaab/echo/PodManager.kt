// Ported unchanged (except the package) from Echo Notes: com.echonotes.pod.PodManager — the BLE client
// already proven with the Echo Pod firmware ("my ai/hardware/firmware/echo_pod").
package com.inkless.merahisaab.echo

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.core.content.getSystemService
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import java.util.UUID

data class FoundPod(val address: String, val name: String, val rssi: Int)

/** What the pod reports about itself (STATUS characteristic). */
data class PodStatus(
    val battery: Int,
    val charging: Boolean = false,
    val streaming: Boolean = false,
    val lowBattery: Boolean = false,
    val micFault: Boolean = false,
    val speakerMode: Boolean = false,
    val playing: Boolean = false,
    val firmware: Int = 0,
    val volume: Int = 35,
    /** The pod's battery is empty and it is switching itself off (firmware 6). */
    val emptyOff: Boolean = false,
) {
    companion object {
        fun parse(v: ByteArray): PodStatus {
            val flags = if (v.size > 1) v[1].toInt() and 0xFF else 0
            return PodStatus(
                battery = v[0].toInt() and 0xFF,
                charging = flags and 1 != 0,
                streaming = flags and 2 != 0,
                lowBattery = flags and 4 != 0,
                micFault = flags and 8 != 0,
                speakerMode = flags and 16 != 0,
                playing = flags and 32 != 0,
                firmware = if (v.size > 2) v[2].toInt() and 0xFF else 0,
                volume = if (v.size > 3) v[3].toInt() and 0xFF else 35,
                emptyOff = flags and 128 != 0,
            )
        }
    }
}

sealed interface PodState {
    data object Off : PodState
    data object Idle : PodState
    data object Scanning : PodState
    data class Connecting(val name: String) : PodState
    data class Connected(
        val name: String, val address: String, val battery: Int?, val status: PodStatus? = null,
        /** False when the pod is missing the button/speaker channels (old firmware, or a stale phone cache). */
        val linkOk: Boolean = true,
    ) : PodState
}

/** Button presses on the pod. The app decides what they do (see PodLinkService). */
sealed interface PodEvent {
    data object RecordToggle : PodEvent          // single click
    data object Bookmark : PodEvent              // double click
    data class SpeakerModeChanged(val on: Boolean) : PodEvent   // triple click
    data object AskStart : PodEvent              // button held: the pod streams the question
    data object AskEnd : PodEvent                // released
    data object StopSpeaking : PodEvent          // pressed while the pod was talking (it already stopped)
}

/**
 * Echo Pod over Bluetooth LE. The pod is a tiny microphone + speaker: it streams compressed audio,
 * the phone does all the processing, and spoken replies are streamed back to its speaker.
 *
 * GATT protocol (firmware: hardware/firmware/echo_pod/echo_pod.ino):
 *  - [AUDIO]   notify: [seq u16 LE][codec u8][payload]; codec 0 = PCM16LE, 1 = IMA ADPCM (continuous),
 *              2 = IMA ADPCM block ([predictor i16 LE][index u8][nibbles]); all 16 kHz mono.
 *  - [CONTROL] write: 0x01 start mic, 0x02 stop, 0x03 bookmark noted, 0x10/0x11 speaker mode off/on, 0x12 chime,
 *              0x13 find my pod, 0x14 buzz, 0x15 stop playback, 0x16 record start failed, 0x20 <volume>, 0x30 power off
 *  - [STATUS]  read/notify: [battery %][flags][firmware][volume]  (see [PodStatus])
 *  - [EVENT]   notify: [code][counter] 1 = click, 2 = double click, 3 = speaker mode changed on the pod
 *  - [SPEAKER] write without response: [seq u16 LE][codec u8][payload] (codec 2 as above, 0xFE end, 0xFD cancel)
 */
@SuppressLint("MissingPermission") // Every public entry point checks permissions first.
class PodManager(private val context: Context) {
    private val adapter get() = context.getSystemService<BluetoothManager>()?.adapter
    private val main = Handler(Looper.getMainLooper())

    private val _state = MutableStateFlow<PodState>(PodState.Idle)
    val state: StateFlow<PodState> = _state
    private val _found = MutableStateFlow<List<FoundPod>>(emptyList())
    val found: StateFlow<List<FoundPod>> = _found
    private val frames = MutableSharedFlow<ShortArray>(extraBufferCapacity = 256)
    /** Every audio packet from the pod, whoever asked for it (recording or a held-button question). */
    val liveAudio: SharedFlow<ShortArray> = frames
    private val _events = MutableSharedFlow<PodEvent>(extraBufferCapacity = 16)
    val events: SharedFlow<PodEvent> = _events

    private var gatt: BluetoothGatt? = null
    private var wantConnected = false
    private var target: Pair<String, String>? = null
    private val adpcm = ImaAdpcmDecoder()
    private var lastSeq = -1
    private var lastEventCounter = -1
    @Volatile private var mtu = 23

    /** Settings the app wants on the pod; pushed on every (re)connect (EchoPlugin loads the saved ones). */
    @Volatile var desiredSpeakerMode = true
    @Volatile var desiredVolume = 70

    val isConnected: Boolean get() = _state.value is PodState.Connected
    val status: PodStatus? get() = (_state.value as? PodState.Connected)?.status

    fun hasPermissions(): Boolean {
        val perms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        } else listOf(Manifest.permission.ACCESS_FINE_LOCATION)
        return perms.all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }
    }

    fun bluetoothOn(): Boolean = adapter?.isEnabled == true

    // ------------------------------------------------------------------ scanning / connection

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val name = result.scanRecord?.deviceName ?: result.device.name ?: "Echo Pod"
            val pod = FoundPod(result.device.address, name, result.rssi)
            _found.value = (_found.value.filterNot { it.address == pod.address } + pod).sortedByDescending { it.rssi }
        }

        override fun onScanFailed(errorCode: Int) {
            _state.value = PodState.Idle
        }
    }

    fun startScan() {
        if (!hasPermissions()) return
        val scanner = adapter?.bluetoothLeScanner ?: run { _state.value = PodState.Off; return }
        _found.value = emptyList()
        _state.value = PodState.Scanning
        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE)).build()
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        scanner.startScan(listOf(filter), settings, scanCallback)
        main.postDelayed({ stopScan() }, 15_000)
    }

    fun stopScan() {
        if (!hasPermissions()) return
        runCatching { adapter?.bluetoothLeScanner?.stopScan(scanCallback) }
        if (_state.value is PodState.Scanning) _state.value = PodState.Idle
    }

    init {
        // Bluetooth switched off / on: show it, and reconnect to the pod as soon as it's back.
        val receiver = object : android.content.BroadcastReceiver() {
            override fun onReceive(c: Context, i: android.content.Intent) {
                when (i.getIntExtra(android.bluetooth.BluetoothAdapter.EXTRA_STATE, -1)) {
                    android.bluetooth.BluetoothAdapter.STATE_OFF -> {
                        stopSeek(); clearOps(); runCatching { gatt?.close() }; gatt = null
                        _state.value = PodState.Off
                    }
                    android.bluetooth.BluetoothAdapter.STATE_ON -> if (wantConnected) main.postDelayed({ seek() }, 1_000)
                }
            }
        }
        ContextCompat.registerReceiver(
            context, receiver, android.content.IntentFilter(android.bluetooth.BluetoothAdapter.ACTION_STATE_CHANGED),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
    }

    fun connect(address: String, name: String) {
        if (!hasPermissions()) return
        if (!bluetoothOn()) {
            // Remember the pod; we connect as soon as Bluetooth is switched on.
            target = address to name
            wantConnected = true
            _state.value = PodState.Off
            return
        }
        if (isConnected && target?.first == address) return
        stopScan()
        target = address to name
        wantConnected = true
        seek()
    }

    /*
     * The pod uses a random static Bluetooth address. Connecting by address alone (e.g. after the app restarts)
     * makes Android 12 assume a public address and wait forever. So we always look for the pod first with a
     * filtered low-power scan, then connect to the device the scan found (which carries the right address type).
     */
    private var seeking = false
    private val seekCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            if (!seeking || result.device.address != target?.first) return
            stopSeek()
            open(result.device)
        }

        override fun onScanFailed(errorCode: Int) {
            Log.w(TAG, "reconnect scan failed: $errorCode")
            seeking = false
            main.postDelayed({ seek() }, 5_000)
        }
    }

    private fun seek() {
        if (!wantConnected || isConnected || seeking || !hasPermissions() || !bluetoothOn()) return
        val (address, name) = target ?: return
        val scanner = adapter?.bluetoothLeScanner ?: return
        _state.value = PodState.Connecting(name)
        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE)).build()   // address filters miss random addresses on some phones
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        seeking = runCatching { scanner.startScan(listOf(filter), settings, seekCallback) }.isSuccess
        // After 20 s of fast scanning, keep looking in low-power mode (pod out of range or switched off).
        main.removeCallbacks(slowSeek)
        main.postDelayed(slowSeek, 20_000)
    }

    private val slowSeek = Runnable {
        if (!seeking) return@Runnable
        val (address, _) = target ?: return@Runnable
        runCatching { adapter?.bluetoothLeScanner?.stopScan(seekCallback) }
        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE)).build()   // address filters miss random addresses on some phones
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_POWER).build()
        runCatching { adapter?.bluetoothLeScanner?.startScan(listOf(filter), settings, seekCallback) }
    }

    private fun stopSeek() {
        if (!seeking) return
        seeking = false
        main.removeCallbacks(slowSeek)
        runCatching { adapter?.bluetoothLeScanner?.stopScan(seekCallback) }
    }

    private val connectTimeout = Runnable {
        // A connection attempt that never completes: start over.
        if (wantConnected && !isConnected) { Log.w(TAG, "connect timed out"); gatt?.close(); gatt = null; seek() }
    }

    private fun open(device: BluetoothDevice) {
        val name = target?.second ?: "Echo Pod"
        _state.value = PodState.Connecting(name)
        clearOps()
        gatt?.close()
        gatt = device.connectGatt(context, false, callback(name), BluetoothDevice.TRANSPORT_LE)
        main.removeCallbacks(connectTimeout)
        main.postDelayed(connectTimeout, 15_000)
    }

    fun disconnect() {
        if (!hasPermissions()) return
        wantConnected = false
        stopSeek()
        main.removeCallbacks(connectTimeout)
        writeControl(0x02)
        main.postDelayed({
            gatt?.disconnect()
            gatt?.close()
            gatt = null
            clearOps()
            _state.value = PodState.Idle
        }, 200)
    }

    // ------------------------------------------------------------------ commands

    fun bookmarkAck() = writeControl(0x03)
    fun recordStartFailed() = writeControl(0x16)
    fun playChime() = writeControl(0x12)
    fun findPod() = writeControl(0x13)
    fun buzz() = writeControl(0x14)
    fun stopPlayback() { writeSpeaker(byteArrayOf(0, 0, 0xFD.toByte())); writeControl(0x15) }
    fun powerOff() = writeControl(0x30)
    /** Repeating "ring" buzz (incoming call / reminder) until [stopRing] or a button press. */
    fun ring() = writeControl(0x17)
    /** Mic on for a follow-up question (one soft tick on the pod). */
    fun listen() { audioBusy("listen", true); writeControl(0x19) }
    fun stopListening() { writeControl(0x1A); audioBusy("listen", false) }
    /** Answer to a click on the pod: mic on (1 buzz) / off (2 buzzes). */
    fun startMic() { audioBusy("click", true); writeControl(0x01) }
    fun stopMic() { writeControl(0x02); audioBusy("click", false) }

    // Battery: the fast Bluetooth connection (7.5 ms) is only needed while audio flows. The rest of the time
    // Android's low-power one (~100-125 ms, the pod may skip 2 of 3 slots) keeps the button and status working
    // at a fraction of the pod's power: a press still reaches the phone within ~0.1 s. (With the phone keeping
    // the link all night, Pod #2's battery ran flat by morning on the old ~50 ms setting.)
    private val audioReasons = java.util.Collections.synchronizedSet(HashSet<String>())
    private val relax = Runnable {
        if (audioReasons.isEmpty()) runCatching { gatt?.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_LOW_POWER) }
    }

    fun audioBusy(reason: String, on: Boolean) {
        if (!hasPermissions()) return
        if (on) {
            val first = audioReasons.isEmpty()
            audioReasons += reason
            main.removeCallbacks(relax)
            if (first) runCatching { gatt?.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH) }
        } else {
            audioReasons -= reason
            if (audioReasons.isEmpty()) { main.removeCallbacks(relax); main.postDelayed(relax, 3_000) }
        }
    }
    fun stopRing() = writeControl(0x18)

    fun setSpeakerMode(on: Boolean) {
        desiredSpeakerMode = on
        writeControl(if (on) 0x11 else 0x10)
    }

    fun setVolume(v: Int) {
        desiredVolume = v.coerceIn(0, 100)
        writeControl(0x20, desiredVolume)
    }

    /** True when replies should be spoken through the pod. */
    val canSpeak: Boolean get() = isConnected && (status?.speakerMode ?: desiredSpeakerMode)

    /**
     * Streams 16 kHz mono audio to the pod speaker in real time (about 0.4 s ahead of playback) and returns
     * when the last packet has been sent. The pod mutes its mics while it plays.
     */
    suspend fun speak(pcm: ShortArray) {
        audioBusy("speak", true)
        try { speakInner(pcm) } finally { audioBusy("speak", false) }
    }

    private suspend fun speakInner(pcm: ShortArray) {
        if (!isConnected || pcm.isEmpty()) return
        val enc = ImaAdpcmEncoder()
        val dataBytes = (mtu - 3 - 6).coerceIn(20, 236)
        val chunk = dataBytes * 2
        var seq = 0
        val start = System.nanoTime()
        var sent = 0
        try {
            while (sent < pcm.size) {
                if (!isConnected) return
                val n = minOf(chunk, pcm.size - sent)
                val header = byteArrayOf(
                    (seq and 0xFF).toByte(), (seq shr 8 and 0xFF).toByte(), 2,
                    (enc.predictor and 0xFF).toByte(), (enc.predictor shr 8 and 0xFF).toByte(), enc.index.toByte(),
                )
                val body = enc.encode(pcm, sent, n)
                writeSpeaker(header + body)
                seq = (seq + 1) and 0xFFFF
                sent += n
                // Keep the pod's buffer about 0.4 s ahead; never let our own queue grow.
                while (true) {
                    val ahead = sent / 16_000.0 - (System.nanoTime() - start) / 1e9
                    if (ahead <= 0.4 && pendingSpeakerWrites() < 6) break
                    delay(15)
                }
            }
            writeSpeaker(byteArrayOf((seq and 0xFF).toByte(), (seq shr 8 and 0xFF).toByte(), 0xFE.toByte()))
        } catch (e: CancellationException) {
            stopPlayback()
            throw e
        }
    }

    /** Audio frames while connected; the flow ends when the pod disconnects. */
    fun audioFrames(): Flow<ShortArray> = callbackFlow {
        adpcm.reset()
        lastSeq = -1
        audioBusy("record", true)
        writeControl(0x01)
        val job = launch { frames.collect { send(it) } }
        val watcher = launch {
            state.collectLatest { if (it !is PodState.Connected) close() }
        }
        awaitClose {
            job.cancel()
            watcher.cancel()
            writeControl(0x02)
            audioBusy("record", false)
        }
    }

    // ------------------------------------------------------------------ GATT operation queue
    // Android allows one outstanding GATT operation at a time; everything goes through this queue.

    private sealed interface Op {
        data class Write(val uuid: UUID, val value: ByteArray, val noResponse: Boolean) : Op
        data class EnableNotify(val uuid: UUID) : Op
        data class Read(val uuid: UUID) : Op
    }

    private val ops = ArrayDeque<Op>()
    private var opBusy = false
    private val lock = Any()
    private val opTimeout = Runnable { synchronized(lock) { opBusy = false }; nextOp() }

    private fun enqueue(op: Op) {
        if (gatt == null) return
        synchronized(lock) { ops.addLast(op) }
        nextOp()
    }

    private fun pendingSpeakerWrites(): Int = synchronized(lock) { ops.count { it is Op.Write && it.uuid == SPEAKER } }

    private fun clearOps() {
        synchronized(lock) { ops.clear(); opBusy = false }
        main.removeCallbacks(opTimeout)
    }

    private fun opDone() {
        main.removeCallbacks(opTimeout)
        synchronized(lock) { opBusy = false }
        nextOp()
    }

    private fun nextOp() {
        val g = gatt ?: return
        val op = synchronized(lock) {
            if (opBusy || ops.isEmpty()) return
            opBusy = true
            ops.removeFirst()
        }
        main.postDelayed(opTimeout, 2_000)
        val started = runCatching { execute(g, op) }.onFailure { Log.w(TAG, "GATT op failed: $op", it) }.getOrDefault(false)
        if (!started) { Log.w(TAG, "GATT op not started: $op"); opDone() }
    }

    private fun execute(g: BluetoothGatt, op: Op): Boolean {
        val service = g.getService(SERVICE) ?: return false
        return when (op) {
            is Op.Write -> {
                val ch = service.getCharacteristic(op.uuid) ?: return false
                val type = if (op.noResponse) BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
                else BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    g.writeCharacteristic(ch, op.value, type) == android.bluetooth.BluetoothStatusCodes.SUCCESS
                } else {
                    @Suppress("DEPRECATION")
                    ch.writeType = type
                    @Suppress("DEPRECATION")
                    ch.value = op.value
                    @Suppress("DEPRECATION")
                    g.writeCharacteristic(ch)
                }
            }
            is Op.EnableNotify -> {
                val ch = service.getCharacteristic(op.uuid) ?: return false
                g.setCharacteristicNotification(ch, true)
                val cccd = ch.getDescriptor(CCCD) ?: return false
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    g.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == android.bluetooth.BluetoothStatusCodes.SUCCESS
                } else {
                    @Suppress("DEPRECATION")
                    cccd.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                    @Suppress("DEPRECATION")
                    g.writeDescriptor(cccd)
                }
            }
            is Op.Read -> {
                val ch = service.getCharacteristic(op.uuid) ?: return false
                g.readCharacteristic(ch)
            }
        }
    }

    private fun writeControl(vararg bytes: Int) {
        if (!hasPermissions()) return
        enqueue(Op.Write(CONTROL, ByteArray(bytes.size) { bytes[it].toByte() }, noResponse = false))
    }

    private fun writeSpeaker(value: ByteArray) {
        if (!hasPermissions()) return
        enqueue(Op.Write(SPEAKER, value, noResponse = true))
    }

    // ------------------------------------------------------------------ callbacks

    /**
     * Android remembers a device's channel list. After a firmware update (or the old test firmware) that list is
     * stale: the pod looks connected but commands and button presses go nowhere. BluetoothGatt.refresh() is hidden
     * API, but it's the standard way to clear it.
     */
    private fun refreshCache(g: BluetoothGatt): Boolean = runCatching {
        g.javaClass.getMethod("refresh").invoke(g) as Boolean
    }.onFailure { Log.w(TAG, "GATT cache refresh not available", it) }.getOrDefault(false)

    private var rediscovered = false

    private fun callback(name: String) = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            Log.i(TAG, "connection state $newState (status $status)")
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                main.removeCallbacks(connectTimeout)
                rediscovered = false
                refreshCache(g)
                g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH)   // fast while setting up
                main.removeCallbacks(relax); main.postDelayed(relax, 5_000)            // then relaxed (battery)
                if (!g.requestMtu(247)) g.discoverServices()
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                clearOps()
                // A listen cut off by the disconnect never says "done": don't carry it into the next connection,
                // where it would keep the fast (battery-hungry) link on for good.
                audioReasons.clear()
                if (wantConnected) {
                    _state.value = PodState.Connecting(name)
                    // Look for the pod again; reconnects as soon as it's back in range.
                    g.close()
                    if (gatt === g) gatt = null
                    main.postDelayed({ seek() }, 800)
                } else {
                    _state.value = PodState.Idle
                }
            }
        }

        override fun onMtuChanged(g: BluetoothGatt, newMtu: Int, status: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS) mtu = newMtu
            g.discoverServices()
        }

        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
            val service = g.getService(SERVICE)
            val missing = listOf(AUDIO, CONTROL, STATUS, EVENT, SPEAKER).filter { service?.getCharacteristic(it) == null }
            Log.i(TAG, "services discovered (status $status), missing ${missing.size}: $missing")
            if (missing.isNotEmpty() && !rediscovered) {
                // Stale channel list: clear it and look again once.
                rediscovered = true
                refreshCache(g)
                main.postDelayed({ g.discoverServices() }, 600)
                return
            }
            if (service == null) return
            lastEventCounter = -1
            _state.value = PodState.Connected(name, g.device.address, null, linkOk = missing.isEmpty())
            enqueue(Op.EnableNotify(STATUS))
            enqueue(Op.EnableNotify(EVENT))
            enqueue(Op.EnableNotify(AUDIO))
            enqueue(Op.Read(STATUS))
            enqueue(Op.Read(EVENT))   // remembers the counter so an old press isn't replayed
            writeControl(if (desiredSpeakerMode) 0x11 else 0x10)
            writeControl(0x20, desiredVolume)
        }

        override fun onCharacteristicWrite(g: BluetoothGatt, ch: BluetoothGattCharacteristic, status: Int) {
            if (status != BluetoothGatt.GATT_SUCCESS) Log.w(TAG, "write to ${ch.uuid} failed: $status")
            opDone()
        }

        override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) {
            Log.i(TAG, "notifications for ${d.characteristic.uuid}: status $status")
            opDone()
        }

        @Deprecated("Deprecated in Java")
        override fun onCharacteristicRead(g: BluetoothGatt, ch: BluetoothGattCharacteristic, status: Int) {
            @Suppress("DEPRECATION")
            if (status == BluetoothGatt.GATT_SUCCESS) ch.value?.let { handle(ch.uuid, it, fromRead = true) }
            opDone()
        }

        override fun onCharacteristicRead(g: BluetoothGatt, ch: BluetoothGattCharacteristic, value: ByteArray, status: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS) handle(ch.uuid, value, fromRead = true)
            opDone()
        }

        @Deprecated("Deprecated in Java")
        override fun onCharacteristicChanged(g: BluetoothGatt, ch: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION")
            handle(ch.uuid, ch.value ?: return, fromRead = false)
        }

        override fun onCharacteristicChanged(g: BluetoothGatt, ch: BluetoothGattCharacteristic, value: ByteArray) {
            handle(ch.uuid, value, fromRead = false)
        }
    }

    private fun handle(uuid: UUID, value: ByteArray, fromRead: Boolean) {
        when (uuid) {
            AUDIO -> if (value.size > 3) {
                val seq = (value[0].toInt() and 0xFF) or ((value[1].toInt() and 0xFF) shl 8)
                val gap = lastSeq >= 0 && seq != (lastSeq + 1) and 0xFFFF
                lastSeq = seq
                val pcm = when (value[2].toInt()) {
                    0 -> {
                        val payload = value.copyOfRange(3, value.size)
                        ShortArray(payload.size / 2) { i ->
                            ((payload[2 * i].toInt() and 0xFF) or (payload[2 * i + 1].toInt() shl 8)).toShort()
                        }
                    }
                    1 -> { if (gap) adpcm.reset(); adpcm.decode(value.copyOfRange(3, value.size)) }
                    2 -> if (value.size > 6) {
                        adpcm.setState((value[3].toInt() and 0xFF) or (value[4].toInt() shl 8), value[5].toInt() and 0xFF)
                        adpcm.decode(value.copyOfRange(6, value.size))
                    } else return
                    else -> return
                }
                frames.tryEmit(pcm)
            }
            STATUS -> if (value.isNotEmpty()) {
                val st = PodStatus.parse(value)
                val s = _state.value
                if (s is PodState.Connected) {
                    val before = s.status
                    _state.value = s.copy(battery = st.battery, status = st)
                    // The pod's own 2-second hold changed speaker mode: remember it.
                    if (before != null && before.speakerMode != st.speakerMode && st.speakerMode != desiredSpeakerMode) {
                        desiredSpeakerMode = st.speakerMode
                        _events.tryEmit(PodEvent.SpeakerModeChanged(st.speakerMode))
                    }
                }
            }
            EVENT -> if (value.size >= 2) {
                val counter = value[1].toInt() and 0xFF
                if (fromRead) { lastEventCounter = counter; return }
                if (counter == lastEventCounter) return
                lastEventCounter = counter
                when (value[0].toInt()) {
                    1 -> _events.tryEmit(PodEvent.RecordToggle)
                    2 -> _events.tryEmit(PodEvent.Bookmark)
                    4 -> _events.tryEmit(PodEvent.AskStart)
                    5 -> _events.tryEmit(PodEvent.AskEnd)
                    6 -> _events.tryEmit(PodEvent.StopSpeaking)
                    // 3 (speaker mode) is handled through STATUS, which carries the new value.
                }
            }
        }
    }

    companion object {
        private const val TAG = "PodManager"
        val SERVICE: UUID = UUID.fromString("e5c0a000-6f2b-4a8c-9d4e-0c1a2b3c4d5e")
        val AUDIO: UUID = UUID.fromString("e5c0a001-6f2b-4a8c-9d4e-0c1a2b3c4d5e")
        val CONTROL: UUID = UUID.fromString("e5c0a002-6f2b-4a8c-9d4e-0c1a2b3c4d5e")
        val STATUS: UUID = UUID.fromString("e5c0a003-6f2b-4a8c-9d4e-0c1a2b3c4d5e")
        val EVENT: UUID = UUID.fromString("e5c0a004-6f2b-4a8c-9d4e-0c1a2b3c4d5e")
        val SPEAKER: UUID = UUID.fromString("e5c0a005-6f2b-4a8c-9d4e-0c1a2b3c4d5e")
        val CCCD: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
    }
}

/** Standard IMA ADPCM (4 bits per sample, low nibble first). */
class ImaAdpcmDecoder {
    private var predictor = 0
    private var index = 0

    fun reset() { predictor = 0; index = 0 }

    fun setState(pred: Int, idx: Int) {
        predictor = pred.toShort().toInt()
        index = idx.coerceIn(0, 88)
    }

    fun decode(data: ByteArray): ShortArray {
        val out = ShortArray(data.size * 2)
        var o = 0
        for (b in data) {
            out[o++] = step(b.toInt() and 0x0F)
            out[o++] = step((b.toInt() shr 4) and 0x0F)
        }
        return out
    }

    private fun step(nibble: Int): Short {
        val stepSize = ImaAdpcm.STEPS[index]
        var diff = stepSize shr 3
        if (nibble and 4 != 0) diff += stepSize
        if (nibble and 2 != 0) diff += stepSize shr 1
        if (nibble and 1 != 0) diff += stepSize shr 2
        predictor += if (nibble and 8 != 0) -diff else diff
        predictor = predictor.coerceIn(-32768, 32767)
        index = (index + ImaAdpcm.INDEX_TABLE[nibble]).coerceIn(0, 88)
        return predictor.toShort()
    }
}

/** IMA ADPCM encoder matching the pod's decoder (used to send spoken replies to the pod speaker). */
class ImaAdpcmEncoder {
    var predictor = 0
        private set
    var index = 0
        private set

    /** Encodes [count] samples starting at [from]; an odd count is padded with one silent nibble. */
    fun encode(pcm: ShortArray, from: Int, count: Int): ByteArray {
        val out = ByteArray((count + 1) / 2)
        for (i in 0 until count) {
            val nib = encodeSample(pcm[from + i].toInt())
            if (i % 2 == 0) out[i / 2] = nib.toByte() else out[i / 2] = (out[i / 2].toInt() or (nib shl 4)).toByte()
        }
        return out
    }

    private fun encodeSample(sample: Int): Int {
        var step = ImaAdpcm.STEPS[index]
        var diff = sample - predictor
        var nib = 0
        if (diff < 0) { nib = 8; diff = -diff }
        var delta = step shr 3
        if (diff >= step) { nib = nib or 4; diff -= step; delta += step }
        step = step shr 1
        if (diff >= step) { nib = nib or 2; diff -= step; delta += step }
        step = step shr 1
        if (diff >= step) { nib = nib or 1; delta += step }
        predictor = (if (nib and 8 != 0) predictor - delta else predictor + delta).coerceIn(-32768, 32767)
        index = (index + ImaAdpcm.INDEX_TABLE[nib]).coerceIn(0, 88)
        return nib
    }
}

object ImaAdpcm {
    val INDEX_TABLE = intArrayOf(-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8)
    val STEPS = intArrayOf(
        7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97,
        107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724,
        796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026,
        4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500,
        20350, 22385, 24623, 27086, 29794, 32767,
    )
}
