# Mera Hisaab for Android: build, test and publish on Google Play

Everything needed to put **Mera Hisaab** on the Play Store, plus the **Echo Pod** (Bluetooth LE microphone) support.

## 1. What this app is made of (and why)

| Part | Choice | Why |
|---|---|---|
| App shell | **Capacitor 7** (native Android project in `android/`) wrapping the existing React + TypeScript app | Reuses the whole tested app (557 unit tests, the parser, payday maths, three languages). A rewrite in Kotlin or Flutter would throw that away. Capacitor apps ship to Play as a normal App Bundle (AAB). |
| Speech in (phone mic) | Android `SpeechRecognizer`, hi-IN / mr-IN / en-IN, through our native plugin | An Android WebView has **no** Web Speech API, so the browser recogniser the website uses doesn't exist inside an app. |
| Speech out | Android `TextToSpeech`, preferring an offline female voice | The WebView also has **no** `speechSynthesis`. |
| Echo Pod (BLE) | `PodManager.kt`, ported unchanged from the working Echo Notes app (`G:\PROJECTS\my ai\EchoNotes`) | Already proven with the pod firmware: scan, connect, auto-reconnect, IMA-ADPCM audio, button events. |
| Pod audio → text | With the user's Sarvam key: Sarvam **`saaras:v4`** first, the most accurate model for Hindi, Marathi and mixed Indian speech, told to expect the household names. Otherwise (or if that fails) Android's recognizer, fed the pod's 16 kHz audio through a pipe (`EXTRA_AUDIO_SOURCE`, Android 13+): on-device first, then the regular service. | Works in **Hindi, Marathi and English**. The Echo Notes engine (Parakeet) is English-only, so it can't cover Hindi or Marathi. |
| Optional accuracy upgrades (user's own keys) | Sarvam `saaras:v4` (speech-to-text) and `bulbul:v4-flash` (a female Ishita voice in Hindi, Marathi or English); `sarvam-105b-conversations` (same Sarvam key) for the few sentences the rules can't read; Claude Opus 5.5 only if an Anthropic key and no Sarvam key is saved | The newest and most accurate models from each provider as of December 2026. Without keys, everything runs on the phone's own speech services. |
| Target | `targetSdk 36` (Android 16), `minSdk 24` | Play currently requires new apps to target the latest Android level. |

Native code: `android/app/src/main/java/com/inkless/merahisaab/echo/`. The web side of it lives in `src/native/` (`echo.ts`, `speechShims.ts`, `pod.ts`) and `src/components/PodPanel.tsx`.

## 2. Build it

One command (Windows PowerShell, from the repo folder). It runs the tests, builds the web app, copies it into Android, then builds the bundle and an APK:

```powershell
powershell -ExecutionPolicy Bypass -File android\build-release.ps1
```

Outputs:
- `android\app\build\outputs\bundle\release\app-release.aab`: **upload this to Play Console**.
- `android\app\build\outputs\apk\release\app-release.apk`: install this directly on a phone to try it.

The build needs Node 20+, JDK 21 and the Android SDK, all already on this PC.

### Create your upload key (once)

```powershell
powershell -ExecutionPolicy Bypass -File android\make-upload-key.ps1
```

It asks you for a password and writes `android\merahisaab-upload.jks` plus `android\keystore.properties`. Both are git-ignored.

**Back both up somewhere safe**, such as a password manager and a USB drive. Then run `build-release.ps1` again, and the AAB and APK come out signed.

With **Play App Signing**, which is the default, Google keeps the real app-signing key. If the upload key is ever lost, Play support can reset it.

## 3. Try it on a phone before publishing

1. On the phone, turn on USB debugging: Settings → About phone → tap **Build number** 7 times → Developer options → **USB debugging**.
2. Connect the phone by USB and run:
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```
   Alternatively, copy the APK to the phone and open it.
3. In the app, check each of these:
   * **Phone mic:** pick a language, tap **Speak**, and say *"Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila"*.
   * **Voice:** replies should be spoken in the chosen language with a female voice. Settings → Test voice shows which voice was picked.
   * **Echo Pod:**
     1. Switch the pod on.
     2. In the app, tap **Pod off** (top right), or go to Menu → **Echo Pod**.
     3. Tap **Scan for Echo Pod**, allow **Nearby devices**, and tap your pod in the list.
     4. Hold the pod button, speak, and let go. The sentence appears and the app reads it back.
     5. A single click starts listening, and a second click stops it.
   * **Reconnect:** close the app and open it again. The pod reconnects by itself.

**Test lab (for testers).** Settings → Advanced → 🧪 Test lab. Turn on test mode (a red TEST bar appears), use the app, then come back to hear every recording, see what was heard and understood, mark it right or wrong, re-run it through Sarvam, the Android recognizer or the on-device model, and **Export ZIP**, which opens the share sheet (WhatsApp, Drive, Gmail). The phone-mic recording needs Android 13+; if speech recognition misbehaves with test mode on, untick "Record the phone mic too".

**Speech from the pod needs one of these:**
- Android 13 or newer, which most phones from 2022 onwards have. Tested on Android 16: Hindi, Marathi and English sentences recorded in the pod's format came back correctly.
- Or a Sarvam key entered in Settings.

On older phones, the app says so in plain words, and the phone mic still works.

## 4. Publish on Google Play

1. **Developer account.** Create one at https://play.google.com/console. There is a one-time US$25 fee, plus identity verification.

   > **Testing requirement for new accounts.** New *personal* developer accounts must run a **closed test with at least 12 testers for 14 days in a row** before they can publish to production. Start that early. An *organization* account (a registered company) doesn't have this requirement.

2. **Create the app.**
   - Name: **Mera Hisaab**
   - Default language: English (India)
   - Type: App
   - Price: Free
3. **Upload the bundle.** Go to Testing → *Internal testing* (or *Closed testing*) → Create release, then upload `app-release.aab`. For every new upload, raise `versionCode` in `android/app/build.gradle`.
4. **Store listing.** The text is in section 5, and the graphics are in `android/store/`:
   - App icon 512×512: `play-icon-512.png`
   - Feature graphic 1024×500: `feature-graphic-1024x500.png`
   - Phone screenshots (1080×2160): `phone-1-home.png` … `phone-5-overview.png`
5. **App content.** Section 6 has the answers.
6. **Privacy policy URL:** `https://gaganraip29.github.io/Inkless/privacy.html`. The page is in `public/privacy.html`, and it goes live with the website once this branch is merged into `main`.
7. **Roll out.** Internal testing → closed testing (12 testers, 14 days for a new personal account) → production.

## 5. Store listing text

**App name:** Mera Hisaab

**Short description** (80 characters or fewer):
> Voice work diary for domestic workers. Say it in Hindi, Marathi or English.

**Full description:**
> Mera Hisaab is a work diary you speak to. After each house, say one short sentence: "Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila". The app reads it back, and you say "haan" to save it. On payday, ask "Sharma ji ka kitna hua?" and hear exactly what is due: days worked, leave, advances and extra work. Then send a clear summary to your employer on WhatsApp.
>
> • Speak in Hindi, Hinglish, Marathi or English. The app answers out loud in your language.
> • Every entry is read back before it is saved. Correct it by voice: "nahi, teen sau".
> • Your records stay on your phone. No account, no login, no ads.
> • Salary, advances, leave, extra work and money you owe, all in one place.
> • Summaries for your employer in English, Hindi or Marathi.
> • Works with the Echo Pod, a small Bluetooth microphone: hold its button and speak, without taking out your phone.
>
> Mera Hisaab keeps your own record of your work. It is not a legal calculation.

**Category:** Productivity (or Business) · **Tags:** diary, voice, Hindi, Marathi, work record

## 6. App content answers (Play Console → Policy → App content)

| Section | Answer |
|---|---|
| Privacy policy | https://gaganraip29.github.io/Inkless/privacy.html |
| Ads | No ads |
| App access | All features are available without login. No test account is needed. |
| Content rating | Questionnaire category "Utility, productivity". No violence, sexual content or gambling, so the result is "Everyone / 3+". |
| Target audience | 18 and over |
| News app | No |
| Data safety → Data collected | **None.** Diary data is stored only on the device and is not sent to the developer. |
| Data safety → Data shared | **None** by the developer. Speech is processed by the phone's own speech service (Google), under its terms. Optional Sarvam/Anthropic calls happen only with the user's own key; disclose them as "Audio" / "Other user-generated content" processed to provide the feature, not stored by us. |
| Data safety → Test lab | Test-mode recordings stay on the device and are sent only when the user exports and shares the file themselves, so they are not "collected" by the developer. If testers send you exports, treat them as personal data (voices). |
| Data safety → Security | Data is not encrypted in transit by us, because we don't transmit it. Users can delete their data (Settings, or uninstall). |
| Permissions | `RECORD_AUDIO` (speak to the app), `BLUETOOTH_SCAN` with `neverForLocation` and `BLUETOOTH_CONNECT` (Echo Pod). None of these need a special declaration form. |

## 7. Known limits (stated plainly)

* **Real hardware not tested by me.** BLE scanning and connecting were exercised on an emulator, whose Bluetooth service doesn't work. The pod code is the same code that already works in Echo Notes. Test with your pod on a real phone first (section 3).
* **The app must be open** for pod voice input. There is no background service yet.
* **Replies come from the phone's speaker.** Streaming spoken replies to the pod's own speaker (which Echo Notes supports) isn't wired up here yet.
* **Some recognition needs internet.** If the phone lacks an offline speech pack for the language, recognition goes through Google's online service.
