# Mera Hisaab · मेरा हिसाब

**🔗 Live demo: https://gaganraip29.github.io/Inkless/** (Chrome recommended; allow the microphone) · Requires **Node 20+** to build locally (see `.nvmrc`), or just use Docker.

**A voice-first work diary for domestic workers.** After each job, the worker says one short sentence in Hindi, Hinglish, Marathi, Kannada, Tamil, Telugu or English. The app keeps a dated record of work, leave, advances and extra tasks for each household. On payday she asks *"Sharma ji ka kitna hua?"*, hears the total read aloud, and sends the employer a clear summary on WhatsApp.

**New in December:**

* **For five kinds of work.** At sign-up she picks one: Fees & rent, House work, Repair work, Shop / business or Income diary. The screens then show only what that work needs: monthly fees, houses and salary, jobs, a credit book, or spending. Another kind of work gets its own profile.
* **Screen text in 11 languages.** Bengali, Gujarati, Punjabi, Malayalam and Odia were added as screen-only languages. They are machine-made and **need a native-speaker review**.
* **An optional account and online backup.** Log in with Google or a phone number and a PIN. Nothing is uploaded until she taps **Back up now**; the backup is kept in Mumbai and holds every profile, and **Restore backup** brings it to a new phone. Server guide: **[docs/server-setup.md](docs/server-setup.md)**. Without it, the app works exactly as before, with no keys.
* **Send on WhatsApp in two taps.** On a house, tenant or student page, "Send" opens WhatsApp in that person's chat with the month's record already typed; she only taps Send. The number is asked once (typed, or picked from the phone's contacts) and saved. WhatsApp never lets an app press Send itself.

**Also new in the Android app:**

* **Continue with Google**, next to the phone number and PIN. Setup: [Google sign-in](#google-sign-in-android).
* **English** can be chosen under "You will mostly speak in".
* **Income diary** keeps what each payment was for, answer questions about one kind of spending only, and count money received separately.
* **Fees & rent** files money paid out as spending, and entries can be deleted.
* **Shop / business** lists the items on a bill with quantity and price, and answers questions about items, prices and totals.

The live demo above is built from `main`, so it may not include these yet.

## Screenshots

From the Android app, using test entries.

<table>
<tr>
<td align="center" width="20%"><img src="docs/screens/app/01-language.jpg" width="180" alt="Choose languages"><br><sub>Choose languages</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/02-sign-in.jpg" width="180" alt="Google or phone and PIN"><br><sub>Google or phone and PIN</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/03-kind-of-work.jpg" width="180" alt="Pick the work"><br><sub>Pick the work</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/04-profiles.jpg" width="180" alt="One profile per work"><br><sub>One profile per work</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/05-expenses-today.jpg" width="180" alt="Today's spending"><br><sub>Today's spending</sub></td>
</tr>
<tr>
<td align="center" width="20%"><img src="docs/screens/app/06-confirm-entry.jpg" width="180" alt="Confirm before saving"><br><sub>Confirm before saving</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/07-expenses-list.jpg" width="180" alt="Spending by heading"><br><sub>Spending by heading</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/08-fees-and-rent.jpg" width="180" alt="Fees & rent"><br><sub>Fees & rent</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/09-shop-bill.jpg" width="180" alt="A customer's bill"><br><sub>A customer's bill</sub></td>
<td align="center" width="20%"><img src="docs/screens/app/10-repair-customers.jpg" width="180" alt="Repair customers"><br><sub>Repair customers</sub></td>
</tr>
</table>

> Team **Inkless** · *India Runs on Voice* (Scaler × Wispr Flow), Round 2
> **Pitch deck (28 slides, with app screenshots): [docs/Mera-Hisaab-Pitch-Deck.pdf](docs/Mera-Hisaab-Pitch-Deck.pdf)** · full pitch text: **[PITCH.md](PITCH.md)** · how to test: **[TESTING.md](TESTING.md)** · the product requirements are in **[docs/PRD.pdf](docs/PRD.pdf)** · the build notes are in **[BUILD_LOG.md](BUILD_LOG.md)**

```
🗣️  "Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila."
🔊  "Sharma ji — jhaadu, bartan, paanch sau rupaye advance. Sahi hai?"
🗣️  "Nahi, teen sau."
🔊  "Sharma ji — jhaadu, bartan, teen sau rupaye advance. Sahi hai?"
🗣️  "Haan."
✅  "Likh liya."                      ← saved on the phone; nothing goes to a server
...
🗣️  "Sharma ji ka kitna hua?"
💰  "Sharma ji, November: 27 din kaam, 3 chutti, 500 advance, 200 extra. Aapka hisaab: ₹2,600."
📤  Share → Sharma ji gets the summary on WhatsApp, in English, Hindi, Marathi, Kannada, Tamil or Telugu.
```


## 📱 Android app (Play Store) + Echo Pod

The same app is also a native Android app (Capacitor), with Android's own speech recognition and voices, plus a **Scan for Echo Pod** button. The Echo Pod is a Bluetooth LE microphone: hold its button, speak, and let go, and the sentence goes into the diary in any of the six languages.
Build, test and publish: **[android/PLAY_STORE.md](android/PLAY_STORE.md)** · one command: `powershell -ExecutionPolicy Bypass -File android\build-release.ps1`

---

## 1. Run it (no keys, no env vars, nothing to configure)

**Verify everything in one command:** `bash scripts/verify.sh` (or `powershell -ExecutionPolicy Bypass -File scripts/verify.ps1` on Windows). See [TESTING.md](TESTING.md).

![screens](docs/screens/2-readback-correction.jpg)

### Docker (recommended for automated evaluation)

```bash
docker build -t mera-hisaab .
docker run --rm -p 8080:8080 mera-hisaab
# open http://localhost:8080
```

or `docker compose up --build`.

* The image is built in two stages: Node 20 builds the static PWA, then **nginx-alpine** serves it. Node is not in the runtime image.
* **Speed:** the app bundle builds in about 3 s. A cached rebuild takes about 14 s. The container goes from `docker run` to serving requests in about **0.75 s** warm (1.4 s on the very first start, measured including Docker's own overhead). It has a health endpoint at `/healthz`.
* The image needs **no API keys and no environment variables**, at build time or at run time.
* To run the whole test suite in Docker: `docker build -f Dockerfile.test -t mera-hisaab-test .` (this runs the type-check plus the unit tests).

### Node

```bash
npm install && npm run dev      # http://localhost:5173  (the PRD's "keyless start" check)
npm test                        # the unit tests, including the 30-sentence test set
npm run build && npm run preview  # production build on http://localhost:8080
```

Speech recognition needs **Chrome**, either on Android or on desktop, served from `localhost` or `https`. In browsers without speech recognition, every flow still works through the **⌨️ type** box. The type box calls the same dialogue engine as the mic.

---

## 2. A 3-minute guide for evaluators (human or AI)

**Don't read Hindi?** Choose **English** as the screen language (first screen, or Menu → Screen language). English then applies to everything: the screen, the microphone (Indian English) and the spoken replies. Choosing **Hinglish/हिंदी** or **मराठी** does the same in that language. Each household also has its own employer-summary language. Switching language keeps any unsaved draft.


| Step | What to do | What you should see |
|---|---|---|
| 1 | Open `/`, tap **हिंदी**, pick a screen language, optionally **🔊 Test voice**, then **Start** | Home asks for her first real household (by voice or by hand). **🧪 Try a demo** adds three sample households in a separate, labelled DEMO section that never mixes with real balances. |
| 2 | Tap the 🎤 mic and say, or tap **⌨️ Likh kar** and type: `Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila` | The read-back: *"Sharma ji — jhaadu, bartan, paanch sau rupaye advance. Sahi hai?"* It is spoken aloud, and ✓ / ✗ buttons appear. |
| 3 | Say or type `nahi, teen sau` | The entry is read back again with **teen sau** (300). |
| 4 | Say or type `haan` | ✅ *"Likh liya."* Two entries are written to IndexedDB: a work entry (jhaadu, bartan) and a ₹300 advance. |
| 5 | Say or type `Mehra ji ke yahan bartan ho gaya` | *"'mehra' nahi mila. Kaunse ghar? Gupta, Sharma ya Verma?"* Answer `Verma`, then `ho`. |
| 6 | Say or type `Sharma ji ka kitna hua?` | The spoken payday answer: days worked, leave, advances, extras, and the amount owed. |
| 7 | Tap the **Sharma ji** card | You get the payday card, the formula, the employer summary (choose English, हिंदी or मराठी), **📤 Share (WhatsApp)**, and the full history. Each entry can be edited or deleted, keeps its edit history, and stores the raw transcript. |
| 8 | Reload the page or close the tab | Everything is still there. Storage is IndexedDB, with no login. |
| 9 | Open **`/#/bench`** | The parser test bench runs the **30-sentence test set** live in the browser and shows **30 / 30**. You can type any sentence and see the extracted JSON. |
| 10 | On a household page tap **＋ Salary received** | Due, received and balance sit together at the top; partial payments add up and an overpayment is shown as "received more than due". **Change pay or leave terms** asks from which month they apply; earlier months keep their figures. |

The example chips under **💡 Aise boliye** run each PRD sentence with one tap.

Stable `data-testid` hooks for automated checks: `mic`, `type-input`, `screen-lang`, `mute`, `draft-card`, `draft-amount`, `draft-type`, `draft-house`, `confirm`, `correct`, `hear-again`, `voice-status`, `notice`, `conversation-log`, `turn-me`, `turn-app`, `confirm-bar`, `household-<id>`, `quick-advance-<id>`, `quick-amount-<id>`, `payday-card`, `owed`, `received`, `balance`, `add-payment`, `summary`, `entry-row`, `test-voice-btn`, `export`, `restore-file`, `bench-score`, `bench-input`, `bench-json`. See [docs/IMPROVEMENTS.md](docs/IMPROVEMENTS.md) for the v2 changes.

---

## 3. What is built: PRD traceability

Every P0 requirement is implemented and has a test or a visible check. The P1 rows are also built.

| ID | Requirement | Priority | Status | Where |
|---|---|---|---|---|
| FR-01 | Household profiles: name, monthly pay, agreed tasks, allowed leave, employer's language. Three demo households on first run, all editable. | P0 | ✅ | `src/lib/seed.ts`, `src/components/Settings.tsx` |
| FR-02 | Add a household by voice: *"Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti"* | P1 | ✅ | `parser.ts › parseAddHousehold`, tested |
| FR-03 | One-tap voice capture, live transcript, stops after ~2 s of silence or a second tap | P0 | ✅ | `src/lib/speech.ts › listen` |
| FR-04 | Log work: *"Sharma ji, jhaadu-bartan ho gaya"* saves a work entry for today with both tasks | P0 | ✅ | tested |
| FR-05 | Log leave: *"Aaj Verma ji ke yahan chutti"* | P0 | ✅ | tested |
| FR-06 | Log an advance: *"Sharma ji, paanch sau advance mila"* saves 500 | P0 | ✅ | tested |
| FR-07 | Log an extra: *"Gupta ji ke yahan party ka kaam, do sau extra"* saves 200 | P0 | ✅ | tested |
| FR-08 | Dates from speech: aaj, kal (yesterday when logging), parson, weekday names, "15 tarikh"; no date word means today | P0 | ✅ | `src/lib/dates.ts`, tested |
| FR-09 | Read-back and voice confirm: saved only after haan / ho / sahi; "nahi" opens a correction | P0 | ✅ | `useConversation.ts`, `phrases.ts › readBack` |
| FR-10 | Spoken correction: *"Nahi, teen sau"* changes the amount, *"nahi, Verma ji"* changes the household, then a fresh read-back | P0 | ✅ | `parser.ts › applyCorrection`, tested |
| FR-11 | Unclear household: a spoken question that lists the saved households | P0 | ✅ | `phrases.ts › askHousehold`, tested |
| FR-12 | Payday question: *"Sharma ji ka kitna hua?"* speaks days, leave, advances, extras and amount owed | P0 | ✅ | `payday.ts`, `phrases.ts › paydayPhrase` |
| FR-13 | Employer summary: one tap opens WhatsApp or the share sheet, in the employer's language | P0 | ✅ | `phrases.ts › employerSummary`, `HouseholdPage.tsx` |
| FR-14 | On-device storage that survives a reload, closing the browser and airplane mode, with no account | P0 | ✅ | `src/lib/db.ts` (Dexie / IndexedDB), service worker |
| FR-15 | Keyless mode: every P0 row works from a fresh clone with no environment variables | P0 | ✅ | `.env.example` lists optional keys only |
| FR-16 | Keep what was said: each entry stores the raw transcript | P1 | ✅ | `Entry.raw_text` (never edited); tap an entry to see it |
| FR-17 | History per household: list with icons; edit or delete any entry | P1 | ✅ | `HouseholdPage.tsx`; edits append to `history[]`, deletes are soft |
| FR-18 | Daily recap: *"Aaj kahan kaam kiya?"* | P1 | ✅ | `phrases.ts › todayPhrase` |
| FR-19 | Better accuracy with keys: Sarvam speech-to-text plus an LLM parser; the app behaves the same without keys | P1 | ✅ | `src/lib/upgrades.ts` |
| FR-20 | Install as an app (PWA), opens without the browser bar | P1 | ✅ | `public/manifest.webmanifest`, `public/sw.js` |
| FR-21 | Offline voice queue | P2 | ⏳ later | — |
| FR-22 | Month close | P2 | ➖ partly | the month switcher lets you view any month; formal archiving comes later |
| FR-23 | App lock (PIN) | P2 | ⏳ later | — |
| New | Kinds of work: 5 at sign-up, each with its own screen layout (salary, fees, jobs, credit book, spending) | — | ✅ | `src/lib/categories.ts`, `src/v4/Work.tsx`, `src/v4/Today.tsx` |
| New | 11 screen languages: the 6 full ones plus Bengali, Gujarati, Punjabi, Malayalam and Odia (screen only) | — | ✅ needs native review | `src/lib/extraLang.ts`, `src/lib/i18n-extra/` |
| New | Optional account (Google, or phone + PIN) and a private online backup she asks for, with Sarvam through the server | — | ✅ built and connected to a Supabase project | `supabase/`, `src/lib/cloud.ts`, `src/lib/cloudBackup.ts`, [docs/server-setup.md](docs/server-setup.md) |

**Non-functional requirements**

* **Keyless start:** `npm install && npm run dev` and `docker run` both work with no keys.
* **Honest offline wording:** the app says *"entries are saved on your phone"*. It does not say "works offline", because browser speech recognition may need a connection.
* **Privacy:** by default there is no backend. Nothing leaves the phone except two things: the speech audio that goes to the recogniser, and the summary she chooses to share. If the optional server is set up and she makes an account, a copy of her diary is kept in Mumbai only when she taps **Back up now**. Row Level Security means only her account can read it, and **Delete my account** removes it.
* **Performance:** the rule-based parser runs locally in under 1 ms, so the read-back starts as soon as she stops speaking.
* **Devices:** the layout works at 360 px wide.
* **Accessibility:** the mic button is 132 px. Text is at least 18 px. Every state has an icon, a colour and a tone. The core flow needs no reading.
* **Reliability:** an entry is written the moment it is confirmed.
* **Audit:** each entry keeps its raw transcript, and edits keep their history.

---

## 4. How a sentence is understood (the keyless parser)

The parser is in `src/lib/parser.ts`. It is pure TypeScript with no network calls, and it takes under 1 ms per sentence.

1. **Normalise.** Lower-case the text. Convert Devanagari digits (`५००`) to ASCII. Fold nukta and chandrabindu variants (`ड़→ड`, `ँ→ं`). Split `₹500`, `500rs` and `2k`. Turn punctuation, including the danda, into spaces.
2. **Match the household.** Strip honorifics (ji, didi, kaku, madam, tai, saheb, जी, काकू, ताई…). Then fuzzy-match each word against the saved spellings **in both scripts**:
   * exact match;
   * prefix match, which handles Marathi suffixes such as `वर्मांकडे` and `गुप्ते काकूंकडून`, and glued forms such as `sharmaji`;
   * Levenshtein similarity of at least 0.75 on a transliterated Latin skeleton, which handles `varma → Verma` and `शर्मा ↔ sharma`.
3. **Pick the intent** from keyword sets stored in both scripts: *ho gaya / kiya / झालं → work*, *chutti / सुट्टी / रजा → leave*, *advance / udhaar / उचल → advance*, *extra / jyada / जास्त → extra*, *kitna / किती / hisaab → total*, *kahan / कुठे → today's recap*. A sentence can carry two meanings. For example, *"jhaadu-bartan ho gaya, paanch sau advance mila"* is saved as a work entry plus an advance.
4. **Read the amount** from digits or number words. Hindi numbers 1–99 are covered in both scripts. Multipliers include sau, hazaar and lakh, and the Marathi शंभर and the `-शे` compounds (पाचशे = 500). Fractions include dedh (1.5), dhai (2.5), saadhe (+½), sawa (+¼) and paune (−¼), plus their Marathi forms दीड, अडीच and साडे.
5. **Resolve the date:** aaj, kal (yesterday when logging), parson/परवा, weekday names (most recent), and *"15 tarikh"*. No date word means today.
6. **Decide the next step.** If every required field is found, read the entry back. If one field is missing, ask only for that field, e.g. *"Kaunse ghar?"*, *"Kitne rupaye?"* or *"Kaam, chutti, advance ya extra?"*. If the sentence is still unclear, use the optional LLM fallback when a key is set. Otherwise ask her to repeat.

**Persona swap without code changes:** all persona-specific words live in `src/vocab/domestic.ts`. `src/vocab/garage.ts` shows a garage-mechanic persona, and a unit test parses *"Ravi ji ki gaadi ka puncture aur oil ho gaya"* through the **same** parser.

## 5. The payday rule (`src/lib/payday.ts`, one pure function, unit-tested)

```
owed            = monthly pay − advances + extras − leave deduction
leave deduction = max(0, leave days − allowed leave) × round(monthly pay / working days per month)
```

* The deduction applies **only if `deduct_leave` is set** for that household. By default, leave is shown and nothing is deducted.
* Amounts are whole rupees. Only **confirmed** entries count. Unconfirmed entries are shown separately.
* PRD worked example: ₹3,000 a month, 30 days, 2 leave days allowed, 3 taken, ₹500 advance, ₹200 extra. That gives a deduction of ₹100, so **₹2,600 owed**. This exact case is a unit test.
* The app always presents the result as *"your record"*, never as a legal entitlement.

## 6. Architecture

```
┌──────────────────────── Phone (Chrome / installed PWA) ────────────────────────┐
│  🎤 Web Speech API (hi-IN / mr-IN)  ──or──  Sarvam STT (optional key)          │
│            │ transcript                                                         │
│            ▼                                                                    │
│  useConversation (dialogue state machine)                                       │
│   ├─ parser.ts  (keyless rules: household · intent · amount · date · tasks)     │
│   │     └─ Sarvam LLM fallback only when unsure (same key, same JSON shape)     │
│   ├─ phrases.ts (read-back, questions, payday answer, employer summary)         │
│   └─ payday.ts  (pure function)                                                  │
│            │                                   ▲                                │
│            ▼                                   │                                │
│  🔊 speechSynthesis + tones          IndexedDB via Dexie (worker · households · │
│                                       entries with raw_text + edit history)     │
│  📤 Web Share API / wa.me link  →  employer's WhatsApp                          │
└─────────────────────────────────────────────────────────────────────────────────┘
          By default: no backend, no account, nothing stored on a server.
```

**Optional server** ([docs/server-setup.md](docs/server-setup.md)): Supabase in Mumbai, with three parts:

* a phone + PIN account (the `pin-auth` function);
* a private backup she asks for (one row per account in the `backups` table under Row Level Security, `src/lib/cloudBackup.ts`). Create it once with `supabase/migrations/20261214000000_backups.sql`. The earlier automatic copy (`records`) is no longer written to, and is read only when there is no backup yet;
* a Sarvam proxy, so the Sarvam key stays on the server (the `sarvam` function, with a daily limit per person).

The phone stays the main copy.

### Google sign-in (Android)

The button shows only in the Android app, and only when the server settings and `VITE_GOOGLE_WEB_CLIENT_ID` are in the build.

1. In Google Cloud, create a **Web application** OAuth client, and an **Android** OAuth client in the same project for the package `com.inkless.merahisaab` with the SHA-1 of the key that signs the APK.
2. In Supabase, turn on the **Google** provider with the Web client ID and secret. The secret goes only there.
3. Run `supabase/migrations/20261213000000_google_only_signups.sql`, then enable it under **Authentication → Auth Hooks → Before User Created**.
4. Only then turn **Allow new users to sign up** on. Without the hook, anyone with the public key could create e-mail accounts.
5. Add `VITE_GOOGLE_WEB_CLIENT_ID=` (the Web client ID) to `.env`, next to the two Supabase values, and build the app again.

`supabase/config.toml` still has sign-ups turned off, so pushing that config to the project would likely break a first Google sign-in.

| Layer | Default (no key) | Optional upgrade |
|---|---|---|
| App shell | Vite + React 18 + TypeScript PWA | — |
| Speech in | Browser Web Speech API, `hi-IN` / `mr-IN` / `en-IN` | Sarvam **`saaras:v4`**, its newest and most accurate speech-to-text, told to expect the household names (keyterms). Key entered in Settings, stored on that phone only |
| Understanding | Rule-based parser with a bilingual lexicon | Sarvam **`sarvam-105b-conversations`** (same Sarvam key, JSON mode, ~0.3 s, ~₹0.006 a sentence), used only when the rules are unsure. Claude Opus 5.5 is used instead only if an Anthropic key is saved and no Sarvam key |
| Speech out | `speechSynthesis`, auto-selecting the most natural **female** voice on the device for the language she spoke (no key); tones when none exists | Sarvam **`bulbul:v4-flash`** neural voice (same key), Ishita (female) in Hindi, Marathi and English; Chaitra in Kannada, Kavitha in Telugu, and Gokul (male: Sarvam lists no female Tamil voice for this model) in Tamil |
| Storage | IndexedDB through Dexie | — |
| Share | Web Share API, or a `wa.me` link | — |
| Hosting | Any static host; Docker image with nginx | — |

### Project layout

```
src/
  lib/
    normalize.ts   script folding, transliteration, fuzzy similarity
    lexicon.ts     bilingual keyword sets (Latin + Devanagari)
    numbers.ts     number words → amounts; amounts → spoken words
    dates.ts       aaj/kal/parson/weekday/tarikh → ISO dates; month names
    parser.ts      the keyless parser, corrections, single-field answers
    payday.ts      the payday pure function
    phrases.ts     everything the app says (screen text + Devanagari speech), employer summary
    speech.ts      recognition (2 s silence auto-stop), TTS, tones, vibration
    upgrades.ts    optional Sarvam speech-to-text, voice and LLM fallback (Claude if no Sarvam key)
    voicecache.ts  Sarvam voice replies kept on the phone (a repeated sentence is not paid for again)
    db.ts          Dexie schema, first run, history-keeping edits, export
    seed.ts        demo households + optional sample month
    testset.ts     the 30-sentence test set (shared by tests and /#/bench)
  vocab/           persona vocabularies (domestic, garage)
  components/      Onboarding, Home (mic + dialogue), HouseholdPage, Settings, TestBench
  useConversation.ts  the voice dialogue state machine
```

## 7. Tests

`npm test` runs **1137 tests** (Node 20+): 1134 pass and 3 are skipped. Highlights:

* All **30** sentences in the test set, across three groups: Hinglish in Latin script, Hindi in Devanagari (the output of Chrome's `hi-IN` recogniser), and Marathi. The PRD's demo target is 25 of 30; the parser gets **30 / 30**.
* 22 number-word cases (dedh sau, saadhe teen hazaar, पाचशे, अडीच हजार, ₹1,500, ५००, 2k…).
* Dates, yes/no words in all three forms, corrections (amount, household, date, a bare "nahi"), and the unclear-household path.
* The read-back template, adding a household by voice, and the persona-swap test.
* Payday: the PRD worked example, the no-deduction default, unconfirmed entries, deleted entries and other months, per-day rounding, and two entries on the same day.
* The English employer summary, checked against the PRD's example text.
* v2: playback states with a fake speech engine (never-started speech is a failure, start-without-end, engine error, missing voice, mute and replay interrupting, a slow cloud reply never speaking over a newer turn, a hung cloud request falling back); duplicate confirmation and storage errors (one draft saves once); salary payments (partial, excess, corrected); pay terms per month (a December raise leaves November intact); backup export/restore (no keys, idempotent, rollback on failure, v1 files) and the v1 → v2 database migration.

**Currently failing** (13 December): the four browser scripts in `scripts/` (`test-agent`, `test-diary`, `test-login-voice`, `test-v4`) each stop part-way, and Android `lintDebug` reports 3 errors in the Echo Pod code.

### Test lab: measuring accuracy with real voices

For the team testing the app on phones: **⚙️ Settings → Advanced → 🧪 Test lab** (or `#/lab`). It lives in its own on-device database and is never part of the diary, its backups, the demo or the payday totals.

* **Test mode** (off by default; a red TEST bar shows while on) logs every voice turn: the recording, which engine heard it and what it heard, what the app put on screen and said, how long each step took, and whether the draft was saved, corrected or cancelled.
* **Review each turn:** play the recording, mark *heard right?* and *understood right?*, type what was really said (word error rate is computed, and the rule parser checks whether the meaning still matched), add a note.
* **Re-run** a recording through another engine: Sarvam (with a key), and in the Android app the Android recognizer or its on-device (offline) model. "Run" does it for every recording in the list, so engines can be compared on the same voices.
* **Reading script:** paste sentences (or load the Hindi / Marathi / English samples); each new spoken sentence is stored with its line as the expected words, so accuracy is measured without typing.
* **Import** WhatsApp voice notes or phone recordings (or a ZIP of them) to test against; a file named with the words said gets them as the expected text.
* **Export** everything as one ZIP: `trials.csv` (opens in Excel / Google Sheets), `trials.json`, `households.json` and `audio/`. In the Android app it opens the share sheet. The ZIP can be imported again on another device or laptop.
* **While testing** the engine can be forced (phone only / Sarvam), the AI model switched off (rules only) and the end-of-sentence pause changed. These apply only while test mode is on.

Where audio comes from: Sarvam turns (the clip that was uploaded), the Echo Pod (the 16 kHz audio it sent), and in the Android app on Android 13+ the phone mic (the app records the mic and feeds the same sound to the same recognizer). On a desktop browser a side recorder runs next to Chrome's recognizer; Android Chrome cannot do that, so the website on a phone records only Sarvam turns.

## 8. Optional keys (quality upgrades only)

Enter keys in **⚙️ Settings → Advanced → Optional cloud speech**. They are stored only on that phone and are never put in a backup file. Keys are **not** read from `VITE_*` build variables any more: anything read at build time is baked into the public JavaScript bundle, so a shared team key would leak to every visitor. For development only, `npm run dev` uses `SARVAM_API_KEY` from a git-ignored `.env` file; `vite build` (website, APK) never includes it.

What leaves the phone when a key is set: with Sarvam, each spoken turn's audio clip plus the household names (speech-to-text), each reply's text (voice), and sentences the rules could not read plus household names (understanding); with only an Anthropic key, those sentences go to Anthropic instead.

**Cloud mode (Settings → Cloud mode, also in the Test lab):** with a Sarvam key the app runs in one of two modes.

| | ⚡ Best (default; for real use and for judges) | 💰 Low cost (for testing) |
|---|---|---|
| Speech-to-text | Sarvam **realtime** stream: words appear while she speaks, the final text arrives ~0.3 s after she stops (end of sentence after 0.7 s quiet) | One upload after 2 s quiet, silence cut |
| Voice | Sarvam `bulbul:v4-flash`, kept on the phone after the first time | The phone's own voice (free) |
| Understanding | Rules, and Sarvam's LLM double-checks any sentence that is not crystal clear (unsure, long, several names or amounts — often someone else talking) | Rules; the LLM only when the rules cannot read it |
| Sarvam cost per entry | ~₹0.10 | ~₹0.05 |

If the realtime connection fails, the same recording is sent the ordinary way, so the turn is not lost.

**When someone else talks** (family, the employer, a TV): nothing is saved without her "haan" to the read-back. A yes, no or "chhodo" buried in other talk is not taken as an answer (only a short answer, or one at the start, counts); after a long stretch of other talk the app asks "just say haan", and a second time it leaves the entry on screen, unsaved, for the ✓ button. "Ruko" / "ek minute" / "थांबा" pauses the app without losing anything. In Best mode Sarvam's LLM is told to use only her own words about her work and ignore the rest ("Mehta madam ke yahan jhaadu pocha ho gaya — arre suno, do sau ka doodh le aana" → work at Mehta madam, no ₹200).

**Sarvam cost (pay-as-you-go, Dec 2026, before GST):** speech-to-text ₹0.49/min billed per second, voice ₹2 per 1,000 characters, `sarvam-105b-conversations` ₹10 / ₹25 per million tokens in / out. To keep it low the app cuts the silence before and after each recording (the 2 s end-of-sentence pause is not sent) and keeps every spoken reply on the phone as a small MP3, so "Likh liya.", the greeting and daily repeats are paid for once. Without keys, Chrome's own recogniser is used, which sends audio to Google.

**Team-funded cloud speech** needs a backend that holds the provider key and forwards audio and text. This is now in the repository as the `sarvam` server function ([docs/server-setup.md](docs/server-setup.md)). A logged-in phone with no key of its own uses it automatically, up to `SARVAM_DAILY_LIMIT` calls a day. The keyless release still does not depend on it. Realtime listening still needs a key on the phone.

Without keys, the app behaves exactly the same, minus the upgrade. If an upgrade call fails (network, quota, refusal), the app falls back silently to the keyless path.

## 9. Known limits, stated plainly

* **Speech recognition is done by the browser.** Chrome may send audio to a server-based service, so voice input may need a connection. Entries are always stored and readable offline.
* **Marathi task words and number words** are covered for common forms. A native speaker still needs to review them.
* **Kannada, Tamil and Telugu** (added Dec 2026): screen text, spoken replies, task words, number words, dates and
  language-switch phrases were written without a native speaker. Each language needs a native-speaker review
  before workers rely on it. Tests: `src/lib/southern.test.ts`.
* **Southern-language voices offline:** the phone needs a Kannada / Tamil / Telugu voice installed in its
  text-to-speech engine (Google TTS includes them; Settings → Text-to-speech → Install voice data). A Hindi voice
  cannot read these scripts, so without one the app shows the text and plays a tone.
* **Read-back voice:** many phones have a Hindi TTS voice, and fewer have Marathi. When Marathi is missing, the app uses a Hindi voice to read the Devanagari text. When no Indic voice exists at all, the app shows the text and plays a tone.
* **Payday figures are the worker's record.** The app does not rule on who is right.
* **Bengali, Gujarati, Punjabi, Malayalam and Odia** (added 9 Dec) are screen text only: the app does not listen or speak in them. The words were machine-made and need a native-speaker review. A line not translated yet shows in English.
* **The optional server has had only light testing on a live project.** Google sign-in has been used on a phone, and signed-out requests are refused; the whole account, sync and delete flow has not been tested end to end. **The PIN log-in does not prove she owns the phone number**: that needs an SMS code. See [docs/server-setup.md §6](docs/server-setup.md).
* The **interviews and the pilot** described in the pitch are plans and hypotheses. They are not results.

---

Made by Team Inkless for *India Runs on Voice*, Round 2.
