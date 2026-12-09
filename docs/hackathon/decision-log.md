# Mera Hisaab: decision log

*Team Inkless · India Runs on Voice (Scaler × Wispr Flow) · written 8 Dec 2026, for the 13 Dec finale.*

This log lists the product, design, technical and model decisions behind Mera Hisaab, from the PRD (27–28 Nov) to the offline voice benchmark (7–8 Dec). For each decision it gives:

- **Decided:** what was chosen.
- **Why:** the reason.
- **Instead of:** the alternatives that were considered.
- **Measured by:** the metric or test used to choose, with numbers where they exist.
- **Result:** the outcome or the evidence.

**Sources:**

- Commit messages on `main` and `android-app`.
- [README](../../README.md), [PITCH](../../PITCH.md), [BUILD_LOG](../../BUILD_LOG.md), [DESIGN](../../DESIGN.md), [plan.md](../../plan.md), [TESTING](../../TESTING.md) and [PLAY_STORE](../../android/PLAY_STORE.md).
- Everything in `docs/`, including [qa-results.json](../screens/v4/qa-results.json) and [offline-voice-benchmark.md](../offline-voice-benchmark.md).
- The code.
- The earlier Claude Code session transcripts for this project.
- The raw benchmark data in `G:/voicebench`.

Anything marked **(inferred)** was worked out from the evidence, not found written down. The work since `b638ad4` is not committed yet; those decisions are marked **(uncommitted)**.

---

## Timeline at a glance

| Date | What happened | Commit |
|---|---|---|
| 27 Nov | Repository created | `8b255b0` |
| 28 Nov | PRD written. Language engine built and tested before any UI. MVP with 87 tests, 30/30 parse. Docker. Text-heavy pitch | `f74b01d` |
| 28 Nov | Visual 28-slide deck, a natural female voice without a key, verify scripts | `d4e77ab` |
| 28 Nov | English screen with an EN / हिं toggle | `719c907` |
| 29 Nov | Teammate's 5-phase plan (`plan.md`) and v2 hardening (`docs/IMPROVEMENTS.md`) on `dev` | `95f816a` (teammate) |
| 30 Nov | English as a full language, GitHub Pages live link, `dev` merged, Round 2 submitted | `249fc2d`, `59ca0d7`, `e607f5e` |
| 2 Dec | Round 2 shortlist announced (official page); the team is preparing for the finale | — |
| 4 Dec | Android app (Capacitor) with Echo Pod BLE voice input; newest Sarvam and Claude models | `101d317`, `7d62f55` |
| 6 Dec | Strategy: human story, working product and hardware. Play Store internal testing explored | — |
| 7 Dec | Test lab. Sarvam LLM replaces Claude. Best / Low cost modes. Interruptions. Full redesign. Reply in the language she speaks | `561d55f`, `b638ad4` |
| 7 Dec | Play Store plan cancelled; team tests on its own phones. Kannada, Tamil and Telugu added. Offline listening and saved voice clips | (uncommitted) |
| 7–8 Dec | Offline voice benchmark: 5 voices and 6 recognisers, on PC and on a Snapdragon 720G phone | (uncommitted; `G:/voicebench`) |

---

## 1. Idea and target user

### P-01 · Build for domestic workers: the worker keeps her own record
- **Decided:** a voice-first work diary for part-time domestic workers who serve 2–4 households. It records work, leave, advances and extras, and answers "kitna hua?" on payday.
- **Why:** these workers are paid on spoken agreements, and pay is settled from the *employer's* memory or notebook. Existing salary and attendance apps are built for the employer. The person in the weakest position has no record at all.
- **Instead of:**
  - other informal workers, such as garage mechanics, tailors and daily-wage workers. They were kept as future personas.
  - the Small business track's own example, "Voice bookkeeping for shopkeepers" ([official page](https://hackos.scaler.com/wispr/)). That one was not chosen as the first segment **(inferred)**.
- **Measured by:** strength of the evidence for each segment.
  - 2,89,04,451 domestic workers are registered on e-Shram (PIB, 10 Mar 2025).
  - 99% of about 12,000 surveyed workers had only oral contracts (Crux, Dec 2020).
- **Result:** the PRD went deep on this one segment. The PRD says it has "the clearest pain and verified data". Sources: [PRD](../PRD.pdf), [PITCH §2](../../PITCH.md).

### P-02 · Round 2 scope: one persona, one end-to-end flow, two languages
- **Decided:** the scope was one persona and one flow: log, read-back, correct, confirm, ask the total, share. The languages were Hindi/Hinglish and Marathi.
- **Why:** the build deadline was Sun 29 Nov and Round 2 closed on 30 Nov. Going deep beats going broad when an automated evaluator runs the flow.
- **Instead of:** several personas at once; more languages from day one.
- **Measured by:** PRD success metrics:
  - 25 of 30 test sentences parsed correctly;
  - under 15 s from tap to saved entry;
  - the core flow done in one continuous take on a real phone;
  - the repo starts with no keys.
- **Result:**
  - The parser scored 30/30 on 28 Nov.
  - The keyless start works with both `npm` and `docker run`.
  - The real-phone single take is still on the open list in [BUILD_LOG](../../BUILD_LOG.md).

### P-03 · Make a new persona a vocabulary file, not a rewrite
- **Decided:** all persona words live in `src/vocab/domestic.ts`. `src/vocab/garage.ts` proves the idea.
- **Why:** this keeps the long-term vision (any worker paid on spoken agreements) without widening the MVP.
- **Instead of:** separate apps or parsers for each segment.
- **Measured by:** a unit test parses *"Ravi ji ki gaadi ka puncture aur oil ho gaya"* through the same parser.
- **Result:** the test passes. Sources: [README §4](../../README.md), `src/lib/parser.test.ts`.

### P-04 · Employers only receive a WhatsApp summary; there is no employer app
- **Decided:** the worker is the only user. The employer gets a short summary through WhatsApp or the share sheet, in the employer's own language (en, hi, mr, and later kn, ta, te).
- **Why:**
  - Employers "will not install an app" (persona Sharma ji).
  - An employer app would pull the product toward the employer's side.
  - Each summary that reaches an employer also spreads the product.
- **Instead of:** an employer app or account; a read-only employer link (moved to "Later").
- **Measured by:** the PRD non-goals. The English summary is checked against the PRD's example text in a unit test.
- **Result:** one tap to share. Cancelling the share sheet keeps her on the summary (v2 fix). Source: [PITCH §5–6](../../PITCH.md).

### P-05 · A record, not a ruling: no legal wage maths, no payments
- **Decided:**
  - The app calls the result "your record", never a legal entitlement.
  - Leave is deducted only if that household opts in (`deduct_leave`). By default it is not deducted.
  - No UPI, no payments, no cloud sync, no accounts.
- **Why:** the app should build trust with both sides, stay out of disputes, and avoid regulatory work in the MVP.
- **Instead of:** minimum-wage checks; deducting leave automatically; collecting money.
- **Measured by:** one pure function, `payday.ts`, checked against the PRD worked example:
  - ₹3,000 monthly pay; 2 leave days allowed, 3 taken; ₹500 advance; ₹200 extra.
  - Expected result: **₹2,600**.
- **Result:** exactly ₹2,600, as a unit test. Source: [README §5](../../README.md).

### P-06 · Launch plan: validate, then pilot through partners; free for workers
- **Decided:**
  - Phase 0: 3–5 worker interviews.
  - Phase 1: a 50-worker, 30-day pilot through a union, NGO or resident welfare association.
  - Then grow the segment, and only after that add a second one.
  - Workers never pay for their own record. Revenue ideas are hypotheses: partner-funded, a pro tier for small businesses, an employer staff ledger, and a consent-based income record.
- **Why:** distribution follows the employer relationship. The worker has the least money and the most to lose.
- **Instead of:** charging workers; going straight to the Play Store at scale.
- **Measured by:** gates.
  - 3 of 5 interviewees say they would log daily.
  - In the pilot, 60% log at least 4 days a week.
  - 50% of paydays are settled with the summary.
  - 90% of entries need no correction.
- **Result:** not run yet. The interviews and the pilot are plans, not results, and README §9 says so. Source: [PITCH §11–12](../../PITCH.md).

### P-07 · Strategy for the finale: human story, working product and hardware (6 Dec)
- **Decided:** stand out among "500 teams working on the same voice first thing" with:
  1. real workers' stories;
  2. measured accuracy instead of claims;
  3. the Echo Pod hardware moment;
  4. the employer's WhatsApp moment live;
  5. letting a judge try it (Kannada matters in Bengaluru);
  6. proof of building with Wispr Flow.
- **Why:** other finalists will also have polished voice apps. The team asked "how exactly we can achieve it".
- **Instead of:** competing on polish alone. The team had to choose what to build first: "accuracy test + demo mode" or "Kannada first".
- **Measured by:** a judgement call (transcript, 6 Dec).
- **Result:** both were built. The accuracy-measuring Test lab came on 7 Dec (`561d55f`). Kannada, Tamil and Telugu came the same day (uncommitted).

### P-08 · Play Store: internal testing explored, then cancelled (4–7 Dec)
- **Decided:** prepare a Play-ready AAB, then **drop the Play Store plan**. The team tests with users on its own phones and collects data.
- **Why:**
  - New personal developer accounts need a closed test with 12 testers for 14 days before production.
  - Internal testing (up to 100 testers, by email list) was possible.
  - With the finale on 13 Dec, real-user data mattered more than a store listing **(inferred)**.
- **Instead of:** a production launch; internal testing; a closed test with a Google Group; sending the APK on WhatsApp.
- **Measured by:** time to reach real users before 13 Dec.
- **Result:**
  - Signed-release tooling exists (`make-upload-key.ps1`, `build-release.ps1`).
  - The privacy page is live on GitHub Pages.
  - The APK is installed on team phones (transcript, 7 Dec).

---

## 2. UX and redesigns

The interface went through four versions:

1. v1 (28 Nov): mic, dialogue and household cards.
2. v2 (29 Nov): trustworthy confirmation and payday.
3. "Single mic" (29–30 Nov).
4. The current redesign (7 Dec), which reversed several "single mic" choices after a 1/10 rating.

### U-01 · v1: a big mic, the core flow needs no reading, every state has a sound (28 Nov)
- **Decided:**
  - A 132 px mic and text of at least 18 px.
  - Every state has an icon, a colour, a tone and a vibration.
  - A typed box goes through the same dialogue engine.
  - The layout works at 360 px.
- **Why:** the user has limited reading, wet hands and a basic Android phone. Evaluators without a microphone need the typed path.
- **Instead of:** screen-first forms.
- **Measured by:** the PRD's non-functional requirements and a browser walkthrough of the whole flow.
- **Result:** shipped in `f74b01d`. Source: [README §3](../../README.md).

### U-02 · Pitch written in long text for AI evaluators, then made visual for humans (28 Nov)
- **Decided:**
  - First, a text-heavy pitch ("as ai might evaluate it").
  - Then a 28-slide 16:9 deck with app screenshots, stat cards and diagrams, generated by `scripts/build_deck.py`.
  - Content was spread across more slides, not cut.
- **Why:** both AI and human reviewers judge the entry.
- **Instead of:** a text-only PDF; cutting content.
- **Measured by:** reviewer readability (a judgement call).
- **Result:** [docs/Mera-Hisaab-Pitch-Deck.pdf](../Mera-Hisaab-Pitch-Deck.pdf). It grew to 29 slides on 30 Nov.

### U-03 · English screen by default, with a language switch (28 Nov, again 7 Dec)
- **Decided:** the screen defaults to English, with a visible switch to Hindi or Marathi.
- **Why:**
  - Evaluators (and a team member) don't read Hindi.
  - On 7 Dec the tester said again: "i dont know to read hindi… first let english be default".
- **Instead of:** Hindi-first screens.
- **Measured by:** the tester's feedback.
- **Result:** `719c907`, later a 3-way and then a 6-way selector, and English default in onboarding.

### U-04 · v2: amount, type and household are the biggest text; Due / Received / Balance together (29 Nov)
- **Decided:**
  - The confirmation card shows "₹300 · Advance · Sharma ji" largest.
  - The household page shows Due / Received / Balance at the top, plus salary payments and dated pay terms.
  - First run adds no sample households; a labelled demo diary is kept separate.
- **Why:** two questions guided v2. *"Did I record the right amount against the right house?"* and *"How much was due, received, still pending?"*
- **Instead of:** auto-adding demo households to a real diary; one global pay setting.
- **Measured by:** 34 new tests (121 in total) and Chrome walkthroughs:
  - three quick confirms save once;
  - a December raise leaves November intact;
  - demo data is kept separate.
- **Result:** documented in [docs/IMPROVEMENTS.md](../IMPROVEMENTS.md).

### U-05 · Five gated phases, and a single-mic "Apple-inspired" interface (teammate's plan, 29 Nov)
- **Decided:** five phases, each with an exit gate:
  1. retrieval;
  2. spoken replies;
  3. voice-only control;
  4. tables;
  5. UI redesign.

  The redesign had one mic icon and a new palette that reused none of the old colours. The classic layout stayed behind `?ui=v3`.
- **Why:** the five capabilities existed only in a basic form. The gates were meant to stop scope creep.
- **Instead of:** shipping all features at once.
- **Measured by:**
  - phase 1: 100% exact retrieval with 0 cross-person leaks;
  - phase 2: at least 90% of replies rated natural by native listeners, median reply ≤ 12 words;
  - phase 3: 5 of 6 pilot users finish 14 tasks by voice;
  - phase 5: one icon per screen and WCAG AA.
- **Result:**
  - Phases 1–5 are implemented, with 481 tests and 104 responsive checks.
  - The human gates (listening test, 6-worker usability test) were **not run**. Source: [plan.md status](../../plan.md).

### U-06 · Money answers: a headline plus a table; spoken, screen and WhatsApp figures from one source
- **Decided:**
  - Every money answer is a headline ("₹300 · Advance received · Sharma ji · Nov 2026") plus one of the tables T1–T5.
  - The spoken reply, the screen and the WhatsApp text all come from one `Insight` object.
- **Why:** the three must never disagree about money.
- **Instead of:** writing separate text for each channel.
- **Measured by:** `present.test.ts` checks that the figures agree for every measure in every language. Tables stack below 560 px of table width.
- **Result:** implemented. Source: [design-system.md](../design-system.md).

### U-07 · Spoken style rules, enforced by tests
- **Decided:**
  - Lead with the answer.
  - At most 20 words; median at most 12.
  - State direction as a verb (*se mila*, *ko diya*). Never use *ke paas*.
  - Exact money: zero is said aloud; "nothing recorded" is never shown as ₹0.
  - Read-backs state who, how much, which direction and which day.
- **Why:** the brief's own sample, "Sharma ji ke paas ₹500", reads as "Sharma ji holds ₹500".
- **Instead of:** free-form replies.
- **Measured by:** `replies.test.ts`: word limits, banned phrases, amount checks.
- **Result:** the build fails if a template breaks a rule. The listening-test kit (132 lines) is ready but **not yet run with native listeners**. Sources: [voice-style-guide.md](../voice-style-guide.md), [listening-test-kit.md](../listening-test-kit.md).

### U-08 · "X ka kitna hua" means the balance still due (provisional)
- **Decided:** for an employer, it means the balance still to receive this month. The advance total is the follow-up answer.
- **Why:** this is the figure a worker most likely wants on payday.
- **Instead of:** the advance received; everything recorded.
- **Measured by:** planned: confirm with 5 workers in week 1. Not done.
- **Result:** the mapping lives in one place (`resolve()` in `assistant.ts`) so it can change. Source: [retrieval-contract.md](../retrieval-contract.md).

### U-09 · Keep Save / Change buttons and the typed fallback
- **Decided:**
  - Keep visible Save / Change buttons while a draft waits.
  - Keep typing as a fallback, even in the single-mic design.
- **Why:** a worker whose phone can't play speech must still be able to finish an entry. Typing also helps accessibility.
- **Instead of:** a "pure" voice-only interface.
- **Measured by:** `test-v4.mjs` asserts that a complete draft always shows Yes / Change / Cancel, even when the read-back failed to play.
- **Result:** kept. Source: [plan.md §7.1](../../plan.md).

### U-10 · Full redesign after a 1/10 rating (7 Dec)
- **Decided:** replace the single-mic interface.
  - A bottom bar: Today · Houses · (Mic) · Money · More.
  - A picture next to every word.
  - One-tap "Done" for each house on Today.
  - A visible way to finish every entry.
  - Warm paper colours, teal brand; green for money in, coral for money out, amber for money owed.
- **Why:**
  - The tester rated look and ease of use **1/10**.
  - An audit found text-only screens, hidden navigation and accounting words.
  - Research points the same way: Medhi Thies et al. (Microsoft Research India) found text-heavy screens fail for low-literacy users. The SARAL guidelines (IIIT-Delhi, 2021) ask for icons with labels and few choices per screen.
- **Instead of:** polishing the single-mic design. That design's rule of "no icons except the mic" was reversed.
- **Measured by:** responsive QA across:
  - widths 360, 390, 768 and 1440 px;
  - text at 100% and 130%;
  - every language, with a long household name.

  It checks for no horizontal scroll, no clipped figure, no emoji glyphs as text, and exactly one microphone.
- **Result:**
  - 153 checks at commit (`b638ad4`).
  - **297/297 checks pass** now across six languages ([qa-results.json](../screens/v4/qa-results.json), uncommitted).
  - The tester's re-rating is not recorded.
  - Source: [DESIGN.md](../../DESIGN.md).

### U-11 · Three-step first use (7 Dec)
- **Decided:** onboarding in three steps with a progress bar: language → houses → "you're ready". The example sentence uses her own first house.
- **Why:** the tester said "creating the dairy… too complicated… so many text… im not able to understand how to start".
- **Instead of:** the earlier multi-option first screen.
- **Measured by:** the tester's feedback and the onboarding screenshots in QA.
- **Result:** shipped in `b638ad4` (`Onboarding.tsx`, `HouseSetup.tsx`).

### U-12 · Layouts follow the phone's text size (container queries in rem)
- **Decided:** layouts switch on container width measured in rem.
  - Below about 21 rem, the four house actions become a 2×2 grid.
  - The money tiles become full-width rows.
- **Why:** many users set large text, and fixed px breakpoints clip figures.
- **Instead of:** px media queries.
- **Measured by:** the 130% text checks in `test-v4.mjs`.
- **Result:** no clipping in 297 checks.

### U-13 · Honest status in the interface
- **Decided:**
  - The app says when the natural Sarvam voice is off and how to turn it on.
  - It says "entries are saved on your phone", never "works offline".
- **Why:**
  - On the phone, "Best" mode silently used the robotic phone voice because no key was set (found 7 Dec).
  - Browser speech recognition may need a connection.
- **Instead of:** silent fallbacks; claiming offline support.
- **Measured by:** the tester's report ("it felt like phones voice").
- **Result:** a voice status line was added to Settings, along with the README §9 limits.

---

### U-14 · Cleaner front screens, shaped by the kind of work (9 Dec, uncommitted)
- **Decided:**
  - **Sign-up picks the kind of work.** There are 16 kinds:
    - PG / room rent, personal expenses, household worker, garage, mechanic (salaried), small business, shop owner;
    - house help, tuition teacher, school van / auto, NGO worker, electrician / plumber;
    - laundry, kirana store, hobby class, gym.
  - **Each kind maps to one of 5 layouts:**
    - salary: houses, days and advances;
    - fees: tenants, students or members who pay monthly, with advances and fines;
    - jobs: charged and received per job;
    - credit book: who owes how much;
    - spending: where the money went.
  - The second tab is named after the people involved: Houses, Tenants, Students, Customers… It can be changed under More → My work.
  - **Today shows one card per layout, with no repeated numbers:**
    - the month tiles and the date line were removed from Today;
    - Money keeps a single headline figure and two tiles;
    - each house or person row shows a name and one figure;
    - the house page lost the repeated advance tile and the formula sentence.
  - Language moved to its own page (the top-bar button and More → Language). Account and My work have their own pages under More.
  - Nothing saved is ever hidden when the kind of work changes.
- **Why:** the user said the front pages showed "a lot of information", and the same data repeated "multiple times at the same time and the same place". The app had to fit PG owners and other segments, not only domestic workers ([customer-segments.md](customer-segments.md)).
- **Instead of:** one screen for everyone, or a separate app per segment.
- **Measured by:** `tsc` clean; 775 unit tests pass (33 new: categories, the layout split, the credit book, fee reminders, phone and PIN rules, sync, the five dictionaries); `scripts/test-v4.mjs` 297 responsive checks pass (360 to 1440 px, 100% and 130% text, six languages, a long name); a manual pass through sign-up as a PG owner in Bengali and Odia.
- **Result:** built. **Not yet tried with real workers.**

## 3. Languages

### L-01 · Hindi/Hinglish and Marathi first, in both scripts (28 Nov)
- **Decided:** the parser reads Latin Hinglish *and* Devanagari, because Chrome's hi-IN recogniser returns Devanagari. It also handles Marathi suffixes (वर्मांकडे) and compound numbers (पाचशे, अडीच हजार).
- **Why:** this is how the persona speaks: Hindi at work, Marathi at home.
- **Instead of:** Hindi only; Latin only.
- **Measured by:** the 30-sentence test set (Hinglish Latin, Hindi Devanagari, Marathi) and 22 number-word cases.
- **Result:** 30/30. A native Marathi review is still open.

### L-02 · English as a full language: screen, mic and voice switch together (28–30 Nov)
- **Decided:** choosing English sets the screen, the en-IN mic and English spoken replies at once. Hindi and Marathi do the same.
- **Why:** the user said: "when i chosse english everything must be in english same for other languages".
- **Instead of:** an English screen with Hindi speech (the first version on 28 Nov).
- **Measured by:** 9 new English parser tests (96 in total).
- **Result:** `249fc2d`, `59ca0d7`.

### L-03 · Screen, spoken and employer-summary languages are independent (v2, 29 Nov)
- **Decided:** three separate settings, switched in place without losing a typed amount.
- **Why:** the old "EN / हिं" toggle showed "हिं" to Marathi speakers and reloaded the page, which lost the draft.
- **Instead of:** one global language setting.
- **Measured by:** Chrome checks: 450 is kept through a switch to Marathi, 425 through a switch to Hinglish.
- **Result:** shipped. The Marathi screen title was also corrected to "माझा हिशोब".

### L-04 · Reply in the language of each sentence she speaks, whatever the screen says (7 Dec)
- **Decided:**
  - Speech recognition runs in auto-detect: Sarvam `language_code` "unknown" for uploads, "auto" for the realtime stream.
  - `spokenLanguage()` decides the language from the words themselves.
  - A bare "haan / ho / yes" keeps the previous language.
- **Why:** the user said "which i language i talk it must answer in that languages only, no matter what is set". This *reverses* L-02's coupling of screen and voice.
- **Instead of:** voice tied to the screen language (L-02); a manual voice-language switch.
- **Measured by:** `spokenLang.test.ts` (5 tests) and a browser check. The realtime API rejected "unknown" (close code 4000), so "auto" is used there.
- **Result:** shipped in `b638ad4`.

### L-05 · Add Kannada, Tamil and Telugu fully (7 Dec, uncommitted)
- **Decided:** six languages: en, hi, mr, kn, ta, te. Each covers screen text, spoken replies, task words, number words, dates, language-switch phrases and employer summaries.
- **Why:**
  - The user asked: "i want english , hindi , kan, tamil , telugu , marathi… go ahead add fully".
  - The finale is in Bengaluru.
  - Sarvam `saaras:v4` and `bulbul:v4-flash` support these languages.
- **Instead of:**
  - Hindi, Marathi and English only.
  - Kannada only. "Kannada first" was the option on 6 Dec.
  - Editing all 435 screen-text calls by hand. Instead a translation table keyed by the English source was used (`scripts/i18n/`, 837 objects).
- **Measured by:**
  - `southern.test.ts`;
  - script detection by Unicode range (Kannada U+0C80–0CFF, Telugu U+0C00–0C7F, Tamil U+0B80–0BFF);
  - Tamil-specific name folding (so "Mehta" matches);
  - 48 responsive checks for each new language, all passing.
- **Result:**
  - Works in tests and on screen.
  - **No native speaker has reviewed it**, and README §9 says so.
  - The southern-language fonts are self-hosted (Noto Sans Kannada / Tamil / Telugu).

### L-06 · Voices per language, and a male voice for Tamil
- **Decided:** Sarvam `bulbul:v4-flash` voices:
  - Ishita (hi, mr, en);
  - Chaitra (kn);
  - Kavitha (te);
  - **Gokul (male) for Tamil**.
- **Why:** Sarvam lists no female Tamil voice for this model. The phone voice picker prefers female voices because the persona is a woman.
- **Instead of:** a female voice from an older model for Tamil (inferred); the phone voice.
- **Measured by:** availability in Sarvam's voice list (Dec 2026).
- **Result:** documented in the README voice table.

### L-07 · When a language has no phone voice, use a fallback, never silence
- **Decided:**
  - A Hindi voice reads Marathi Devanagari when no Marathi voice exists.
  - With no Indic voice at all, the app shows the text and plays a tone.
  - Android's "install voice data" screen can be opened from the app.
- **Why:** fewer phones have Marathi or southern voices installed.
- **Instead of:** failing silently.
- **Measured by:** playback state tests ("missing voice") and the manifest queries added for the voice-setup screens (uncommitted).
- **Result:** shipped.

---

### L-08 · Five more screen languages: Bengali, Gujarati, Punjabi, Malayalam, Odia (9 Dec, uncommitted)
- **Decided:**
  - These are **screen-only** languages. The app still listens and speaks in the six full languages.
  - Each one is a dictionary keyed by the English line, loaded only when picked.
  - A line not translated yet shows in English instead of breaking.
  - Lines with numbers or names use `{placeholder}` templates. The most specific template wins, and a word filled into a template is translated too.
  - A "Beta" note on the language page says a native speaker has not checked them.
- **Why:** the user asked to "add more languages in the UI itself". Together with the six full languages, these cover every language Sarvam supports.
- **Instead of:** writing all 11 languages inline next to every label, which would double the size of every screen file.
- **Measured by:**
  - all five dictionaries have the same 325 lines (`extraLang.test.ts` checks the lines and their placeholders);
  - a coverage check against every English line on the main screens (sign-up, Today, the second tab, Money, More, the house page, account, the talking area and the mic) finds 2 not translated: the reminder message sent to the other person, and the Echo Pod device name;
  - the helper pages (Settings, All entries, Offline voice) still show partly in English, and spoken replies stay in her spoken language.
- **Result:** built. **All five need a native-speaker review.**

## 4. Voice input and output

### V-01 · Keyless by default: the browser's speech recognition and voice
- **Decided:**
  - Speech in: the Web Speech API (hi-IN / mr-IN / en-IN). It stops after about 2 s of silence or a second tap.
  - Speech out: `speechSynthesis`.
  - No key is needed for anything.
- **Why:**
  - The repo must start with no secret keys (a hackathon rule and PRD FR-15).
  - An automated evaluator runs `docker run` with no environment variables.
- **Instead of:** requiring a cloud speech key.
- **Measured by:** a fresh clone runs with no `.env`; the Docker image needs no variables.
- **Result:**
  - Holds today.
  - Limit, stated in the README: Chrome may send audio to Google, so voice may need a connection.

### V-02 · Read-back is mandatory for money; corrections are spoken; ask for one missing field at a time
- **Decided:**
  - Nothing is saved without "haan / ho / sahi".
  - "Nahi, teen sau" changes only the amount.
  - A missing field gets a single question ("Kaunse ghar?").
- **Why:** speech recognition mishears amounts and names, and a wrong money record breaks trust.
- **Instead of:** saving straight away; asking her to repeat the whole sentence.
- **Measured by:** correction tests (amount, household, date, bare "nahi") and the unclear-household path.
- **Result:** the core of the demo flow. Source: [PITCH §6](../../PITCH.md).

### V-03 · A natural female voice without a key (28 Nov, 4 Dec)
- **Decided:**
  - Score the voices installed on the phone and prefer female ones: Google हिन्दी, Microsoft Swara, Apple Lekha.
  - Google voice names with `-x-??a/c-` count as female; `d/e` count as male (+40 / −60).
  - The pace and pitch were tuned to sound warmer.
- **Why:** the user said "the voice is too robotic… keep female voice non robotic without any key". On Android the male `hi-in-x-hid` voice had been picked.
- **Instead of:** the default voice; requiring Sarvam text-to-speech.
- **Measured by:** the emulator check that female `hic` / `enc` voices were chosen.
- **Result:** `voiceScore` in `speech.ts` and `Speaker.kt`.

### V-04 · Report whether playback really played; open the mic only if the question was heard (v2)
- **Decided:**
  - Playback reports one of: finished, timeout, failed, interrupted, muted or unavailable.
  - If sound has not started within 3.5 s, it counts as failed.
  - One generation counter drops stale cloud replies.
  - Confirm happens exactly once.
- **Why:** a timer reported "done" before the voice even started. The mic then cut the reply off. Double taps saved entries twice.
- **Instead of:** a fixed-length timer.
- **Measured by:**
  - tests with a fake speech engine (never-started, missing voice, mute and replay, slow and hung cloud replies);
  - Chrome check: three quick taps save one ₹300 advance.
- **Result:** shipped. The 3.5 s limit still needs checking on a slow real phone.

### V-05 · One Indian provider (Sarvam) as an optional upgrade; keys stay on the phone
- **Decided:**
  - Sarvam for speech-to-text, voice and (later) the LLM, all with one key.
  - Keys are typed into Settings and stored on that phone only.
  - `VITE_*` key fallbacks were removed.
  - Keys are never put in backups.
- **Why:**
  - Sarvam is built for Indian languages and code-mixed speech.
  - Anything read at build time ships in the public JavaScript bundle, so a team key would leak to every visitor.
- **Instead of:**
  - keys baked into the build;
  - a team-funded proxy backend (needs a deployed server; not in the repo).
- **Measured by:** a security review (v2) and a backup test (no keys in the exported file).
- **Result:** documented in [README §8](../../README.md).

### V-06 · The newest, most accurate models (4 Dec)
- **Decided:**
  - `saaras:v4` speech-to-text, replacing `saarika:v2.5`, which is retired.
  - Household names are sent as **keyterms**: up to 50, names first, plus task words.
  - English also goes to Sarvam, with en-IN. It had been wrongly sent as mr-IN.
  - `bulbul:v4-flash` voice, using the current request format.
- **Why:**
  - The user said "use good quality models which must be accurate also".
  - The old calls would have failed against the current API.
- **Instead of:** keeping `saarika:v2.5` / `bulbul:v2`.
- **Measured by:** docs.sarvam.ai (Dec 2026) and 3 new unit tests on the request format.
- **Result:**
  - `7d62f55`.
  - At that point there was no live call, because there was no key.
  - Real Sarvam calls ran on 7 Dec, once the user added a key (V-07).

### V-07 · Two cloud modes: ⚡ Best (realtime) for judges, 💰 Low cost for testing (7 Dec)
- **Decided:**
  - **Best:** Sarvam realtime streaming speech-to-text (end of sentence after 0.7 s of quiet), the Sarvam voice, and the LLM double-checks unclear sentences.
  - **Low cost:** one upload after 2 s of quiet, the phone's own voice, and the LLM only when the rules fail.
  - If the realtime connection fails, the same audio is sent the ordinary way.
- **Why:** the user said "for testing… low cost option, for presenting infront of the judges no matter the cost we want best and fast output".
- **Instead of:** one fixed mode; upload-only.
- **Measured by:**
  - realtime final text about 0.3 s after she stops (in the app, `sttMs` was about 700 ms);
  - cost per entry about ₹0.10 (Best) against about ₹0.05 (Low cost);
  - Low cost made no Sarvam voice calls.
- **Result:**
  - `b638ad4`.
  - Realtime on a real phone with a real voice is still unverified.

### V-08 · Cut cloud cost: trim silence, keep spoken replies on the phone (7 Dec)
- **Decided:**
  - Trim silence before and after each recording; the 2 s end pause is not uploaded.
  - Store each Sarvam voice reply as a small MP3 on the phone. "Likh liya" and the greeting are paid for once.
- **Why:** after the first real test the user asked "calculate cost of everything for sarvam total".
- **Instead of:** paying for every reply every time.
- **Measured by:** cost per worker per month, from Sarvam's pay-as-you-go prices:
  - speech-to-text ₹0.49 per minute;
  - voice ₹2 per 1,000 characters;
  - LLM ₹10 / ₹25 per million tokens in / out.
- **Result:**
  - About **₹46 → ₹15–18 per worker per month**.
  - A dashboard puzzle was explained: ₹0.07 counted only LLM tokens, while 2 credits covered speech-to-text and voice (about ₹1.52, or ₹1.79 with GST).

### V-09 · Other people talking does not create entries (7 Dec)
- **Decided:**
  - A yes / no / "chhodo" counts only as a short answer, or at the start of a sentence.
  - After a long stretch of other talk the app asks "just say haan". The second time, it leaves the entry unsaved with the ✓ button.
  - "Ruko / ek minute / थांबा" pauses the app.
  - In Best mode the LLM is told to use only her own words about her work.
- **Why:** the user asked "what happens when… someone interrupts and starts talking to them".
- **Instead of:** taking any "haan" heard anywhere; the rules alone.
- **Measured by:** an end-to-end test with a fake mic playing a two-voice clip: *"Mehta madam ke yahan jhaadu pocha ho gaya — arre suno, do sau ka doodh le aana"*.
  - The LLM ignored the ₹200 for milk. The rules alone would have saved ₹200.
  - `interruptions.test.ts`.
- **Result:** shipped in `b638ad4`.

### V-10 · Android: native speech behind browser-API shims (4 Dec)
- **Decided:**
  - Wrap Android `SpeechRecognizer` and `TextToSpeech` in a Kotlin plugin.
  - Expose them as `window.SpeechRecognition` / `speechSynthesis`, so `speech.ts` is unchanged.
- **Why:** an Android WebView has no Web Speech API and no `speechSynthesis`.
- **Instead of:** rewriting the speech layer for Android only.
- **Measured by:** `speechShims.test.ts` and checks on the Android 16 emulator: female voices, en-IN recognition.
- **Result:** `101d317`.

### V-11 · Phone mic "blocked" fix, and a fallback recognizer (7 Dec)
- **Decided:**
  - Declare `MODIFY_AUDIO_SETTINGS`.
  - If the WebView mic is refused, fall back to Android's recognizer.
- **Why:** on the user's phone the mic said "blocked" even after permission was given. The WebView asks for this permission together with `RECORD_AUDIO`.
- **Instead of:** asking users to change settings.
- **Measured by:** the user confirmed on their phone ("yes works").
- **Result:** `b638ad4`.

### V-12 · Echo Pod: hold-to-talk Bluetooth mic (4 Dec)
- **Decided:**
  - Add a Scan for Echo Pod button.
  - Port `PodManager.kt` unchanged from the working Echo Notes app.
  - Hold the button, speak, release: the 16 kHz audio is transcribed (Sarvam first with a key, else Android's on-device recognizer, else its service) and enters the conversation.
- **Why:**
  - Wet or busy hands; the phone stays in the bag.
  - The hardware is a differentiator.
  - The firmware was already proven.
- **Instead of:** phone mic only; writing a new BLE stack.
- **Measured by:** transcription of pod audio on Android 16. First it returned empty text, because audio was fed 4× faster than real time. With real-time pacing and silence padding it worked: Hindi and English correct, Marathi exact.
- **Result:**
  - Shipped.
  - **A real scan and connect with the physical pod is not yet verified.**
  - Replies play from the phone, not the pod speaker.

### V-13 · Interrupting is by tap, not by voice
- **Decided:** no voice barge-in. Mute, stop and replay are taps, plus "bas" when the mic is open.
- **Why:** the playback and mic arbitration needed to be reliable first. Barge-in risks double saves.
- **Instead of:** always-on barge-in.
- **Measured by:** plan.md's phase 3 gate: 0 duplicate saves under a double "haan".
- **Result:** documented as a known limit in plan.md.

---

## 5. AI and answering

### A-01 · Rules first: a deterministic bilingual parser (28 Nov)
- **Decided:**
  - Pure TypeScript, under 1 ms per sentence.
  - Steps: normalise the script → match the household (fuzzy, both scripts) → find the intent → read the amount → resolve the date → read back, or ask for one missing field.
- **Why:**
  - Fast: the read-back starts as soon as she stops.
  - Private: no network.
  - Works with no key.
  - Testable.
- **Instead of:** LLM-first parsing (slower, costs money, needs a key and a network).
- **Measured by:** the 30-sentence test set. The PRD target was 25/30. Live at `/#/bench`.
- **Result:** **30/30**, under 1 ms per sentence.

### A-02 · The LLM only proposes; local code validates and stores
- **Decided:**
  - The LLM is called only when the rules are unsure (intent unknown or confidence below 0.6), with the same JSON schema.
  - Retrieval, amounts and writes stay in local code. In plan.md's words: "an optional AI provider may only propose an intent".
- **Why:** money must be exact and auditable. The app must behave the same with or without a key.
- **Instead of:** letting the LLM write entries or answer money questions.
- **Measured by:** keyless parity tests; the upgrade falls back silently on any network, quota or refusal error.
- **Result:** shipped (`upgrades.ts`).

### A-03 · Which LLM: Claude → Claude Opus 5.5 → Sarvam 105B (28 Nov → 4 Dec → 7 Dec)
- **Decided:**
  - 28 Nov: a Claude fallback with structured JSON output.
  - 4 Dec: Claude Opus 5.5 at medium effort, with the server-side refusal fallback.
  - 7 Dec: **`sarvam-105b-conversations`** whenever a Sarvam key is saved. Claude is used only when there is an Anthropic key and no Sarvam key.
- **Why:**
  - The user asked: "instead of claude we can use this only ryt".
  - One provider and one key for speech-to-text, voice and the LLM.
  - Built for Indian languages.
  - JSON mode, about 0.3 s per call, about ₹0.006 a sentence.
- **Instead of:** Claude as the main fallback (needs a second key; priced at $4 / $20 per million tokens).
- **Measured by:** cost and latency per sentence; a direct `llmParse` test.
- **Result:** shipped in `b638ad4`.

### A-04 · In Best mode, the LLM double-checks any sentence that is not crystal clear (7 Dec)
- **Decided:** in Best mode, call the LLM when the sentence is long, has several names or amounts, or the rules are unsure.
- **Why:** the rules rarely fall below 0.6 confidence, so the LLM almost never ran. Side talk (V-09) needs it most.
- **Instead of:** an LLM only below 0.6.
- **Measured by:** the two-voice interruption test (V-09).
- **Result:** Best mode costs about ₹0.10 per entry including this.

### A-05 · Retrieval contract: one person, one answer; questions never write (29 Nov)
- **Decided:**
  - Every money question becomes `{person, measure, period, language}`.
  - It reads only that person's saved records.
  - Drafts are never counted; the reply mentions an open draft once.
  - "Nothing recorded" is never shown as ₹0.
- **Why:** an answer that mixes in another household's money breaks trust.
- **Instead of:** the old payday recap: six facts in one breath, with the figure buried at the end.
- **Measured by:** `retrieval.test.ts`, which requires:
  - 100% exact amounts;
  - 0 cross-person leaks;
  - 0 writes from questions;
  - clarifying questions in ≤ 5% of cases where the meaning is clear.
- **Result:** phase 1 gate passed. Source: [retrieval-contract.md](../retrieval-contract.md).

### A-06 · Context memory and voice commands (29 Nov)
- **Decided:**
  - Follow-ups ("aur batao", "uska advance?").
  - Ask when two people share a name.
  - Commands: repeat, detail, mute, bas, help, change language, and moving between pages, in a hands-free session.
- **Why:** voice must be enough for every task (plan.md principle 1).
- **Instead of:** screen navigation only.
- **Measured by:** `commands.test.ts`. In Chrome all 14 tasks were done by voice with one tap (playback was simulated).
- **Result:**
  - Shipped.
  - The 6-user pilot gate was not run.

### A-07 · The "₹1 bug": durations are not money (7 Dec)
- **Decided:**
  - Add `isMoneyRun()`: a number next to a unit word (din, hafta, mahina, ghanta, kilo…) with no multiplier is not an amount.
  - Small bare numbers without digits are not amounts either.
- **Why:** "madam ne bola… ek hafta" was saved as ₹1.
- **Instead of:** treating any number as money.
- **Measured by:** the ₹1 cases in `interruptions.test.ts`.
- **Result:** fixed in `b638ad4`.

### A-08 · English balance questions answer the balance (7 Dec)
- **Decided:** English "still due / owe" questions map to `balance_due`, and the answers are written as natural spoken sentences.
- **Why:** English questions were falling through to other measures.
- **Instead of:** keyword answers.
- **Measured by:** a new test in `services.test.ts`.
- **Result:** shipped.

---

## 6. Offline

### O-01 · Local-first storage, with no backend and no account
- **Decided:**
  - IndexedDB through Dexie, on the phone.
  - Each entry keeps its raw transcript, which is never edited.
  - Edits keep a history, and deletes are soft.
- **Why:**
  - Privacy: the worker's money record never sits on a server.
  - Trust: what was said is kept.
  - The phone's data connection is patchy.
- **Instead of:** cloud sync or accounts (a PRD non-goal).
- **Measured by:**
  - entries survive a reload, closing the tab and airplane mode;
  - an entry is written the moment it is confirmed.
- **Result:** shipped. The only things that leave the phone are the speech audio and the summary she chooses to share.
- **Update (9 Dec):** an optional account and online copy now exist (O-09). With no server set up, this decision holds unchanged.

### O-02 · The app opens offline: precache everything (v2)
- **Decided:**
  - The build writes the hashed JS and CSS list into `sw.js`.
  - Lookups use `ignoreVary`.
  - Navigation falls back to the cached shell after 3.5 s.
- **Why:** offline, the page was blank. Only `index.html` was cached, and `Vary: Origin` made cache lookups miss.
- **Instead of:** caching only the page shell.
- **Measured by:** a production-build test: stop the server, reload, save a ₹250 advance, reload again.
- **Result:** fixed.

### O-03 · Read one month through an index
- **Decided:** query by the `date` and `[household_id+date]` indexes.
- **Why:** Home loaded every entry ever, on every write.
- **Instead of:** filtering in memory.
- **Measured by:** a history of 5,660 entries, median of 15 runs:

  | Screen | Before | After |
  |---|---|---|
  | Home | 45.6 ms | 1.9 ms |
  | Household page | 41.3 ms | 0.6 ms |

- **Result:** shipped, with identical totals. Source: [IMPROVEMENTS §5](../IMPROVEMENTS.md).

### O-04 · Backup to a file; no cloud backup on Android
- **Decided:**
  - Export and restore a JSON file. The restore is validated, idempotent and rolls back on failure.
  - Android has `allowBackup=false` and data-extraction rules that exclude everything.
- **Why:** a shared or changed phone is a real risk. The diary should not go to Google's cloud without the worker choosing.
- **Instead of:** Android auto-backup; cloud sync.
- **Measured by:** restoring the same file twice adds 0 entries; a foreign file is rejected; backup tests.
- **Result:** shipped.

### O-05 · Offline voice, part 1: phone recognizers and saved Sarvam clips (7 Dec, uncommitted)
- **Decided:**
  - **Listening offline:** with no network, use Android 12+'s on-device recognizer (`createOnDeviceSpeechRecognizer`) where the phone has one. Otherwise ask the usual recognizer to `EXTRA_PREFER_OFFLINE`. Buttons open Android's voice-download screens.
  - **Speaking offline:** "Save for offline · about ₹N" fetches the *fixed* sentences once in Sarvam's voice and plays them from the phone. Sentences with a new amount, date or name use the phone voice.
- **Why:**
  - The user said: "when we dont have internet… the user must listen to those low accuracy and robotic voice, how can improve it".
  - The earlier cache saved only replies already heard, so offline the user heard the robotic voice. The user asked "only if we use it, it remembers?"
- **Instead of:**
  - Stitching pre-recorded clips for every sentence (costed at about ₹62, at most about ₹150 once for six languages; not approved).
  - Re-checking with Sarvam once back online (proposed, not approved).
  - Doing nothing.
- **Measured by:** `offlinevoice.test.ts` (12 tests: sentences, cost, keep and prune, failure stop, offline playback).
- **Result:**
  - Built.
  - The cost of a save is shown before she taps.
  - The phone's voice data is listed for each language.

### O-06 · Offline voice, part 2: benchmark the open models before choosing (7–8 Dec)
- **Decided:** measure the open offline voices and recognizers on real speech and on a typical phone before building any of them in.
- **Why:** the user said "research properly… test all those models properly and give the result". On-device options vary widely by language.
- **Instead of:** picking a model from its documentation.
- **Measured by:** ([offline-voice-benchmark.md](../offline-voice-benchmark.md), raw data in `G:/voicebench/report/data.json`)
  - **Phone:** Redmi Note 9 Pro Max (Snapdragon 720G, Android 12).
  - **Listening:** word error rate on 30 FLEURS clips per language.
  - **Voices:** clarity as character error rate, scored by IndicConformer on 10 real app sentences per language.
  - **Naturalness:** UTMOS22. It is only a hint, because real human recordings score about 2.1, lower than every synthetic voice.
  - **Speed:** real-time factor (RTF) on the phone.
- **Result:**

  | Recogniser | Hindi | Marathi | Kannada | Tamil | Telugu | On the phone |
  |---|---|---|---|---|---|---|
  | **IndicConformer 600M** (MIT) | **10.2%** | **18.1%** | **20.1%** | **29.8%** | **20.4%** | RTF 0.25, 736 MB RAM |
  | Omnilingual 300M | 28.7% | 43.4% | 35.3% | 47.1% | 33.1% | RTF 0.48 |
  | Vosk small | 12.8% (Hindi only) | — | — | — | 72.6% | — |
  | Dolphin base | 34% | 66% | 101% | 71% | 68% | — |
  | Whisper small | 75% | 97% | 100% | 80% | — | — |

  - **Listening:** IndicConformer is clearly best in all five languages. Whisper and Dolphin are unusable for them.
  - **On the app's own sentences**, IndicConformer's character error rate was hi 6.6%, mr 3.3%, kn 5.9%, ta 5.1%, te 7.6%.
  - **Voices:** every voice except Meta MMS is clear on plain sentences (character error rate under 4.5%).
  - **Speed:** only **Piper** is faster than real time on the phone (RTF 0.196). Mithi Tiny takes RTF 1.96 and Mithi Edge 4.40 in their web engine.
  - **Numbers and English-letter names** ("₹2700", "Sharma ji") cause most errors: 5–27% character error rate. MMS turns "2700" into silence.
  - Rejected:
    - MMS: non-commercial licence, and it skips digits.
    - Whisper: loops and invents text.
    - Dolphin: misses most words.

### O-07 · Offline voice, part 3: what to build next (recommended, not built)
- **Decided (recommended):**
  1. Write numbers and names as words, in the reply's own script, before any offline voice reads them.
  2. Ship pre-made Mithi clips (about 4 MB) for the about 36 fixed replies. This replaces the paid "Save for offline".
  3. Use Piper through a native sherpa-onnx plugin for replies that change, after checking each voice's licence. Hindi Rohan needs permission.
  4. Offer IndicConformer as a per-language download for listening offline, after comparing it with Android's own on-device recognizer.
- **Why:** these follow from O-06. They give the biggest gain for the least cost.
- **Instead of:** paying Sarvam for every offline reply; the phone's robotic voice.
- **Measured by:** O-06.
- **Result:** open. Not tested yet:
  - Google phone voices (MIUI blocked the test install).
  - Sarvam as an online reference: it costs credits, so it waits for approval.

### O-08 · Don't spend Sarvam credits on research
- **Decided:** the benchmark skipped the Sarvam reference.
- **Why:** a standing team instruction. The free credit was ₹100, with about 94 left on 7 Dec.
- **Instead of:** using Sarvam as a gold-standard reference.
- **Measured by:** —
- **Result:** the online-versus-offline comparison is still missing.

---

### O-09 · An optional account and online copy: Supabase in Mumbai, phone number + PIN (9 Dec, uncommitted)
- **Decided:**
  - **Server:** Supabase, Mumbai region. One `records` table under forced Row Level Security, so only the owner can read her rows.
  - **Log-in:** a phone number and a 6-digit PIN, with no SMS. The real password is an HMAC of the PIN with a server secret. 5 wrong PINs lock the number, for longer each time. Public sign-up is off. A helper can reset a forgotten PIN using a separate admin secret.
  - **The phone stays the main copy.** It syncs on log-in, every 60 seconds, when back online and when the app is hidden. The phone wins a conflict.
  - **Sarvam goes through the server** for logged-in phones without their own key, with a daily limit per person.
  - **Delete my account** removes the account and the online copy; the diary on the phone is kept.
- **Why:**
  - The user asked for "a complete working app… proper secure app, with login etc, database".
  - The user chose Supabase in Mumbai, phone + PIN, and phone-first sync (9 Dec).
- **Instead of:**
  - Firebase: SMS log-in costs money and needs DLT registration, and the data would be NoSQL locked to Google.
  - Our own VPS: too much to make safe before 13 Dec.
  - SMS log-in.
  - A server-first design.
- **Measured by:** `tsc` clean; unit tests for phone and PIN checks and the sync helpers.
- **Result:**
  - Built, and **not yet run on a live project.**
  - Without the two `VITE_SUPABASE_…` build values, nothing changes: keyless mode (FR-15) still holds.
  - Setup guide: [server-setup.md](../server-setup.md).
  - Known gap: the PIN log-in does not prove she owns the number.
  - This changes O-01 for people who choose an account.

## 7. Android build, release and hosting

### B-01 · Docker image built for automated evaluation (28 Nov)
- **Decided:**
  - Two stages: Node 20 builds the app, nginx-alpine serves it.
  - No keys, a `/healthz` endpoint, and `Dockerfile.test` runs the tests in a container.
- **Why:** the user said "it must run fast in docker during ai automated evaluation".
- **Instead of:** a Node runtime image; asking evaluators to install Node.
- **Measured by:**
  - about 0.75 s from `docker run` to serving (warm), 1.4 s on the first start;
  - about 3 s to build the bundle;
  - content-type probes in `verify.*`.
- **Result:** shipped. In v2, Docker was not installed on the build PC, so `verify.ps1` was relied on.

### B-02 · GitHub Pages live link (30 Nov)
- **Decided:**
  - Relative asset and service-worker paths, so one build serves both `/` and `/Inkless/`.
  - A workflow deploys to Pages after the tests pass on every push to `main`.
- **Why:** the user said "live link will fetch extra points". A live link was an optional bonus.
- **Instead of:** Docker only.
- **Measured by:** no broken links; the full English flow was checked on the live site.
- **Result:** https://gaganraip29.github.io/Inkless/. The Pages site serves `main`, which does not have the 7 Dec redesign or the six languages yet.

### B-03 · Pin Node 20 (30 Nov)
- **Decided:** set `.nvmrc` and `engines`, and add `@types/node`.
- **Why:** the teammate's tests use Node 19+ globals (`crypto`, `CustomEvent`) and failed on Node 18.
- **Instead of:** writing around the newer globals.
- **Measured by:** 490/490 tests on a clean install.
- **Result:** shipped.

### B-04 · Capacitor 7 around the tested web app (4 Dec)
- **Decided:** a Capacitor 7 Android shell with targetSdk 36, minSdk 24 and appId `com.inkless.merahisaab`.
- **Why:**
  - It reuses the whole tested app (then 490+ tests, the parser and the payday maths).
  - Capacitor 8 needs Node 22+, and Capacitor 9 needs Node 24.
  - Play requires the newest target SDK.
- **Instead of:** a Kotlin or Flutter rewrite ("would throw that away"); a newer Capacitor.
- **Measured by:** the Android 16 emulator; 493 tests; a signed release AAB (3.4 MB) and APK built from a fresh clone.
- **Result:** `101d317`. Source: [PLAY_STORE.md §1](../../android/PLAY_STORE.md).

### B-05 · Release signing stays with the team; build scripts work from a fresh clone (4 Dec)
- **Decided:**
  - `make-upload-key.ps1` asks for the user's own password. The keystore and its properties file are git-ignored.
  - `build-release.ps1` sets JAVA_HOME and ANDROID_HOME, installs packages, and calls `.\gradlew.bat`.
- **Why:**
  - Secrets must never be handled by the assistant.
  - Windows' `NoDefaultCurrentDirectoryInExePath` hid `gradlew.bat`.
- **Instead of:** a shared key in the repo.
- **Measured by:** a fresh clone gives 493 tests, a web build, cap sync and a release AAB plus APK.
- **Result:** `815b2e7`, `297fef9`.

### B-06 · Privacy policy and data safety
- **Decided:**
  - A `public/privacy.html` page. Contact is through GitHub issues, with no personal email.
  - It says household names go to Sarvam when a key is set.
  - Test mode is described.
- **Why:** Play requires it, and it builds trust.
- **Instead of:** —
- **Measured by:** the page is live on Pages after the merge to `main`.
- **Result:** live.

---

## 8. Testing and QA

### T-01 · Test the engine before the UI; grow the test suite with every feature
- **Decided:** the normaliser, lexicon, numbers, dates, parser and payday maths were written and tested before any screen.
- **Why:** the core value is understanding speech correctly and getting the money right.
- **Instead of:** building UI first.
- **Measured by:** the unit test count: 87 (28 Nov) → 121 (v2) → 481 (29 Nov) → 490 (30 Nov) → 493 → 496 (4 Dec) → 518 (Test lab) → **557** (7 Dec, per the README; I did not re-run it).
- **Result:** every commit message records a full pass.

### T-02 · A live parser bench, and test hooks for AI evaluators
- **Decided:**
  - `/#/bench` runs the 30-sentence set in the browser.
  - Stable `data-testid` hooks.
  - Headless evaluators drive the flow through the typed box or a scripted fake recognizer.
- **Why:** the user said "ai automation easily passes the test".
- **Instead of:** manual demos only.
- **Measured by:** the bench shows 30/30. The hooks are listed in [TESTING §4](../../TESTING.md).
- **Result:** shipped.

### T-03 · One-command verification
- **Decided:** `scripts/verify.sh` / `verify.ps1` run install → type-check → tests → build → Docker build, run and probes (HTML, JS, CSS, manifest and `sw.js` content types, and the precache list).
- **Why:**
  - nginx's `types {}` block once served JS as `application/octet-stream` while `/healthz` still said OK.
  - A header check broke because of a literal CR character.
- **Instead of:** separate manual steps.
- **Measured by:** the script prints `ALL CHECKS PASSED`.
- **Result:** shipped.

### T-04 · Automated responsive QA with screenshots
- **Decided:** `scripts/test-v4.mjs` drives headless Chrome over:
  - widths 360, 390, 768 and 1440 px;
  - text at 100% and 130%;
  - every language, with a long household name.

  It writes screenshots to `docs/screens/v4/`.
- **Why:** large text and long Indic words clip easily. Tamil labels overflowed at 360 px / 130%.
- **Instead of:** eyeballing screenshots.
- **Measured by:** checks for no horizontal scroll, no clipped figure, no emoji as text, one mic, Yes / Change / Cancel always shown, and a double tap saving once.
- **Result:** 104 → 153 → **297/297** checks.

### T-05 · Test lab: measure accuracy with real voices (7 Dec)
- **Decided:** a hidden admin page (`#/lab`) with its own database. While test mode is on (red TEST bar), it logs every voice turn:
  - the recording;
  - the engine and what it heard;
  - what the app showed and said;
  - timings;
  - whether the entry was saved, corrected or cancelled.

  Testers can rate each turn, type what was really said (to get a word error rate and a meaning match), re-run a recording through Sarvam, Android or on-device engines, use a reading script, import WhatsApp voice notes, and export a ZIP (CSV, JSON, audio).
- **Why:**
  - The user asked for "a admin page… see the recording and the output given is correct or wrong… help us to improve the accuracy".
  - The 6 Dec strategy wanted "measured accuracy instead of vibes".
- **Instead of:** anecdotal testing; a separate tool.
- **Measured by:**
  - word error rate (word-level Levenshtein after normalising);
  - an accuracy table per engine;
  - `lab.test.ts` and `zip.test.ts`;
  - a test caught `audio/webm;codecs=opus` being uploaded as `.ogg`.
- **Result:**
  - `561d55f`.
  - **No real-user accuracy figures have been collected or published yet.**

### T-06 · Listening test kit for native speakers (29 Nov)
- **Decided:** 132 sample replies. Five native listeners per language rate each line 1–5 for Correct, Natural and Length, on a laptop and then on a ₹8–10k phone in a noisy room.
- **Why:** template tests cannot judge how natural a sentence sounds.
- **Instead of:** the team's own judgement.
- **Measured by:** the gate: at least 90% rated 4–5, and 100% heard with the right amount.
- **Result:** **not run.** Three wording questions are still open, for example "दो हजार सात सौ" versus "सत्ताईस सौ".

### T-07 · State plainly what is not verified
- **Decided:** every iteration lists what was *not* checked.
- **Why:** to stay credible with technical judges and to avoid false claims.
- **Instead of:** implied completeness.
- **Measured by:** —
- **Result:** open items as of 8 Dec:
  - a real phone with a real voice for the realtime and phone-mic paths;
  - the physical Echo Pod;
  - native review of five languages;
  - worker interviews;
  - Wispr Flow usage screenshots (`docs/flow/` does not exist);
  - the demo video.

---

## 9. Process decisions

| Decision | Why | Evidence |
|---|---|---|
| Build with Claude Code; the teammate built `dev` in parallel, merged on 30 Nov | Speed with a two-person team | `95f816a` by the teammate; merge `59ca0d7` |
| Every iteration ends with a verification run (tests, build, browser or emulator) before a push | AI and human graders run the code | Commit messages give test counts |
| No screenshots of the user's phone while they use it | A screenshot captured a private app; it was deleted (7 Dec) | Transcript |
| Never read or print secrets; the user creates the signing key | Basic security | `make-upload-key.ps1`; `.gitignore` |
| Wispr Flow use is required ("built hands-free with Wispr Flow") | The hackathon's theme; the build log asks each member for screenshots | [BUILD_LOG](../../BUILD_LOG.md), [official page](https://hackos.scaler.com/wispr/). **No screenshots in the repo yet** |

---

## Open questions and gaps (from this log)

1. **Real users:** 0 worker interviews and 0 real-user accuracy figures. The Test lab is ready to collect them.
2. **Native review:** Marathi, Kannada, Tamil and Telugu wording has had no native review.
3. **Field decision:** what "kitna hua" means (U-08) has not been checked with workers.
4. **Live site:** `main` and GitHub Pages lack the redesign, the six languages and offline voice. About 100 files are uncommitted on `android-app`.
5. **Hardware:** the physical Echo Pod has never been scanned or connected end to end.
6. **Offline next steps:** O-07 (numbers to words, Mithi clips, Piper, IndicConformer) are recommended, not built.
7. **Wispr Flow proof:** no screenshots or usage stats in `docs/flow/`.
8. **Server live test:** the Supabase project has not been created yet, so log-in, sync and the Sarvam proxy have not run end to end (O-09).
9. **Number ownership:** the PIN log-in does not prove she owns the number. Decide whether an SMS code at sign-up is worth its cost (O-09).
10. **Native review of the five new screen languages** (L-08) and of the 16 kinds-of-work names.
