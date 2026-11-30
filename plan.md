# Mera Hisaab — Voice Assistant Upgrade Plan

**Status (29 Nov 2026, uncommitted):**
- **Phase 1 implemented.** See `docs/retrieval-contract.md` and `src/lib/retrieval.test.ts`.
- **Phase 2 implemented, except the human listening test.** See `src/lib/replies/`, `docs/voice-style-guide.md`, `docs/listening-test-kit.md` and `src/lib/replies.test.ts`. The listening test still needs native listeners; the kit is ready.
- **Phase 3 implemented, except the real-phone pilot.** See `src/lib/commands.ts`, `src/lib/commands.test.ts`, the session logic in `src/useConversation.ts`, and the command table in `docs/voice-style-guide.md`. In Chrome, all 14 tasks were done by voice with one tap (playback was simulated in that run). There is no voice barge-in: interrupting is by tap.
- **Phase 4 implemented.** See `src/lib/present.ts` (headline, T1–T5, WhatsApp text), `src/components/MoneyTable.tsx`, `src/lib/present.test.ts` (spoken, screen, table and WhatsApp figures agree) and `docs/design-system.md`. Responsive QA passed at 360, 390, 768 and 1440 px, at 100% and 130% text, in three languages, with a long name.
- **Phase 5 implemented, except the usability test and the rollout.** The single-mic interface is the default. The classic layout is behind `?ui=v3` or Settings → Layout. See `src/v4/`, `docs/design-system.md`, `scripts/test-v4.mjs` (104 checks, including one icon per screen) and `docs/screens/v4/`. Still to do: the 6-worker usability test, a screen-reader pass on a real phone, and retiring the classic components after rollout.
- The "X का कितना हुआ" meaning is provisional pending the field check in §7.1.
**Owner:** Product architecture & UX.
**Scope:** five features, delivered in five sequential phases. No phase starts until the previous phase has passed its exit gate.

---

## 0. Overview

### 0.1 Why

Mera Hisaab is a voice-first diary for domestic and service workers. Five capabilities exist in a basic form but miss the quality bar:

| # | Feature | What “good” means |
|---|---|---|
| 1 | Context‑memory retrieval layer | Returns the precise figure for the person asked about (“Sharma ji का कितना हुआ”, “Sharma ji ka advance kitna hua”) and shows it as a clean amount (₹0, ₹300). Never mixes in anyone else's data. |
| 2 | Spoken reply quality | Human‑like, short, exact. After “Sharma ji ke paas aaj mujhe 500 advance mila” the app says what it understood (who, how much, which direction, which day) in one natural sentence. |
| 3 | Voice‑only control | Every interaction (log, ask, confirm, correct, cancel, replay, mute, navigate, change language) works by speech alone. |
| 4 | Information presentation | Financial answers come as tables. Everything else uses the clearest format for that content (one sentence, a list, a card). |
| 5 | UI redesign | One microphone icon, an entirely new colour scheme, Apple‑inspired minimalism that expresses what the product does. The current design is not reused. |

### 0.2 Where we are today (baseline, measured 29 Nov 2026)

Probed through the current code (`src/lib/assistant.ts`, `src/lib/parser.ts`, `src/lib/phrases.ts`):

| Utterance | Current behaviour | Problem |
|---|---|---|
| “Sharma ji का कितना हुआ” | Payday recap: *“Sharma ji, November: 0 din kaam, 0 chutti (2 milti hain), 300 advance, 0 extra. Aapka hisaab: ₹2,700.”* | Six facts in one breath. The figure the worker wants is buried at the end, and the reply does not say *what* ₹2,700 is. |
| “Sharma ji ka advance kitna hua” | Asks *“Do you have to pay it, or did you receive it?”* | Over‑asks. For an employer an advance is incoming unless money is also owed to them, so the question is unnecessary. |
| “Sharma ji ke paas aaj mujhe 500 advance mila” | Saved correctly as a ₹500 incoming advance today. Read‑back: *“Sharma ji — paanch sau rupaye advance. Sahi hai?”* | The read‑back drops the direction (*mila*) and the day (*aaj*), so she cannot hear that it was understood correctly. |

What already exists and is reused, not rebuilt:

- **Resolver:** `resolve()` in `assistant.ts` separates action, person, money type, direction and period.
- **Answers:** `answerMoney()` in `answers.ts` already returns a figure plus the records behind it (`Insight`).
- **Storage:** an IndexedDB ledger (`db.ts`, `ledger.ts`) and exactly‑once saves (`drafts.ts`, `saveLedgerDraft`).
- **Playback:** the playback state machine in `speech.ts` (start, finish, fail, interrupt, mute) and the turn‑generation guard in `useConversation.ts`.
- **Demo:** an isolated demo database (`demo.ts`) that serves as the test fixture for every phase.

### 0.3 Principles, applied in every phase

1. **Voice first.** Speech is enough to complete every task. Screens confirm what was heard; they are never required.
2. **One person, one answer.** A question about Sharma ji reads only Sharma ji's records. No totals across people unless she asks for “sab” / “everyone”.
3. **Exact money.** Every amount is spoken and shown exactly: ₹0 is said as “zero rupaye”, not skipped. “Nothing recorded” is said as such, never as ₹0.
4. **Short first, detail on request.** One sentence answers; the table explains; “aur batao” (tell me more) reads the detail.
5. **Saved records only.** Drafts are never counted in answers; the reply says so when a draft is open.
6. **Local by default.** Retrieval, amounts and writes stay in local application logic. An optional AI provider may only propose an intent, which is validated locally.

### 0.4 Phase map

| Phase | Feature | Weeks | Exit gate (summary) |
|---|---|---|---|
| 1 | Context‑memory retrieval layer | 1–2.5 | 100% of the retrieval test matrix exact; zero cross‑person leaks |
| 2 | Spoken reply quality | 2.5–4.5 | ≥ 90% of replies rated natural and correct by native listeners; median reply ≤ 12 words |
| 3 | Voice‑only control | 4.5–6.5 | All 14 core tasks completed by voice only by 5 of 6 pilot users |
| 4 | Information presentation | 6.5–8 | Table templates live; 360 px to 1440 px with no clipping |
| 5 | UI redesign | 8–11 | Single‑mic interface shipped behind a flag, usability test passed, old design retired |

Total: about 11 weeks, plus a 1‑week buffer. Each phase ends with a demo build and a go / no‑go review.

### 0.5 Roles

| Role | Abbr. | Responsibility |
|---|---|---|
| Product architect | PA | Scope, phase gates, the intent and measure model |
| Voice / NLU engineer | VE | Resolver, follow‑ups, voice commands, speech in/out |
| Frontend engineer | FE | React components, layout, tables, design tokens |
| UX / visual designer | UX | Interaction model, mic states, palette, typography, motion |
| Language lead (Hindi, Hinglish, Marathi) | LL | Reply wording, number speech, review of every template |
| QA engineer | QA | Test matrices, automated suites, regression on 360/390/768/1440 px |
| Field researcher | FR | Pilot sessions with workers, listening tests on real Android phones |

---

## Phase 1 — Context‑memory retrieval layer (weeks 1–2.5)

### Objectives

- Every money question returns the exact figure for exactly the person asked about.
- A defined meaning for each everyday phrasing (“kitna hua”, “advance kitna”, “kitna baaki”, “kitna diya”).
- Follow‑ups (“aur pichhle mahine?”, “aur Mehta ji ka?”) reuse context safely and change only what was said.
- ₹0 is distinguished from “nothing recorded”.

### Detailed tasks

1. **Define the query contract (PA, VE).** Every retrieval resolves to:
   ```
   { person: id | "all" | unknown(name), measure, period, language }
   measure ∈ balance_due · advance_in · salary_received · to_pay · paid_out · job_received · job_price
   period  ∈ today · this_month · last_month · named month · date · all_time
   ```
2. **Fix the meaning of “kitna hua” (PA, LL).**
   - For an employer household, “Sharma ji का कितना हुआ” means *this month's balance still to receive*. The headline figure is that balance. Advances, extras and leave become supporting rows, not the reply.
   - For a person you owe, it means *still to pay*. For a service job, it means *received*.
   - Decision to confirm with the field team in week 1. The brief's example answer (“total is ₹300”) matches “advance received this month” in the demo data, not the balance. Section 7.1 lists the question we need answered.
3. **Default direction by role (VE).** “Sharma ji ka advance kitna hua” on an employer reads incoming advances, with no clarification question. Clarify only when the same person has both incoming advances *and* money owed to them, or when the person is not saved.
4. **Strict person scoping (VE, QA).**
   - Retrieval queries filter by `party_id` first, using the `[household_id+date]` and `party_id` indexes.
   - If the name is unknown, answer “Mehta ji aapki diary mein nahi hain” and never fall back to someone similar.
   - If two saved names match (“Sharma ji” and “Sharma aunty”), name both and ask which.
5. **Context memory store (VE).** Keep the current `ConvContext` (person, measure, period, language, timestamp), scoped per diary (real / demo).
   - Add: last answer id, last figure, and an expiry of 10 minutes or on topic change.
   - Context may fill a missing slot. It may never override a slot the user said explicitly.
6. **Zero vs unknown (VE).** Return `{ amount: 0, recorded: true }` vs `{ amount: null, recorded: false }` from every measure function in `ledger.ts`. These two cases get different reply templates in Phase 2.
7. **Retrieval test matrix (QA, LL).** About 120 cases:
   - **Coverage:** 3 languages × 7 measures × 4 periods, plus follow‑up chains, unknown names, duplicate names, ₹0, nothing recorded, and a draft open during the question.
   - **Fixture:** the demo ledger, so the cases are reproducible on any date.
8. **Read‑only guarantee (QA).** For every lookup case, assert that table counts before and after the question are identical.

### Deliverables

- `docs/retrieval-contract.md`: the measure definitions above, with worked examples.
- Updated resolver and measure functions: role‑based default direction, the “kitna hua” mapping, zero vs unknown.
- An automated retrieval suite (Vitest) with the 120‑case matrix and the leak / read‑only assertions.

### Timeline

| Week | Work |
|---|---|
| 1 | Contract, decision on “kitna hua”, test matrix written first |
| 2 | Implementation and suite green |
| 2.5 | Review, gate |

### Owners

PA (contract), VE (implementation), QA (matrix), LL (phrasing coverage).

### Exit gate

- 100% of matrix cases return the exact amount for the right person.
- 0 cross‑person leaks.
- 0 writes caused by questions.
- Clarification asked in ≤ 5% of cases where the meaning is determinable.

### Example retrieval outcomes (data: demo ledger)

| Utterance | Person | Measure | Period | Figure |
|---|---|---|---|---|
| Sharma ji का कितना हुआ | Sharma ji | balance_due | this month | ₹2,700 |
| Sharma ji ka advance kitna hua | Sharma ji | advance_in | this month | ₹300 |
| Aur pichhle mahine? | Sharma ji | advance_in | last month | ₹200 |
| Mehta ji ka advance kitna hua | Mehta ji | advance_in | this month | *nothing recorded* (spoken as such, not as ₹0) |
| Ramesh bhai ko kitna dena baaki hai | Ramesh bhai | to_pay | as of today | ₹300 |

---

## Phase 2 — Spoken reply quality (weeks 2.5–4.5)

### Objectives

- Replies sound like a helpful person, not a report. They are short and exact.
- Every write is read back with who, how much, which direction, and which day.
- Hindi, Hinglish, Marathi and English each get native phrasing written by the language lead. They are not translations of the English.

### Guidelines for spoken replies

1. **Lead with the answer.** Figure and person first; the period is attached only if it differs from “this month”.
2. **One idea per sentence; ≤ 12 words median, ≤ 20 maximum.** Detail goes on screen in the table, or is spoken only after “aur batao”.
3. **Say the direction with a verb, never with an ambiguous preposition.**
   - Use *se mila* (received from), *ko diya* (paid to), *ko dena hai* (still to pay).
   - Avoid *ke paas* (“with / at”) in replies: “Sharma ji ke paas ₹500 ka advance hai” can mean that Sharma ji *holds* ₹500.
   - The brief's example spoken reply is therefore rewritten in Section 6 so its meaning is unambiguous.
4. **Exact amounts.** Speak digits as words in the reply language (“paanch sau rupaye”, “पाचशे रुपये”, “five hundred rupees”). Speak ₹0 as “zero rupaye”. Never round.
5. **Confirm, then stop.** A read‑back ends with one short question (“Likh doon?”, “बरोबर?”), and the mic opens only after playback is confirmed (existing `played()` rule).
6. **Nothing recorded ≠ zero.**
   - Nothing recorded: “Is mahine Mehta ji se koi advance likha nahi hai.”
   - Recorded zero: “Ramesh bhai ka sab chuk gaya — zero rupaye baaki.”
7. **Mirror the user's language** (detected per utterance). Keep the user's own words for names (“Sharma ji”, not a transliteration variant).
8. **Drafts are mentioned once, briefly:** “₹200 wali entry abhi save nahi hui, use nahi gina.”

### Detailed tasks

1. **Reply template library (LL, VE).** One template per (intent × measure × outcome) in each language, about 60 templates, replacing the long‑form `paydayPhrase` for headline answers.
2. **Read‑back rewrite (LL, VE).** Every write read‑back includes direction and day: “Aaj Sharma ji se ₹500 advance mila — likh doon?”
3. **Number speech QA (LL, QA).** Check `spokenNumber()` across 0–1,00,000 in all three languages, including the Marathi “-शे” forms and Hinglish code‑mixing (“paanch sau”, not “five sau”).
4. **Prosody (VE).** Insert natural pauses at commas. Keep pace at 0.92–0.95. Speak amounts slightly slower. Prefer the female local voice; offline‑first voice selection already exists.
5. **“Aur batao” detail mode (VE).** A follow‑up reads the supporting rows (“₹500 advance, ₹200 extra, ek chutti katauti”).
6. **Listening evaluation (FR, LL).** 40 reply samples, rated by 5 native listeners per language on correctness, naturalness and length. A further 20 samples are played on a real ₹8–10k Android phone at a normal volume.

### Deliverables

- `src/lib/replies/` (planned): the template library, with unit tests asserting exact amounts and maximum word counts.
- `docs/voice-style-guide.md`: the rules above, with dos and don'ts per language.
- A listening‑test report with scores and fixes.

### Timeline

| Week | Work |
|---|---|
| 2.5–3 | Style guide and templates drafted |
| 3–4 | Implementation and number QA |
| 4–4.5 | Listening test, fixes, gate |

### Owners

LL (wording), VE (implementation), FR (listening tests), QA (amount assertions).

### Exit gate

- ≥ 90% of samples rated correct and natural.
- 100% of samples say the exact amount.
- Median ≤ 12 words.
- Every read‑back states direction and day.

### Example reply formats

| Situation | Spoken (Hinglish) | Spoken (English) |
|---|---|---|
| Balance question | “Sharma ji se is mahine ₹2,700 milna baaki hai.” | “Sharma ji still owes you ₹2,700 this month.” |
| Advance question | “Is mahine Sharma ji se ₹300 advance mila.” | “You got ₹300 in advances from Sharma ji this month.” |
| Write read‑back | “Aaj Sharma ji se ₹500 advance mila — likh doon?” | “Sharma ji gave you a ₹500 advance today — shall I save it?” |
| Saved | “Likh liya.” | “Saved.” |
| Recorded zero | “Ramesh bhai ko ab zero rupaye dene hain.” | “You owe Ramesh bhai nothing now — zero rupees.” |
| Nothing recorded | “Mehta ji se is mahine koi advance likha nahi hai.” | “No advance from Mehta ji is recorded this month.” |
| Unknown person | “Gupta ji aapki diary mein nahi hain. Jod doon?” | “Gupta ji isn't in your diary. Add them?” |

---

## Phase 3 — Voice‑only control (weeks 4.5–6.5)

### Objectives

- Every task can be completed without touching the screen after the first mic tap.
- Hands‑free loop: speak, hear the read‑back, say yes / correct / cancel, and the mic re‑opens only when needed.
- Text input is not required anywhere. A typed fallback may remain for accessibility (mic denied, speech impairment), hidden behind the mic's long‑press menu. It is never the primary path.

### Voice command grammar (all three languages)

| Intent | Examples | Behaviour |
|---|---|---|
| Confirm | haan, ho, sahi hai, likh do, yes, बरोबर | Saves the draft (exactly once) |
| Correct | nahi teen sau, nahi Verma ji, kal tha | Changes only that slot, then re‑reads |
| Cancel | chhodo, rehne do, cancel, राहू दे | Discards the draft |
| Replay | phir se bolo, dobara, again, पुन्हा सांग | Replays the last reply |
| Detail | aur batao, detail, sab batao | Reads the supporting rows |
| Stop / mute | chup, bas, stop, आवाज बंद | Stops playback; mute until “awaaz chalu” |
| Navigate | records dikhao, Sharma ji kholo, overview | Opens that view and announces it |
| Language | Marathi mein bolo, Hindi mein, English please | Switches the spoken reply language |
| Help | kya bol sakti hoon?, madad | Speaks three examples relevant to the current screen |
| Wake / continue | (tap once) or “haan, aur ek” | Keeps the session open for the next entry |

### Detailed tasks

1. **Command layer (VE).** Commands are matched before the money resolver when no draft slot is pending, and they stay available inside a draft (e.g. “phir se bolo”).
2. **Session mode (VE, UX).** One tap starts a session. The mic auto‑re‑arms after each reply while the session is active, and ends after 8 s of silence or “bas”. The existing rule that the mic opens only after playback has played still holds.
3. **Barge‑in (VE).** Speaking during a reply stops playback and starts listening. This uses the existing turn‑generation guard, so stale replies never resume.
4. **Spoken navigation (VE, FE).** Route changes are announced (“Records khol diye, Sharma ji ke”), and focus moves for screen readers.
5. **Error recovery by voice (VE, LL).**
   - Unrecognised input: one example relevant to what was being done.
   - Two failures: offer “bol kar dobara, ya madad?”, never a dead end.
6. **Offline behaviour (VE).** When recognition needs the network and is offline, say so by a tone plus speech (“Abhi internet nahi hai, entry baad mein boliye”), and keep the draft.
7. **Voice‑only test protocol (QA, FR).** 14 core tasks are run with the screen face down: add household, log work, leave, incoming advance, money to pay, payment, correct, cancel, ask balance, ask advance, follow‑up month, follow‑up person, replay, switch language.

### Deliverables

- The voice command grammar (`src/lib/commands.ts`, planned) with tests in all three languages.
- A session‑mode microphone controller.
- A voice‑only usability report from 6 pilot users on their own phones.

### Timeline

| Week | Work |
|---|---|
| 4.5–5.5 | Grammar, session mode, barge‑in |
| 5.5–6 | Navigation, recovery |
| 6–6.5 | Pilot, gate |

### Owners

VE (lead), UX (session model), QA (protocol), FR (pilot), LL (command phrasing).

### Exit gate

- ≥ 5 of 6 pilot users complete all 14 tasks by voice only.
- No task requires typing.
- 0 duplicate saves under barge‑in and double “haan”.

---

## Phase 4 — Information presentation (weeks 6.5–8)

### Objectives

- Money answers come as a headline figure plus a table of the records behind it.
- Non‑money answers use the simplest fitting format: one sentence, a short list, or a single card.
- The same data appears identically in the spoken reply, the screen and the WhatsApp summary.

### Format rules

| Content | Format |
|---|---|
| A single figure (balance, advance total) | Headline line: **₹300 · Advance received · Sharma ji · Nov 2026**, then a breakdown table |
| Several records (history, statement) | Table, newest first, amounts right‑aligned, tabular numerals |
| A yes / no fact (“Mehta House add hua?”) | One sentence plus one action (“Kholo”) |
| Options (two Sharmas, several debts) | Numbered list the user can answer by voice (“pehla”, “doosra”) |
| Errors and states | One sentence, in words, never colour alone |

### Table templates

Amounts are right‑aligned, and the money column is always labelled with its direction. On phones each row becomes a two‑line stacked card; columns are never dropped.

**T1 — Person statement (household, one month)**

| Item | Amount |
|---|---:|
| Monthly salary | ₹3,000 |
| − Advances received | ₹300 |
| + Extra work | ₹0 |
| − Leave deduction | ₹0 |
| **Due for Nov 2026** | **₹2,700** |
| − Salary received | ₹0 |
| **Still to receive** | **₹2,700** |

**T2 — Advances received (one person, period)**

| Date | Received from | Words she used | Amount |
|---|---|---|---:|
| 26 Nov | Sharma ji | “Sharma ji se ₹300 advance mila” | ₹300 |
| **Total, Nov 2026** | | | **₹300** |

**T3 — Money to pay (one person)**

| Date | Entry | Status | Amount |
|---|---|---|---:|
| 23 Nov | Owed (planned) | ₹300 left | ₹800 |
| 27 Nov | Paid against it | Done | ₹500 |
| **Still to pay, as of today** | | | **₹300** |

**T4 — Service jobs (one day or one vehicle)**

| Date | Job | Price | Received | Balance |
|---|---|---:|---:|---:|
| 29 Nov | Activa | ₹700 | ₹700 | ₹0 |
| 29 Nov | Splendor | ₹1,200 | ₹1,000 | ₹200 |
| **Total** | | **₹1,900** | **₹1,700** | **₹200** |

**T5 — Overview (period)**

| Figure | Amount | Opens |
|---|---:|---|
| Received (cash) | ₹3,800 | Records: money in |
| Paid | ₹500 | Records: payments |
| Still to receive | ₹6,900 | Statement per household + job balances |
| Still to pay | ₹300 | Records: open debts |
| *Expected salary (not cash)* | *₹7,000* | *Per household* |

### Detailed tasks

1. **Table component (FE).** Semantic `<table>` with captions and header scopes, a stacked layout under 700 px, tabular numerals, and a visible total row.
2. **Answer card (FE, UX).** The headline figure uses the Phase 5 type scale, then the table, then “Words she used” as secondary detail.
3. **Single source (VE, FE).** The spoken template, the table rows and the WhatsApp text are all generated from the same measure result object. A snapshot test asserts that all three agree.
4. **Voice‑addressable lists (VE).** Numbered options are selectable by “pehla / doosra / teesra” and by name.
5. **Responsive QA (QA).** 360, 390, 768 and 1440 px, at 100% and 130% text, in Hindi, Marathi and English, with long names. Checks: no horizontal scroll and no clipped totals.

### Deliverables

- The `MoneyTable` component and templates T1–T5.
- Format rules added to the design system.
- A screenshot set at four widths.

### Timeline

| Week | Work |
|---|---|
| 6.5–7.5 | Components and templates |
| 7.5–8 | Responsive QA, gate |

### Owners

FE (lead), UX (layout), VE (single source), QA (responsive).

### Exit gate

- Every money answer has a headline plus a table.
- Spoken, screen and WhatsApp figures agree in 100% of snapshot tests.
- No clipping at any tested width.

---

## Phase 5 — UI redesign (weeks 8–11)

### Objectives

- Replace the current interface entirely. The microphone is the product.
- Apple‑inspired minimalism: generous whitespace, one focal point, quiet chrome, precise typography, purposeful motion.
- An entirely new colour scheme. No colour, icon set or layout from the current design is reused.

### Layout principles

1. **One icon: the microphone.** It is centred in the lower third of the screen (thumb zone) and is the only icon on screen. Everything else is text.
2. **Three layers, top to bottom.**
   - **Context line:** a small grey line naming who and what is in focus (“Sharma ji · November”).
   - **Answer space:** the headline figure in large type, then the Phase 4 table.
   - **Mic:** with a one‑word state label under it.
3. **No persistent navigation bar.** Records, People and Overview are reached by voice (“records dikhao”) or by swiping up on the answer space into a sheet. Text links only, no icons.
4. **Draft state.** While a draft is open, two text buttons appear beside the mic: “Save” and “Change”. They exist only so a worker can still finish when speech playback has failed. They disappear afterwards.
5. **Desktop.** The same single column, max 640 px, centred. The table sheet opens as a right‑hand panel on screens ≥ 1100 px. Nothing is decorative.
6. **Motion.**
   - Durations 200–300 ms, spring easing on the mic.
   - The figure counts up only on the first appearance.
   - Respects `prefers-reduced-motion`.

### Microphone icon specification

| Property | Value |
|---|---|
| Glyph | Single‑stroke rounded microphone (SF‑Symbols‑like geometry), stroke 2 px at 24 px grid, drawn as inline SVG |
| Button | 88 × 88 px circle (phone), 96 × 96 px (desktop); hit area ≥ 96 px |
| Idle | Accent‑filled circle, white glyph, soft shadow `0 8px 24px rgba(accent, .28)` |
| Listening | Circle scales to 1.06; live waveform ring (3 concentric arcs) driven by the input level; label “Sun rahi hoon” |
| Thinking | Thin rotating arc around the circle; label “Samajh rahi hoon” |
| Speaking | Gentle breathing glow (opacity 0.6 → 1, 1.6 s); label “Bol rahi hoon” — tap to stop |
| Error / offline | Circle turns neutral grey with a small text note under the label; never red alone |
| Accessible name | Changes with state (“Bolna shuru karein”, “Sunna band karein”…) |

### Colour palette (new, not derived from the current greens)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F5F5F7` | `#000000` | App background |
| `--surface` | `#FFFFFF` | `#1C1C1E` | Answer sheet, tables |
| `--ink` | `#1D1D1F` | `#F5F5F7` | Primary text, figures |
| `--ink-2` | `#6E6E73` | `#A1A1A6` | Context line, labels |
| `--hairline` | `#D2D2D7` | `#38383A` | Table rules |
| `--accent` | `#3C46D6` (indigo) | `#7D86FF` | Microphone, focus ring, primary action |
| `--in` | `#0B7A6F` (teal) | `#4FD1C1` | Money received |
| `--out` | `#5E5CE6` (violet) | `#9E9CFF` | Money paid |
| `--owed` | `#B4530A` (amber) | `#FFB35C` | Still to pay |
| `--alert` | `#C9184A` | `#FF6B8B` | Errors (always with words) |

Contrast targets:
- Body text and figures ≥ 7:1 on `--bg`.
- Direction colours ≥ 4.5:1 for their text use.

QA verifies every pair with a contrast checker before sign‑off. Direction is always also written in words (“Received”, “Paid”, “To pay”).

### Typography

- **Font:** Inter (Latin) paired with Noto Sans Devanagari, both self‑hosted for offline use.
- **Scale:**

| Use | Size and weight |
|---|---|
| Figure | 56 px / 700, tabular numerals |
| Title | 22 px / 600 |
| Body | 17 px / 400 |
| Label | 13 px / 500, uppercase tracking +2% (Latin only) |

- **Line length:** ≤ 60 characters. Respects the OS text size up to 200%.

### Detailed tasks

1. **Design exploration (UX).** Three directions on the single‑mic concept, produced with the available Claude design skills (`frontend-design`, `ui-ux-pro-max`, `design-system`) as starting points, then refined by hand.
2. **Design system (UX, FE).** Tokens above as CSS custom properties with light and dark sets, mic component states, the table component from Phase 4, and text buttons.
3. **Prototype and usability test (UX, FR).** A clickable prototype with 6 workers and 2 helpers. Measures: time to first correct entry, whether each user finds Records by voice and by swipe, and whether every mic state is understood without explanation.
4. **Build (FE).** A new shell behind a `ui=v4` flag. Old components are retired, not restyled. The data layer, conversation hook and exactly‑once saves are kept unchanged.
5. **Accessibility pass (QA).** Keyboard and switch access, screen reader labels for every state, focus order, 200% text, reduced motion, and dark mode.
6. **Rollout (PA).** Two weeks of flag rollout to the pilot group, then a default switch and removal of the old styles.

### Deliverables

- Design specification (Figma or HTML), tokens file, and mic component.
- The new interface behind a flag, then default.
- Usability and accessibility reports, and before/after screenshots at 360, 768 and 1440 px.

### Timeline

| Week | Work |
|---|---|
| 8–8.5 | Exploration |
| 8.5–9.5 | System and prototype test |
| 9.5–10.5 | Build |
| 10.5–11 | Accessibility, rollout, gate |

### Owners

UX (lead), FE (build), FR (testing), QA (accessibility), PA (rollout).

### Exit gate

- One icon on every screen.
- No reused colour from the current palette.
- ≥ 5 of 6 users complete the core flow without help.
- WCAG AA met.
- No regressions in the retrieval or voice suites.

---

## 6. Worked example — the brief's two utterances, end to end

**1. “Sharma ji का कितना हुआ”** (demo data: ₹3,000 salary, ₹300 advance this month, nothing paid yet)

- **Spoken:** “Sharma ji se is mahine ₹2,700 milna baaki hai.”
- **Screen headline:** **₹2,700 · Still to receive · Sharma ji · Nov 2026**, then table T1.
- **If she follows up with “aur advance?”:** “Is mahine Sharma ji se ₹300 advance mila.”

> If the field decision in Phase 1 (task 2) is that workers mean *advance* when they say “kitna hua”, the headline becomes **₹300 · Advance received**, matching the brief's example (“Sharma ji's total is ₹300”). Only the mapping table changes; the templates stay the same.

**2. “Sharma ji ke paas aaj mujhe 500 advance mila”** (a write)

- **Read‑back:** “Aaj Sharma ji se ₹500 advance mila — likh doon?”
- **After “haan”:** “Likh liya. Is mahine ab tak ₹800 advance.” (The running total is optional and ≤ 12 words.)
- **Screen:** **₹500 · Received · Sharma ji · Today**, then a Save / Change pair, but only if playback failed.
- The brief's sample reply “Sharma ji ke paas aaj ₹500 ka advance hai” is not used: *ke paas* reads as “Sharma ji holds ₹500” (Phase 2, rule 3).

---

## 7. Risks, decisions and dependencies

### 7.1 Decisions needed before Phase 1 week 2

| Decision | Options | Recommendation |
|---|---|---|
| What “X का कितना हुआ” means for an employer | Balance still to receive (current behaviour) / advance received / everything recorded | Balance still to receive, advance as the follow‑up. Confirm with 5 workers in week 1. |
| Typed fallback | Remove / keep behind long‑press | Keep behind long‑press for accessibility. Voice remains sufficient for every task. |
| Save / Change text buttons during a draft | Remove for pure single‑mic / keep transiently | Keep transiently. Without them a worker whose phone cannot play speech cannot finish an entry. |

### 7.2 Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Browser recognisers mishear amounts | Wrong records | Read‑back with direction and day; exactly‑once confirm; listening tests on real phones |
| Marathi TTS missing on many phones | Unheard replies | Hindi‑voice fallback already exists; on‑screen headline always present |
| Session mode keeps the mic open too long | Privacy, battery | 8 s silence timeout; visible listening state; “bas” always stops |
| Redesign regresses proven flows | Lost trust | Flagged rollout; retrieval and voice suites run as gates; old shell kept until the Phase 5 gate |
| Scope creep across phases | Missed dates | Phase gates; anything new goes to a backlog, not into the current phase |

### 7.3 Dependencies

- **Phase 2** templates depend on the Phase 1 measure result object.
- **Phase 3** commands depend on Phase 2 reply templates (help and recovery wording).
- **Phase 4** tables depend on the Phase 1 records‑behind‑the‑answer output (`Insight`).
- **Phase 5** depends on Phases 3 and 4. The single‑mic layout only works once voice navigation and the table sheet exist.

---

## 8. Acceptance checklist

- [ ] Overview and objectives (Section 0)
- [ ] Five phases with clear boundaries and gates (Phases 1–5)
- [ ] Objectives, tasks, deliverables, timeline and owners per phase
- [ ] UI redesign: single mic icon, new colour palette, Apple‑inspired layout principles (Phase 5)
- [ ] Retrieval and spoken‑reply guidelines with example formats (Phases 1–2, Section 6)
- [ ] Financial table templates T1–T5 (Phase 4)
