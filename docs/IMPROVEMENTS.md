# Mera Hisaab v2 — trustworthy voice confirmation and payday

Two questions guided every change:

1. *"Did I record the right amount against the right house?"*
2. *"How much was due, how much did I receive, and what is still pending?"*

Architecture is unchanged (React + TypeScript + Vite, Dexie/IndexedDB, PWA, keyless by default).
Existing records, raw transcripts and edit history are preserved.

## Plan (as carried out)

| Stage | What | Why first |
|---|---|---|
| 1 | Speech playback states, safe confirmation | Replies "appear but can't be heard"; double saves corrupt money records |
| 2 | Salary payments + dated pay terms, DB v2 migration | Question 2 cannot be answered without them |
| 3 | Home / confirmation / household screens, 3 independent languages | Make questions 1–2 answerable at a glance |
| 4 | Offline precache, backup restore, keys out of bundles | Unreliable connection, phone changes |
| 5 | Indexed reads, tests, browser + production checks | Prove it |

## 1. Spoken confirmation

**What was wrong (found by tracing tap → playback → confirm → next mic):**

* `browserSpeak` had a safety timer that resolved **success** after `1500 + 90 ms × length` counted from `speak()` — not from when sound started. On a slow connection the Google network voice can start late; the timer fired "done", `ask()` then opened the microphone, and `startListening()` called `speechSynthesis.cancel()` — cutting the reply off or silencing it entirely. Text was on screen; nothing (or half a sentence) was heard. *On this desktop Chrome the Google हिन्दी voice started in ~480 ms, so the fault is environment-dependent; it is the most likely cause on slow phones, not a confirmed one.*
* With an empty voice list (common on Android at first) a 400 ms timer resolved "failed" while speech might still play.
* Sarvam audio was a separate `Audio` element: `stopSpeaking()` did not stop it, mute did not stop it, and a late cloud response could start speaking over a newer turn. Its fetch had no timeout.
* Confirm was not guarded: a double tap, or a spoken "haan" racing a tap, wrote the draft twice (new random ids each time). "Saved" was shown even if the write failed.
* `listen()` reported an error *and* an empty transcript, so a denied mic re-asked the question.

**Now (`src/lib/speech.ts`, `src/useConversation.ts`, `src/lib/drafts.ts`):**

* Playback returns `finished | timeout | failed | interrupted | muted | unavailable`, plus whether sound **started**. No `onstart` within 3.5 s = **failed**. An `onend` within 250 ms with no start = failed (missing voice). Started-but-no-end = `timeout` (some Android builds). A network voice that never starts is retried once with an offline voice; offline, offline voices are preferred.
* One playback path for browser and Sarvam audio. Every new reply, mute, replay, new recording and navigation calls `stopSpeaking()`, which stops both and bumps a generation counter; stale cloud responses, transcripts and slow parses are dropped. Cloud TTS 7 s, STT 10 s, Claude 8 s/no retries; browser voice is the fallback.
* The microphone opens for an answer **only** if the phone reported the question played. Otherwise the draft stays with big Confirm / Correct, and a message in the screen language ("The voice did not play…", "No voice for your language…", "Voice is off…").
* **🔊 Test voice** (onboarding + Settings) plays one line through the same path and then *asks* "Did you hear it?". **🔊 Hear again** sits on the confirmation card.
* A draft gets a stable id when first read back; corrections keep it. Entries are written as `${draftId}-0/-1`, in one transaction, with concurrent confirms sharing one write. "Saved" appears only after the write resolves; a failed write keeps the draft and says so.

## 2. Screens

* **First use:** spoken language, screen language, optional Test voice, Start. No sample households are added. Home then asks for one real household (voice or by hand); **Try a demo** adds flagged DEMO households in a separate section, excluded from "everyone's total" and removable in one tap. Existing installs keep their households exactly as they are (households that began as samples are treated as real — they may have been edited).
* **Home:** **Speak** is a full-width button at the top; the live draft sits directly beneath it. Each household card shows due (or still-to-get / received-more) and **Worked / Leave / Advance / Extra**. Advance/Extra: tap → amount → Next → confirmation.
* **Confirmation card:** amount, entry type and household are the largest text ("₹300 · Advance · Sharma ji"), then the date; "What you said" is secondary. **✏️ Correct** opens a hand-correction form (house, type, amount, date) and a "say the correction" option.
* **Household screen:** month, **Due / Received / Balance** together at the top, **＋ Salary received**, payment list (edit/delete with history), then the calculation, pay terms, employer summary and entries. Diagnostics, provider keys and the parser bench moved into Settings → Advanced.
* **Languages:** screen (English / Hinglish / मराठी), spoken (हिंदी / मराठी) and employer-summary language are independent. The old "EN / हिं" toggle showed "हिं" even for Marathi speakers and remounted the page (losing typed amounts); it is replaced by a selector that re-renders in place. The Marathi screen uses **माझा हिशोब** (was "मेरा हिशोब"). Settings, money actions, errors and confirmations are translated.

## 3. Payday

* Formula unchanged: `due = pay − advances + extras − leave deduction` (confirmed entries only).
* New `payments` table (`SalaryPayment`: household, pay month, date, amount, note, soft delete + history). `balance = due − received`; `pending` and `excess` shown explicitly.
* Each household has dated `terms[]` (`from_month`, pay, allowed leave, working days, deduct). The month's own terms are used, so a December raise leaves November's due/received/pending intact. Changing terms asks "New terms apply from" (default next month).
* The spoken answer, the screen and the WhatsApp summary use the same `computePayday` result (now including received / balance). Cancelling the share sheet keeps her on the summary.

**Migration assumption (DB v1 → v2, and v1 backup files):** v1 stored no history of pay agreements. Each household's *current* terms are recorded as applying **from the start** (`from_month = "0000-01"`), so every past month shows exactly what the worker saw before. No historical rates and no payments are invented. The unused boolean `confirmed` index (booleans are not valid IndexedDB keys) is dropped.

## 4. Offline and across phones

* **Blank page offline — fixed.** The old worker cached only `index.html` on install; the hashed JS/CSS had been fetched before the worker existed. Now `vite.config.ts` writes the entry JS/CSS list and a build id into `dist/sw.js`, so install caches everything needed to open the app. A second bug surfaced in the browser test: module scripts are requested with `crossorigin` (an `Origin` header) and the server answered `Vary: Origin`, so `cache.match` missed and the page stayed blank; lookups now use `ignoreVary` (hashed files are immutable). Navigations fall back to the cached shell after 3.5 s on a flaky link.
* **nginx content types:** a server-level `types { … }` block *replaces* the inherited MIME map in nginx, which would serve `.js`/`.css` as `application/octet-stream` (browsers refuse such module scripts) while `/healthz` still says ok. The manifest type is now set on its own location. `scripts/verify.*` now probe HTML/JS/CSS/manifest/sw content types and that `sw.js` precaches the current bundle. *(Docker is not installed on this machine, so the container itself was not run — see below.)*
* **Restore backup** beside Export: validates `app`/`version`/record shapes before writing, shows what will be added and what is already on the phone, adds only missing ids in one transaction (rolls back on any failure). Restoring the same file twice adds nothing. Provider keys are never exported.
* **Keys:** `VITE_*_API_KEY` fallbacks were removed — anything read at build time ships in the public bundle. Keys typed into Settings stay on that phone. Settings explains what audio/text goes to which provider (and that Chrome's own recogniser sends audio to Google). A team-funded service needs a separately deployed proxy backend; it is not part of this repo and the keyless release does not depend on it.
* Recognition offline / network error / denied mic / no mic: a translated notice, the draft and anything typed are kept, the quick buttons keep working.

## 5. Performance (measured, not assumed)

Home and the household screen used to load **every entry ever** (`db.entries.toArray()`, re-run on every write) and filter in memory. They now read the month through the `date` index and `[household_id+date]` index (older months via ◀ ▶). Measured in desktop Chrome on a realistic history of **5,660 entries** (5 households × 3 years, daily work + monthly advances), median of 15 runs, raw IndexedDB:

| Read | Before | After | Rows read |
|---|---|---|---|
| Home (this month, all households) | 45.6 ms | 1.9 ms | 5,660 → 145 |
| Household page (one month) | 41.3 ms | 0.6 ms | 5,660 → 29 |

Totals were identical. A basic Android phone will be several times slower in absolute terms; the ratio is the point.

## Checks that passed

* `npx tsc --noEmit` — clean. `npm test` — **121/121** (87 existing + 34 new: playback states incl. the never-started regression, missing voice, mute/replay interruption, stale/slow/hung cloud voice; duplicate confirmation, multi-entry draft, storage error + retry; partial/excess/corrected payments; terms across months; backup idempotency, rollback, validation, no keys, v1 files; v1 → v2 migration). `npm run build` — ok (entry 128 KB gzip, was 112 KB).
* **Chrome (claude-in-chrome, desktop, dev server):** onboarding + Test voice; acceptance example typed (₹500 → "Nahi, teen sau" → ₹300 → Confirm clicked 3× → exactly one ₹300 advance, raw words kept); language switch mid-draft keeps 450 / 425; simulated silent engine → "voice did not play", draft kept, recogniser **not** restarted; scripted recogniser + working voice → hands-free loop saves once; mute stops speech instantly, Hear again (muted/unmuted), navigation stops speech and keeps the draft; denied mic / network / no mic / offline notices in Hinglish and Marathi; payments (partial, excess ₹225, correction), December raise leaving November intact; share cancel stays on the summary; export has no keys, restoring the same file adds 0, a foreign file is rejected; Marathi spoken flow (पाचशे → नाही, तीनशे → हो); demo kept separate; 360 px with no horizontal scroll.
* **Chrome, production build (`vite preview`):** HTML `text/html`, JS `text/javascript`, CSS `text/css`, manifest `application/manifest+json`, sw `text/javascript`; after one online visit the server was stopped → app reopened from cache, a manual ₹250 advance was saved and still shown after another reload.

## Not verified here (needs a real phone, credentials or Docker)

* **Audio someone actually heard.** All playback checks are of *reported states* (desktop Chrome events or a fake engine). The 3.5 s start limit and the offline-voice retry need checking on a basic Android phone on a slow connection; adjust `TIMING` in `speech.ts` if real voices start later.
* Marathi TTS: this desktop has no Marathi voice (falls back to Hindi reading Devanagari). Real Hindi/Marathi recognition by voice (only typed and scripted input here).
* Sarvam STT/TTS and Claude with real keys (logic covered by unit tests with fakes; no requests were sent).
* The Docker image (Docker is not installed here). Run `bash scripts/verify.sh` or `scripts/verify.ps1` on a machine with Docker — it now fails on wrong content types.
* Installing the PWA to the home screen and airplane mode on a phone.

## Screenshots

`docs/screens/before/` (home, confirmation, payday — v1) and `docs/screens/after/` (home, confirmation, payday, 360px-marathi).

## Field pilot: a five-minute script for her own phone

Helper reads; the worker does everything herself. Note the time at each ✱.

1. Open the link in Chrome → tap her language → tap **🔊 Test voice** → ask "did you hear it?" (if not: volume/silent mode; note it). Tap **Start**. ✱
2. Add one house she really works at: tap **Speak**, say *"Naya ghar, <name> ji, <pay> mahina"* (or type name + pay) → **Confirm**. ✱
3. Log an advance: **Speak** → *"<name> ji, paanch sau advance mila"*. ✱ (start)
4. Correct it: say *"Nahi, teen sau"* (or tap **✏️ Correct** and type 300).
5. Hear it back: tap **🔊 Hear again**. Ask her to read the card aloud — does she see ₹300 · Advance · <name> ji?
6. Confirm once → "Saved ✓". ✱ (time to a correct entry = 3 → 6)
7. Close Chrome completely, reopen the app (home-screen icon if installed).
8. Tap the house → check **Due / Received / Balance**. Ask: "Is this what you expect on payday?"

**Measure:** time to the first correct entry (step 3 → 6) and how many corrections were needed; whether she uses it again in the next week **without being prompted** (entries on days with no helper visit); whether the record is actually used to **settle a real payday** (she shows or shares the summary, and the employer accepts or disputes a figure). Also note: did she hear replies, and did she use voice or the buttons?
