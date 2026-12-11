# Test guide: Mera Hisaab app + Echo Pod

Everything to check the phone app, the pod hardware and the voice understanding, and to collect real recordings
for accuracy numbers. Start at **1** on a new laptop or phone; jump to **4** for a quick check before a demo.

| What | Where |
|---|---|
| One-shot check of phone, app, login, pod and recordings | `python scripts/app_check.py` |
| The agent: does it understand free sentences? | `python scripts/app_check.py --agent` (sentences in `scripts/agent_sentences.txt`) |
| Keep every voice recording (field testing) | `python scripts/app_check.py --test-mode on`, or Settings → Test lab |
| Recordings → accuracy numbers for the slides | `python scripts/field_report.py <export.zip or folder>` |
| Pod hardware over Bluetooth from the laptop | `python firmware/tools/pod_bench.py status` |
| Pod firmware build / flash | `bash firmware/tools/flash.sh` (see `firmware/README.md`) |
| Unit tests (no phone) | `npx vitest run`, `cd android && ./gradlew testDebugUnitTest` |

---

## 1. Set up once

**Laptop**
1. Node 20, JDK 21, Android SDK (`docs/TEAMMATE-SETUP.md`), Python 3 with `pip install websocket-client bleak numpy`.
2. `.env.local` in the repo root with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (never commit it).
3. Build and install the app: `npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`, then
   `adb install -r android/app/build/outputs/apk/debug/app-debug.apk` (`-r` keeps the phone's diary).

**Phone**
1. Developer options → **USB debugging** on. Connect by USB and tap **Allow** on the phone.
2. Open Mera Hisaab, log in with the phone number + PIN (Sarvam voice and the agent need the login).
3. **vivo / Oppo / Xiaomi / Realme:** these stop apps in the background to save battery. Without this the pod
   stops working a minute after the screen goes off:
   - vivo: Settings → Battery → Background power consumption management → Mera Hisaab → **Allow**
     (some models: i Manager → App manager → Autostart → Mera Hisaab on).
   - Xiaomi / Redmi: Settings → Apps → Mera Hisaab → Battery saver → **No restrictions**, and Autostart on.
   - All phones: in the recent-apps screen, long-press Mera Hisaab → **Lock**.
4. Close **Echo Notes** (or forget the pod there): only one app can hold the pod.

**Pod**
1. Charge it (USB-C). Press the button once to switch it on (it buzzes).
2. Firmware must be **5**: `python scripts/app_check.py` shows it once connected. Flash with
   `bash firmware/tools/flash.sh` if it is older.

---

## 2. Pod hardware (laptop, no phone needed)

The phone app must not be connected to the pod for these (close the app, or Echo Pod → Disconnect).

```
python firmware/tools/pod_bench.py status        # name, battery, firmware 5, volume
python firmware/tools/pod_bench.py chime         # you hear a 3-note chime
python firmware/tools/pod_bench.py record 5 mic.wav   # speak for 5 s; play mic.wav: your voice, clear, no gaps
python firmware/tools/pod_bench.py volume 70     # set the speaker volume (10-100)
```

Over USB serial (115200), the pod prints a status line every 2 s: `conn`, `mtu`, `stream`, `play`, `bat`, `vol`,
and `spk: ring underrun overflow`. After playing a reply, `overflow` should not grow (the phone sends audio too fast
if it does). Type `c` for a chime, `m` to stream the mic without a phone.

| Check | Pass |
|---|---|
| Button: 1 press | 1 buzz (listening). Speak, stop: 2 buzzes (got it) |
| Hold 15 s | 2 long buzzes, off. Press: on again |
| Speaker | Chime clear, no crackle at start/end. Hiss in silence: note it (known on Pod #2, fix in `firmware/README.md`) |
| Mic | `record` WAV: speech clear from 30 cm |
| Battery | `status` shows %, "charging" when on USB |

---

## 3. App + pod together (phone)

Open **Menu → Echo Pod**. First time: **Scan**, allow "Nearby devices" and the microphone, tap **Echo Pod XXXX**.
A notification "Echo Pod connected" appears: it keeps the pod working with the phone in your pocket.

| # | Do | Pass |
|---|---|---|
| 3.1 | **Test sound** | Chime from the pod |
| 3.2 | Volume slider to 50, Test sound again | Quieter |
| 3.3 | **Hold** the pod button, say "Ramesh ne 500 rupaye udhaar liye", let go | App shows Ramesh ₹500 udhaar and asks "Sahi hai?" **from the pod speaker** |
| 3.4 | Answer "haan" without touching anything | Pod listens by itself (soft tick), the entry is saved |
| 3.5 | **Press once**, say "dawai pe 200 kharch kiye", stop talking | 2 buzzes when you stop; the app reads it back |
| 3.6 | **Press twice** | The last answer is played again |
| 3.7 | While the pod is talking, **press once** | It stops at once |
| 3.8 | Press once and say nothing | After ~6 s it stops by itself; no error, no reply cut off |
| 3.9 | Press **three times** | Beep: replies on the pod off / on (the app's switch follows) |
| 3.10 | Lock the phone, put it in a pocket for 2 minutes, then hold the pod button and speak | It still works (no long "phone didn't answer" buzz). If not: step 1, phone item 3 |
| 3.11 | Walk away (>10 m) and back | The app reconnects by itself |

---

## 4. Quick check before a demo (2 minutes)

```
python scripts/app_check.py --pod
```
Phone, app version, permissions, login, internet, pod (battery, firmware, volume), test mode, and the pod plays a
chime then beeps. It ends with `ALL GOOD` or lists what to fix.

---

## 5. The agent: does it understand what people say?

```
python scripts/app_check.py --test-mode on     # once (the hook below only exists in test mode)
python scripts/app_check.py --agent
```
Types each sentence of `scripts/agent_sentences.txt` into the app on the phone (voice muted) and checks what the app
made of it. Nothing is saved: every entry it opens is cancelled. About one Sarvam call per sentence.

**Whole conversations** (ask, answer, correct, "how much"): `python scripts/app_check.py --scenarios` replays
`scripts/agent_scenarios.txt` in the app's **demo diary** (it really saves there; open the demo first). Add
`--no-model` to test the offline rules with no Sarvam calls. Each run picks fresh names. Every real failure gets a
conversation there (see `docs/AGENT-DESIGN.md`).

**Surprise questions** ("did Abhishek give extra?", "who has not paid rent?", "what did I write yesterday?",
remarks like "but only 2800 was due"): `python scripts/app_check.py --think` asks the real model about two sample
diaries (never hers), with the same facts sheet the app builds, and checks each answer's amounts. That's about 75
Sarvam calls, roughly ₹3. `--think "Abhishek|Ramesh"` runs only sentences containing those words. Add each new
field failure to `THINK` in `src/lib/agentEval.ts`.

Add the sentences people actually say (the ones that went wrong in the field first). Format:
`what she says => pieces that must appear in the app's reading`, for example
`Rushikesh ko mujhe 2000 aur dena hai => credit Rushikesh; charged=2000`.

Fixed on 2026-12-11 (all pass on the vivo):
- "Sharma ji ka record banao", "Ramesh ka khata kholo", "Sunita ko add karo / jodo", "naya grahak Mohan",
  "शर्मा जी का रिकॉर्ड बनाओ" → add that person (it used to say "didn't catch that").
- "Rushikesh ko mujhe 2000 aur dena hai" → Rushikesh owes **you** ₹2000 (it used to be read as you owe him).
  The person named first with "ko" is the one who pays; "Mujhe Rushikesh ko 2000 dena hai" = you pay him.
- "Hi, how are you?", "thank you", "tum kya kar sakti ho?" → a friendly answer / what to say (it used to search the
  records and say "No matching record").

---

## 6. Field recordings → accuracy numbers for the presentation

**On the phone, before going out**
1. `python scripts/app_check.py --test-mode on` (or Settings → **Test lab** → Test mode on, Keep recordings on).
   A red "Test recording" bar shows while it is on. Every voice turn (phone mic or pod) is kept with its recording,
   what the app heard, what it did, and the result.
2. Optional, for a clean accuracy number: Test lab → **Reading script**, paste sentences for people to read
   (one per line). Each spoken turn then gets "what was really said" filled in automatically.
3. Tell each person the recording is kept for testing and ask if that is OK.

**With people**
- Let them speak naturally ("apna hisaab boliye"), with the phone mic or the pod. Free speech is the honest test;
  the reading script gives exact word accuracy.
- Note anything odd on paper with the time.

**Back at the laptop**
1. Phone by USB:
   ```
   python scripts/app_check.py --pull field-2026-12-11
   ```
   (or Test lab → **Export** on the phone → share the ZIP to the laptop.)
2. Report:
   ```
   python scripts/field_report.py field-2026-12-11
   ```
   Writes `report.md` (tables you can paste into slides) and `labels.csv`.
3. For word accuracy of free speech: open `labels.csv` in Excel, listen to each `audio_file`, and fill `expected`
   with what was really said: copy the `heard` text and correct only the wrong words, in the same script
   (Hindi comes back in Devanagari). Typed in Latin letters it still works, compared by sound, which is
   approximate; the report says how many turns that was. Put `yes`/`no` in `understood_ok`, save, then
   ```
   python scripts/field_report.py field-2026-12-11 --labels field-2026-12-11/labels.csv
   ```

The report gives, by engine (phone mic / pod) and language: **word accuracy**, exact sentences, how many turns were
saved / corrected / not understood, and the median speed. Section 4 lists the biggest misses.

Recordings are people's voices: keep the folder private and delete it when the testing is done. Turn test mode off
afterwards: `python scripts/app_check.py --test-mode off`.

---

## 7. Known limits

- **Pod speaker hiss** (Pod #2): hardware; the fix is in `firmware/README.md`.
- **MIC-B weaker** than MIC-A on Pod #2: check its sound hole.
- **Translations** of the new replies (greeting, thanks, help) and the pod screen in Marathi, Kannada, Tamil and Telugu
  need a native speaker's check.
- **Sarvam calls** (voice, agent) need the login and internet. Offline, the rules still read the common sentences,
  including "X ka record banao" and "X ko mujhe … dena hai".
