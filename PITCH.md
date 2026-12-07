# Mera Hisaab · मेरा हिसाब — Pitch

### *"Bolo, hisaab likh jayega."* (Say it, and the record keeps itself.)

**Team Inkless** · *India Runs on Voice* (Scaler × Wispr Flow), Round 2
**Live demo: https://gaganraip29.github.io/Inkless/** · Slide deck: `docs/Mera-Hisaab-Pitch-Deck.pdf` · Code: https://github.com/gaganraip29/Inkless · Docker: `docker run -p 8080:8080 mera-hisaab` · Parser test bench: `/#/bench`

---

## 1. In one sentence

Mera Hisaab is a **voice-first work diary for domestic workers**. After each house she says one short sentence, in Hindi, Hinglish or Marathi, and the app keeps her own dated record of work, leave, advances and extra tasks. On payday it answers *"kitna hua?"* out loud and sends the employer a clear summary on WhatsApp.

It is **the worker's own record**, kept by **her own voice**, on **her own phone**.

---

## 2. The problem: pay settled from someone else's memory

India's domestic workers are paid on **spoken agreements**. Nothing is written down: not the monthly amount, not the days off, not the ₹500 taken mid-month, not the Sunday party she stayed late for. On payday all of it is settled from memory, and usually it is the **employer's** memory and the **employer's** notebook.

**The scale and the evidence (sources in the PRD):**

* **2,89,04,451** domestic and household workers are registered on e-Shram, as of 3 March 2025 (PIB, 10 March 2025). That is about 2.9 crore people, and it counts only the registered ones.
* **99%** of about 12,000 surveyed domestic workers in six northeast states had **only oral contracts** (Crux survey, December 2020).
* The same survey found that **most work seven days a week**, and most get **no annual leave without a pay cut**.

**What goes wrong every month:**

1. **Leave disputes.** Pay is cut for leave that the worker remembers differently. Nobody can check.
2. **Advances.** Money taken mid-month is forgotten, or it is **counted twice**.
3. **Unpaid extras.** A party, guests, or deep cleaning before Diwali go unpaid, because nothing was agreed in writing.
4. **Tools built for the other side.** Existing salary and attendance apps are made for the **employer** to keep. The person with the weakest position has no record at all.

A worker serving three or four households carries all of this in her head, for every house and every month.

---

## 3. Who it is for

| | Who | What they need | Constraints |
|---|---|---|---|
| **Sunita** (primary user) | A part-time domestic worker serving 3–4 households: jhaadu-pocha, bartan, some cooking. She speaks Hindi at work and Marathi at home. | To know what each house owes, to prove her leave and advances, and to *say* it rather than type it | A basic Android phone, sometimes shared with family; limited reading; short gaps between jobs; patchy data |
| **Sharma ji** (receives the summary) | A household that pays Sunita a fixed monthly amount | A clear, short monthly summary, so pay can be settled without an argument | Will not install an app. Reads WhatsApp. May prefer English or Hindi. |
| **Ravi** (future user) | A garage mechanic | Jobs, parts and udhaar (credit) logged by voice | Dirty hands, a noisy workshop |
| **Meena** (future user) | A home-based tailor | Orders, advances and delivery dates for each customer | Many small orders, paid in parts |

The personas are illustrative, not real people. They will be replaced by what we hear in interviews.

---

## 4. Why voice, and why this is a voice product rather than a ledger with a mic

* **No typing, no English, no reading** are needed anywhere in the core flow.
* **Logging takes seconds** between homes, even with busy or wet hands.
* **It matches how these agreements are already made: out loud.** The record now takes the same form as the agreement.
* Speaking to a phone is likely already familiar from **WhatsApp voice notes**. This is an assumption we will confirm in user interviews.

Every step of the core task is done **by speaking**:

| Step | She says | The app says |
|---|---|---|
| Log | *"Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila."* | *"Sharma ji — jhaadu, bartan, paanch sau rupaye advance. Sahi hai?"* |
| Correct | *"Nahi, teen sau."* | *"Sharma ji — jhaadu, bartan, teen sau rupaye advance. Sahi hai?"* |
| Confirm | *"Haan."* | *"Likh liya."* (and a chime) |
| A missing field | *"Mehra ji ke yahan bartan ho gaya."* | *"Mehra nahi mila. Kaunse ghar? Gupta, Sharma ya Verma?"* |
| Payday | *"Sharma ji ka kitna hua?"* | *"November: 27 din kaam, 3 chutti, 500 advance, 200 extra. Aapka hisaab: ₹2,600."* |
| Recap | *"Aaj kahan kaam kiya?"* | *"Aaj: Sharma ji — jhaadu, bartan; Verma ji — chutti."* |
| New household | *"Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti."* | *"Naya ghar: Mehta ji — chaar hazaar rupaye mahina… Sahi hai?"* |

The **only** tap the worker needs is the mic button. Sharing the summary is one more tap, because sending a message must always be her choice.

---

## 5. The demo flow: one continuous take, end to end

1. **Log → read-back → spoken correction → confirm → saved.** Money is **never** saved without a confirm.
2. **Payday question → spoken answer**, covering days worked, leave (against the allowed leave), advances, extras and the amount due.
3. **Share →** the employer gets this on WhatsApp, in the employer's own language:

```
Mera Hisaab · Sunita · November 2026 · Sharma household
Days worked: 27 · Leave: 3 (2 allowed) · Advance: 500 · Extra: 200
Amount due: ₹2,600
Recorded by voice on Sunita's phone, entry by entry.
```

The same summary is also available in Hindi (मेरा हिसाब … बकाया राशि) and Marathi (मेरा हिशोब … देय रक्कम). Each household can have a different employer language.

**Lead with the payoff, not with data entry.** The demo opens on the payday question and the employer's WhatsApp message, because that is the moment the product exists for.

---

## 6. What makes it different

1. **The worker holds the record.** Every other attendance or salary tool is kept by the employer. This one sits in the pocket of the person who has no payslip.
2. **Read-back is mandatory for money.** Speech recognition makes mistakes, so every entry is read back and saved only after *haan / ho / sahi*. A correction is spoken too: *"nahi, teen sau"* changes the amount and *"nahi, Verma ji"* changes the house. The app asks for **one missing field at a time** and never for the whole sentence again.
3. **Every entry keeps what was said.** The raw transcript is stored and never edited. Edits keep a history, and deletes are soft. Either side can check what was recorded and when. That builds trust, not just storage.
4. **Real Indian speech, in both scripts.** Chrome's Hindi recogniser returns Devanagari, people type Hinglish, and Marathi adds suffixes (वर्मांकडे, गुप्ते काकूंकडून) and compound numbers (पाचशे, अडीच हजार). The parser reads all of these: number words such as *dedh, dhai, saadhe, sawa, paune*; dates such as *kal, parson, somvar, 15 tarikh*; honorifics such as *ji, didi, kaku, tai, madam*; and fuzzy household names.
5. **Keyless and backend-free by design.** There is no account, no login and no server holding anyone's data. The full product runs from a fresh clone with no keys. API keys switch on **quality upgrades** (Sarvam speech-to-text, voice, and a Sarvam LLM fallback for unclear sentences, all on one Indian provider). They are never required.
6. **Honest about offline.** We say *"entries are saved on your phone"*, not "works offline". The browser decides where recognition runs, and it may need a connection. Records are always stored and readable offline.
7. **Built to extend.** A garage or tailor persona is a **vocabulary file**, not a rewrite. The repository includes a garage vocabulary, and a test shows the same parser handling *"Ravi ji ki gaadi ka puncture aur oil ho gaya"*.

---

## 6b. What the second iteration added

The first build proved the core loop. The second iteration (merged on 30 Nov) made it a product a worker can live with:

* **One mic, one big answer.** The home screen is a single mic button; every answer is one large figure, one spoken sentence and a small money table. Light and dark mode, large type, usable at 360 px. Screenshots: `docs/screens/v4/`.
* **Three languages, end to end.** The worker chooses the language she speaks and the screen language. Choosing **English** sets the screen, the microphone (Indian English) and the spoken replies to English; Hinglish/हिंदी and मराठी do the same in their language.
* **It remembers the conversation.** "Aur batao" reads the rows behind the last answer; "uska advance?" knows who "uska" is. When two people share a name, it asks instead of guessing.
* **Voice commands.** Repeat (phir se), detail (aur batao), mute (chup), stop (bas), help, change language, and moving between pages ("records dikhao", "Sharma ji kholo"), in a hands-free session.
* **Money in both directions.** Salary received, advances, salary paid in parts, and money she owes others ("Ramesh bhai ko kitna dena baaki hai?") are kept apart. A pay raise applies from a month onward and leaves earlier months untouched.
* **Safer data.** A save either fully happens or not at all; a double tap never duplicates an entry; demo data never mixes with her records; backup and restore to a file.
* **First run starts clean.** No sample households are added to a real diary; "Try the demo diary" opens a separate, labelled demo.

## 7. Proof that it works (measurable today)

| Check | Target in the PRD | Result |
|---|---|---|
| Utterances parsed correctly on the 30-sentence test set (Hinglish, Hindi in Devanagari, Marathi) | 25 / 30 (83%) | **30 / 30**. You can watch it live at `/#/bench`, with no setup. |
| Unit tests (parser, numbers, dates, corrections, payday maths, summary) | — | **550 / 550 pass**, both locally (Node 20) and inside Docker |
| The PRD worked example (₹3,000; 2 leave allowed, 3 taken; ₹500 advance; ₹200 extra) | ₹2,600 | **₹2,600**, exactly, as a unit test |
| Repo starts with no keys | Yes, from a fresh clone | **Yes.** `npm install && npm run dev` or `docker run` both work. `.env.example` lists optional keys only. |
| Time from a finished sentence to the read-back | under 2 s (team target) | The parser runs locally in **under 1 ms**, so no network round-trip is needed for understanding. |
| Docker: `docker run` to serving | — | **About 0.75 s** warm, 1.4 s on the first start (static nginx image, health check at `/healthz`) |
| Download to open the app | — | **About 435 KB** (186 KB gzipped app code + 248 KB of self-hosted fonts for Latin and Devanagari). Cached after the first visit; the optional AI SDK loads only when a key is set. |
| Live link | Optional bonus | **https://gaganraip29.github.io/Inkless/**, redeployed automatically after the tests pass on every push |
| Entries survive a reload or closing the tab | Yes | **Yes.** They are written to IndexedDB the moment they are confirmed. |

---

## 8. How it is built

* **App:** a mobile-first PWA built with Vite, React and TypeScript. It can be installed to the home screen and opens without the browser bar.
* **Speech in:** the browser Web Speech API with `hi-IN` or `mr-IN`, set once from her language choice. It stops after about 2 s of silence or a second tap. With a key, **Sarvam** speech-to-text is used instead, for code-mixed Hindi and Marathi.
* **Understanding:** a **rule-based bilingual parser**, which is deterministic, fast, private and testable. The steps are: normalise the script → match the household (honorifics stripped; exact, prefix or fuzzy match on transliterated skeletons) → pick the intent from keyword sets → read the amount from digits or number words → resolve the date → read back, or ask for the single missing field. With a key, **Sarvam's 105B model** (JSON mode, the same Entry schema, ~₹0.006 a sentence) is called **only** when the rules are unsure.
* **Speech out:** the browser's `speechSynthesis`, reading Devanagari so Hindi and Marathi voices pronounce it naturally. Tones and vibration mark every state for workers who don't read.
* **Storage:** IndexedDB through Dexie. There are three records (worker, household, entry). An entry stores `raw_text`, `confidence`, `confirmed`, `source` and its edit history.
* **Payday:** one pure function, unit-tested before the UI was built:
  `owed = pay − advances + extras − max(0, leave − allowed) × round(pay / working days)`.
  The leave deduction applies only when that household has opted in. By default, leave is shown and nothing is deducted.
* **Share:** the Web Share API, or a `wa.me` link carrying the summary text.
* **Deploy:** any static host, or the included Docker image (multi-stage build; nginx-alpine at runtime; no Node in production).

---

## 9. Trust and privacy

* **No server stores entries.** The only data that leaves the phone is the speech audio sent to the recogniser, and the summary she **chooses** to share.
* There is no account and no login. The privacy line is stated on first run, in her language.
* The record is presented as **"your record", never as a legal entitlement**. The app keeps a record; it does not rule on who is right.
* A shared family phone is a real risk. Edits keep a history today, and an optional PIN lock is on the roadmap (P2).
* Export to JSON gives her a portable copy of her own data.

---

## 10. What the product depends on (stated openly)

1. Speech recognition accuracy on real accents and in noisy kitchens. We mitigate this with mandatory read-back, spoken correction and the optional Sarvam upgrade.
2. An Android phone with Chrome and some mobile data for recognition.
3. A Hindi or Marathi voice on the phone for read-back. Without one, the app falls back to on-screen text plus a tone, with Sarvam TTS as a future option.
4. **Employers accepting a worker-held record** as the basis for settling pay.
5. **Workers trusting that the record stays on their own phone.**

---

## 11. Launch plan and customer validation

We will **validate with 3–5 real workers**, then **pilot with 50 workers for 30 days** through one partner organisation, and add a second segment **only if the pilot hits its targets**.

| Phase | What happens | Gate to the next phase |
|---|---|---|
| **0. Validate** | 3–5 interviews and hands-on tries, 10 minutes each, with consent | At least 3 of 5 say they would log daily |
| **1. Pilot** | 50 workers in one city for 30 days, recruited through a domestic workers' union, an NGO or a resident welfare association | 60% log at least 4 days a week; 50% of paydays settled using the summary |
| **2. Grow the segment** | More cities through the same kinds of partner. Employers who receive summaries refer their other staff (cook, driver). | Retention holds beyond 60 days |
| **3. Second segment** | Garage mechanics or tailors: a new vocabulary file and a new summary template | Phase 2 retention holds |

**Interview questions:**
1. How do you keep track of days, leave and advances today?
2. When did a payday last end in a disagreement, and what happened?
3. Would you say one sentence into your phone after each house? (Then let her try the prototype.)
4. Would your employer accept a WhatsApp summary from you?
5. Who else uses this phone?

With permission, the answers and a few spoken test sentences become **real test utterances** for the parser.

**Distribution is built into the product.** Every summary a worker sends reaches an employer, and that employer often has other household staff. The summary ends with a short line and a link to get the app. The product spreads along the exact relationship it serves.

**Pilot success metrics:** 90% of real entries need no correction; median time from tap to saved entry under 10 s; 60% of workers log at least 4 days a week; 50% of paydays settled using the shared summary.

---

## 12. Business model (hypotheses to test, none validated yet)

| Option | Who pays | Why they might | Main risk |
|---|---|---|---|
| **Free for workers, always** | Nobody | Trust and adoption come first | Needs another revenue line |
| **Partner-funded** | NGOs, unions, CSR programmes | A worker-rights tool whose impact they can measure | Slow, grant-based sales |
| **Pro for small businesses** | Garage owners, tailors, small shops | Jobs, credit and customer records by voice save time and money | Different needs from the domestic-worker MVP |
| **Employer staff ledger** | Households with several staff | One place to settle pay for all staff | Can pull the product back toward the employer's side |
| **Consent-based income record** | Lenders or insurers, with the worker's opt-in | Proof of steady income for people with no payslip | Sensitive data and regulatory work; only after trust is earned |

The principle is that **the worker never pays to own her own record**.

---

## 13. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Recognition mishears names or amounts | A wrong money record | Mandatory read-back for money; spoken correction; single-field follow-up questions; fuzzy household matching; the optional Sarvam upgrade |
| Browser speech needs a connection | A false "works offline" claim | We say "entries are saved on your phone"; entries are always stored offline; an offline voice queue is P2 |
| No Hindi or Marathi voice on the phone | Silent read-back | On-screen text plus tones; a Hindi voice reads Marathi Devanagari; Sarvam TTS later |
| Employers reject a worker-held record | Low payday use | A short, neutral summary in the employer's language; raw transcripts kept; a pilot through partners that employers trust |
| A shared phone exposes or alters records | Loss of trust | Edits keep a history; deletes are soft; optional PIN (P2) |
| Judges see "just a ledger" | Lower score | The demo leads with the spoken payday answer and the employer's WhatsApp; every step of the flow is voice |
| Scope creep across segments | No working flow | The MVP is domestic workers only; other personas are vocabulary files |

---

## 14. Roadmap

* **Now (built and live):** the full voice loop in English, Hinglish/Hindi and Marathi; spoken payday answer with money tables; employer summary in three languages; voice commands and follow-up questions; money she owes and salary paid in parts; on-device storage with backup; installable PWA; keyless; live link; test bench.
* **Next:** offline voice queue (record now, transcribe when back online); month close and archive; optional 4-digit PIN; Sarvam TTS for phones with no Indic voice; a native speaker's review of the Marathi lexicon; more languages (Bengali and Tamil are supported by the speech engine but not yet tested).
* **Later:** garage and tailor personas through vocabulary files; an employer-side read-only view through a link (still no employer app); a consent-based income record.

---

## 15. Hackathon compliance at a glance

| Rule | How Mera Hisaab meets it |
|---|---|
| The main task is done by speaking | Logging, confirming, correcting, asking the total and the daily recap are all spoken. The mic is the only control the core flow needs. |
| One core flow that works end to end | Log → read-back → correct → confirm → ask the total → share the summary |
| Code on GitHub, public, starts with no secret keys | Keyless mode (FR-15); `.env.example` lists optional keys only; Docker image needs no env vars |
| Pitch covering the problem, users, dependencies and launch plan | This document: sections 2, 3, 10 and 11 |
| Live link (optional bonus) | **https://gaganraip29.github.io/Inkless/** (GitHub Pages); the Docker image serves the same build on port 8080 |

---

### The ask

Mera Hisaab gives one of India's largest invisible workforces something it has never had: **a record of its own work, kept in its own words.** We are asking for the chance to take it from a working prototype to a 50-worker pilot with a partner organisation, and to prove that a spoken sentence a day can end the payday argument.

**मेरा हिसाब — मेरी आवाज़, मेरा रिकॉर्ड।** *(My account — my voice, my record.)*
