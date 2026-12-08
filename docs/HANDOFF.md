# Hand-over: continue Mera Hisaab in a new Claude session

*Written 8 Dec 2026. Paste the prompt at the bottom into the new session.*

## Where everything is

| What | Where |
|---|---|
| Code (GitHub) | https://github.com/gaganraip29/Inkless, branch **`android-app`** (main is older) |
| Local checkout | `G:\PROJECTS\mera hisab` (Windows 11; use Git Bash or PowerShell) |
| Product overview | `README.md`, `docs/PRD.pdf`, `docs/design-system.md`, `docs/voice-style-guide.md`, `docs/IMPROVEMENTS.md` |
| Hackathon decision log (~60 decisions, alternatives, metrics) | `docs/hackathon/decision-log.md` |
| Hackathon win plan (criteria, 8 judges, pitch, Q&A, top-10 actions) | `docs/hackathon/win-plan.md` |
| Customer profiling (66 segments, scores, top 10, 3 personas, interview scripts) | `docs/hackathon/customer-segments.md` |
| Offline voice benchmark write-up | `docs/offline-voice-benchmark.md` |
| Benchmark scripts, results and listening page (copy) | `bench/voicebench/`. The full workspace with models and audio is at `G:/voicebench`, outside the repo and not on GitHub |
| Listening page (published, private to the owner) | https://claude.ai/artifact/2RMDsYWXJTDPtQv5874F7n. It is also in `bench/voicebench/report/` (serve the folder; `index.html` fetches `data.json`) |

## What the product is

**Mera Hisaab** is a voice-first, offline-capable work-and-pay diary for Indian domestic workers (maids and cooks working in several households).

- **Who uses it and how:** she speaks in Hindi, Marathi, Kannada, Tamil, Telugu or English, e.g. "Sharma ji se ₹300 advance mila" or "Sharma ji ka kitna baaki hai?".
- **What it records:** work done, leave, advances, payments and dues per household.
- **What it answers:** it replies by voice and reads every money entry back before saving.
- **Stack:** React + Vite + TypeScript web app, wrapped with Capacitor as an Android app (`com.inkless.merahisaab`). Data lives on the phone (IndexedDB via Dexie).
- **Native plugin:** "Echo" (`android/.../echo/EchoPlugin.kt`) provides Android speech recognition, TTS, Bluetooth "Echo Pod" and test-lab recording.
- **Online, with a Sarvam key (Settings):**
  - listening: Sarvam `saaras:v4` live stream ("Best" mode), or a single upload ("Low cost" mode);
  - voice: Sarvam `bulbul:v4-flash`;
  - Sarvam chat for sentences the rules cannot read.
- **Offline:** Android's own recogniser (needs the Google offline language pack) and Android TTS. Saved Sarvam clips play offline.
- **Entered in:** the Scaler × Wispr Flow hackathon. Judges: Pratik Poddar (Nexus), Chandra Ranganathan (Moneycontrol), Dhruv Jain (Peak XV), Gajendra Jangid (CARS24), Kaushik Srinivasan (Together Fund), Suhas Motwani (The Product Folks), Kiran Bangalore (Microsoft), Amar Srivastava (Scaler). The win plan says gaps must close before **13 Dec**.

## Done in the last session (all in the commit that carries this file)

- **Six languages**, fully added (en, hi, mr, kn, ta, te). Translations still need a native-speaker review, Kannada first.
- **Redesign** of every screen (`src/v4/*`). Answers come in the language she speaks.
- **Offline improvements:**
  - Android offline listening;
  - saved Sarvam clips play offline;
  - a "Save for offline" button (`src/lib/offlinevoice.ts`);
  - a Settings section "Without internet" (`src/v4/OfflineVoice.tsx`).
- **Offline voice benchmark**, run on a Redmi Note 9 Pro Max (Snapdragon 720G, Android 12). Full numbers are in `docs/offline-voice-benchmark.md`.
  - Speaking:
    - The phone's own Google voice is the clearest and fastest offline voice: CER 0.3–2.3%, RTF 0.12. On this phone only hi, kn and ta voice data are installed; mr and te must be downloaded.
    - Piper is the only open model fast enough on the phone (RTF 0.2).
    - Mithi is clear but slow in the web engine (RTF 2–4.4).
    - MMS is rejected: non-commercial licence, and it skips digits.
    - Numbers and English-letter names cause most offline-voice errors. Convert them to words in the reply's own script first.
  - Listening:
    - IndicConformer is the best offline recogniser. WER: hi 10%, mr 18%, kn 20%, ta 30%, te 20%; 659 MB per language.
    - Sarvam online is better still. On the same 10 clips: hi 2%, mr 13%, kn 12%, ta 33%, te 17%.
    - Whisper (small and turbo) and Dolphin are unusable for these languages.
  - Sarvam spend for the benchmark: about ₹10.17.
- **Research documents:** the hackathon research and the customer profiling (`docs/hackathon/`). The customer top 10:
  1. part-time domestic worker;
  2. part-time cook;
  3. ASHA worker;
  4. home tuition teacher;
  5. domestic-worker unions and NGOs (channel and payer);
  6. full-time live-out domestic worker;
  7. two-wheeler mechanic;
  8. electrician or plumber;
  9. construction daily-wage worker;
  10. small landlord.

  The user has not yet chosen a target segment.
- **Fixes from debugging "the app never replies on the Redmi"** (built and installed on the phone; type check and 742 tests pass):
  - `src/lib/upgrades.ts`: an empty recording (e.g. a quick second tap) is no longer sent to Sarvam, which answered `400 "Audio duration is 0"` and showed "voice service is slow".
  - `src/useConversation.ts`, `src/lib/i18n.ts` and `src/v4/Shell.tsx`: when the phone recogniser reports `language-unavailable` (offline, with the pack not downloaded), a new message `micOfflinePack` appears with a **Download** button.
  - `EchoPlugin.kt` and `AndroidManifest.xml`: `openVoiceSetup("voice-input")` now opens Speech Services by Google's "Add offline languages" screen (`com.google.android.tts/...languagepack.settings.AddLanguagesActivity`), falling back to Android's voice-input settings.

## Open issue: the Redmi's microphone hears nothing

The investigation is done; the user's check is pending. These were measured live through Chrome DevTools on the app's web view (adb forward to `webview_devtools_remote_<pid>`):

- **The app's pipeline works:**
  - the mic opens and audio arrives at 16 kHz;
  - the Sarvam live stream opens in about 0.5 s with the saved key;
  - Sarvam's events (`session.begin`, `vad.speech_start`, `transcript.partial` / `.final`) match what `src/lib/realtime.ts` expects.
- **But while the user talked, there was no voice signal:**
  - the app's mic with filters measured RMS exactly 0;
  - without filters, 0.003 (the noise floor);
  - **Google's own recogniser also returned "no-speech"**.
- **Ruled out:**
  - Android silencing the recording ("not silenced");
  - the mic-mute and sensor-privacy switches (both off);
  - Bluetooth (off) and a headset (only the built-in bottom mic is listed).

  So it is most likely physical: the mic hole next to the USB port is blocked by a case, dust or the cable plug, or the mic is faulty.
- **Next:** the user records a WhatsApp or Sound Recorder voice note.
  - If that is silent: clean the hole, remove the case, or test on another phone.
  - If it works: debug further with the DevTools method above. The helper script and hooks are described in the prompt.
- **Also seen once:** a 10-second stall on a plain web request to api.sarvam.ai from the phone. It was fine later (0.1–0.3 s). The upload timeout is 10 s (`STT_TIMEOUT_MS`).
- **Offline listening on this phone:** the Hindi offline pack for Speech Services by Google is not installed, and `isOnDeviceRecognitionAvailable` is false (Android 12). Download Hindi via the new button, or via Settings → "Listening without internet".

## Toolchain (Windows PC)

- **Node 20:** `export PATH="/c/Users/User/AppData/Roaming/nvm/v20.17.0:$PATH"` (Git Bash).
- **Checks:** `npx tsc --noEmit -p .` and `npx vitest run` (742 tests). The UI QA script is `scripts/test-v4.mjs`.
- **Build the Android debug app:**
  ```
  npm run build && npx cap sync android
  cd android && JAVA_HOME="/c/Program Files/Java/jdk-21" ANDROID_HOME="$LOCALAPPDATA/Android/Sdk" ./gradlew assembleDebug
  ```
- **Install on the phone:** `adb -s fe1f5f97 install -r android/app/build/outputs/apk/debug/app-debug.apk`. adb is at `$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe`. In Git Bash, prefix `MSYS_NO_PATHCONV=1` for `/sdcard` or `/data` paths.
- **Benchmark Python:** `G:/voicebench/venv/Scripts/python`, with `PYTHONIOENCODING=utf-8`.

## Rules to keep

- **Secrets:**
  - Never read, print or commit secrets. `.env` (with `SARVAM_API_KEY`) is gitignored. The key must never go into a build: only `npm run dev` injects it.
  - Never type the user's real Sarvam key into the app.
  - Never handle the keystore password.
- **Privacy:** don't put the user's email or personal details in public files or web requests.
- **Ask first:**
  - before spending Sarvam credits;
  - before driving apps on the phone;
  - before commits and pushes.
- **Phone screenshots:** don't take any while the user is using the phone.
- **Translations:** tell the user they need a native-speaker review.

## Prompt to paste into the new session

> You are continuing work on **Mera Hisaab**, a voice-first, offline-capable Android work-and-pay diary for Indian domestic workers. It is our entry in the Scaler × Wispr Flow hackathon.
>
> The code is at https://github.com/gaganraip29/Inkless, branch `android-app`; the local checkout is `G:\PROJECTS\mera hisab`.
>
> **First read `docs/HANDOFF.md` completely.** It has the full context, the toolchain, the open issues and the rules I want kept. Then read:
> - `README.md`;
> - `docs/hackathon/win-plan.md`;
> - `docs/hackathon/decision-log.md`;
> - `docs/hackathon/customer-segments.md`;
> - `docs/offline-voice-benchmark.md`.
>
> Current state and what I want next:
> 1. **Microphone on my Redmi Note 9 Pro Max:** the app never replies because the phone's microphone delivers silence. Google's own recogniser also hears nothing. I'm checking with a voice note. Help me finish this. If the voice note works, debug the app's web view audio through Chrome DevTools over adb, using the method in HANDOFF.md, and verify the fixes already installed (offline-pack Download button, empty-recording guard).
> 2. **Hackathon:** help me pick the target customer segment from `customer-segments.md`. Then work through the top-10 "things to do to win" in `win-plan.md` before the 13 Dec deadline: pitch, demo script, proof wall of decisions and metrics, Q&A prep, and the deck update.
> 3. **Product follow-ups from the benchmark:**
>    - speak numbers and names as words in each language's script before offline TTS;
>    - prefer the phone's Google voice offline, with Piper as the fallback;
>    - consider IndicConformer for offline listening.
>
> Rules: never read or print secrets (`.env`, keystore); ask before spending Sarvam credits, driving apps on my phone, committing or pushing; remind me that translations need a native-speaker review. Keep a short task list and tell me plainly what is verified and what isn't.
