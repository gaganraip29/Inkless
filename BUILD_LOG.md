# Build log: Mera Hisaab (Team Inkless)

Dated notes on how the Round 2 MVP was built. The hackathon asks every member to build hands-free with **Wispr Flow** and to attach usage screenshots. **Team members: add your Flow screenshots under `docs/flow/` and a line here for each session.** This log only records what is in the repository.

## Sat 28 Nov 2026

**PRD.** We wrote and finalised the product requirements document (`docs/PRD.pdf`). It sets the scope at one persona (a domestic worker serving 2–3 households), one end-to-end flow, and two languages: Hindi/Hinglish and Marathi.

**Language engine (written and tested before any UI):**
- `normalize.ts`: script folding (Devanagari digits, nukta, chandrabindu), a Devanagari→Latin transliterator, and a Levenshtein similarity for fuzzy name matching.
- `lexicon.ts`: every keyword in both scripts, covering yes/no, leave, advance, extra, work, total, today, add-household, honorifics and month words.
- `numbers.ts`: Hindi numbers 1–99 in both scripts; common Marathi numbers; sau, hazaar and lakh; Marathi `-शे` compounds; dedh, dhai, saadhe, sawa and paune; `₹1,500`, `५००`, `2k`. Amounts are spoken back as words ("paanch sau rupaye").
- `dates.ts`: aaj, kal (yesterday when logging), parson/परवा, weekday names, "15 tarikh", "pichhle mahine", and month names in all three languages.
- `parser.ts`: household → intent → amount → date → tasks. It also handles single-field follow-up answers and spoken corrections.
- `payday.ts`: the pure payday function, checked against the PRD worked example (₹2,600).
- `testset.ts`: the 30-sentence test set (Hinglish, Hindi in Devanagari, Marathi). **Result: 30/30.** The PRD target was 25/30.

**App:**
- A voice dialogue state machine (`useConversation.ts`) covering read-back, confirm, correction, single missing-field questions, a 5-second no-answer re-ask, and leaving an entry unconfirmed on screen when there is no answer.
- Web Speech API capture with a 2-second silence stop; `speechSynthesis` read-back in Devanagari; tones and vibration for every state.
- IndexedDB storage through Dexie. Edits keep their history, deletes are soft, and the raw transcript is never edited.
- Screens: language picker (first run), home (mic, dialogue, households with this month's balance), household page (payday card, formula, employer summary in en/hi/mr, WhatsApp share, history with edit and delete), settings, and the test bench at `/#/bench`.
- PWA: a manifest, icons, and a service worker that caches the app shell.
- Optional upgrades: Sarvam speech-to-text, and a Claude fallback parser using structured JSON output that runs only when the rules are unsure. Both are lazy-loaded and keyless by default.

**Verification:**
- `npm test`: 87/87 pass.
- `tsc`: clean.
- Production build: about 3 s.
- Browser walkthrough of the full flow: log → read-back → "nahi, teen sau" → "haan" → unknown household → "Verma" → "ho" → "Sharma ji ka kitna hua?". Entries survived a reload. The bench showed 30/30. The console showed no errors.
- Docker: the image builds; `docker run` to serving takes about 0.7 s; `/healthz` responds; deep links return 200; the manifest has the correct content type. `Dockerfile.test` runs 87/87 tests inside the container.

## Still to do before submission (from the PRD)

- [ ] Day-one checks on the demo phone: does Chrome's `hi-IN` / `mr-IN` recogniser return Devanagari, and how does it transcribe "advance" and "extra"? Are Hindi and Marathi TTS voices installed?
- [ ] 3–5 worker interviews. Add real utterances to `src/lib/testset.ts` and one quote to the deck.
- [ ] A native Marathi speaker reviews the task words and number words in `src/vocab/domestic.ts` and `src/lib/numbers.ts`.
- [ ] Record a demo video (under 3:00) in one continuous take on a real phone.
- [x] Deploy a live link: https://gaganraip29.github.io/Inkless/
- [ ] Add Wispr Flow usage screenshots under `docs/flow/`.

## Mon 30 Nov 2026

**Merged the second iteration (`dev`) into `main`:** context memory and follow-up questions, voice commands, money tables, the single-mic design, money owed and salary paid in parts, the small-jobs diary, backup/restore.

**Fixes made while merging:**
- Choosing English on screen now also sets the mic (en-IN) and the spoken replies to English; Hindi and Marathi likewise.
- Clean installs build again: added `@types/node`; Node 20 pinned (`.nvmrc`, `engines`), because the tests use Node 19+ globals.
- Relative asset and service-worker paths, so one build serves both Docker (`/`) and GitHub Pages (`/Inkless/`).
- An empty "Which household? ?" question, household names that swallowed task words, and "Where did I work today?" answering with the last balance.

**Verification:** 490/490 tests (Node 20); type-check and build clean; Docker image, HTTP and content-type probes pass and `Dockerfile.test` passes; full English flow and every screen checked on the live site.

**Live link:** https://gaganraip29.github.io/Inkless/ (GitHub Actions redeploys it after the tests pass on every push to `main`).
