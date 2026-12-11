/*
  Echo Pod firmware v5 (Mera Hisaab + Echo Notes)
  -----------------------------------------------
  Board package : "Seeed nRF52 Boards" 1.1.x (NOT "mbed-enabled")
  Board         : Seeed XIAO nRF52840 (plain)   FQBN Seeeduino:nrf52:xiaonRF52840
  Wiring        : "my ai/hardware/echo_pod_build_steps.md" (D0 SCK, D1 WS, D2 SD, D3 button, D4 motor,
                  D5 audio PWM, D6 amp enable). Pod #2: one 28 mm 8 ohm 0.5 W speaker on the amplifier's L out.

  v5 (2026-12-10), same Bluetooth protocol as v4, so both apps keep working:
  - The app's "listen" (0x19 / 0x1A) also counts as its answer to a click. v4 waited for 0x01 / 0x02 only, so a
    click in Mera Hisaab (which listens with 0x19) ended with the long "phone didn't answer" buzz 2.5 s later.
  - Holding the button while the pod talks stops the speaker at once, so she can interrupt a long reply.
  - No click when the speaker starts or stops: the audio line ramps up / down over 32 ms instead of jumping
    (the jump went straight through the amplifier as a pop).
  - Default volume 70 for the 28 mm speaker (100% measured at ~0.35 W, under its 0.5 W rating). The app sets
    the volume on every connect; this default only matters before that.

  What it does
  - Bluetooth LE microphone for the phone app: 2x INMP441 -> mono 16 kHz -> IMA-ADPCM -> notify.
  - Button: click = start/stop recording (the app decides and confirms), double-click = bookmark,
            HOLD = talk to Echo (ask anything / "note that..."; release to send),
            triple-click = speaker mode on/off, hold 15 s = power off (press again to wake).
  - Vibration: 1 buzz = recording started, 2 buzzes = stopped, 1 long buzz = phone not reachable.
  - Speaker: plays audio the app streams to it (spoken replies) and built-in sounds (chime, find-my-pod).
             The amplifier is powered only while something plays. The mics are muted while it plays,
             so replies never end up in the recording.

  GATT service e5c0a000-6f2b-4a8c-9d4e-0c1a2b3c4d5e
   a001 AUDIO   notify : [seq u16 LE][codec u8][payload]
                         codec 2 = IMA-ADPCM block: [predictor i16 LE][index u8][4-bit samples, low nibble first]
   a002 CONTROL write  : 0x01 start mic stream, 0x02 stop, 0x03 bookmark noted, 0x10/0x11 speaker mode off/on,
                         0x12 chime, 0x13 find my pod, 0x14 buzz, 0x15 stop playback, 0x16 record start failed,
                         0x20 <vol 0-100>, 0x21 <mic gain 1-64>, 0x30 power off,
                         0x40 <0/1> test: let the mics hear the speaker (normally muted while playing),
                         0x17 ring (repeating buzz: call / reminder) 0x18 stop ring,
                         0x19 listen (mic on for a follow-up question) 0x1A stop listening
   a003 STATUS  read/notify : [battery %][flags][firmware version][volume]
                         flags: bit0 charging, bit1 streaming, bit2 low battery, bit3 mic fault,
                                bit4 speaker mode, bit5 playing
   a004 EVENT   notify : [code][counter]  1 = click (record toggle), 2 = double-click (bookmark),
                                          3 = speaker mode changed on the pod (triple-click),
                                          4 = ask start (button held: mic streams), 5 = ask end (released),
                                          6 = click while the pod was speaking (it stops at once)
   STATUS flag bit6 = motion sensor (IMU) found
   a005 SPEAKER write without response : [seq u16 LE][codec u8][payload]
                         codec 0 = PCM16LE 16 kHz mono, 2 = IMA-ADPCM block (as above),
                         0xFE = end of clip (play what is buffered, then stop), 0xFD = cancel now
*/
#include <Arduino.h>
#include <bluefruit.h>
#include <math.h>
#include <initializer_list>

// Types first, so the Arduino auto-generated prototypes can see them.
struct Adpcm { int32_t pred = 0; int32_t index = 0; };
struct Note { uint16_t hz; uint16_t ms; };

#define FW_VERSION 6

// ---------------------------------------------------------------- pins
const uint8_t PIN_BTN = 3;                 // D3 (P0.29)
const uint32_t P_MOTOR = 4;                // D4 = P0.04
const uint32_t P_AMP_EN = 11;              // D6 = P1.11
const uint32_t P_AUDIO = 5;                // D5 = P0.05
const uint32_t P_SCK = 2, P_WS = 3, P_SD = 28;   // D0, D1, D2
const uint32_t P_BTN_NRF = 29;             // D3 for wake-up sense
const uint32_t P_CHG = 17;                 // charger status, LOW while charging
#ifndef LED_RED
#define LED_RED 11
#endif
#ifndef LED_GREEN
#define LED_GREEN 13
#endif
#ifndef LED_BLUE
#define LED_BLUE 12
#endif

// ---------------------------------------------------------------- shared state
static volatile bool streaming = false;    // mic stream to the phone
static volatile bool playing = false;      // speaker active
static volatile uint32_t micMuteUntil = 0; // millis(); mic sends silence until then
static uint8_t volume = 70;                // 0-100 (28 mm speaker; the app sets it on every connect)
static volatile int32_t micGain = 16;      // 24-bit -> 16-bit gain (x16 = +24 dB)
static volatile bool loopbackTest = false; // test only: mics keep listening while the speaker plays
static bool speakerMode = false;
static bool micFault = false;
static bool hasImu = false;      // motion sensor present (XIAO Sense only)
static uint8_t batteryPct = 0;
static bool charging = false;
static bool connected = false;
static uint16_t connHandle = BLE_CONN_HANDLE_INVALID;

// ---------------------------------------------------------------- BLE objects
static const uint8_t UUID_SVC[16]     = {0x5e,0x4d,0x3c,0x2b,0x1a,0x0c,0x4e,0x9d,0x8c,0x4a,0x2b,0x6f,0x00,0xa0,0xc0,0xe5};
static const uint8_t UUID_AUDIO[16]   = {0x5e,0x4d,0x3c,0x2b,0x1a,0x0c,0x4e,0x9d,0x8c,0x4a,0x2b,0x6f,0x01,0xa0,0xc0,0xe5};
static const uint8_t UUID_CONTROL[16] = {0x5e,0x4d,0x3c,0x2b,0x1a,0x0c,0x4e,0x9d,0x8c,0x4a,0x2b,0x6f,0x02,0xa0,0xc0,0xe5};
static const uint8_t UUID_STATUS[16]  = {0x5e,0x4d,0x3c,0x2b,0x1a,0x0c,0x4e,0x9d,0x8c,0x4a,0x2b,0x6f,0x03,0xa0,0xc0,0xe5};
static const uint8_t UUID_EVENT[16]   = {0x5e,0x4d,0x3c,0x2b,0x1a,0x0c,0x4e,0x9d,0x8c,0x4a,0x2b,0x6f,0x04,0xa0,0xc0,0xe5};
static const uint8_t UUID_SPEAKER[16] = {0x5e,0x4d,0x3c,0x2b,0x1a,0x0c,0x4e,0x9d,0x8c,0x4a,0x2b,0x6f,0x05,0xa0,0xc0,0xe5};
static BLEService svc(UUID_SVC);
static BLECharacteristic audioChr(UUID_AUDIO), controlChr(UUID_CONTROL), statusChr(UUID_STATUS),
                         eventChr(UUID_EVENT), speakerChr(UUID_SPEAKER);

// ---------------------------------------------------------------- IMA ADPCM
static const int8_t IMA_INDEX[16] = {-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8};
static const int16_t IMA_STEP[89] = {
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97,
  107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724,
  796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026,
  4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500,
  20350, 22385, 24623, 27086, 29794, 32767};

static uint8_t adpcmEncodeSample(Adpcm& st, int16_t sample) {
  int32_t step = IMA_STEP[st.index];
  int32_t diff = sample - st.pred;
  uint8_t nib = 0;
  if (diff < 0) { nib = 8; diff = -diff; }
  int32_t delta = step >> 3;
  if (diff >= step) { nib |= 4; diff -= step; delta += step; }
  step >>= 1;
  if (diff >= step) { nib |= 2; diff -= step; delta += step; }
  step >>= 1;
  if (diff >= step) { nib |= 1; delta += step; }
  st.pred += (nib & 8) ? -delta : delta;
  if (st.pred > 32767) st.pred = 32767; else if (st.pred < -32768) st.pred = -32768;
  st.index += IMA_INDEX[nib];
  if (st.index < 0) st.index = 0; else if (st.index > 88) st.index = 88;
  return nib;
}
static int16_t adpcmDecodeNibble(Adpcm& st, uint8_t nib) {
  int32_t step = IMA_STEP[st.index];
  int32_t diff = step >> 3;
  if (nib & 4) diff += step;
  if (nib & 2) diff += step >> 1;
  if (nib & 1) diff += step >> 2;
  st.pred += (nib & 8) ? -diff : diff;
  if (st.pred > 32767) st.pred = 32767; else if (st.pred < -32768) st.pred = -32768;
  st.index += IMA_INDEX[nib];
  if (st.index < 0) st.index = 0; else if (st.index > 88) st.index = 88;
  return (int16_t)st.pred;
}

// ---------------------------------------------------------------- ring buffers (1 producer, 1 consumer)
template <int N> struct Ring {
  int16_t buf[N];
  volatile uint32_t head = 0, tail = 0;     // head = write, tail = read
  uint32_t count() const { return head - tail; }
  uint32_t space() const { return N - (head - tail); }
  bool push(int16_t v) { if (head - tail >= (uint32_t)N) return false; buf[head % N] = v; __DMB(); head = head + 1; return true; }
  bool pop(int16_t& v) { if (head == tail) return false; v = buf[tail % N]; __DMB(); tail = tail + 1; return true; }
  int16_t peek(uint32_t i) const { return buf[(tail + i) % N]; }
  void drop(uint32_t n) { tail = tail + n; }
  void clear() { tail = head; }
};
static Ring<32768> micRing;   // 2 s of 16 kHz audio waiting to be sent (power of 2: wraps cleanly)
static Ring<16384> spkRing;   // 1 s of audio waiting to be played

// ---------------------------------------------------------------- statistics (serial 's')
static volatile uint32_t micFrames = 0, micOverflow = 0, spkUnderrun = 0, spkOverflow = 0;
static uint32_t pktSent = 0, pktFail = 0;
static volatile int32_t lvlPeakL = 0, lvlPeakR = 0;
static volatile uint32_t stuckL = 0, stuckR = 0, framesForFault = 0;

// ---------------------------------------------------------------- vibration pattern player (non-blocking)
static uint16_t vibSeq[12]; static uint8_t vibLen = 0, vibPos = 0; static uint32_t vibNext = 0;
static void motorOn(bool on) { if (on) NRF_P0->OUTSET = 1UL << P_MOTOR; else NRF_P0->OUTCLR = 1UL << P_MOTOR; }
static void vibrate(std::initializer_list<uint16_t> ms) {   // on, off, on, off...
  vibLen = 0; for (uint16_t v : ms) if (vibLen < 12) vibSeq[vibLen++] = v;
  vibPos = 0; vibNext = millis(); motorOn(false);
}
static bool vibActive = false;
static void vibLoop() {
  uint32_t now = millis();
  if ((int32_t)(now - vibNext) < 0) return;
  if (vibPos >= vibLen) { if (vibActive) { motorOn(false); vibActive = false; } return; }
  bool on = (vibPos % 2) == 0;                   // even steps = on, odd steps = off
  motorOn(on);
  vibNext = now + vibSeq[vibPos++];
  if (on && (int32_t)(vibNext + 150 - micMuteUntil) > 0) micMuteUntil = vibNext + 150;   // the buzz shakes the mics
  vibActive = true;
}
static void buzzStart() { vibrate({300}); }
static void buzzStop()  { vibrate({150, 150, 150}); }
static void buzzFail()  { vibrate({900}); }
static void buzzTick()  { vibrate({60}); }

// ---------------------------------------------------------------- LED
static void ledsOff() { digitalWrite(LED_RED, HIGH); digitalWrite(LED_GREEN, HIGH); digitalWrite(LED_BLUE, HIGH); }
static uint32_t ledNext = 0, ledOffAt = 0;
static void ledLoop() {
  uint32_t now = millis();
  if (playing) { digitalWrite(LED_GREEN, LOW); return; }
  if (ledOffAt && (int32_t)(now - ledOffAt) >= 0) { ledsOff(); ledOffAt = 0; }
  if ((int32_t)(now - ledNext) < 0) return;
  uint8_t pin; uint32_t period;
  if (streaming)       { pin = LED_RED;   period = 2000; }
  else if (connected)  { pin = LED_GREEN; period = 5000; }
  else                 { pin = LED_BLUE;  period = 3000; }
  if (batteryPct > 0 && batteryPct < 10 && !charging) { pin = LED_RED; }
  ledsOff(); digitalWrite(pin, LOW); ledOffAt = now + 30; ledNext = now + period;
}

// ---------------------------------------------------------------- battery
static float readBatteryV() {
#if defined(PIN_VBAT)
#if defined(VBAT_ENABLE)
  pinMode(VBAT_ENABLE, OUTPUT); digitalWrite(VBAT_ENABLE, LOW);
#endif
  analogReference(AR_DEFAULT); analogReadResolution(12);
  // The battery goes through a 1 M / 510 k divider: the ADC needs a long (40 us) sampling time to settle,
  // otherwise readings come out low and jumpy (worse while the radio or mics are busy).
  analogSampleTime(40);
  uint16_t v[15];
  for (int i = 0; i < 15; i++) { v[i] = analogRead(PIN_VBAT); delayMicroseconds(300); }
  for (int i = 1; i < 15; i++) { uint16_t x = v[i]; int j = i - 1; while (j >= 0 && v[j] > x) { v[j + 1] = v[j]; j--; } v[j + 1] = x; }
  uint32_t sum = 0;
  for (int i = 4; i < 11; i++) sum += v[i];            // middle 7 of 15: ignores spikes
  return (sum / 7.0f) * 3.6f / 4096.0f * (1510.0f / 510.0f);
#else
  return 0;
#endif
}
// Serial 'v': battery measurement test - default 3 us vs 40 us ADC sampling, 20 single readings each.
// Steady battery %: measure only when the speaker and motor are quiet (they briefly pull the voltage down),
// smooth the voltage, and while discharging never let the % creep back up (only a real jump, e.g. after a charge).
static float vFilt = 0;
static uint32_t lastBatteryRead = 0;
static void updateBattery() {
  if (playing || vibActive || spkRing.count() > 0) return;      // try again at the next check
  float v = readBatteryV();
  if (streaming) v += 0.010f;                                    // mics + radio: ~10 mV of sag
  bool first = vFilt <= 0 || millis() - lastBatteryRead > 600000;
  vFilt = first ? v : vFilt * 0.7f + v * 0.3f;
  lastBatteryRead = millis();
  uint8_t p = pctFromV(vFilt);
  if (first || charging) batteryPct = p;                        // charging: may go up
  else if (p < batteryPct) batteryPct = p;                      // discharging: only down...
  else if (p >= batteryPct + 8) batteryPct = p;                 // ...unless it really jumped (charged off-line)
}

// ---- battery protection. Running a LiPo flat (it reached 3.16 V overnight on Pod #2) wears it out, and its
// protection then cuts the power until a charger is plugged in. So: a warning at 10 %, and below 3.45 V the pod
// switches itself off (press the button, or plug in USB, to wake it; it switches off again if still empty).
static const float CUTOFF_V = 3.45f;
static uint8_t lowReadings = 0;
static bool lowWarned = false;
static bool onUsb() { return (NRF_POWER->USBREGSTATUS & POWER_USBREGSTATUS_VBUSDETECT_Msk) != 0; }
static void powerOff(bool lowBattery = false);
static void pushStatus(bool force = false);
static bool emptyOff = false;   // the battery is empty: about to switch off (the app tells her to charge it)
static void protectBattery() {
  if (charging || onUsb()) { lowReadings = 0; lowWarned = false; return; }
  if (vFilt > 0 && vFilt < CUTOFF_V) {
    if (++lowReadings >= 3) {                                    // three checks in a row (~1 minute): really empty
      emptyOff = true; pushStatus(true); delay(400);             // tell the phone first
      powerOff(true);
    }
  } else lowReadings = 0;
  if (!lowWarned && batteryPct > 0 && batteryPct < 10) {
    lowWarned = true;
    vibrate({100, 100, 100, 100, 100});                          // 3 short buzzes: charge me soon
  }
}

static void batteryTest() {
  pinMode(VBAT_ENABLE, OUTPUT); digitalWrite(VBAT_ENABLE, LOW);
  analogReference(AR_DEFAULT); analogReadResolution(12);
  const uint8_t times[2] = {3, 40};
  for (int t = 0; t < 2; t++) {
    analogSampleTime(times[t]);
    float mn = 9, mx = 0, sum = 0;
    for (int i = 0; i < 20; i++) {
      float v = analogRead(PIN_VBAT) * 3.6f / 4096.0f * (1510.0f / 510.0f);
      if (v < mn) mn = v; if (v > mx) mx = v; sum += v; delay(5);
    }
    Serial.print("  ADC "); Serial.print(times[t]); Serial.print(" us: avg "); Serial.print(sum / 20, 3);
    Serial.print(" V  min "); Serial.print(mn, 3); Serial.print("  max "); Serial.print(mx, 3);
    Serial.print("  spread "); Serial.print((mx - mn) * 1000, 0); Serial.println(" mV");
  }
  analogSampleTime(3);
  Serial.print("  streaming="); Serial.print(streaming); Serial.print(" charging pin="); Serial.println(((NRF_P0->IN >> P_CHG) & 1) ? "high (not charging)" : "LOW (charging)");
}

static uint8_t pctFromV(float v) {
  // LiPo discharge curve (approximate, under light load)
  // Typical small LiPo at light load (resting voltage -> charge left)
  static const float V[] = {3.30f, 3.50f, 3.60f, 3.65f, 3.70f, 3.75f, 3.80f, 3.90f, 4.00f, 4.10f};
  static const uint8_t P[] = {0, 5, 12, 20, 32, 42, 52, 68, 82, 100};
  if (v <= V[0]) return 0;
  for (int i = 1; i < 10; i++) if (v < V[i]) return P[i - 1] + (uint8_t)((v - V[i - 1]) / (V[i] - V[i - 1]) * (P[i] - P[i - 1]));
  return 100;
}

// ---------------------------------------------------------------- status / events
static uint8_t eventCounter = 0;
static uint8_t flags() {
  return (charging ? 1 : 0) | (streaming ? 2 : 0) | ((batteryPct < 10 && !charging) ? 4 : 0) |
         (micFault ? 8 : 0) | (speakerMode ? 16 : 0) | (playing ? 32 : 0) | (hasImu ? 64 : 0) | (emptyOff ? 128 : 0);
}
static uint8_t lastStatus[4] = {255, 255, 255, 255};
static void pushStatus(bool force) {
  uint8_t st[4] = {batteryPct, flags(), FW_VERSION, volume};
  if (!force && memcmp(st, lastStatus, 4) == 0) return;
  memcpy(lastStatus, st, 4);
  statusChr.write(st, 4);
  if (connected && statusChr.notifyEnabled(connHandle)) statusChr.notify(connHandle, st, 4);
}
static bool sendEvent(uint8_t code) {
  uint8_t ev[2] = {code, ++eventCounter};
  eventChr.write(ev, 2);
  if (connected && eventChr.notifyEnabled(connHandle)) return eventChr.notify(connHandle, ev, 2);
  return false;
}

// ---------------------------------------------------------------- I2S microphones
#define I2S_FRAMES 256                     // stereo frames per DMA buffer (16 ms)
#define I2S_NBUF 4
static int32_t i2sBuf[I2S_NBUF][I2S_FRAMES * 2];
static volatile uint8_t i2sCur = 0;        // buffer the DMA is filling
static volatile bool i2sFirst = true;
static float micRateHz = 15873.0f;         // measured LRCK; resampled to exactly 16000
static uint32_t micMeasureStart = 0, micMeasureFrames = 0;

// DSP state (ISR only)
static float dcX = 0, dcY = 0, rsPos = 0, rsPrev = 0;

static inline int32_t to24(int32_t w) {
  // 24-bit sample in a 32-bit word: right-aligned & sign-extended, or left-aligned.
  uint32_t top = (uint32_t)w & 0xFF000000u;
  if (top == 0 || top == 0xFF000000u) return (int32_t)((uint32_t)w << 8) >> 8;
  return w >> 8;
}

static void processMicBuffer(const int32_t* b) {
  const float step = micRateHz / 16000.0f;  // input samples per output sample
  bool mute = !loopbackTest && ((int32_t)(millis() - micMuteUntil) < 0 || playing);
  int32_t pkL = 0, pkR = 0; uint32_t stL = 0, stR = 0;
  for (int i = 0; i < I2S_FRAMES; i++) {
    int32_t wl = b[2 * i], wr = b[2 * i + 1];
    if (wl == 0 || wl == -1) stL++;
    if (wr == 0 || wr == -1) stR++;
    int32_t l = to24(wl), r = to24(wr);
    if (abs(l) > pkL) pkL = abs(l);
    if (abs(r) > pkR) pkR = abs(r);
    float x;
    if (micFault && stL > stR) x = (float)r; else if (micFault && stR > stL) x = (float)l; else x = 0.5f * ((float)l + (float)r);
    // High-pass ~80 Hz: removes DC offset, wrist rubbing and handling rumble
    float y = x - dcX + 0.969f * dcY; dcX = x; dcY = y;
    // linear resampler: emit outputs that fall between rsPrev (t=-1) and y (t=0)
    while (rsPos <= 1.0f) {
      float v = rsPrev + (y - rsPrev) * rsPos;
      float s = mute ? 0.0f : v * (float)micGain / 256.0f;   // 24-bit -> 16-bit, with gain
      // soft limit near full scale
      if (s > 30000.0f) s = 30000.0f + (s - 30000.0f) * 0.1f;
      if (s < -30000.0f) s = -30000.0f + (s + 30000.0f) * 0.1f;
      if (s > 32767.0f) s = 32767.0f; if (s < -32768.0f) s = -32768.0f;
      if (!micRing.push((int16_t)s)) micOverflow++;
      rsPos += step;
    }
    rsPos -= 1.0f;
    rsPrev = y;
  }
  micFrames += I2S_FRAMES;
  if (pkL > lvlPeakL) lvlPeakL = pkL;
  if (pkR > lvlPeakR) lvlPeakR = pkR;
  stuckL += stL; stuckR += stR; framesForFault += I2S_FRAMES;
}

extern "C" void I2S_IRQHandler(void) {
  if (NRF_I2S->EVENTS_RXPTRUPD) {
    NRF_I2S->EVENTS_RXPTRUPD = 0;
    (void)NRF_I2S->EVENTS_RXPTRUPD;
    // The DMA just latched RXD.PTR (buffer i2sCur) and started filling it.
    uint8_t filling = i2sCur;
    uint8_t next = (filling + 1) % I2S_NBUF;
    NRF_I2S->RXD.PTR = (uint32_t)i2sBuf[next];
    i2sCur = next;
    if (i2sFirst) { i2sFirst = false; return; }
    uint8_t done = (filling + I2S_NBUF - 1) % I2S_NBUF;
    processMicBuffer(i2sBuf[done]);
  }
}

static void i2sStart() {
  // HFCLK (needed for I2S master) is owned by the SoftDevice once Bluetooth runs.
  sd_clock_hfclk_request();
  uint32_t running = 0, t0 = millis();
  while (!running && millis() - t0 < 50) sd_clock_hfclk_is_running(&running);
  const uint32_t out = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_INPUT_Connect << GPIO_PIN_CNF_INPUT_Pos);
  const uint32_t in  = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_INPUT_Connect << GPIO_PIN_CNF_INPUT_Pos);
  NRF_P0->OUTCLR = (1UL << P_SCK) | (1UL << P_WS);
  NRF_P0->PIN_CNF[P_SCK] = out; NRF_P0->PIN_CNF[P_WS] = out; NRF_P0->PIN_CNF[P_SD] = in;

  NRF_I2S->ENABLE = 0;
  NRF_I2S->CONFIG.MODE = I2S_CONFIG_MODE_MODE_Master;
  NRF_I2S->CONFIG.RXEN = I2S_CONFIG_RXEN_RXEN_Enabled;
  NRF_I2S->CONFIG.TXEN = I2S_CONFIG_TXEN_TXEN_Disabled;
  NRF_I2S->CONFIG.MCKEN = I2S_CONFIG_MCKEN_MCKEN_Enabled;
  NRF_I2S->CONFIG.MCKFREQ = I2S_CONFIG_MCKFREQ_MCKFREQ_32MDIV21;   // 1.524 MHz
  NRF_I2S->CONFIG.RATIO = I2S_CONFIG_RATIO_RATIO_96X;              // LRCK ~15.87 kHz (measured, then resampled)
  NRF_I2S->CONFIG.SWIDTH = I2S_CONFIG_SWIDTH_SWIDTH_24Bit;
  NRF_I2S->CONFIG.ALIGN = I2S_CONFIG_ALIGN_ALIGN_Left;
  NRF_I2S->CONFIG.FORMAT = I2S_CONFIG_FORMAT_FORMAT_I2S;
  NRF_I2S->CONFIG.CHANNELS = I2S_CONFIG_CHANNELS_CHANNELS_Stereo;
  NRF_I2S->PSEL.MCK = 0xFFFFFFFF; NRF_I2S->PSEL.SCK = P_SCK; NRF_I2S->PSEL.LRCK = P_WS;
  NRF_I2S->PSEL.SDIN = P_SD; NRF_I2S->PSEL.SDOUT = 0xFFFFFFFF;
  NRF_I2S->RXTXD.MAXCNT = I2S_FRAMES * 2;
  i2sCur = 0; i2sFirst = true;
  dcX = dcY = 0; rsPos = 0; rsPrev = 0;
  micRing.clear();
  NRF_I2S->RXD.PTR = (uint32_t)i2sBuf[0];
  NRF_I2S->EVENTS_RXPTRUPD = 0; NRF_I2S->EVENTS_STOPPED = 0;
  NRF_I2S->INTENSET = I2S_INTENSET_RXPTRUPD_Msk;
  NVIC_SetPriority(I2S_IRQn, 6);
  NVIC_ClearPendingIRQ(I2S_IRQn);
  NVIC_EnableIRQ(I2S_IRQn);
  NRF_I2S->ENABLE = 1;
  NRF_I2S->TASKS_START = 1;
  micMeasureStart = millis(); micMeasureFrames = micFrames;
  stuckL = stuckR = framesForFault = 0;
}
static void i2sStop() {
  NRF_I2S->TASKS_STOP = 1;
  uint32_t t0 = millis();
  while (!NRF_I2S->EVENTS_STOPPED && millis() - t0 < 20) {}
  NVIC_DisableIRQ(I2S_IRQn);
  NRF_I2S->INTENCLR = 0xFFFFFFFF;
  NRF_I2S->ENABLE = 0;
  NRF_I2S->PSEL.SCK = 0xFFFFFFFF; NRF_I2S->PSEL.LRCK = 0xFFFFFFFF; NRF_I2S->PSEL.SDIN = 0xFFFFFFFF;
  // Leave the clock pins low so the mics sleep.
  NRF_P0->PIN_CNF[P_SCK] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos);
  NRF_P0->PIN_CNF[P_WS] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos);
  NRF_P0->OUTCLR = (1UL << P_SCK) | (1UL << P_WS);
  sd_clock_hfclk_release();
}

// ---------------------------------------------------------------- audio uplink (loop)
static uint16_t upSeq = 0;
static Adpcm upEnc;
static void sendAudio() {
  if (!streaming || !connected || !audioChr.notifyEnabled(connHandle)) return;
  BLEConnection* conn = Bluefruit.Connection(connHandle);
  if (!conn) return;
  int mtu = conn->getMtu();
  int dataBytes = mtu - 3 - 6;               // ATT header 3, our header 6
  if (dataBytes > 236) dataBytes = 236;
  if (dataBytes < 10) return;
  int samples = dataBytes * 2;
  uint8_t pkt[244];
  for (int guard = 0; guard < 8 && micRing.count() >= (uint32_t)samples; guard++) {
    Adpcm saved = upEnc;
    pkt[0] = upSeq & 0xFF; pkt[1] = upSeq >> 8; pkt[2] = 2;
    pkt[3] = (uint16_t)upEnc.pred & 0xFF; pkt[4] = ((uint16_t)upEnc.pred) >> 8; pkt[5] = (uint8_t)upEnc.index;
    for (int i = 0; i < dataBytes; i++) {
      uint8_t lo = adpcmEncodeSample(upEnc, micRing.peek(2 * i));
      uint8_t hi = adpcmEncodeSample(upEnc, micRing.peek(2 * i + 1));
      pkt[6 + i] = lo | (hi << 4);
    }
    if (audioChr.notify(connHandle, pkt, 6 + dataBytes)) {
      micRing.drop(samples); upSeq++; pktSent++;
    } else {
      upEnc = saved; pktFail++; break;        // no free radio buffer: try again next loop
    }
  }
  // If the phone can't keep up, drop the oldest audio (the seq jump tells the app).
  if (micRing.count() > 28000) { micRing.drop(4000); upSeq += 4000 / samples + 1; }
}

// ---------------------------------------------------------------- speaker (PWM3 on D5)
#define PWM_N 256                         // audio samples per PWM sequence (16 ms)
#define PWM_OS 8                          // PWM periods per audio sample (128 kHz / 16 kHz)
#define PWM_TOP 125                       // 16 MHz / 125 = 128 kHz carrier, 7-bit duty
// Every PWM period gets its own duty value with 1st-order noise shaping: the coarse 7-bit steps turn into
// noise above 20 kHz (inaudible, filtered by the earpiece) instead of hiss in the speech band.
static uint16_t pwmBuf[2][PWM_N * PWM_OS];
static float pwmErr = 0, pwmPrev = 0;
static volatile bool spkEnd = false;      // end of clip received
static volatile uint32_t spkSilentBlocks = 0;
static uint32_t playStartedAt = 0, lastSpkData = 0, spkStopAt = 0;
static enum { SPK_IDLE, SPK_WARMUP, SPK_PLAYING, SPK_STOPPING } spkState = SPK_IDLE;
// Anti-pop: the PWM line sits at 0 V when idle and at mid-scale (62.5) while playing. Jumping between the two
// is a step the amplifier plays as a loud click, so the centre ramps over RAMP_N samples (32 ms) instead.
// No audio is taken from the ring while ramping, so the first syllable is never faded or lost.
#define RAMP_N 512
static volatile int32_t rampPos = 0;      // 0 = line at 0 V, RAMP_N = mid-scale
static volatile int8_t rampDir = 0;       // +1 ramping up, -1 ramping down, 0 steady

static void fillPwm(int k) {
  const float amp = (float)volume * 62.0f / 100.0f / 32768.0f;   // full scale = +-62 around the centre
  bool any = false;
  uint16_t* out = pwmBuf[k];
  for (int i = 0; i < PWM_N; i++) {
    int16_t s = 0;
    if (rampDir == 0 && rampPos == RAMP_N && spkRing.pop(s)) any = true;
    if (rampDir > 0) { if (++rampPos >= RAMP_N) { rampPos = RAMP_N; rampDir = 0; } }
    else if (rampDir < 0 && rampPos > 0) rampPos--;
    const float centre = 62.5f * (float)rampPos / RAMP_N;
    float target = (float)s * amp;
    for (int j = 0; j < PWM_OS; j++) {
      float x = pwmPrev + (target - pwmPrev) * (float)(j + 1) / PWM_OS;   // linear interpolation
      float v = centre + x + pwmErr;
      int32_t q = (int32_t)(v + 0.5f);
      if (q < 0) q = 0; if (q > PWM_TOP) q = PWM_TOP;
      pwmErr = v - (float)q;
      if (pwmErr > 2.0f) pwmErr = 2.0f; else if (pwmErr < -2.0f) pwmErr = -2.0f;
      *out++ = (uint16_t)q | 0x8000;
    }
    pwmPrev = target;
  }
  if (any) spkSilentBlocks = 0; else { spkSilentBlocks = spkSilentBlocks + 1; if (!spkEnd && rampDir == 0) spkUnderrun++; }
}
extern "C" void PWM3_IRQHandler(void) {
  if (NRF_PWM3->EVENTS_SEQEND[0]) { NRF_PWM3->EVENTS_SEQEND[0] = 0; fillPwm(0); }
  if (NRF_PWM3->EVENTS_SEQEND[1]) { NRF_PWM3->EVENTS_SEQEND[1] = 0; fillPwm(1); }
}
static void ampEnable(bool on) { if (on) NRF_P1->OUTSET = 1UL << P_AMP_EN; else NRF_P1->OUTCLR = 1UL << P_AMP_EN; }
static void pwmStart() {
  pwmErr = 0; pwmPrev = 0;
  rampPos = 0; rampDir = 1;                 // start at 0 V (where the idle line is) and ramp to mid-scale
  fillPwm(0); fillPwm(1);
  NRF_PWM3->PSEL.OUT[0] = P_AUDIO;
  NRF_PWM3->PSEL.OUT[1] = 0xFFFFFFFF; NRF_PWM3->PSEL.OUT[2] = 0xFFFFFFFF; NRF_PWM3->PSEL.OUT[3] = 0xFFFFFFFF;
  NRF_PWM3->ENABLE = 1;
  NRF_PWM3->MODE = PWM_MODE_UPDOWN_Up;
  NRF_PWM3->PRESCALER = PWM_PRESCALER_PRESCALER_DIV_1;
  NRF_PWM3->COUNTERTOP = PWM_TOP;
  NRF_PWM3->DECODER = (PWM_DECODER_LOAD_Common << PWM_DECODER_LOAD_Pos) | (PWM_DECODER_MODE_RefreshCount << PWM_DECODER_MODE_Pos);
  for (int s = 0; s < 2; s++) {
    NRF_PWM3->SEQ[s].PTR = (uint32_t)pwmBuf[s]; NRF_PWM3->SEQ[s].CNT = PWM_N * PWM_OS;
    NRF_PWM3->SEQ[s].REFRESH = 0;            // a new (noise-shaped) value every carrier period
    NRF_PWM3->SEQ[s].ENDDELAY = 0;
  }
  NRF_PWM3->LOOP = 1;
  NRF_PWM3->SHORTS = PWM_SHORTS_LOOPSDONE_SEQSTART0_Msk;
  NRF_PWM3->EVENTS_SEQEND[0] = 0; NRF_PWM3->EVENTS_SEQEND[1] = 0;
  NRF_PWM3->INTENSET = PWM_INTENSET_SEQEND0_Msk | PWM_INTENSET_SEQEND1_Msk;
  NVIC_SetPriority(PWM3_IRQn, 6);
  NVIC_ClearPendingIRQ(PWM3_IRQn);
  NVIC_EnableIRQ(PWM3_IRQn);
  NRF_PWM3->TASKS_SEQSTART[0] = 1;
}
static void pwmStop() {
  NVIC_DisableIRQ(PWM3_IRQn);
  NRF_PWM3->INTENCLR = 0xFFFFFFFF;
  NRF_PWM3->SHORTS = 0;
  NRF_PWM3->TASKS_STOP = 1; delay(1);
  NRF_PWM3->ENABLE = 0;
  NRF_PWM3->PSEL.OUT[0] = 0xFFFFFFFF;
  NRF_P0->PIN_CNF[P_AUDIO] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos);
  NRF_P0->OUTCLR = 1UL << P_AUDIO;
}

// Built-in sounds: a note sequencer that feeds spkRing from the loop.
static const Note CHIME[] = {{523,140},{659,140},{784,140},{1047,320},{0,60},{784,120},{880,120},{988,120},{1047,360},{0,80},{659,160},{587,160},{523,420}};
static const Note FIND[]  = {{1568,180},{0,90},{1568,180},{0,90},{2093,350},{0,300},{1568,180},{0,90},{1568,180},{0,90},{2093,350}};
static const Note BEEP_ON[] = {{1319,90},{0,40},{1760,140}};
static const Note* toneSeq = nullptr; static uint8_t toneLen = 0, toneIdx = 0;
static uint32_t toneLeft = 0; static float tonePhase = 0;
static void playNotes(const Note* n, uint8_t len) {
  spkRing.clear(); spkEnd = false; toneSeq = n; toneLen = len; toneIdx = 0; toneLeft = 0; tonePhase = 0;
}
static void toneLoop() {
  if (!toneSeq) return;
  while (spkRing.space() > 64) {
    if (toneLeft == 0) {
      if (toneIdx >= toneLen) { toneSeq = nullptr; spkEnd = true; lastSpkData = millis(); return; }
      toneLeft = (uint32_t)toneSeq[toneIdx].ms * 16; toneIdx++;
    }
    uint16_t hz = toneSeq[toneIdx - 1].hz;
    uint32_t total = (uint32_t)toneSeq[toneIdx - 1].ms * 16;
    uint32_t pos = total - toneLeft;
    float env = 1.0f;                                  // short fade in/out: no clicks
    if (pos < 80) env = pos / 80.0f; else if (toneLeft < 160) env = toneLeft / 160.0f;
    int16_t s = 0;
    if (hz) { s = (int16_t)(26000.0f * env * sinf(tonePhase)); tonePhase += 2.0f * PI * hz / 16000.0f;
              if (tonePhase > 2.0f * PI) tonePhase -= 2.0f * PI; }
    spkRing.push(s); toneLeft--;
  }
  lastSpkData = millis();
}

static void speakerLoop() {
  uint32_t now = millis();
  switch (spkState) {
    case SPK_IDLE:
      if (spkRing.count() >= 3200 || (spkEnd && spkRing.count() > 0) || (toneSeq && spkRing.count() > 1600)) {
        ampEnable(true); playStartedAt = now; spkState = SPK_WARMUP;
        playing = true; micMuteUntil = now + 100000; pushStatus();
      } else if (spkEnd && spkRing.count() == 0) spkEnd = false;
      break;
    case SPK_WARMUP:
      if (now - playStartedAt >= 40) { spkSilentBlocks = 0; pwmStart(); spkState = SPK_PLAYING; }
      break;
    case SPK_PLAYING: {
      bool finished = spkEnd && spkRing.count() == 0 && spkSilentBlocks >= 2 && !toneSeq;
      bool stalled = !spkEnd && spkRing.count() == 0 && now - lastSpkData > 1500 && !toneSeq;
      if (finished || stalled) { rampDir = -1; spkStopAt = now; spkState = SPK_STOPPING; }   // ramp down first
      break;
    }
    case SPK_STOPPING:
      // 32 ms ramp to 0 V plus one more 16 ms block at 0 V, then the amplifier goes off with nothing to click.
      if (rampPos > 0) rampDir = -1;              // (re-assert: a ramp-up finishing in the ISR may have cleared it)
      if (rampPos == 0 && now - spkStopAt >= 56) {
        pwmStop(); ampEnable(false); spkState = SPK_IDLE; rampDir = 0;
        if (spkRing.count() == 0) spkEnd = false;   // a clip that arrived meanwhile keeps its "end" mark
        playing = false; micMuteUntil = now + 250; ledsOff(); pushStatus();
      } else if (now - spkStopAt > 500) {          // never hang here
        pwmStop(); ampEnable(false); spkState = SPK_IDLE; rampDir = 0; rampPos = 0;
        playing = false; micMuteUntil = now + 250; ledsOff(); pushStatus();
      }
      break;
  }
}
static void speakerCancel() {
  toneSeq = nullptr; spkRing.clear(); spkEnd = true; lastSpkData = 0;
}

// ---------------------------------------------------------------- BLE callbacks
static volatile bool wantStart = false, wantStop = false, powerOffRequested = false;
static volatile bool appStreaming = false;   // the app asked for the mic (a recording is running)
static bool askActive = false, askOwnsStream = false;
static volatile bool ringing = false, wantListen = false, wantUnlisten = false;
static uint32_t ringNext = 0;
static uint32_t askStopAt = 0;
static uint32_t awaitingAckSince = 0;      // button click sent, waiting for the app to start/stop

static void onControl(uint16_t, BLECharacteristic*, uint8_t* d, uint16_t len) {
  if (len < 1) return;
  switch (d[0]) {
    case 0x01: appStreaming = true; wantStart = true; break;
    case 0x02: appStreaming = false; wantStop = true; break;
    case 0x03: awaitingAckSince = 0; vibrate({60, 80, 60}); break;
    case 0x10: speakerMode = false; pushStatus(); break;
    case 0x11: speakerMode = true; pushStatus(); break;
    case 0x12: playNotes(CHIME, sizeof(CHIME) / sizeof(Note)); break;
    case 0x13: playNotes(FIND, sizeof(FIND) / sizeof(Note)); vibrate({400, 200, 400, 200, 400}); break;
    case 0x14: buzzTick(); break;
    case 0x15: speakerCancel(); break;
    case 0x16: awaitingAckSince = 0; buzzFail(); break;
    case 0x17: ringing = true; ringNext = 0; break;
    case 0x18: ringing = false; awaitingAckSince = 0; motorOn(false); break;
    case 0x19: awaitingAckSince = 0; wantListen = true; break;    // (v5) listening answers a click too
    case 0x1A: awaitingAckSince = 0; wantUnlisten = true; break;
    case 0x20: if (len >= 2) { volume = d[1] > 100 ? 100 : d[1]; pushStatus(); } break;
    case 0x21: if (len >= 2) { micGain = d[1] < 1 ? 1 : (d[1] > 64 ? 64 : d[1]); } break;
    case 0x30: powerOffRequested = true; break;
    case 0x40: loopbackTest = len >= 2 && d[1]; break;   // bench self-test of the speaker
  }
}

static Adpcm downDec;
static uint16_t downSeq = 0xFFFF;
static void onSpeaker(uint16_t, BLECharacteristic*, uint8_t* d, uint16_t len) {
  if (len < 3) return;
  uint16_t seq = d[0] | (d[1] << 8);
  uint8_t codec = d[2];
  if (codec == 0xFD) { speakerCancel(); return; }
  if (codec == 0xFE) { spkEnd = true; lastSpkData = millis(); return; }
  if (toneSeq) toneSeq = nullptr;          // a stream replaces a built-in sound
  if (spkEnd && spkState == SPK_IDLE) spkEnd = false;
  if (codec == 2 && len >= 6) {
    downDec.pred = (int16_t)(d[3] | (d[4] << 8));
    downDec.index = d[5] > 88 ? 88 : d[5];
    for (uint16_t i = 6; i < len; i++) {
      if (!spkRing.push(adpcmDecodeNibble(downDec, d[i] & 0x0F))) spkOverflow++;
      if (!spkRing.push(adpcmDecodeNibble(downDec, d[i] >> 4))) spkOverflow++;
    }
  } else if (codec == 0) {
    for (uint16_t i = 3; i + 1 < len; i += 2) if (!spkRing.push((int16_t)(d[i] | (d[i + 1] << 8)))) spkOverflow++;
  }
  downSeq = seq;
  lastSpkData = millis();
}

static void onConnect(uint16_t h) {
  connHandle = h; connected = true;
  BLEConnection* c = Bluefruit.Connection(h);
  if (c) { c->requestPHY(); c->requestDataLengthUpdate(); c->requestMtuExchange(247); }
  ledsOff(); digitalWrite(LED_GREEN, LOW); ledOffAt = millis() + 300;
  pushStatus(true);
}
static void onDisconnect(uint16_t, uint8_t) {
  connected = false; connHandle = BLE_CONN_HANDLE_INVALID; appStreaming = false; askActive = false;
  if (streaming) wantStop = true;
  speakerCancel();
}

static void bleSetup() {
  Bluefruit.configPrphBandwidth(BANDWIDTH_MAX);
  Bluefruit.autoConnLed(false);
  Bluefruit.begin();
  Bluefruit.setTxPower(4);
  char name[20];
  uint32_t id = NRF_FICR->DEVICEADDR[0];
  snprintf(name, sizeof(name), "Echo Pod %02X%02X", (uint8_t)(id >> 8), (uint8_t)id);
  Bluefruit.setName(name);
  Bluefruit.Periph.setConnectCallback(onConnect);
  Bluefruit.Periph.setDisconnectCallback(onDisconnect);
  Bluefruit.Periph.setConnInterval(6, 24);  // 7.5-30 ms

  svc.begin();
  audioChr.setProperties(CHR_PROPS_NOTIFY);
  audioChr.setPermission(SECMODE_OPEN, SECMODE_NO_ACCESS);
  audioChr.setMaxLen(244);
  audioChr.begin();

  controlChr.setProperties(CHR_PROPS_WRITE | CHR_PROPS_WRITE_WO_RESP);
  controlChr.setPermission(SECMODE_NO_ACCESS, SECMODE_OPEN);
  controlChr.setMaxLen(8);
  controlChr.setWriteCallback(onControl);
  controlChr.begin();

  statusChr.setProperties(CHR_PROPS_READ | CHR_PROPS_NOTIFY);
  statusChr.setPermission(SECMODE_OPEN, SECMODE_NO_ACCESS);
  statusChr.setFixedLen(4);
  statusChr.begin();

  eventChr.setProperties(CHR_PROPS_READ | CHR_PROPS_NOTIFY);
  eventChr.setPermission(SECMODE_OPEN, SECMODE_NO_ACCESS);
  eventChr.setFixedLen(2);
  eventChr.begin();

  speakerChr.setProperties(CHR_PROPS_WRITE | CHR_PROPS_WRITE_WO_RESP);
  speakerChr.setPermission(SECMODE_NO_ACCESS, SECMODE_OPEN);
  speakerChr.setMaxLen(244);
  speakerChr.setWriteCallback(onSpeaker);
  speakerChr.begin();

  Bluefruit.Advertising.addFlags(BLE_GAP_ADV_FLAGS_LE_ONLY_GENERAL_DISC_MODE);
  Bluefruit.Advertising.addService(svc);
  Bluefruit.ScanResponse.addName();
  Bluefruit.Advertising.restartOnDisconnect(true);
  Bluefruit.Advertising.setInterval(160, 1600);     // fast for 30 s, then slow (1 s) to save battery
  Bluefruit.Advertising.setFastTimeout(30);
  Bluefruit.Advertising.start(0);
}

// ---------------------------------------------------------------- power off
static void powerOff(bool lowBattery) {
  if (streaming) i2sStop();
  if (spkState != SPK_IDLE) pwmStop();
  ampEnable(false); motorOn(false); ledsOff();
  if (lowBattery) {
    // Battery empty: 3 red flashes and one short buzz (a long buzz could pull a weak battery under).
    for (int i = 0; i < 3; i++) { digitalWrite(LED_RED, LOW); delay(150); ledsOff(); delay(150); }
    motorOn(true); delay(120); motorOn(false);
  } else {
    // 2 long buzzes = powering off
    motorOn(true); delay(400); motorOn(false); delay(200); motorOn(true); delay(400); motorOn(false);
  }
  while (digitalRead(PIN_BTN) == LOW) delay(10);        // wait for release, else we'd wake at once
  delay(300);
  if (connected) Bluefruit.disconnect(connHandle);
  delay(100);
  // Wake on the next button press.
  NRF_P0->PIN_CNF[P_BTN_NRF] = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) |
                               (GPIO_PIN_CNF_INPUT_Connect << GPIO_PIN_CNF_INPUT_Pos) |
                               (GPIO_PIN_CNF_PULL_Pullup << GPIO_PIN_CNF_PULL_Pos) |
                               (GPIO_PIN_CNF_SENSE_Low << GPIO_PIN_CNF_SENSE_Pos);
  // At start-up (empty battery) the Bluetooth stack isn't running yet: switch off without it.
  uint8_t sdOn = 0; sd_softdevice_is_enabled(&sdOn);
  if (sdOn) sd_power_system_off(); else NRF_POWER->SYSTEMOFF = 1;
  while (1) {}
}

// ---------------------------------------------------------------- button
static bool btnDown = false; static uint32_t btnEdge = 0, btnDownAt = 0, lastClickAt = 0;
static uint8_t clicks = 0; static bool longFired = false, holdTick = false;
static void onClick() {
  if (!connected) { buzzFail(); return; }
  if (playing || toneSeq || spkRing.count() > 0) {      // the pod is talking: stop now, tell the app
    speakerCancel(); sendEvent(6); buzzTick(); return;
  }
  if (ringing) ringing = false;                         // the app decides: answer the call / dismiss
  if (sendEvent(1)) awaitingAckSince = millis();     // the app answers with start (0x01) or stop (0x02)
  else buzzFail();
}
static void onDoubleClick() {
  if (!connected) { buzzFail(); return; }
  sendEvent(2);
}
static void startStream() {
  if (!streaming) { upSeq = 0; upEnc = Adpcm(); i2sStart(); streaming = true; micFault = false; pushStatus(); }
}
static void stopStream() {
  if (streaming) { streaming = false; i2sStop(); micRing.clear(); pushStatus(); }
}
// Push-to-talk: the mic streams while the button is held; the app turns it into a question for Echo.
static void askStart() {
  if (!connected) { buzzFail(); return; }
  // (v5) Holding the button while the pod talks interrupts it: she can cut a long reply short and speak.
  if (playing || toneSeq || spkRing.count() > 0) speakerCancel();
  ringing = false;
  askActive = true; askStopAt = 0;
  sendEvent(4);
  if (!streaming) { askOwnsStream = true; startStream(); }
  buzzTick();                                   // "speak now" (the mics ignore the tick)
}
static void askEnd() {
  askActive = false;
  sendEvent(5);
  vibrate({40, 70, 40});                       // "got it"
  if (askOwnsStream) askStopAt = millis() + 300;   // keep the tail of the last word
}
static void onLongPress() {
  speakerMode = !speakerMode;
  if (speakerMode) playNotes(BEEP_ON, sizeof(BEEP_ON) / sizeof(Note)); else buzzTick();
  pushStatus();
  sendEvent(3);
}
static void buttonLoop() {
  uint32_t now = millis();
  bool down = digitalRead(PIN_BTN) == LOW;
  if (down != btnDown && now - btnEdge > 25) {
    btnDown = down; btnEdge = now;
    if (down) { btnDownAt = now; longFired = false; holdTick = false; }
    else {
      uint32_t held = now - btnDownAt;
      if (askActive) askEnd();
      else if (!longFired && held < 500) { clicks++; lastClickAt = now; }
    }
  }
  if (btnDown) {
    uint32_t held = now - btnDownAt;
    if (held >= 500 && !longFired) { longFired = true; clicks = 0; askStart(); }
    if (held >= 15000) { powerOff(); }
  }
  if (clicks > 0 && !btnDown && now - lastClickAt > 350) {
    if (clicks >= 3) onLongPress();             // triple-click: speaker mode on/off
    else if (clicks == 2) onDoubleClick(); else onClick();
    clicks = 0;
  }
}

// ---------------------------------------------------------------- setup / loop
static uint32_t nextBattery = 0, nextStats = 0, nextFault = 0;
void setup() {
  pinMode(LED_RED, OUTPUT); pinMode(LED_GREEN, OUTPUT); pinMode(LED_BLUE, OUTPUT); ledsOff();
  // Motor and amplifier enable: high-drive outputs, start OFF.
  NRF_P0->OUTCLR = 1UL << P_MOTOR;
  NRF_P0->PIN_CNF[P_MOTOR] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_INPUT_Disconnect << GPIO_PIN_CNF_INPUT_Pos) | (GPIO_PIN_CNF_DRIVE_H0H1 << GPIO_PIN_CNF_DRIVE_Pos);
  NRF_P1->OUTCLR = 1UL << P_AMP_EN;
  NRF_P1->PIN_CNF[P_AMP_EN] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_INPUT_Disconnect << GPIO_PIN_CNF_INPUT_Pos) | (GPIO_PIN_CNF_DRIVE_H0H1 << GPIO_PIN_CNF_DRIVE_Pos);
  NRF_P0->PIN_CNF[P_AUDIO] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos); NRF_P0->OUTCLR = 1UL << P_AUDIO;
  NRF_P0->PIN_CNF[P_CHG] = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_INPUT_Connect << GPIO_PIN_CNF_INPUT_Pos) | (GPIO_PIN_CNF_PULL_Pullup << GPIO_PIN_CNF_PULL_Pos);
  pinMode(PIN_BTN, INPUT_PULLUP);
  Serial.begin(115200);

  float bootV = readBatteryV();
  batteryPct = pctFromV(bootV);
  // Woken with an empty battery and no charger: straight back off (it would only run itself flatter).
  if (bootV > 1.0f && bootV < CUTOFF_V - 0.05f && !onUsb()) powerOff(true);
  hasImu = probeImu(false);
  bleSetup();
  buzzTick();                                           // "I'm on"
  digitalWrite(LED_BLUE, LOW); ledOffAt = millis() + 300;
}

// ---------------------------------------------------------------- hardware check (serial 'i')
// XIAO nRF52840 *Sense* extras: LSM6DS3TR-C IMU (gyro + accelerometer) on an internal I2C bus
// (power P1.08, SDA P0.07, SCL P0.27, address 0x6A, WHO_AM_I 0x0F = 0x6A/0x69) and a PDM microphone
// (power P1.10, CLK P1.00, DATA P0.16). The plain XIAO nRF52840 has neither.
static bool twimXfer(uint8_t addr, const uint8_t* tx, uint8_t ntx, uint8_t* rx, uint8_t nrx) {
  NRF_TWIM1->ADDRESS = addr;
  NRF_TWIM1->TXD.PTR = (uint32_t)tx; NRF_TWIM1->TXD.MAXCNT = ntx;
  NRF_TWIM1->RXD.PTR = (uint32_t)rx; NRF_TWIM1->RXD.MAXCNT = nrx;
  NRF_TWIM1->EVENTS_STOPPED = 0; NRF_TWIM1->EVENTS_ERROR = 0; NRF_TWIM1->ERRORSRC = 0x7;
  if (ntx && nrx) { NRF_TWIM1->SHORTS = TWIM_SHORTS_LASTTX_STARTRX_Msk | TWIM_SHORTS_LASTRX_STOP_Msk; NRF_TWIM1->TASKS_STARTTX = 1; }
  else if (nrx)   { NRF_TWIM1->SHORTS = TWIM_SHORTS_LASTRX_STOP_Msk; NRF_TWIM1->TASKS_STARTRX = 1; }
  else            { NRF_TWIM1->SHORTS = TWIM_SHORTS_LASTTX_STOP_Msk; NRF_TWIM1->TASKS_STARTTX = 1; }
  uint32_t t0 = millis();
  while (!NRF_TWIM1->EVENTS_STOPPED && millis() - t0 < 15) {
    if (NRF_TWIM1->EVENTS_ERROR) { NRF_TWIM1->EVENTS_ERROR = 0; NRF_TWIM1->TASKS_STOP = 1; }
  }
  bool ok = NRF_TWIM1->EVENTS_STOPPED && NRF_TWIM1->ERRORSRC == 0;
  if (!NRF_TWIM1->EVENTS_STOPPED) { NRF_TWIM1->TASKS_STOP = 1; delay(1); }
  return ok;
}

static bool probeImu(bool verbose) {
  // 1. Power the sensor rail and give the chip time to boot.
  NRF_P1->PIN_CNF[8] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_DRIVE_H0H1 << GPIO_PIN_CNF_DRIVE_Pos);
  NRF_P1->OUTSET = 1UL << 8;
  delay(150);
  // 2. Are the bus lines pulled up (a real I2C bus) or floating / pulled to ground?
  const uint32_t inPU = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_PULL_Pulldown << GPIO_PIN_CNF_PULL_Pos);
  NRF_P0->PIN_CNF[7] = inPU; NRF_P0->PIN_CNF[27] = inPU; delay(2);
  int sdaWithPulldown = (NRF_P0->IN >> 7) & 1, sclWithPulldown = (NRF_P0->IN >> 27) & 1;
  // (with only the chip's weak internal pull-DOWN, a line reads 1 only if the board has an external pull-up)
  NRF_TWIM1->ENABLE = 0;
  NRF_P0->PIN_CNF[27] = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_PULL_Pullup << GPIO_PIN_CNF_PULL_Pos) | (GPIO_PIN_CNF_DRIVE_S0D1 << GPIO_PIN_CNF_DRIVE_Pos);
  NRF_P0->PIN_CNF[7]  = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_PULL_Pullup << GPIO_PIN_CNF_PULL_Pos) | (GPIO_PIN_CNF_DRIVE_S0D1 << GPIO_PIN_CNF_DRIVE_Pos);
  NRF_TWIM1->PSEL.SCL = 27; NRF_TWIM1->PSEL.SDA = 7;
  NRF_TWIM1->FREQUENCY = TWIM_FREQUENCY_FREQUENCY_K100;
  NRF_TWIM1->ENABLE = TWIM_ENABLE_ENABLE_Enabled;
  // 3. Scan every address.
  int found = 0; char list[64] = ""; uint8_t dummy;
  for (uint8_t a = 0x08; a <= 0x77; a++) {
    if (twimXfer(a, nullptr, 0, &dummy, 1)) { found++; snprintf(list + strlen(list), sizeof(list) - strlen(list), " 0x%02X", a); }
  }
  // 4. WHO_AM_I at both possible addresses.
  static uint8_t reg = 0x0F; uint8_t who6a = 0, who6b = 0;
  bool r6a = twimXfer(0x6A, &reg, 1, &who6a, 1);
  bool r6b = twimXfer(0x6B, &reg, 1, &who6b, 1);
  NRF_TWIM1->ENABLE = 0;
  NRF_TWIM1->PSEL.SCL = 0xFFFFFFFF; NRF_TWIM1->PSEL.SDA = 0xFFFFFFFF;
  bool ok = (r6a && (who6a == 0x69 || who6a == 0x6A)) || (r6b && (who6b == 0x69 || who6b == 0x6A));
  if (!ok) NRF_P1->OUTCLR = 1UL << 8;
  if (verbose) {
    Serial.println("---- HARDWARE CHECK: motion sensor (gyro) ----");
    Serial.printf("  sensor power P1.08 = ON, waited 150 ms\r\n");
    Serial.printf("  I2C lines with only a weak pull-down: SDA=%d SCL=%d  (1,1 = board has pull-ups = sensor bus exists)\r\n",
                  sdaWithPulldown, sclWithPulldown);
    Serial.printf("  devices answering on the internal I2C bus: %d%s\r\n", found, found ? list : " (none)");
    Serial.printf("  WHO_AM_I @0x6A: %s 0x%02X   @0x6B: %s 0x%02X\r\n", r6a ? "ack" : "no-ack", who6a, r6b ? "ack" : "no-ack", who6b);
    Serial.printf("  RESULT: %s\r\n", ok ? "GYRO/ACCELEROMETER FOUND (LSM6DS3)" : "no motion sensor on this board");
  }
  return ok;
}

// PDM microphone of the Sense board. A real mic drives the DATA pin itself, so its output doesn't care whether
// the pin has a pull-down or a pull-up. An empty pad just follows the pull: that's how we tell them apart.
static int16_t pdmBuf[1024];
static long pdmMean(bool pullUp, int16_t& mn, int16_t& mx) {
  NRF_P0->PIN_CNF[16] = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) |
    ((pullUp ? GPIO_PIN_CNF_PULL_Pullup : GPIO_PIN_CNF_PULL_Pulldown) << GPIO_PIN_CNF_PULL_Pos);
  NRF_PDM->PSEL.CLK = 32 + 0; NRF_PDM->PSEL.DIN = 16;
  NRF_PDM->MODE = (PDM_MODE_OPERATION_Mono << PDM_MODE_OPERATION_Pos) | (PDM_MODE_EDGE_LeftFalling << PDM_MODE_EDGE_Pos);
  NRF_PDM->PDMCLKCTRL = PDM_PDMCLKCTRL_FREQ_Default;
  NRF_PDM->SAMPLE.PTR = (uint32_t)pdmBuf; NRF_PDM->SAMPLE.MAXCNT = 1024;
  NRF_PDM->EVENTS_END = 0;
  NRF_PDM->ENABLE = 1; NRF_PDM->TASKS_START = 1;
  int bufs = 0; uint32_t t0 = millis();
  while (bufs < 4 && millis() - t0 < 500) { if (NRF_PDM->EVENTS_END) { NRF_PDM->EVENTS_END = 0; bufs++; } }
  NRF_PDM->TASKS_STOP = 1; delay(2); NRF_PDM->ENABLE = 0;
  NRF_PDM->PSEL.CLK = 0xFFFFFFFF; NRF_PDM->PSEL.DIN = 0xFFFFFFFF;
  long sum = 0; mn = 32767; mx = -32768;
  for (int i = 512; i < 1024; i++) { int16_t v = pdmBuf[i]; sum += v; if (v < mn) mn = v; if (v > mx) mx = v; }
  return sum / 512;
}
static void probePdmMic() {
  NRF_P1->PIN_CNF[10] = (GPIO_PIN_CNF_DIR_Output << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_DRIVE_H0H1 << GPIO_PIN_CNF_DRIVE_Pos);
  NRF_P1->OUTSET = 1UL << 10;                  // mic power (Sense)
  delay(80);
  sd_clock_hfclk_request(); uint32_t run = 0, t0 = millis(); while (!run && millis() - t0 < 50) sd_clock_hfclk_is_running(&run);
  int16_t mn1, mx1, mn2, mx2;
  long down = pdmMean(false, mn1, mx1);
  long up = pdmMean(true, mn2, mx2);
  NRF_P1->OUTCLR = 1UL << 10;
  NRF_P0->PIN_CNF[16] = (GPIO_PIN_CNF_DIR_Input << GPIO_PIN_CNF_DIR_Pos) | (GPIO_PIN_CNF_INPUT_Disconnect << GPIO_PIN_CNF_INPUT_Pos);
  sd_clock_hfclk_release();
  Serial.println("---- HARDWARE CHECK: built-in PDM microphone (Sense only) ----");
  Serial.printf("  data pin pulled DOWN: mean %ld (min %d max %d)\r\n", down, mn1, mx1);
  Serial.printf("  data pin pulled UP:   mean %ld (min %d max %d)\r\n", up, mn2, mx2);
  bool followsPull = (down < -5000 && up > 5000) || (down > 5000 && up < -5000);
  bool mic = !followsPull && labs(down) < 6000 && labs(up) < 6000;
  Serial.printf("  RESULT: %s\r\n", mic ? "PDM MIC FOUND (Sense board)" :
                followsPull ? "no microphone: the data pin just follows the pull resistor (empty pad, plain XIAO)" :
                "no working microphone signal");
}

static void printStats() {
  BLEConnection* c = connected ? Bluefruit.Connection(connHandle) : nullptr;
  float secs = (millis() - micMeasureStart) / 1000.0f;
  Serial.printf("imu=%d ", hasImu);
  Serial.printf("conn=%d mtu=%d stream=%d play=%d spkMode=%d bat=%d%% chg=%d vol=%d gain=%d\n",
                connected, c ? c->getMtu() : 0, streaming, playing, speakerMode,
                batteryPct, charging, volume, (int)micGain);
  if (streaming && secs > 1)
    Serial.printf("  mic: rate=%ld Hz ring=%lu overflow=%lu sent=%lu fail=%lu peakL=%ld peakR=%ld fault=%d\n",
                  (long)((micFrames - micMeasureFrames) / secs), micRing.count(), micOverflow, pktSent, pktFail,
                  (long)lvlPeakL, (long)lvlPeakR, micFault);
  Serial.printf("  spk: ring=%lu underrun=%lu overflow=%lu\n", spkRing.count(), spkUnderrun, spkOverflow);
  lvlPeakL = lvlPeakR = 0;
}

void loop() {
  uint32_t now = millis();
  if (wantStart) {
    wantStart = false;
    startStream(); askOwnsStream = false;      // the recording owns the stream now
    awaitingAckSince = 0; buzzStart();
  }
  if (wantStop) {
    wantStop = false;
    if (!askActive) stopStream(); else askOwnsStream = true;   // don't cut a question short
    if (connected || awaitingAckSince) buzzStop();
    awaitingAckSince = 0;
  }
  if (ringing && (int32_t)(now - ringNext) >= 0) {       // call / reminder: buzz-buzz ... buzz-buzz
    vibrate({400, 200, 400}); ringNext = now + 2000;
  }
  if (wantListen) {                                      // follow-up question: mic on, one soft tick
    wantListen = false;
    if (!streaming) { askOwnsStream = true; startStream(); }
    buzzTick();
  }
  if (wantUnlisten) {
    wantUnlisten = false;
    if (askOwnsStream && !appStreaming && !askActive) stopStream();
    askOwnsStream = false;
  }
  if (askStopAt && (int32_t)(now - askStopAt) >= 0) {
    askStopAt = 0;
    if (askOwnsStream && !appStreaming && !askActive) stopStream();
    askOwnsStream = false;
  }
  if (powerOffRequested) powerOff();
  if (awaitingAckSince && now - awaitingAckSince > 2500) { awaitingAckSince = 0; buzzFail(); }

  sendAudio();
  toneLoop();
  speakerLoop();
  buttonLoop();
  vibLoop();
  ledLoop();

  // Mic fault: a channel that only returns 0 / -1 for a whole second.
  if (streaming && now >= nextFault) {
    nextFault = now + 1000;
    if (framesForFault > 8000) {
      bool deadL = stuckL > framesForFault * 9 / 10, deadR = stuckR > framesForFault * 9 / 10;
      bool f = deadL != deadR || (deadL && deadR);
      if (f != micFault) { micFault = f; pushStatus(); }
      stuckL = stuckR = framesForFault = 0;
    }
  }
  if (now >= nextBattery) {
    nextBattery = now + 20000;
    charging = (NRF_P0->IN & (1UL << P_CHG)) == 0;
    updateBattery();
    pushStatus();
    protectBattery();
  }
  if (Serial && now >= nextStats) {
    nextStats = now + 2000;
    if (Serial.available()) {
      char k = Serial.read();
      if (k == 'c') playNotes(CHIME, sizeof(CHIME) / sizeof(Note));
      if (k == 'm') { if (streaming) wantStop = true; else wantStart = true; }
      if (k == 'v') batteryTest();
      if (k == 'i') { hasImu = probeImu(true); if (!streaming) probePdmMic(); pushStatus(true); }
    }
    printStats();
  }
  delay(streaming || playing ? 2 : 10);
}
