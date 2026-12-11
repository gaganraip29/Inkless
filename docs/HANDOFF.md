# Hand-over: continue Mera Hisaab in a new Claude session

*Updated 9 Dec 2026, evening (first written 8 Dec). Paste the prompt at the bottom into the new session.*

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

## Done on 9 Dec (the commit that carries this update)

- **Front UI cleaned up, and 16 kinds of work.** At onboarding she picks her work (PG rent, house help, tuition, school van, gym, garage, kirana, electrician, laundry, personal expenses…). The 16 kinds map to 5 engines (salary, fees, jobs, credit, spend), and the screens show only what those need. Code: `src/lib/categories.ts`, `src/v4/Work.tsx`, `src/components/Onboarding.tsx`.
- **11 screen languages.** Bengali, Gujarati, Punjabi, Malayalam and Odia were added as screen-only languages (`src/lib/i18n-extra/*.ts`, 334 lines each, loaded lazily by `src/lib/extraLang.ts`). They are machine-made and **need a native-speaker review**.
- **Account, login and online copy (Supabase, Mumbai).** Guide: `docs/server-setup.md`.
  - Live project ref `wwjnthlkdlqwkeidnxdi` (ap-south-1). The migration is applied, and sign-ups and email confirmation are off.
  - Functions: `pin-auth` (phone + 6-digit PIN; lockout after 5 wrong PINs), `sarvam` (proxy, 300 calls per person per day), `sarvam-rt` (live listening relay, see below) and `delete-account`.
  - Server secrets are set: `PIN_PEPPER`, `PIN_ADMIN_SECRET`, `SARVAM_API_KEY`, `SARVAM_API_KEY_2` (a backup key, tried when the first is refused) and `SARVAM_DAILY_LIMIT`. They live in the git-ignored `supabase/.env`.
  - The app's public URL and anon key are in the git-ignored `.env.local`.
  - Sync is phone-first: pull, then push, the phone wins, every 60 s while logged in (`src/lib/sync.ts`).
- **Sarvam through the server.** A logged-in phone without its own key uses the server's key (`CLOUD_KEY` in `src/lib/cloud.ts`).
  - **`sarvam-rt`** (`supabase/functions/sarvam-rt/index.ts`, deployed with `--no-verify-jwt`) relays Sarvam's realtime stream. The app sends the login token in the WebSocket subprotocol (`["mh-relay", "jwt.<token>"]`).
  - The function checks the token with the auth server, takes one call from the daily limit, and caps each session at 30 s.
  - Before the relay, logged-in turns were about 1.5 s slower (record, wait 2 s, upload). The relay was measured live: it opens in 0.55 s, and the final text arrives 0.93 s after the speech ends.
  - Echo Pod when logged in: the native side hands the pod recording back to the app (`podSpeech` phase `audio`), and the app sends it to Sarvam through the server like the phone mic's audio. This works on Android 12, where the phone recogniser can't take pod audio.
- **Echo Pod (Dec 10).** Firmware v5 and the build/flash steps are in `firmware/` (see `firmware/README.md`). Pod #2 has one 28 mm speaker; the hardware notes are in `G:\PROJECTS\my ai\hardware\`.
  - Replies play on the pod speaker when "Speak replies on the pod" is on (default): Sarvam clips via `setPodSink` in `src/lib/speech.ts`, and the phone voice natively in `EchoPlugin.speakOnPod`.
  - After a pod turn, the app's follow-up question is answered through the pod (`src/lib/podLink.ts`, hands-free with end-of-speech detection in `PodAudio.Vad`).
  - Buttons: press = listen until she stops, double = hear again, press while talking = stop, triple = speaker on/off.
  - `PodKeepAlive` (a connected-device service, "Echo Pod connected" notification) keeps the app alive while the pod is connected. vivo's battery manager stopped the app about a minute after the screen went off; on vivo/Xiaomi also allow background use (docs/TEST-GUIDE.md, step 1). With the screen off the processor sleeps between events (a 1 s timer in the page fired after 7 s), so `EchoPlugin.stayAwake` holds a partial wake lock during a pod turn: from the press, through the words and the reply on the pod, ending at most a minute after the last pod activity. Also, with the screen off Android tells the web view its window is hidden, and after ~2 minutes the page stopped all its timers (pod presses reached the page but stalled until unlock: the "delayed bursts" seen in testing). While a pod is paired, `EchoPlugin.handleOnStop` tells the web view its window is still visible; measured on the vivo, 6 minutes screen-off: 72/72 heartbeats, longest gap 5 s, a 0.5 s timer fired in 500 ms.
- **Agent fixes (Dec 11).** "X ka record / khata banao", "X ko add karo / jodo" add a person (`addRequest` in `src/lib/agent.ts`, also without the model). "X ko mujhe N dena hai" = X owes her (`oweDirection` / `fixDirection`: the first one named with "ko" pays). Greetings, thanks and "what can you do" get an answer (`greetingOf` in `src/lib/commands.ts`, `nothing_to_do` greeting / help).
- **Agent design and reliability process:** `docs/AGENT-DESIGN.md` (what failed on 2026-12-11 and why; one test per root cause; `--scenarios` replays whole conversations on the phone).
- **The agent thinks over her diary (v2):** each sentence goes to Sarvam with a facts sheet (`src/lib/facts.ts`): every payment with its date, due / paid / extra / still due, udhaar, what she owes, the last week by day. A new `answer` action replies to any question or remark. The app checks every amount against the facts, re-plans a statement of new money as a record (`src/lib/decide.ts`), warns when the same money was already written today, and reads payments back against what was due. Test: `python scripts/app_check.py --think`.
- **Testing from the laptop:** `scripts/app_check.py` (phone, app, pod, agent sentences, test mode, pulling recordings) and `scripts/field_report.py` (accuracy report from Test lab recordings). Guide: `docs/TEST-GUIDE.md`. The check uses `window.__mhTest`, which exists only while test mode is on.
- **Send on WhatsApp in two taps** (`src/lib/whatsapp.ts`, `WaNumberForm` in `src/v4/HousePage.tsx`).
  - The person's number is asked once (typed, or **Pick from contacts**) and saved as `Household.wa`. After that, one tap opens WhatsApp in their chat with the month's record typed in.
  - Native methods `openWhatsApp` and `pickContact` are in `EchoPlugin.kt`, with `<queries>` for `com.whatsapp`, `com.whatsapp.w4b` and the contact picker. No contacts permission is needed.
- **The spoken language is sticky** (`src/lib/spokenLang.ts`). Once she speaks Kannada, Tamil or Telugu, English loanwords, names, numbers or "ok" never switch the reply to English. Only a clearly different sentence switches it. Every reply now uses the one language chosen per turn (`heardRef`), so the old per-reply `languageOf()` re-guess is gone from `useConversation.ts`. Kannada/Tamil/Telugu yes/no words in Latin letters ("houdu", "illa", "aama", "avunu"…) are recognised.
- **Tests:** 796 pass. Two live tests are skipped unless `LIVE_CLOUD=1`; each creates and deletes a throwaway account and spends a few paise:
  - `src/lib/cloud.live.test.ts`: signup, sync, new-phone restore, Sarvam via the server, delete.
  - `src/lib/relay.live.test.ts`: the live-stream relay. Run it with `NODE_OPTIONS=--experimental-websocket`.

  `scripts/test-v4.mjs`: 297 browser checks pass.

## Later on 9 Dec: the app understands free sentences (agent)

Teammates reported: "someone took money and will pay later" was not saved (the app asked "price or received?"); "I chose Kannada but it answers in Hinglish"; "only works properly with a Sarvam key". Fixes:

- **Agent** (`src/lib/agent.ts`): with a key or a login, every new sentence goes first to Sarvam chat (`sarvam-105b-conversations`, tool calling, 7 s limit).
  - The model picks from 12 tools: `credit_given`, `money_received`, `i_owe`, `i_paid`, `job_done`, `work_day`, `add_person`, `ask_money`, `ask_day`, `send_whatsapp`, `open_page`, `nothing_to_do`.
  - The prompt carries her people, balances, today, the open draft and the last 6 lines.
  - The app checks every argument (`readAction`), maps it to its own records (`planSteps`), reads it back in her language from fixed templates, and saves only on "yes". The model never does sums and never writes the reply.
  - Two facts in one sentence are queued and read back one by one. "nahi, 450" corrects the open draft.
  - When the model fails or is offline, the rules run as before.
- **Credit book** ("udhaar"): someone takes goods or money → a credit row (`ServiceJob` with charged = credit, received = paid back).
  - Read-back and balance phrases are in `src/lib/replies/credit.ts`. The card says "Credit given (they owe you)", and credit and job cards now have the Yes button.
  - **Without the model**, `src/lib/creditRules.ts` reads clear credit sentences in six languages ("Ramesh ne 500 udhaar liya", "Ramesh pe 500 baaki", "Suresh owes me 500", "ರಮೇಶ್ 500 ಸಾಲ ತೆಗೆದುಕೊಂಡರು", "Ramesh ne 200 lauta diye"). It leaves alone her own udhaar, advances and lists of jobs.
- **Language:**
  - Settings has a new switch, **"Always answer in this language"** (`src/lib/replyLang.ts`). It is off by default: replies still follow the language she speaks.
  - Short Hinglish ("Suresh ne 400 liye") now switches back from Kannada; two Hindi grammar words are enough.
- "Send to Sharma ji on WhatsApp" by voice opens the person's page and starts the send. Pages opened by the agent are announced, not cut off.
- **Tests:** 815 pass.
  - `src/lib/agent.test.ts` and `src/lib/creditRules.test.ts`.
  - `scripts/test-agent.mjs`: the whole conversation in headless Chrome with recorded model answers, at no cost. It covers credit, paid back, "who owes me", two at once, Kannada, a correction, a new house, WhatsApp, the model failing, and the language switch.
  - `src/lib/agent.live.test.ts` (38 sentences in 7 languages against real Sarvam, ≥ 90 % right; needs `LIVE_CLOUD=1`, about ₹1–2). Run on 9 Dec: 36/38 right, median 0.38 s, slowest 1.8 s. The two misses (a question without the name) were then fixed in the app, but not re-run live.
- **Not verified:** the agent on the phone (the build is installed on the vivo, not yet tried).

## 10 Dec, after the teammates' first test with login

Server log (read-only) showed their first 9 minutes had no Sarvam voice requests: the phone's voice, then Sarvam's after a page change. Fixed:

- **Voice right after login:** the reply voice is chosen again when she logs in or out (`App.tsx`, `signedIn`). Checked by `scripts/test-login-voice.mjs` (fake server, no account made). It fails without the fix.
- **"save it" / "likh do" save:** new yes-words in every language (`lexicon.ts`), and "mat likho" / "don't save" cancel. Before, the rules read "save it" as "add a house called It", and the agent read the entry back again.
- **The agent** has `yes_save` and `no_cancel` (14 tools). The same entry proposed again is saved on a yes-word, never read back twice.
- **A short yes / no keeps the language** (and so the voice): "save it" no longer switches a Hindi or Kannada conversation to English.
- **Tests:** 817 unit; `scripts/test-agent.mjs` and `scripts/test-v4.mjs` (297) pass.

## Earlier (8 Dec)

Six full languages and the redesign (`src/v4/*`), offline improvements (Android offline listening, saved Sarvam clips, "Save for offline"), the offline voice benchmark (`docs/offline-voice-benchmark.md`), and the hackathon research (`docs/hackathon/`). The customer top 10 is in `customer-segments.md`. The user has not chosen a target segment yet.

## Open items

- **Translations:** native-speaker review for kn/ta/te and the five new screen languages (Kannada first).
- **Not yet verified on a phone:**
  - a real spoken turn through the relay (timing). It was tested from the PC with Sarvam's own voice.
  - WhatsApp send to a real number, and saving a number. Only a dummy number and a cancelled contact picker were tested on the phone.
- **Phone voice start is slow** (measured on the vivo 1915): 0.6–3.4 s before the first word. `Speaker.kt` re-reads all 473 TTS voices before every sentence (about 0.3–0.5 s), and switching languages reloads the voice. The fix: cache the voice list and the chosen voice per language. The Kannada phone voice isn't downloaded on that phone.
- **Security housekeeping:**
  - Two Sarvam keys were pasted in a chat on 9 Dec. Rotate both at Sarvam after the finale, then update `supabase/.env` and run `npx supabase secrets set --env-file supabase/.env`.
  - Make sure `PIN_PEPPER` and `PIN_ADMIN_SECRET` are backed up in a password manager. If the pepper is lost, nobody can log in.
- **Pending decision:** the user asked to "start fresh" on the phone. Clearing the app's data deletes its diary (1 house, 3 entries), and it was not done.
- **Older:**
  - the Redmi's microphone heard nothing on 8 Dec (likely blocked or faulty hardware); not re-checked, as testing moved to the vivo;
  - the classic layout's large-text overflow at 360 px is flaky; it was there before this work.

## Toolchain (Windows PC)

The Claude session may run as Windows user **flow2**, which cannot read user **User**'s nvm Node or SDK home. What works as flow2:

- **Node 20 (portable):** `export PATH="/c/Users/flow2/tools/node20/node-v20.20.2-win-x64:$PATH"`. In PowerShell: `$env:Path = "C:\Users\flow2\tools\node20\node-v20.20.2-win-x64;" + $env:Path`.
- **Git:** `git -c "safe.directory=G:/PROJECTS/mera hisab" …` (the repo is owned by User).
- **Checks:** `npx tsc --noEmit -p .` and `npx vitest run`. For browser scripts, run `node --experimental-websocket scripts/test-v4.mjs` with `V4_SCREENS` set to a scratch folder.
- **Supabase CLI:** `npx supabase …`, already linked. `db push` needs `--remote`. Changes to the live project need `--yes` in agent runs, and only after the user agrees.
- **Android build as flow2:**
  - A copy of the needed SDK parts is at `C:\Users\flow2\tools\android-sdk`: build-tools 35, platform 36 and platform-tools with adb. flow2 can also read User's SDK, but Gradle fails there with AccessDenied.
  - flow2's `~/.android/debug.keystore` is a copy of User's debug key, so updates install over the app on the phone and keep its data. flow2's own key is `debug.keystore.flow2-own`.
  - `android/local.properties` belongs to User. Point it at the copy only for the build, then put it back:
  ```
  npm run build && npx cap sync android
  cd android && echo 'sdk.dir=C:/Users/flow2/tools/android-sdk' > local.properties
  JAVA_HOME="/c/Program Files/Java/jdk-21" ./gradlew assembleDebug
  printf 'sdk.dir=C\\:\\\\Users\\\\User\\\\AppData\\\\Local\\\\Android\\\\Sdk\n' > local.properties   # restore
  ```
  - If Gradle still uses the old SDK path, run `./gradlew --stop` first.
- **Phone:** `/c/Users/flow2/tools/android-sdk/platform-tools/adb.exe install -r android/app/build/outputs/apk/debug/app-debug.apk`. The current test phone is a vivo 1915 (Android 12) with WhatsApp.
  - To inspect the app's web view: `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` (the pid comes from `adb shell pidof com.inkless.merahisaab`), then use Chrome DevTools Protocol.
  - Don't drive the app while the user has another app in front: background web views pause, and it is their phone.
- **Release build (Play Store):** `android\build-release.ps1`, run by the user in their own account. The keystore is theirs.
- **Benchmark Python:** `G:/voicebench/venv/Scripts/python`, with `PYTHONIOENCODING=utf-8`.

## Rules to keep

- **Secrets:**
  - Never read, print or commit secrets. `.env` (with `SARVAM_API_KEY`), `supabase/.env` (server secrets) and `.env.local` are gitignored. The Sarvam key must never go into a build: only `npm run dev` injects it.
  - The user types database passwords, `PIN_PEPPER`, `PIN_ADMIN_SECRET` and Sarvam keys themselves, never into the chat. Upload server secrets with `secrets set --env-file` without printing them.
  - Never put the service-role or secret key in the app or `.env.local`.
  - Never type the user's real Sarvam key into the app.
  - Never handle the keystore password.
- **Privacy:** don't put the user's email or personal details in public files or web requests.
- **Ask first:**
  - before spending Sarvam credits;
  - before driving apps on the phone;
  - before commits and pushes.
- **Phone screenshots:** don't take any while the user is using the phone.
- **Translations:** tell the user they need a native-speaker review.
- **Customer segments file:** only add, never remove.
- **Microphone work on the Redmi** was dropped by the user; don't pick it up unless asked.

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
> Current state and what I want next (deadline 13 Dec):
> 1. **The agent:** try credit sentences on my phone ("Ramesh ne 500 udhaar liya, baad mein dega").
> 2. **Check on my phone:** a spoken Kannada turn through the new live relay (words should appear while I speak), and "Send on WhatsApp" to a real number. Then fix the slow phone voice start (cache the TTS voices in `Speaker.kt`).
> 3. **Hackathon:** help me pick the target customer segment from `customer-segments.md`, then work through the top-10 "things to do to win" in `win-plan.md`: pitch, demo script (account, kinds of work, 11 languages, WhatsApp send, live Sarvam), proof wall, Q&A prep and the deck update.
> 4. **Housekeeping:** rotate the two Sarvam keys after the finale; get native-speaker reviews of the translations.
>
> Rules: never read or print secrets (`.env`, keystore); ask before spending Sarvam credits, driving apps on my phone, committing or pushing; remind me that translations need a native-speaker review. Keep a short task list and tell me plainly what is verified and what isn't.
