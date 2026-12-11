# Echo Pod firmware (v5)

The Echo Pod is a small Bluetooth LE microphone and speaker: Seeed XIAO nRF52840, 2× INMP441 mics, a button, a
vibration motor, and a PAM8403 amplifier driving one 28 mm 8 Ω speaker (Pod #2). The phone does all the
thinking; the pod streams what she says and plays what the app answers.

| Path | What |
|---|---|
| `echo_pod/echo_pod.ino` | The firmware. Same Bluetooth protocol as v4, so Mera Hisaab and Echo Notes both work with it. |
| `tools/flash.sh` | Builds and flashes it over USB-C (finds the pod's COM port by itself). |
| `tools/pod_bench.py` | Laptop test bench over Bluetooth: `status`, `record 10 out.wav`, `chime`, `volume 50`, `app 60`. |

Hardware build, wiring and the hardware test sketch live in `G:\PROJECTS\my ai\hardware\` (`echo_pod_build_steps.md`,
`echo_pod_full_wiring.svg`, `firmware/echo_pod_test/`).

## Flash

One-time setup: Arduino IDE 2 with the board package **"Seeed nRF52 Boards"** (not "mbed-enabled"), board
**Seeed XIAO nRF52840**. Then plug the pod in by USB-C and, in Git Bash:

```
bash firmware/tools/flash.sh            # finds the pod (USB vendor 2886) and flashes it
bash firmware/tools/flash.sh COM10      # or name the port
bash firmware/tools/flash.sh --build    # compile only
```

If it can't find the board, double-tap the tiny RST button (the orange LED pulses) and run it again.
**v6 (2026-12-11): battery protection.** Pod #2 ran flat overnight (3.16 V) while the phone kept it connected, and then
needed USB to start. Now:
- at 10 % the pod gives 3 short buzzes, once;
- below 3.45 V, for about a minute and with no USB, it switches itself off: 3 red flashes and one short buzz;
- pressed while still empty, it switches straight back off.

The app also keeps the idle Bluetooth link on Android's low-power setting (~100–125 ms instead of ~50 ms), and uses the
fast link only while audio flows.

Serial monitor at 115200 prints a status line every 2 s (`conn`, `mtu`, `stream`, `play`, `bat`, `vol`).
Type `c` for the chime, `m` to toggle the mic stream without a phone, `v` for the battery reading test.

## Using the pod with Mera Hisaab

| On the pod | What happens |
|---|---|
| **Hold and speak**, let go | The words go into the diary, exactly as if spoken to the phone. |
| **Press once** | It listens (1 buzz) and stops by itself when she has finished speaking (2 buzzes). Press again to stop early. |
| **App asks a question** ("Sahi hai?") | If she last spoke through the pod, the pod listens for the answer by itself (one soft tick). |
| **Press twice** | Hear the last answer again. |
| **Press while it talks** (or hold) | It stops talking at once. Holding starts a new question. |
| **Press three times** | Replies on the pod speaker on (beep) / off (buzz). The app's switch follows. |
| **Hold 15 s** | Off (2 long buzzes). Press to switch on. |
| 1 long buzz | The phone didn't answer (app closed or Bluetooth off). |

In the app: **Menu → Echo Pod**. Scan, tap the pod, allow "Nearby devices" and the microphone. It reconnects by
itself after that. The same screen has **Speak replies on the pod**, the **volume** and a **test sound**.

How the app handles pod audio (all in `android/.../echo/` and `src/native/pod.ts`):
- **Logged in:** the recording goes back to the app, which sends it to Sarvam through our server, like the phone
  mic. This works on every Android version. Before, Android 12 phones (vivo 1915, Redmi Note 9 Pro Max) couldn't
  turn pod audio into words once logged in.
- **Own Sarvam key / not logged in:** as before (Sarvam directly, then the phone's recogniser on Android 13+).
- **Replies on the pod:** the natural Sarvam voice is converted to 16 kHz and streamed to the pod. The phone's own
  voice is rendered to a file and streamed the same way. Both are high-passed, lifted to about -10 dBFS and
  soft-limited for the small speaker. Pauses are gated, so the background isn't lifted into hiss. If the pod can't
  start a clip, the phone plays it.

## What changed in v5 (2026-12-10)

1. **No false "phone didn't answer" buzz.** Mera Hisaab answers a click with "listen" (0x19). v4 only counted
   0x01 / 0x02 as an answer, so every click ended with the long fail buzz 2.5 s later. (The app now also answers a
   click with 0x01 / 0x02.)
2. **Interrupt by holding:** holding the button while the pod talks stops the speaker and starts listening.
3. **No click when the speaker starts or stops:** the PWM line ramps between 0 V and mid-scale over 32 ms. It
   used to jump, which the amplifier played as a pop. The amplifier switches off only after the ramp.
4. **Default volume 70** for the 28 mm speaker: 100% is about 0.35 W, under its 0.5 W rating. The app sets the
   volume on every connect (saved in the app, default 70).

Checked on 2026-12-10 (Pod #2, USB + battery): compiles (138 KB flash, 55% RAM), flashed over USB, advertises as
"Echo Pod 33ED", reports firmware 5 / volume 70 over Bluetooth, and streams 3.0 s of 16 kHz mic audio on "listen"
with 0 lost packets (MTU 247).

## Bluetooth protocol (unchanged since v4)

Service `e5c0a000-6f2b-4a8c-9d4e-0c1a2b3c4d5e`:

| Char | Use |
|---|---|
| `a001` AUDIO notify | `[seq u16][codec u8][payload]`. Codec 2 = IMA-ADPCM block `[pred i16][index u8][nibbles]`, 16 kHz mono. |
| `a002` CONTROL write | 0x01/0x02 mic on/off, 0x03 bookmark ack, 0x10/0x11 speaker mode off/on, 0x12 chime, 0x13 find, 0x14 buzz, 0x15 stop playback, 0x16 start failed, 0x17/0x18 ring on/off, 0x19/0x1A listen on/off, 0x20 `<vol>`, 0x21 `<gain>`, 0x30 power off |
| `a003` STATUS read/notify | `[battery %][flags][firmware][volume]`. Flags: 1 charging, 2 streaming, 4 low battery, 8 mic fault, 16 speaker mode, 32 playing. |
| `a004` EVENT notify | `[code][counter]`: 1 click, 2 double, 3 triple (speaker mode), 4 hold start, 5 hold end, 6 pressed while talking. |
| `a005` SPEAKER write-no-response | `[seq u16][codec u8][payload]`. Codec 2 as above, 0 = PCM16. 0xFE = end of clip, 0xFD = cancel. |

## Known limits

- **Speaker hiss** (Pod #2): heard with the hardware-test sketch, the same on battery as on USB. v5 already uses
  noise-shaped PWM (it moves most of the hiss above hearing) and gates the pauses on the phone side. If some is
  left, the hardware fix is to move the bottom ends of R3 and C2 from the GND hub to the amplifier's **5V−** pad,
  so the audio input shares the amplifier's switched ground (see `my ai/hardware/echo_pod_build_steps.md` step 9).
- **MIC-B** read lower than MIC-A in the hardware test. Check that its sound hole isn't covered.
- Bluetooth LE only (no phone calls through the pod). One phone app at a time: close Echo Notes, or forget the pod
  there, before using it with Mera Hisaab.
