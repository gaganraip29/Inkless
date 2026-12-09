# Mera Hisaab: who is it really for?

**What this is:** a research list of the customer segments Mera Hisaab could serve, so the team can pick its hackathon target. It covers 66 segments: workers, the people who employ or pay them, and the organisations that could reach or pay for them.
**Written:** 8 Dec 2026, for *India Runs on Voice* (Scaler × Wispr Flow).
**Status:** desk research only. Nobody has been interviewed yet. Every "in her words" line is a guess to test, not a quote.

**How to read it**

* **[F]** marks a sourced fact. Its source number (S1, S2 …) is listed in [§9 Sources](#9-sources).
* **[E]** marks our own estimate or judgement. Each [E] says how it was worked out, so it can be checked.
* **Scores** run from 1 (low) to 5 (high), defined in [§3](#3-how-segments-are-scored).
* **Verdict:** ✅ fits the app as built today · 🟡 fits after a contained change · 🔴 poor fit: needs a different data model or a different product.

---

## 0. The short version

1. **The best fit is still the user the app was built for:** a part-time domestic worker who serves 2–5 houses (A1).
   * She has the burning problem: in a 5,019-worker Maharashtra survey, 98.5% are paid in cash, about half have pay cut for leave, and about a quarter take salary advances [F S3].
   * Almost no one has a written contract [F S3].
   * The app does her whole job today, with no new features.
2. **Two close neighbours score almost as high:**
   * **Part-time cooks (A4):** the same flow, more "extra" disputes (guests, parties), and more income to pay with.
   * **ASHA health workers (F1):** a pan-India burning pain (incentives paid 2–6 months late, in lump sums nobody can reconcile [F S23]) and an unusually organised channel. They need one new feature: an activity-incentive list.
3. **The payday maths is symmetric.** "What does Sharma ji owe me" and "what do I owe Kamla" are the same sum with the words flipped. So **employers (B1–B3)** and look-alike businesses (**tuition teachers E9, tiffin services E8, small landlords E10**) are a wording change away, not a rebuild.
4. **The jobs diary already serves repair trades.** Mechanics (E6), electricians and plumbers (D4), and masons and painters (C2) can use it now.
5. **Many large segments are poor fits today**, because they need quantities × rates, day rates, group ledgers or a backend:
   * agricultural and piece-rate workers;
   * kirana udhaar (crowded with Khatabook and OkCredit);
   * gig riders (the platform already keeps their record);
   * SHGs (LokOS exists [F S22]);
   * lenders.

   They are listed and scored, so nothing is ruled out silently.
6. **Who pays is the weak spot for every worker segment** (ability to pay is 2 out of 5 at best). The realistic payers are unions and NGOs, CSR programmes, and employers or employer-side upsells. Lenders come later, and only with consent. [§6](#6-ranked-top-10-shortlist) ranks the segments with this in mind.

**Top 10, ranked** (details in §6):

| Rank | Segment |
|---|---|
| 1 | Part-time domestic worker (A1) |
| 2 | Part-time cook (A4) |
| 3 | ASHA worker (F1) |
| 4 | Home tuition teacher (E9) |
| 5 | Domestic-worker unions and NGOs, as channel and payer (G1) |
| 6 | Full-time live-out domestic worker (A2) |
| 7 | Two-wheeler/garage mechanic (E6) |
| 8 | Independent electrician/plumber (D4) |
| 9 | Construction daily-wage worker (C1) |
| 10 | Small landlord/room-rent collector (E10) |

> **Second pass (added 8 Dec 2026): see [§10](#10-second-pass-owners-who-collect-from-many-people-pg-owners-and-similar).** It adds 15 segments of people who collect a monthly amount from many others: **PG owners**, home PGs, PG caretakers, coaching-hub hostels, student messes, self-study libraries, school vans, daycares, hobby classes and more. It names a sixth product shape ("many payers, one collector") and scores each segment on the same scale. Nothing in this section or the ones below it was changed.

---

## 1. What the app does today (the yardstick for "fit")

All of this was checked against the code on the `android-app` branch.

| Area | What exists today | Where |
|---|---|---|
| **Who speaks** | **One person**, the record keeper, on **her own phone**. No account, no server, no second user. | `src/lib/db.ts` (IndexedDB) |
| **Counterparties** | **Employers** (role `employer`): a monthly pay, agreed tasks, allowed leave, working days, an optional leave cut, dated pay terms (a raise applies from a month onward), and the language for the employer's summary. **People** (role `person`): someone she pays or owes, such as a shopkeeper or a relative. | `src/lib/types.ts` (`Household`, `PayTerms`, `LedgerEntry`) |
| **What it records** | Work done, with tasks (sweeping, mopping, dishes, cooking, clothes, childcare, party, guests, deep clean); leave; advances received; extras; salary received in parts; money she owes and payments she made; **jobs** (a named job with *charged* and *received* amounts, e.g. *"Activa service, 500 charge, 300 mila"*); the raw words of every entry; and edit history. | `src/vocab/domestic.ts`, `src/lib/services.ts`, `src/components/ServiceDiary.tsx` |
| **What it answers aloud** | Balance still to come from an employer this month, advances received, salary received, what she still owes a person, what she paid, and job receipts. Also a daily recap, follow-ups ("aur pichhle mahine?"), and a total for everyone only when asked ("sab"). | `docs/retrieval-contract.md`, `src/lib/answers.ts`, `src/lib/assistant.ts` |
| **Payday maths** | `owed = pay − advances + extras − leave cut`. The leave cut applies only if that employer has it switched on. The result is shown as *"your record"*, never as a legal entitlement. | `src/lib/payday.ts` |
| **Proof she can share** | A one-tap WhatsApp summary in the employer's language. | `src/lib/present.ts` |
| **Languages** | Speech in and replies in Hindi/Hinglish, Marathi, Kannada, Tamil, Telugu and Indian English. The screen language is chosen separately. Kannada, Tamil and Telugu were written without a native speaker and need review. | `src/lib/langs.ts`, README §9 |
| **Offline** | Records are always stored and readable offline, and the app shell is cached. In the **Android app**, Android 12+ uses its on-device recogniser when the language pack is installed. Fixed replies are cached in Sarvam's voice. New sentences use the phone's own voice offline. **On the website, recognition needs a connection.** | `android/.../EchoPlugin.kt`, `src/lib/offlinevoice.ts`, `src/lib/speech.ts` |
| **Hardware** | Echo Pod: a Bluetooth push-to-talk microphone. | README |
| **Not built** | Day-rate or piece-rate pay; quantity × rate (litres, pieces, tonnes, kg); groups or many members; a record shared between two phones; an employer-side view; PIN lock (P2); reminders; reading UPI or SMS. | PRD/README |

**The shape the app fits best:**

* **one speaker** who keeps **her own** record;
* **2–15 counterparties**;
* a **recurring arrangement** (usually monthly) plus **irregular cash events** (advance, extra, leave, part-payment);
* paid **mostly in cash**, so there is no digital trail to import;
* she wants a **spoken answer** and a **shareable summary**.

A second, smaller shape is a **job-by-job trade**: name the job, what was charged, and what was received.

**What it is not:**

* a shop's customer ledger (hundreds of entries a day);
* a payroll or compliance tool;
* a group or SHG book;
* a quantity-based diary (litres, pieces, tonnes);
* anything that must be verified by a third party.

---

## 2. Market context: facts that shape every segment

### 2.1 The informal workforce

* **About 58% of India's workers were self-employed and about 20% were casual labourers in 2023-24** (PLFS, usual status) [F S9]. Only about a fifth earned a regular wage or salary [F S9].
* **e-Shram, the national register of unorganised workers, had 31.89 crore registrations by Aug 2026.** Women were 54.28% of them [F S2]. The largest occupation groups were agriculture, **domestic and household workers**, construction and apparel [F S2].
* **India's four labour codes came into force on 21 Nov 2025** [F S30]. They require appointment letters, extend the minimum wage beyond "scheduled" jobs, and bring gig workers into social security [F S30].
  * *Open question:* how far this reaches **domestic workers in private homes** is unclear. Neither the codes as reported nor this research settles it.
* **Gig and platform workers:** 77 lakh in 2020-21, projected to reach 2.35 crore by 2029-30 (NITI Aayog) [F S8].

### 2.2 How many domestic workers? Sources disagree by a factor of ten

| Count | Source | Type |
|---|---|---|
| 39 lakh (2011-12) | NSSO 68th round, via a government release cited by YUVA [F S3] | sample survey |
| ~52 lakh (2017-18) | PLFS 2017-18, cited in a scholarly paper [F S6] | sample survey |
| ~47.5 lakh | "government estimate", per a 2026 article [F S6] | unclear |
| **2.83 crore** self-declared domestic workers (31 Dec 2023), of whom 7.14 lakh are in Maharashtra | e-Shram, cited by YUVA [F S3] | self-registration |
| 2.89 crore (Mar 2025) | e-Shram occupation table in a PIB release, as cited in this project's PRD and PITCH [F S1]. The PIB copy could not be opened (HTTP 403), so this figure is not independently re-checked. | self-registration |
| 2–5 crore | unions and worker collectives, per a 2026 article [F S6] | advocacy estimate |

**[E] Our reading.** Surveys undercount domestic work: it is hidden, part-time and often a second job. Self-registration probably overcounts, because some women doing unpaid housework may register under this heading.

We use **0.5–1.5 crore paid domestic workers** as a working range. Our serviceable estimate for **urban, part-time, multi-house workers with a usable Android phone at home** is about **13–38 lakh women**:

* 0.5–1.5 crore workers;
* × ~60% urban;
* × ~70% part-time across several houses (YUVA's sample was 83% [F S3], but it was union-reached and urban-heavy);
* × ~60% with a usable phone at home.

Every one of these multipliers is an assumption to check in interviews.

### 2.3 What the core worker's money life looks like

These figures come from the YUVA survey: 5,019 domestic workers across 15 districts of Maharashtra, run with a state network of 32 worker organisations [F S3].

| Finding | Figure |
|---|---|
| Part-time across several houses | **83%**; average of **2.5 houses** each |
| Education | **1 in 3 never went to school**; another **45%** studied to primary level only |
| Average monthly income | **just under ₹9,000** |
| Paid in **cash** | **98.5%** |
| Paid in the first week of the next month | **73.5%** |
| Written contract | **almost none** |
| Days off | **51%** get a fixed number each month; **31%** have no arrangement at all |
| Leave cut from pay | **27.3%** for *every* day off; **24.7%** for days beyond the allowance; 47.9% no cut |
| Salary advances or loans from employers | **~25%** (24.9%) |
| Pay cut for damage to household items | **18%** |
| Not registered with the state welfare board | **~70%** (57% never applied). 92% of those registered got no benefit. Over 30% are not on e-Shram. |
| Age | Mostly **35–55** |

Two more findings from other surveys:

* **9 in 10 women domestic workers** do extra unpaid work beyond what was agreed. They value it at **₹1,500–3,000 a month** (a survey of 2,500+ women) [F S4].
* In Bengaluru and Chennai, workers often need **about six houses** to reach the state minimum wage. Only **10 of 31** states and union territories list domestic work under the Minimum Wages Act [F S5].

**Why this matters for Mera Hisaab:** every one of these problems (leave, advances, extras, part-payments) is an entry type the app already records. Because pay is almost entirely cash, **the record cannot be imported from UPI**: it has to be spoken in, or it does not exist.

### 2.4 Phones, voice and payments

**Women's phones:**

* **Personal phone ownership among women** rose from 53.9% (NFHS-5, 2019-21) to **63.6%** (NFHS-6, 2023-24). Rural women: 57.4%. Urban women: 77.6% [F S11, secondary reporting of NFHS-6].
* **NSO's 2025 telecom survey:** **51.6% of rural women aged 15+ have no personal mobile phone** [F S11].
* **GSMA:** 81% of men and 72% of women in India owned a mobile phone in 2022 [F S12].
* **Shared phones:** a 2016 report on domestic-work platforms said more than half of India's domestic workers could not read and few owned smartphones [F S40, dated]. **[E]** Phones in low-income homes are often shared and controlled by men; this needs checking in interviews.

**Voice and Indian languages:**

* **IAMAI–Kantar ICUBE 2024:** 886 million active internet users; rural users now outnumber urban; **98% use Indic-language content** [F S10].
* The report's summary puts **voice-command users at roughly 15% of internet users** (≈140 million) [F S10, check the full PDF].

**Payments:**

* **UPI** handled **24.51 billion transactions in Aug 2026** [F S13]. Yet domestic workers are still paid **98.5% in cash** [F S3].
* **Voice already confirms payments for small merchants:** Paytm alone had **13.7 million** merchant device subscriptions (Sep 2025), with spoken alerts in 11 languages [F S14].
* **Street vendors:** UPI use among PM SVANidhi borrowers rose from about 45% to 83% between 2023 and 2025 [F S25].

### 2.5 Domestic work is being turned into a platform business

* **Instant home-help apps** (Snabbit, Pronto, Urban Company's InstaHelp) reached roughly **4 million bookings a month** combined by mid-2026, according to company claims reported in the press [F S29].
* **Snabbit's May 2025 round** was led by Lightspeed, with **Nexus Venture Partners** participating [F S29].
* **App work in the YUVA sample:** 47 workers found work through an app. All were paid per task, and **none had travel costs covered** [F S3].

**[E] Two implications for Mera Hisaab:**

* Workers increasingly mix app jobs with private houses, and nobody keeps the combined record.
* Investors on the judging panel will know this market.

### 2.6 Existing tools, and the gap

| Tool type | Examples | Who keeps the record | Gap Mera Hisaab fills |
|---|---|---|---|
| Shop udhaar ledgers | Khatabook, OkCredit (OkCredit claims 1 crore+ shopkeepers [F S26]) | the shop | Built for high-volume shop credit, typed, and kept by the stronger party |
| Staff attendance and salary apps | PagarBook, SalaryBox, Stafrix, StaffBee [F S38] | the **employer** | The worker has no copy of her own |
| Platform payout screens | Swiggy, Uber, Urban Company, Snabbit | the platform | Covers app work only, not private houses or cash |
| SHG books | LokOS (10.03 crore members digitised) [F S22] | the SHG and the government | A group ledger with a different job |
| Paper diary / memory | — | the worker (if she can write) | 1 in 3 core workers never went to school [F S3] |

**[E]** No product we found is **worker-held, voice-first and spread across several employers**. That is the white space.

---

## 3. How segments are scored

Each segment gets five scores from 1 to 5.

| Score | 1 | 3 | 5 |
|---|---|---|---|
| **P · Pain** | annoyance | money lost or argued over some months | money lost or argued over almost every pay cycle; no recourse |
| **F · Fit today** | different product | works after one contained feature | works with today's build (a vocabulary or template change at most) |
| **S · Size** (people in India) | < 1 lakh | 5–25 lakh | ≥ 1 crore |
| **R · Reach** | scattered, no channel | some channels (dealers, societies, social media) | an organised channel already gathers them (union, board, scheme, platform) |
| **A · Ability and willingness to pay**, counting the best realistic payer, not only the user | nobody will pay | some payer, small budget | a payer with a budget and a clear return |

**Totals:**

* **Sum** = P + F + S + R + A (maximum 25).
* **Wtd** = 2P + 2F + S + R + A (maximum 35).

Wtd counts pain and fit double, because a hackathon judges a working demo of a real problem. The ranking in §6 uses Wtd plus judgement. The tables show both, so the weights can be changed.

**Ties are broken by:**

1. fit today (can we demo it?);
2. reach (can we pilot it in 30 days?);
3. payer.

---

## 4. All 66 segments at a glance

The **side** column says where the segment sits:

* **W** = worker: she keeps her own record.
* **E** = employer or payer.
* **S** = self-employed: customers owe her.
* **I** = institution: a channel or payer, not a user.

The scores are explained in §3. Each segment's details are in §5.

| ID | Segment | Side | P | F | S | R | A | Sum | Wtd | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| **A** | **Domestic and household service workers** | | | | | | | | | |
| A1 | Part-time domestic worker, 2–5 houses (urban) | W | 5 | 5 | 5 | 4 | 2 | 21 | **31** | ✅ |
| A2 | Full-time live-out domestic worker, one house | W | 3 | 5 | 4 | 4 | 2 | 18 | 26 | ✅ |
| A3 | Live-in domestic worker (often an inter-state migrant placed by an agency) | W | 5 | 3 | 3 | 2 | 2 | 15 | 23 | 🟡 |
| A4 | Part-time cook, several houses | W | 4 | 5 | 4 | 3 | 3 | 19 | **28** | ✅ |
| A5 | Nanny, babysitter or japa (post-natal) maid | W | 3 | 4 | 3 | 2 | 3 | 15 | 22 | ✅ |
| A6 | Elder-care attendant at home (direct or through an agency) | W | 4 | 3 | 3 | 3 | 3 | 16 | 23 | 🟡 |
| A7 | Household driver | W | 3 | 4 | 3 | 2 | 3 | 15 | 22 | ✅ |
| A8 | Instant home-help app worker (Snabbit, Pronto, InstaHelp) | W | 3 | 3 | 2 | 3 | 3 | 14 | 20 | 🟡 |
| A9 | Housing-society car cleaner (20–40 cars, paid monthly) | W | 4 | 3 | 3 | 3 | 2 | 15 | 22 | 🟡 |
| A10 | Newspaper or water-can delivery with monthly billing | S | 3 | 3 | 3 | 2 | 2 | 13 | 19 | 🟡 |
| A11 | Istriwala or dhobi (laundry paid per piece, per household) | S | 4 | 2 | 3 | 2 | 2 | 13 | 19 | 🔴 |
| A12 | Housing-society staff employed through an agency (guards, housekeeping) | W | 4 | 3 | 4 | 3 | 2 | 16 | 23 | 🟡 |
| A13 | Gardener (mali) serving several homes | W | 3 | 5 | 2 | 2 | 2 | 14 | 22 | ✅ |
| **B** | **Employers and payers in the household economy** | | | | | | | | | |
| B1 | Urban household employing 1–3 part-time staff | E | 3 | 3 | 5 | 4 | 4 | 19 | 25 | 🟡 |
| B2 | Dual-income household with 3+ staff (cook, maid, driver, nanny) | E | 3 | 3 | 3 | 4 | 5 | 18 | 24 | 🟡 |
| B3 | Elderly person living alone who employs staff | E | 4 | 3 | 3 | 3 | 4 | 17 | 24 | 🟡 |
| B4 | NRI or out-of-town children managing their parents' staff | E | 4 | 2 | 3 | 4 | 5 | 18 | 24 | 🔴 |
| B5 | RWA or housing-society manager (staff and vendor dues) | E | 3 | 1 | 3 | 4 | 4 | 15 | 19 | 🔴 (crowded) |
| B6 | Domestic-worker placement agency | E | 3 | 1 | 2 | 3 | 4 | 13 | 17 | 🔴 |
| B7 | Home-care or nursing bureau paying attendants | E | 3 | 1 | 2 | 3 | 4 | 13 | 17 | 🔴 |
| **C** | **Daily-wage, construction, farm and seasonal work** | | | | | | | | | |
| C1 | Construction daily-wage helper (beldar), several contractors | W | 5 | 3 | 5 | 3 | 2 | 18 | 26 | 🟡 |
| C2 | Skilled trades: mason, painter, carpenter, tile or POP fitter | S | 4 | 4 | 4 | 3 | 3 | 18 | 26 | ✅ |
| C3 | Labour contractor (mukadam or thekedar) paying a gang | E | 4 | 2 | 3 | 3 | 4 | 16 | 22 | 🔴 |
| C4 | Small home-renovation contractor (client milestones, crew pay) | S/E | 4 | 3 | 3 | 3 | 4 | 17 | 24 | 🟡 |
| C5 | Agricultural labourer (landless, seasonal) | W | 4 | 2 | 5 | 2 | 1 | 14 | 20 | 🔴 |
| C6 | Sugarcane cutter couple (koyta) on a contractor's advance (uchal) | W | 5 | 2 | 3 | 3 | 2 | 15 | 22 | 🔴 |
| C7 | Brick-kiln worker on a season advance (peshgi) | W | 5 | 2 | 4 | 2 | 1 | 14 | 21 | 🔴 |
| C8 | Small or medium farmer who hires labour | E | 3 | 3 | 5 | 3 | 3 | 17 | 23 | 🟡 |
| C9 | MGNREGS worker tracking days and pending wages | W | 4 | 2 | 5 | 3 | 1 | 15 | 21 | 🔴 |
| C10 | Labour-chowk (naka) worker hired by the day | W | 5 | 2 | 3 | 2 | 1 | 13 | 20 | 🔴 |
| **D** | **Gig and platform workers** | | | | | | | | | |
| D1 | Food and quick-commerce delivery rider | W | 3 | 1 | 4 | 3 | 2 | 13 | 17 | 🔴 |
| D2 | Ride-hailing or fleet-attached cab/auto driver | W | 3 | 2 | 4 | 3 | 2 | 14 | 19 | 🔴 |
| D3 | Home-services app worker with off-app clients (beautician, technician) | S | 3 | 3 | 3 | 3 | 3 | 15 | 21 | 🟡 |
| D4 | Independent electrician, plumber or AC/RO technician | S | 4 | 4 | 4 | 3 | 3 | 18 | 26 | ✅ |
| **E** | **Micro-entrepreneurs and the self-employed** | | | | | | | | | |
| E1 | Kirana owner (customer udhaar) | S | 4 | 2 | 5 | 4 | 3 | 18 | 24 | 🔴 (crowded) |
| E2 | Street vendor (vegetable, fruit, food cart) | S | 3 | 2 | 5 | 4 | 2 | 16 | 21 | 🔴 |
| E3 | Milk vendor (doodhwala) delivering to homes | S | 4 | 3 | 3 | 3 | 3 | 16 | 23 | 🟡 |
| E4 | Dairy farmer selling milk to a collection centre | S | 3 | 2 | 5 | 4 | 2 | 16 | 21 | 🔴 |
| E5 | Home-based tailor (orders, advances, delivery dates) | S | 4 | 3 | 4 | 3 | 3 | 17 | 24 | 🟡 |
| E6 | Two-wheeler or garage mechanic | S | 4 | 4 | 4 | 3 | 3 | 18 | 26 | ✅ |
| E7 | Home beautician or small parlour | S | 3 | 3 | 3 | 3 | 3 | 15 | 21 | 🟡 |
| E8 | Tiffin or home-cooked meal service (monthly subscribers) | S | 4 | 4 | 3 | 3 | 3 | 17 | 25 | ✅ |
| E9 | Home tuition teacher (several families, monthly fees) | S | 4 | 4 | 4 | 4 | 3 | 19 | **27** | ✅ |
| E10 | Small landlord or room-rent collector (5–30 tenants) | S | 4 | 4 | 3 | 3 | 4 | 18 | 26 | ✅ |
| E11 | Auto or e-rickshaw owner renting to drivers | S | 4 | 3 | 3 | 3 | 3 | 16 | 23 | 🟡 |
| E12 | Small workshop or unit owner with 2–15 staff | E | 4 | 3 | 4 | 3 | 4 | 18 | 25 | 🟡 (crowded) |
| E13 | Home-based piece-rate worker (embroidery, zari, beedi, agarbatti, papad) | W | 4 | 2 | 5 | 4 | 2 | 17 | 23 | 🔴 |
| E14 | Kabadiwala or small scrap dealer | S | 3 | 2 | 3 | 2 | 2 | 12 | 17 | 🔴 |
| E15 | Waste picker selling to scrap dealers | W | 4 | 1 | 3 | 4 | 1 | 13 | 18 | 🔴 |
| E16 | Woman fish vendor (buys at auction on credit, sells on credit) | S | 4 | 2 | 3 | 3 | 2 | 14 | 20 | 🔴 |
| E17 | Farmer selling produce to a commission agent on credit | S | 4 | 2 | 5 | 3 | 2 | 16 | 22 | 🔴 |
| **F** | **Frontline workers and collectives** | | | | | | | | | |
| F1 | ASHA health worker (activity incentives, paid late) | W | 5 | 3 | 4 | 5 | 3 | 20 | **28** | 🟡 |
| F2 | Anganwadi worker or helper (honorarium plus reimbursements) | W | 4 | 2 | 4 | 5 | 2 | 17 | 23 | 🔴 |
| F3 | Self-help group (SHG) member | W | 3 | 2 | 5 | 5 | 3 | 18 | 23 | 🔴 |
| F4 | SHG bookkeeper, community resource person, bank sakhi or banking agent | W | 4 | 2 | 3 | 5 | 3 | 17 | 23 | 🔴 |
| F5 | Microfinance borrower | W | 3 | 2 | 5 | 4 | 3 | 17 | 22 | 🔴 |
| **G** | **Institutions that could reach or pay for users** | | | | | | | | | |
| G1 | Domestic-worker unions and NGOs | I | 4 | 4 | 2 | 5 | 3 | 18 | 26 | ✅ |
| G2 | State labour departments and domestic-worker welfare boards | I | 3 | 2 | 2 | 2 | 4 | 13 | 18 | 🔴 |
| G3 | Lenders, NBFCs and MFIs wanting consent-based income evidence | I | 4 | 1 | 3 | 3 | 5 | 16 | 21 | 🔴 |
| G4 | CSR and philanthropy programmes for women's livelihoods | I | 2 | 3 | 3 | 3 | 5 | 16 | 21 | 🟡 |
| G5 | Home-help and staffing platforms, as partners | I | 3 | 2 | 2 | 3 | 5 | 15 | 20 | 🔴 |
| G6 | Legal-aid clinics and wage-claim helplines | I | 3 | 3 | 1 | 3 | 2 | 12 | 18 | 🟡 |
| **H** | **Adjacent and accessibility segments** | | | | | | | | | |
| H1 | Inter-state migrant worker (dues owed plus money sent home) | W | 4 | 3 | 5 | 3 | 2 | 17 | 24 | 🟡 |
| H2 | Low-literacy elderly person managing household money | E | 3 | 3 | 4 | 3 | 3 | 16 | 22 | 🟡 |
| H3 | Blind or low-vision person keeping informal accounts | W/S | 4 | 4 | 3 | 4 | 2 | 17 | 25 | ✅ |
| H4 | Indian domestic worker in the Gulf | W | 5 | 3 | 3 | 2 | 2 | 15 | 23 | 🟡 |

### 4.1 Five product shapes, and which segments share each

Segments group into five shapes by how their money works. Fit follows the shape more than the job title.

| Shape | How the money works | Segments | Fit today |
|---|---|---|---|
| **1. Monthly arrangement + cash events** | A fixed monthly amount per counterparty, minus leave or skipped days, plus extras, minus advances, received in parts | A1, A2, A4, A5, A7, A13, A12, A6, A9 · employer side: B1–B3 · reversed (customers owe her): E8, E9, E10 | **Built.** The employer side and reversed cases need only the wording flipped. |
| **2. Job by job** | A named job, what was charged, what was received, what is still owed | C2, C4, D3, D4, E5, E6, E7 | **Built** (jobs diary). Needs a customer name on each job and a due date. |
| **3. Day rate** | Days worked × a daily rate, weekly kharchi (cash advances), settled at week or season end | C1, C3, C5, C10, E11, H1 | **Not built:** a small change to pay terms (a daily rate instead of monthly pay). |
| **4. Quantity × rate** | Litres, pieces, tonnes, kg or activities × a rate per unit | A10, A11, E3, E4, E13, E15, C6, C7, F1 (activities), F2 | **Not built:** a new entry type with quantity, unit and rate. |
| **5. Group, shared or verified ledgers** | Many members, two or more phones, or a third party must trust it | B4, B5, B6, B7, F3, F4, F5, G2, G3, G5, E1, E2 | **Different product:** needs a backend, accounts and consent. |

### 4.2 What each change would unlock

| Change | Effort [E] | Segments it moves from 🟡 or 🔴 to ✅ |
|---|---|---|
| Employer/payer wording ("diya" instead of "mila"; "staff" instead of "household") using the same maths | S | B1, B2, B3, H2, E12 (partly) |
| Customer name and due date on jobs; "still due" across jobs | S | C2, C4, D3, D4, E5, E6, E7 |
| Day-rate pay terms with weekly settlement | S–M | C1, C10, E11, H1, A9 (partly) |
| Quantity × rate entries (litres, pieces, kg, tonnes) | M | A10, A11, E3, E13, C6 (partly) |
| Activity list with an incentive per activity, and claim status (claimed → approved → paid) | M | F1, F2 (partly) |
| PIN lock and a hidden mode for shared phones | S | everyone in shapes 1–3 (trust) |
| A read-only link for the other party (employer or customer) | M (needs hosting) | A1, A4, B4 (partly), E9, E10 |
| A shared record across phones (sync) with consent | L | B4, F3, G3, G5 |

---

## 5. Segment details

Each segment uses the same eight fields:

* **Who:** role, place, language, age, phone and literacy.
* **Today:** how they track money and work now.
* **In their words:** a *hypothesis* to test in interviews. These are not real quotes.
* **Pain:** how painful it is and how often it happens.
* **Now → needs:** what Mera Hisaab does for them today, and what would have to change.
* **Who pays:** who could pay, and how willing they are.
* **Size:** how many people, marked [F] or [E].
* **Reach:** the channel to reach them.

### A. Domestic and household service workers

#### A1 · Part-time domestic worker, 2–5 houses: ✅ · P5 F5 S5 R4 A2 · Wtd 31

* **Who:**
  * Almost all women, mostly aged 35–55 [F S3].
  * Urban and peri-urban: Pune, Mumbai, Delhi NCR, Bengaluru, Hyderabad, Chennai.
  * Speaks Hindi, Marathi, Kannada, Tamil or Telugu at home, often with a second language at work.
  * A third never went to school; 45% studied to primary level only [F S3].
  * Average 2.5 houses each [F S3]. Tasks: sweeping, mopping, dishes, clothes.
  * Phone [E]: a low-cost Android, often shared with family, or a feature phone.
* **Today:**
  * She keeps it in her head, sometimes with marks on a calendar or a notebook kept by a child.
  * The employer's notebook usually decides.
  * Paid in cash (98.5%), in the first week of the next month (73.5%) [F S3].
* **In their words:**
  * *"Madam bolti hai chaar chutti hui, mujhe teen yaad hai."* (Madam says four days off; I remember three.)
  * *"Diwali ka advance do baar kaat liya."* (They cut the Diwali advance twice.)
  * *"Party ka kaam kiya, paisa nahi mila."* (I worked at the party and wasn't paid.)
* **Pain:** at every payday, in every house.
  * About half have pay cut for leave: 27.3% for every day off, 24.7% beyond the allowance [F S3].
  * About 25% take advances from employers [F S3].
  * 9 in 10 do unpaid extra work worth ₹1,500–3,000 a month [F S4].
  * [E] A ₹300 mistake is about 3% of a ₹9,000 month.
* **Now → needs:**
  * *Now:* the whole flow is built: log, read-back, spoken correction, the spoken payday answer, and the WhatsApp summary in the employer's language, in six languages.
  * *Needs:* a native-speaker review of Kannada, Tamil and Telugu; a PIN or hidden mode for shared phones; the Android app for offline speech, since the website needs a connection. Whether employers will accept her record is unproven.
* **Who pays:** she won't, at first.
  * [E] Her willingness to pay is likely ₹0–20 a month; test it.
  * The project's own principle is that *"the worker never pays to own her own record"* (PITCH §12).
  * Realistic payers: unions and NGOs (G1), CSR programmes (G4), an employer-side upsell (B1), and later a consent-based income record (G3).
* **Size:** [E] about 13–38 lakh reachable women, inside 0.5–1.5 crore paid domestic workers. See §2.2.
* **Reach:**
  * Unions and networks: in Maharashtra alone, the state network behind the YUVA survey has 32 member organisations [F S3].
  * Welfare boards: Maharashtra registered 5.09 lakh domestic workers in 2011–23 [F S3]. Karnataka's draft 2025 bill would make registration mandatory [F S37].
  * The employer's WhatsApp summary, which carries a link to the app.
  * Notice boards in housing societies, and meetings in bastis.

#### A2 · Full-time live-out domestic worker, one house: ✅ · P3 F5 S4 R4 A2 · Wtd 26

* **Who:** a woman working the whole day in one house and going home at night (16% of the YUVA sample [F S3]). Otherwise the same profile as A1.
* **Today:** memory. She depends on the employer's goodwill for raises and bonuses: only 30% get a bonus, and raises usually come only when she asks [F S3].
* **In their words:** *"Saal bhar mein kitni chutti li, kitna advance liya, ab yaad nahi."* (I can't remember how much leave and advance I took this year.)
* **Pain:** monthly, but with **one** counterparty, so less to keep track of. The flashpoints are leave, overtime, the yearly bonus and advances.
* **Now → needs:** works with one household. A yearly summary (bonus, leave across the year) would add value.
* **Who pays:** as A1.
* **Size:** [E] about 16% of paid domestic workers, roughly 8–24 lakh.
* **Reach:** as A1.

#### A3 · Live-in domestic worker: 🟡 · P5 F3 S3 R2 A2 · Wtd 23

* **Who:**
  * Often a young woman who migrated from another state, placed by an agency in a large city [E: widely reported; not sourced here].
  * May speak a language the app does not support (Odia, Bengali, Sadri, Santhali).
  * Her phone may be restricted by the employer.
* **Today:** wages are often "kept safe" by the employer or agency and paid in a lump sum. There is no record, and the agency takes a cut [E].
* **In their words:** *"Saal ke end mein denge bola tha."* (They said they'd pay at the end of the year.)
* **Pain:** a whole year's wages are at stake, and she is isolated. YUVA could find only 8 live-in workers among 5,019 [F S3], which shows how hidden they are.
* **Now → needs:**
  * Pay owed builds up month by month, but she needs "held wages" (several unpaid months), the agency's commission, and money sent home.
  * Her language may be unsupported.
  * **Safety:** if the employer finds the record, it could put her at risk, so a hidden or PIN mode is essential.
* **Who pays:** anti-trafficking and migrant NGOs, CSR programmes.
* **Size:** no reliable count found. [E] lakhs.
* **Reach:** NGOs in the areas workers come from, migrant help desks, and organisations that rescue domestic workers.

#### A4 · Part-time cook, several houses: ✅ · P4 F5 S4 R3 A3 · Wtd 28

* **Who:**
  * Women, and in some cities men. Urban metros.
  * Cooks 1–2 hours each in 3–6 houses [E].
  * [E] Earns more than cleaners, more often owns a smartphone, and is paid partly by UPI and partly in cash.
* **Today:** memory and a WhatsApp chat with each employer.
* **In their words:**
  * *"Kal aath log the, extra ka bola tha, ab bhool gaye."* (Eight people came yesterday; they promised extra and now they've forgotten.)
  * *"Woh bahar gaye the, us hafte ka kaata ya nahi?"* (They were away; did they cut that week or not?)
* **Pain:** monthly, in every house.
  * Guests, parties, festival cooking and extra dishes are frequent "extras" that are easy to forget.
  * Weeks when the family is away are argued over: a cut or not?
* **Now → needs:** fits today. The vocabulary already has cooking (*khana*), guests (*mehmaan*) and party; the extras and leave rules already exist. Per-guest rates would be a small addition.
* **Who pays:** [E] she may pay ₹30–50 a month (test this). Employers might pay to receive tidy summaries. Unions are the fallback.
* **Size:** no separate count found. [E] 15–25% of paid domestic workers, roughly 7–37 lakh.
* **Reach:** apartment WhatsApp groups, cook agencies, word of mouth, and the same unions as A1.

#### A5 · Nanny, babysitter or japa maid: ✅ · P3 F4 S3 R2 A3 · Wtd 22

* **Who:** women in urban middle-class homes. Japa (post-natal) maids work short, intensive stints.
* **Today:** memory. Short contracts often begin with an advance.
* **In their words:** *"Raat ko bhi rukna padta hai, uska alag nahi milta."* (I have to stay nights too, and that isn't paid separately.)
* **Pain:** night duty, overtime and unpaid extra hours. Disputes cluster at the end of a contract.
* **Now → needs:** the childcare task (*bachche*) exists, and overtime fits as an "extra". Hours or nights would need a unit.
* **Who pays:** her; or the employing parents, who usually earn well.
* **Size:** no count found. [E] lakhs.
* **Reach:** agencies, hospital and doctor networks, mothers' WhatsApp groups.

#### A6 · Elder-care attendant at home: 🟡 · P4 F3 S3 R3 A3 · Wtd 23

* **Who:** women and men on 12- or 24-hour shifts, often placed by nursing bureaus. Sometimes paid by an adult child who lives elsewhere.
* **Today:** the bureau's register and pay slips, if any.
* **In their words:** *"Bureau ne itna kaata, kyon kaata pata nahi."* (The bureau cut this much; I don't know why.)
* **Pain:** the bureau's commission and deductions, replacement days, and night shifts.
* **Now → needs:** needs a shift unit, the agency as a middleman, and deductions.
* **Who pays:** the families who pay for care (often well-off), or the bureaus.
* **Size:** India's elderly population is projected to grow from 10 crore (2011) to 23 crore by 2036 [F S34]. No count of attendants was found [E].
* **Reach:** nursing bureaus, hospitals, elder-care companies.

#### A7 · Household driver: ✅ · P3 F4 S3 R2 A3 · Wtd 22

* **Who:** men. Urban upper-middle-class employers. Hindi plus the local language. A smartphone is likely [E].
* **Today:** memory. Overtime and trip allowances are agreed verbally.
* **In their words:** *"Teen din bahar gaya, bhatta bola tha, abhi tak nahi mila."* (I went out of town for three days; they promised an allowance and haven't paid it.)
* **Pain:** monthly arguments over overtime, late nights, Sundays and out-of-town allowances.
* **Now → needs:** overtime and allowances fit as "extras". Hours would be a small addition.
* **Who pays:** him (moderate), or the employer.
* **Size:** no count found. [E] lakhs.
* **Reach:** scattered. Driver agencies, society parking lots, and his employer.

#### A8 · Instant home-help app worker: 🟡 · P3 F3 S2 R3 A3 · Wtd 20

* **Who:** young women in metros working through Snabbit, Pronto or InstaHelp, often alongside private houses.
* **Today:** the app shows the app work. Private houses are tracked from memory.
* **In their words:** *"App ka paisa dikh jata hai, gharon ka hisaab alag."* (I can see the app money; the houses are a separate account.)
* **Pain:** pay is per task and travel is not covered (all 47 app workers in the YUVA sample said so) [F S3]. Income is split across the app and private houses.
* **Now → needs:** the private houses fit as they are. The platform would need its own entry type (earnings typed in by hand).
* **Who pays:** possibly the platform (G5) as a benefit for its workers.
* **Size:** about 4 million bookings a month across the three apps, by mid-2026 [F S29]. [E] tens of thousands of workers.
* **Reach:** a platform partnership, or worker WhatsApp groups.

#### A9 · Housing-society car cleaner: 🟡 · P4 F3 S3 R3 A2 · Wtd 22

* **Who:** men, often migrants, washing 20–40 cars every morning, each for a monthly fee [E].
* **Today:** memory and a pocket diary. Collecting the money takes days.
* **In their words:** *"B-203 wale ne do mahine se nahi diya."* (B-203 hasn't paid for two months.)
* **Pain:** every month, with many small payers who forget, and disputes over "the car was away".
* **Now → needs:** structurally a monthly arrangement per flat. Needs flat numbers as names (the parser has not been checked on these), a way to add many flats at once, and a "who hasn't paid" list.
* **Who pays:** him (low), or the society.
* **Size:** no count found. [E] lakhs across metro housing societies.
* **Reach:** societies, RWAs, building managers.

#### A10 · Newspaper or water-can delivery with monthly billing: 🟡 · P3 F3 S3 R2 A2 · Wtd 19

* **Who:** men running doorstep rounds, billing each house monthly.
* **Today:** a printed or handwritten card per house.
* **In their words:** *"Do din band rakha bola tha, ab poore mahine ka nahi dete."* (They said stop for two days; now they won't pay the full month.)
* **Pain:** monthly, small amounts, over skipped days.
* **Now → needs:** skipped days work like leave. Extra cans need a quantity.
* **Who pays:** low willingness.
* **Size:** no count found. [E] lakhs.
* **Reach:** newspaper agencies, water-can distributors.

#### A11 · Istriwala or dhobi: 🔴 · P4 F2 S3 R2 A2 · Wtd 19

* **Who:** ironing or laundry workers paid per piece by many households.
* **Today:** a tally book.
* **In their words:** *"Barah kapde diye the bolte hain, aaye das the."* (They say they gave twelve; ten came.)
* **Pain:** weekly disputes over counts.
* **Now → needs:** needs **pieces × rate** for each household. That model is not built.
* **Who pays:** low willingness.
* **Size:** no count found. [E] lakhs.
* **Reach:** scattered.

#### A12 · Housing-society staff employed through an agency: 🟡 · P4 F3 S4 R3 A2 · Wtd 23

* **Who:** guards and housekeeping staff on 12-hour shifts, employed by an agency rather than the society.
* **Today:** the agency's attendance and pay slip, if any.
* **In their words:** *"Overtime likha hi nahi, aur vardi ka kaat liya."* (They didn't record the overtime and cut money for the uniform.)
* **Pain:** monthly: late pay, unexplained deductions (uniform, PF), and unpaid overtime.
* **Now → needs:** a monthly arrangement with one employer works. Needs shifts or overtime and a "deduction" entry type.
* **Who pays:** low; unions might.
* **Size:** private security employed about 89 lakh people in 2022 [F S32] (all kinds, not only societies).
* **Reach:** guard unions, societies.

#### A13 · Gardener (mali) serving several homes: ✅ · P3 F5 S2 R2 A2 · Wtd 22

* **Who:** men visiting several houses or bungalows weekly.
* **Today:** memory.
* **In their words:** *"Do hafte nahi aaya bolte hain, main aaya tha."* (They say I didn't come for two weeks; I did.)
* **Pain:** monthly, small amounts.
* **Now → needs:** fits as a monthly arrangement. Needs garden task words in the vocabulary.
* **Who pays:** low.
* **Size:** [E] small.
* **Reach:** scattered.

### B. Employers and payers in the household economy

#### B1 · Urban household employing 1–3 part-time staff: 🟡 · P3 F3 S5 R4 A4 · Wtd 25

* **Who:** urban middle-class households (people aged 30–60, with a smartphone, speaking English or Indian languages) employing a maid, a cook or both.
* **Today:**
  * Mental arithmetic, a notebook or a calendar.
  * Some use staff-attendance apps (PagarBook-type [F S38]).
  * Pay goes by UPI or cash.
* **In their words:** *"I don't want to underpay her, but I lose count of leave and advances, and payday turns awkward."*
* **Pain:** monthly but mild. They are the stronger party; the cost is the mental load and the awkward argument.
* **Now → needs:** **the same maths with the words flipped.** "Kamla ko kitna dena hai?" needs:
  * the employer direction ("diya" instead of "mila", salary *paid*);
  * a "staff" label;
  * nothing else.
* **Who pays:** [E] could pay ₹49–99 a month through an app-store subscription. Also a natural upsell: "receive and confirm your staff's summaries".
* **Size:** [E] 1–7 crore employer households: 0.4–2.9 crore workers × ~2.5 houses each [F S3 for the 2.5].
* **Reach:** RWA groups, society apps, social media, and **the worker's own WhatsApp summary** (a built-in referral loop).
* **Risk:** this side can pull the product toward the employer (PITCH §12 flags it).

#### B2 · Dual-income household with 3+ staff: 🟡 · P3 F3 S3 R4 A5 · Wtd 24

* **Who:** affluent metro professionals employing a cook, a maid, a driver and a nanny.
* **Today:** a spreadsheet or memory, with a spouse or parent handling it.
* **In their words:** *"Four people, four different leave rules: I need one place."*
* **Pain:** monthly; the time spent and the arguments.
* **Now → needs:** as B1, plus a combined monthly view of all staff.
* **Who pays:** strong ability to pay.
* **Size:** [E] a few lakh to tens of lakh households.
* **Reach:** digital channels, corporate and parents' groups.

#### B3 · Elderly person living alone who employs staff: 🟡 · P4 F3 S3 R3 A4 · Wtd 24

* **Who:** people aged 65+, often widowed, in cities, speaking a regional language. Eyesight and memory may be fading. Several helpers.
* **Today:** a diary, memory, or a child on the phone.
* **In their words:** *"Maine diye ya nahi, yaad nahi rehta."* (I can't remember whether I paid.)
* **Pain:** frequent. They fear being cheated, and helpers fear being accused.
* **Now → needs:** "people I pay" (payments out) works today. Attendance and leave need the employer wording (as B1). Voice is a natural fit for them.
* **Who pays:** pension, or their children (B4).
* **Size:** 10 crore elderly people in 2011, 23 crore projected by 2036 [F S34]. [E] lakhs live alone and employ staff.
* **Reach:** senior-citizen associations, their children, doctors, elder-care services.

#### B4 · NRI or out-of-town children managing their parents' staff: 🔴 · P4 F2 S3 R4 A5 · Wtd 24

* **Who:** people aged 25–55 abroad or in another city, paying for their parents' maid, cook, attendant and driver.
* **Today:** phone calls, and UPI to their parents or the staff.
* **In their words:** *"Papa kehte hain de diye, didi kehti hai nahi mile."* (Dad says he paid; the maid says she wasn't paid.)
* **Pain:** monthly, plus worry and conflict at a distance.
* **Now → needs:** needs **one record shared across two phones** (the parent's and the child's) or a read-only link. Not built. The WhatsApp summary is a partial bridge.
* **Who pays:** strong ability to pay (incomes abroad).
* **Size:** 3.43 crore overseas Indians (Jan 2025) [F S33]; NRIs are about 1.6 crore of them [F S33, secondary]. [E] 20–50 lakh families whose parents employ staff.
* **Reach:** diaspora communities, elder-care companies, remittance apps.
* **Verdict:** a good later upsell. A poor fit today.

#### B5 · RWA or housing-society manager: 🔴 (crowded) · P3 F1 S3 R4 A4 · Wtd 19

* **Who:** society secretaries and managers handling staff pay, vendors and maintenance collection.
* **Today:** society-management apps and Excel.
* **In their words:** *"Who paid maintenance, which vendor is due."*
* **Pain:** monthly.
* **Now → needs:** a different product (many payers, accounts, receipts).
* **Who pays:** good ability to pay.
* **Size:** [E] lakhs of societies.
* **Reach:** good.
* **Verdict:** well-served by existing society apps. Not this product.

#### B6 · Domestic-worker placement agency: 🔴 · P3 F1 S2 R3 A4 · Wtd 17

* **Who:** bureaus that register workers, take a commission and handle replacements.
* **Today:** registers and Excel.
* **In their words:** *"Which worker is where, who owes commission."*
* **Pain:** moderate.
* **Now → needs:** a CRM (customer database), not a diary.
* **Who pays:** good ability to pay.
* **Size:** [E] thousands of agencies.
* **Reach:** good.
* **Verdict:** better as a channel (to reach workers) than as a customer, and agencies' interests can clash with workers'.

#### B7 · Home-care or nursing bureau: 🔴 · P3 F1 S2 R3 A4 · Wtd 17

* **Who:** agencies placing elder-care attendants and nurses.
* **Today:** rosters and pay registers.
* **In their words:** *"Shift replacements and attendant pay."*
* **Pain:** moderate.
* **Now → needs:** rostering software.
* **Who pays:** good ability to pay.
* **Size:** [E] small.
* **Reach:** good.
* **Verdict:** not this product.

### C. Daily-wage, construction, farm and seasonal work

#### C1 · Construction daily-wage helper (beldar): 🟡 · P5 F3 S5 R3 A2 · Wtd 26

* **Who:**
  * Men, and women who carry head-loads. Often migrants from UP, Bihar, Jharkhand, Odisha or Rajasthan working in cities.
  * Speaks Hindi, Bhojpuri and other languages. Low literacy.
  * [E] A basic Android or a feature phone.
  * Works for several contractors over a year.
* **Today:**
  * The contractor's register.
  * Weekly *kharchi* (a cash advance for food) and a final settlement when the job ends.
  * No pay slip.
* **In their words:**
  * *"Thekedar bola agle hafte hisaab karenge, phir phone band."* (The contractor said we'd settle next week, then switched off his phone.)
  * *"Das din ka paisa baaki hai."* (Ten days' pay is still owed.)
* **Pain:** weekly, and severe. There is often no recourse when a contractor disappears.
* **Now → needs:** needs **day-rate pay terms** ("aaj kaam kiya, 600 ki dihadi": worked today, ₹600 for the day) and a weekly settlement.
  * Today's monthly-pay model can only fake this (pay = rate × days, leave cut on), and that is fragile.
  * Advances and partial payments already work.
* **Who pays:** low. Construction welfare boards are funded by a building cess: ₹1.15 lakh crore collected, ₹66,000 crore spent [F S15]. Unions and NGOs could also pay.
* **Size:** 5.73 crore workers are registered with the construction welfare boards [F S15]. A CAG audit found discrepancies in the boards' registration data [F S15].
* **Reach:** welfare-board registration camps, construction workers' unions, migrant-worker help desks.

#### C2 · Skilled trades: mason, painter, carpenter, tile or POP fitter: ✅ · P4 F4 S4 R3 A3 · Wtd 26

* **Who:** men who take jobs from house owners directly or through contractors, pay a helper or two, and are paid in instalments. [E] More of them have smartphones than helpers do.
* **Today:** a pocket diary, memory, and WhatsApp photos of the work.
* **In their words:**
  * *"Pehle paanch hazaar diye the ya teen?"* (Did they pay five thousand first, or three?)
  * *"Material ka paisa maine lagaya, wapas nahi mila."* (I paid for the material and wasn't paid back.)
* **Pain:** at every job: disputes over the final bill, unpaid balances, and material bought with his own money.
* **Now → needs:**
  * The **jobs diary** works today (job name, charged, received), and "people I pay" covers helpers.
  * Needs a customer name on each job, the amount still due across jobs, and material expenses.
* **Who pays:** [E] he might pay ₹30–50 a month. Paint, tile and plumbing brands run loyalty programmes for tradespeople and could sponsor it [E: not sourced].
* **Size:** a subset of the 5.73 crore registered construction workers [F S15]. [E] tens of lakhs.
* **Reach:** hardware and paint dealers, brand loyalty programmes, ITIs (industrial training institutes).

#### C3 · Labour contractor (mukadam or thekedar): 🔴 · P4 F2 S3 R3 A4 · Wtd 22

* **Who:** men who pay a gang of 10–50 workers, give them advances, and are paid by a builder or factory.
* **Today:** an attendance register and a cash book.
* **In their words:** *"Kis ko kitna advance diya, kaun kis site pe tha."* (Who got how much advance, who was at which site.)
* **Pain:** weekly.
* **Now → needs:** needs **many workers × daily attendance**, with logging for the whole group ("aaj saat log aaye": seven came today).
* **Who pays:** good ability to pay.
* **Size:** [E] lakhs.
* **Reach:** builders, factories.
* **Note:** he keeps the employer's record, which can work against the worker's own. Serve him only after the worker side is established.

#### C4 · Small home-renovation contractor: 🟡 · P4 F3 S3 R3 A4 · Wtd 24

* **Who:** men running 2–10-person crews. Paid by clients in milestones; buys material on credit at shops.
* **Today:** a diary and WhatsApp.
* **In their words:** *"Client ne kitna diya, dukaan ka kitna baaki."* (How much the client paid, how much the shop is still owed.)
* **Pain:** at every project.
* **Now → needs:** the jobs diary covers clients and "people I pay" covers the crew and shops. Needs projects that group entries.
* **Who pays:** good ability to pay.
* **Size:** [E] lakhs.
* **Reach:** dealers, home-services platforms.

#### C5 · Agricultural labourer: 🔴 · P4 F2 S5 R2 A1 · Wtd 20

* **Who:** landless men and women working for several farmers on day or piece rates (per acre, per crop). Rural, with low phone ownership: 51.6% of rural women have no personal phone [F S11].
* **Today:** memory. Sometimes paid in kind.
* **In their words:** *"Kataai ka paisa fasal bikne ke baad denge."* (They'll pay for the harvesting after the crop is sold.)
* **Pain:** seasonal, and severe.
* **Now → needs:** day and area rates, and offline use in fields (the Android on-device recogniser helps once the language pack is installed). A rural user who cannot read will need a different onboarding.
* **Who pays:** nobody.
* **Size:** 14.43 crore landless agricultural workers (Census 2011) [F S18].
* **Reach:** weak. Farm-workers' unions and village meetings.

#### C6 · Sugarcane cutter couple (koyta) on a contractor's advance (uchal): 🔴 · P5 F2 S3 R3 A2 · Wtd 22

* **Who:** couples counted as one unit (*koyta*). Most come from Marathwada (Beed, nearly half [F S16]) and migrate for about six months to sugar-factory areas in Maharashtra and Karnataka. Marathi-speaking.
* **Today:**
  * A contractor (*mukadam*) pays an advance of ₹30,000–60,000 at the start of the season [F S16].
  * The tonnage they cut is counted by the contractor or the factory.
  * Unpaid advance is **carried forward with interest** to the next season [F S16].
* **In their words:** *"Kiti ton kaapla, kiti uchal phedli, kahich kalat nahi."* (How many tonnes we cut, how much advance we've paid off: we have no idea.)
* **Pain:** a whole season's earnings are at stake, plus debt that rolls over.
* **Now → needs:** tonnage × rate entries, a season ledger set against the advance, and offline use in fields. The app's strongest regional language is Marathi, which helps.
* **Who pays:** unions, NGOs in Beed, factory CSR. Industry voices are already calling for an end to the advance system [F S16].
* **Size:** 8–14 lakh cutters in Maharashtra [F S16].
* **Reach:** concentrated geography, sugar-worker unions, NGOs, the sugar commissionerate.

#### C7 · Brick-kiln worker on a season advance (peshgi): 🔴 · P5 F2 S4 R2 A1 · Wtd 21

* **Who:** migrant families paid per 1,000 bricks, bound to the kiln by a season advance.
* **Today:** the kiln owner's book. In a Punjab study, **96% had taken loans and all had their wages withheld for the whole 8–10-month season** [F S17].
* **In their words:** *"Season ke end mein hisaab hoga, tab tak kuch nahi."* (We'll settle at the end of the season; nothing until then.)
* **Pain:** extreme. Under Indian law, working off an advance this way can be bonded labour [F S17].
* **Now → needs:** piece counts × rate, the family as one unit, and a season ledger.
* **Safety:** a discovered record could be dangerous. Work only through legal-aid NGOs.
* **Who pays:** nobody.
* **Size:** 2.3 crore workers (an NSSO 2009-10 figure cited by Scroll; disputed) [F S17].
* **Reach:** weak and risky.

#### C8 · Small or medium farmer who hires labour: 🟡 · P3 F3 S5 R3 A3 · Wtd 23

* **Who:** rural farmers aged 30–60, speaking a regional language. [E] Many have smartphones.
* **Today:** a diary. Credit with the input shop is kept in the shop's book.
* **In their words:** *"Majuri kitni di, dukaan ka kitna baaki."* (How much I paid in wages, how much the shop is still owed.)
* **Pain:** at sowing and harvest.
* **Now → needs:** "people I pay" covers labour and shops today. Day rates for many labourers would help.
* **Who pays:** moderate.
* **Size:** Census 2011 counted 26.3 crore people in agriculture, just over half of them labourers [F S18]. [E] so roughly 12 crore are cultivators.
* **Reach:** farmer producer organisations, agri-input dealers, Krishi Vigyan Kendras, farm apps.

#### C9 · MGNREGS worker: 🔴 · P4 F2 S5 R3 A1 · Wtd 21

* **Who:** rural adults, about half of them women, in the national rural job guarantee scheme.
* **Today:** a job card and the government's online system. Many rely on the work-site mate (supervisor).
* **In their words:** *"Kaam kiya do mahine pehle, paisa abhi tak nahi aaya."* (I worked two months ago and the money still hasn't come.)
* **Pain:** wages are often late.
  * Unpaid wages reached ₹974 crore in 2024-25 [F S19].
  * One outlet reported payments stalled in early 2026, with about ₹10,000 crore pending [F S19, single source].
* **Now → needs:** her own record of days worked would help her claim. The app cannot verify it against the government's data; needs day rates and a "payment pending" state.
* **Who pays:** nobody directly. Rights NGOs might.
* **Size:** 12–13.4 crore active workers (2025) [F S19].
* **Reach:** mates, gram panchayats, NGOs.

#### C10 · Labour-chowk (naka) worker: 🔴 · P5 F2 S3 R2 A1 · Wtd 20

* **Who:** men and women waiting at street corners to be hired by the day by strangers.
* **Today:** nothing. They often don't know the employer's name.
* **In their words:** *"Kaam karwa ke bola kal dena, phir mila hi nahi."* (He had us work, said he'd pay tomorrow, then never showed up.)
* **Pain:** frequent, total losses.
* **Now → needs:** a one-off employer recorded with a phone number, place and photo, plus day rates. A different flow.
* **Who pays:** nobody.
* **Size:** [E] lakhs in big cities.
* **Reach:** weak. NGOs running labour-chowk help desks.

### D. Gig and platform workers

#### D1 · Food and quick-commerce delivery rider: 🔴 · P3 F1 S4 R3 A2 · Wtd 17

* **Who:** young men in cities, with smartphones.
* **Today:** the platform's app records every order.
* **In their words:** *"Incentive kyon kata, samajh nahi aata."* (I don't understand why the incentive was cut.)
* **Pain:** pay is opaque but recorded.
  * In Fairwork's 2024 ratings of 11 platforms, none scored above 6 out of 10. Only bigbasket and Urban Company showed evidence of a minimum-wage policy [F S28].
  * The 2022 edition flagged unpredictable deductions [F S28].
* **Now → needs:** a different app: earnings against fuel and EMI costs, and checking incentives.
* **Who pays:** low.
* **Size:** 77 lakh gig workers in 2020-21 [F S8].
* **Reach:** rider unions, delivery hubs.

#### D2 · Ride-hailing or fleet-attached driver: 🔴 · P3 F2 S4 R3 A2 · Wtd 19

* **Who:** cab and auto drivers. Some rent their vehicle from a fleet owner by the day.
* **Today:** the platform app, plus a cash book for the fleet's daily rent.
* **In their words:** *"Fleet waale ne itna kaata, CNG ka alag."* (The fleet owner cut this much, and CNG is separate.)
* **Pain:** daily.
* **Now → needs:** platform earnings are already recorded. The rent owed to the fleet owner is the day-rate shape (see E11). Not this product today.
* **Who pays:** low.
* **Size:** part of the 77 lakh gig workers [F S8].
* **Reach:** driver unions.

#### D3 · Home-services app worker with off-app clients: 🟡 · P3 F3 S3 R3 A3 · Wtd 21

* **Who:** beauticians, technicians and cleaners on Urban Company-type platforms who also keep private clients.
* **Today:** the app for app work; memory or WhatsApp for private clients.
* **In their words:** *"Private clients ka udhaar yaad rakhna padta hai."* (I have to remember what private clients owe me.)
* **Pain:** moderate.
* **Now → needs:** the jobs diary covers private work. Needs a customer name on each job.
* **Who pays:** moderate.
* **Size:** [E] lakhs.
* **Reach:** worker communities, skill-training partners.

#### D4 · Independent electrician, plumber or AC/RO technician: ✅ · P4 F4 S4 R3 A3 · Wtd 26

* **Who:** men in towns and cities working job by job, buying material with their own money and keeping credit with dealers. Speak Hindi or the local language. [E] Smartphones are common.
* **Today:** memory and a diary; WhatsApp with customers.
* **In their words:**
  * *"'Baad mein de dunga' — teen mahine ho gaye."* ("I'll pay later," they said; it's been three months.)
  * *"Wire maine apne paise se laya tha."* (I bought the wire with my own money.)
* **Pain:** credit owed by customers and material money stuck with them, every week.
* **Now → needs:** **the jobs diary works today** (job name, charged, received). Needs a customer name, a phone number, and the amount still due across jobs.
* **Who pays:** [E] he might pay ₹30–50 a month. Wire, fittings and appliance brands run tradesperson loyalty programmes [E: not sourced] and could pay.
* **Size:** [E] tens of lakhs.
* **Reach:** dealers and trade counters, brand loyalty programmes, ITIs and skill councils.

### E. Micro-entrepreneurs and the self-employed

#### E1 · Kirana owner (customer udhaar): 🔴 (crowded) · P4 F2 S5 R4 A3 · Wtd 24

* **Who:** owners of neighbourhood grocery shops, aged 30–60, in towns and cities; regional languages; smartphones.
* **Today:** a paper *bahi-khata* (credit book) or a digital khata app. **OkCredit says it has 1 crore+ shopkeepers** [F S26]. Many already hear spoken payment alerts from soundboxes [F S14].
* **In their words:** *"Udhaar wapas nahi aata, yaad dilana awkward lagta hai."* (Credit doesn't come back, and reminding people is awkward.)
* **Pain:** daily: unrecovered credit.
* **Now → needs:** high volume: tens of credit customers a day, reminders and bills. The "people I pay" ledger runs the other way. Voice entry would be a differentiator, but the product would have to change shape.
* **Who pays:** moderate.
* **Size:** about 1.3 crore kiranas (an Invest India figure) [F S26]; estimates range from 1.2 to 2 crore [F S26].
* **Reach:** distributors, FMCG field sales.
* **Verdict:** crowded (Khatabook, OkCredit). Not a hackathon target.

#### E2 · Street vendor: 🔴 · P3 F2 S5 R4 A2 · Wtd 21

* **Who:** men and women selling vegetables, fruit or food from carts in towns.
* **Today:** cash, increasingly UPI. Among PM SVANidhi borrowers, UPI use rose from about 45% to 83% between 2023 and 2025 [F S25].
* **In their words:** *"Mandi waale ka udhaar, grahakon ka udhaar, dono yaad rakhna."* (I have to remember what I owe the wholesaler and what customers owe me.)
* **Pain:** daily but small amounts.
* **Now → needs:** what she owes the wholesaler fits "people I owe" today. Customer credit is shop-shaped (see E1).
* **Who pays:** low.
* **Size:** **55 lakh PM SVANidhi borrowers onboarded digitally, with 841 crore digital transactions** [F S25]. The scheme targets 1.15 crore beneficiaries by 2030 [F S25].
* **Reach:** strong: the scheme itself, town vending committees, vendor unions.

#### E3 · Milk vendor (doodhwala) delivering to homes: 🟡 · P4 F3 S3 R3 A3 · Wtd 23

* **Who:** men delivering to 30–150 homes every day and billing each home monthly.
* **Today:** a card per house, or a diary.
* **In their words:** *"Is mahine teen din nahi liya bolte hain, aur do din extra liya woh bhool gaye."* (They say they skipped three days this month, and they forget the two days they took extra.)
* **Pain:** monthly, with every household.
* **Now → needs:** skipped days work like leave. **Litres per day** need a quantity unit.
* **Who pays:** moderate.
* **Size:** no count found. [E] lakhs.
* **Reach:** private dairies that supply vendors, cooperatives.

#### E4 · Dairy farmer selling milk to a collection centre: 🔴 · P3 F2 S5 R4 A2 · Wtd 21

* **Who:** rural households, 30–35% of cooperative members being women [F S21].
* **Today:** the society's slip.
  * The national dairy board's automatic milk-collection system covers 26,000+ societies and 17.3 lakh producers [F S21], so a digital record already exists for many.
  * Payment times vary by milk union [F S21].
* **In their words:** *"Fat kam likha, paisa kam aaya."* (They recorded low fat, so I got less money.)
* **Pain:** each payment cycle.
* **Now → needs:** litres × a fat-based rate. The record is already kept by the society.
* **Who pays:** low.
* **Size:** about 1.72 crore cooperative members [F S21].
* **Reach:** strong through cooperatives. A poor fit.

#### E5 · Home-based tailor: 🟡 · P4 F3 S4 R3 A3 · Wtd 24

* **Who:** women stitching blouses and suits for neighbours from home. Regional languages. Mixed phone access. (She is the "Meena" persona in PITCH §3.)
* **Today:** a notebook of measurements and orders, and memory for money owed.
* **In their words:** *"Kapda le gayi, baaki paise baad mein bola."* (She took the clothes and said she'd pay the rest later.)
* **Pain:** weekly: partial payments, collection dates, alterations.
* **Now → needs:** the jobs diary works (job name, charged, received). Needs the customer's name, a delivery date, and order status.
* **Who pays:** moderate. SHGs and sewing-training programmes could pay.
* **Size:** apparel is one of e-Shram's largest occupation groups [F S2]. [E] tens of lakhs.
* **Reach:** SHGs, sewing-machine dealers, sewing-training schools.

#### E6 · Two-wheeler or garage mechanic: ✅ · P4 F4 S4 R3 A3 · Wtd 26

* **Who:** men in roadside garages in towns. Hands are dirty and the workshop is noisy, so voice fits. (He is the "Ravi" persona in PITCH §3.)
* **Today:** a diary, memory, credit with spare-parts shops.
* **In their words:** *"Activa ka service kiya, 300 baaki hai — kis ka tha yaad nahi."* (I serviced an Activa and ₹300 is still owed; I can't remember whose it was.)
* **Pain:** daily credit from regular customers, and parts bought on credit.
* **Now → needs:**
  * **Built:** a garage vocabulary (service, puncture, oil, brake) is parsed by the same parser in a test (`src/vocab/garage.ts`), and the jobs diary knows vehicle names (Activa, Splendor, Royal Enfield, `src/lib/services.ts`).
  * Needs: the customer's name or number plate, and the amount still due across jobs.
* **Who pays:** [E] he might pay ₹30–50 a month. Lubricant and spare-parts brands run mechanic programmes [E].
* **Size:** no count found. [E] lakhs.
* **Reach:** spare-parts distributors, mechanic loyalty programmes, dealers of vehicle makers.

#### E7 · Home beautician or small parlour: 🟡 · P3 F3 S3 R3 A3 · Wtd 21

* **Who:** women working from home or a small shop.
* **Today:** memory and WhatsApp.
* **In their words:** *"Package ke paise kisne diye, kisne nahi."* (Who paid for the package and who didn't.)
* **Pain:** weekly.
* **Now → needs:** the jobs diary works. Needs the customer's name.
* **Who pays:** moderate.
* **Size:** [E] lakhs.
* **Reach:** product distributors, beauty schools.

#### E8 · Tiffin or home-cooked meal service: ✅ · P4 F4 S3 R3 A3 · Wtd 25

* **Who:** women cooking at home for 10–60 subscribers (students, office workers). Regional languages. Smartphones.
* **Today:** a notebook and WhatsApp groups.
* **In their words:** *"Woh das din gaon gaya, poora paisa nahi dega."* (He went home to the village for ten days and won't pay in full.)
* **Pain:** monthly, with every subscriber.
* **Now → needs:** **this is the employer model exactly.**
  * Each subscriber pays her a monthly fee.
  * Skipped days are "leave", with or without a deduction.
  * Extra items are "extras". Prepayments are "advances".
  * Only the labels ("ghar" becomes "customer") and the task words change.
* **Who pays:** moderate.
* **Size:** [E] lakhs.
* **Reach:** WhatsApp groups, SHGs, food-delivery apps.

#### E9 · Home tuition teacher: ✅ · P4 F4 S4 R4 A3 · Wtd 27

* **Who:** mostly women, often graduates, in towns and cities. Teaches 5–20 children from several families. Regional languages plus English. Smartphones.
* **Today:** a register and a WhatsApp chat with each parent.
* **In their words:** *"Fees maangna awkward lagta hai; kaun do mahine se baaki hai, yaad nahi rehta."* (Asking for fees feels awkward, and I can't remember who is two months behind.)
* **Pain:** monthly, with every family.
* **Now → needs:** **the employer model again.**
  * Each family pays a monthly fee.
  * Days she or the child missed are "leave" (deduct or not).
  * Extra classes before exams are "extras". Fees arrive in parts.
  * Needs: teaching words in the vocabulary, and labels changed ("ghar" becomes "student").
  * The read-only link for parents (§4.2) would be valuable.
* **Who pays:** [E] she might pay ₹50–100 a month; test it.
* **Size:**
  * **27% of students take private coaching** (NSS 80th round, CMS Education 2025) [F S35].
  * Urban households spend about ₹3,988 per student a year on it [F S35].
  * [E] tutors number in the tens of lakhs.
* **Reach:** strong: online, school parents' groups, education apps.

#### E10 · Small landlord or room-rent collector: ✅ · P4 F4 S3 R3 A4 · Wtd 26

* **Who:** [E] often older, regional-language speakers renting 5–30 rooms (chawls, urban villages, rooms for migrant workers).
* **Today:** a register.
* **In their words:** *"Kisne aadha diya, kiska bijli ka baaki."* (Who paid half, who still owes for electricity.)
* **Pain:** monthly, with every tenant.
* **Now → needs:** the monthly model works.
  * Rent is the monthly amount; electricity and water are extras; part-payments already work.
  * A **security deposit** needs its own type: it is held, not prepaid rent.
* **Who pays:** good ability to pay.
* **Size:** [E] lakhs.
* **Reach:** local and hard to find; landlord associations.

#### E11 · Auto or e-rickshaw owner renting to drivers: 🟡 · P4 F3 S3 R3 A3 · Wtd 23

* **Who:** men who own 1–10 vehicles and rent them out by the day.
* **Today:** a cash book.
* **In their words:** *"Teen din ka bhaada baaki, aur repair ka kaatna hai."* (Three days' rent is owed, and the repair has to be deducted.)
* **Pain:** daily.
* **Now → needs:** daily rent is the day-rate shape. Repairs work as deductions and advances already work.
* **Who pays:** moderate.
* **Size:** [E] lakhs.
* **Reach:** e-rickshaw dealers, vehicle financiers.

#### E12 · Small workshop or unit owner with 2–15 staff: 🟡 (crowded) · P4 F3 S4 R3 A4 · Wtd 25

* **Who:** owners of small workshops, eateries and units.
* **Today:** a register, or staff-attendance apps (PagarBook, SalaryBox, Stafrix, StaffBee) [F S38].
* **In their words:** *"Har hafte kis ko kitna advance diya, kitni chutti."* (Every week: who got how much advance, how many days off.)
* **Pain:** weekly.
* **Now → needs:** the employer wording plus a weekly cycle.
* **Who pays:** good ability to pay.
* **Size:** 6.63 crore enterprises on the government's MSME registers by Jul 2025 [F S27], most of them micro.
* **Reach:** moderate.
* **Verdict:** crowded with employer-side tools.

#### E13 · Home-based piece-rate worker: 🔴 · P4 F2 S5 R4 A2 · Wtd 23

* **Who:** women doing embroidery, zari, beedi rolling, agarbatti or papad at home for a middleman.
* **Today:** the middleman's book.
* **In their words:** *"Sau peece diye, das reject bole, paisa agle mahine."* (I gave a hundred pieces; he rejected ten and says he'll pay next month.)
* **Pain:** each batch: piece counts, rejections, rate cuts, late pay.
* **Now → needs:** **pieces × rate**, and batches given out and returned. Not built.
* **Who pays:** SEWA-type organisations.
* **Size:** **4.19 crore home-based workers in 2017-18** [F S20]; about 45% made garments or textiles in 2012 [F S20]; about 75 lakh beedi workers (SEWA) [F S20].
* **Reach:** strong: SEWA, home-based-worker networks.

#### E14 · Kabadiwala or small scrap dealer: 🔴 · P3 F2 S3 R2 A2 · Wtd 17

* **Who:** men buying scrap by weight from homes and selling to bigger dealers.
* **Today:** memory and a slip.
* **In their words:** *"Bade dealer ne rate kam kar diya."* (The big dealer cut the rate.)
* **Pain:** moderate.
* **Now → needs:** kg × rate per material. Not built.
* **Who pays:** low.
* **Size:** [E] lakhs.
* **Reach:** weak.

#### E15 · Waste picker selling to scrap dealers: 🔴 · P4 F1 S3 R4 A1 · Wtd 18

* **Who:** women and men, 84.5% from SC, ST or OBC communities in the national survey [F S36].
* **Today:** the dealer's scale and rate.
* **In their words:** *"Kaanta galat hai, par kya karein."* (The scale is wrong, but what can we do?)
* **Pain:** daily.
* **Now → needs:** weight × rate per material. A different product.
* **Who pays:** nobody.
* **Size:** the NAMASTE scheme aims to profile 2.5 lakh waste pickers [F S36]; the true number is larger [E].
* **Reach:** strong through waste-picker unions and cooperatives.

#### E16 · Woman fish vendor: 🔴 · P4 F2 S3 R3 A2 · Wtd 20

* **Who:** coastal women in Maharashtra, Tamil Nadu, Kerala, Andhra Pradesh and Karnataka. Marathi, Tamil, Malayalam, Telugu, Kannada.
* **Today:** memory, on both sides: she buys at the auction on credit and sells to households on credit.
* **In their words:** *"Auction ka udhaar aur grahak ka udhaar."* (I owe the auction, and customers owe me.)
* **Pain:** daily. In Tamil Nadu, nearly three-quarters of women fishworkers said they do more work now for the same wage [F S4].
* **Now → needs:** credit on both sides with many buyers. Malayalam is not supported.
* **Who pays:** low.
* **Size:** [E] lakhs.
* **Reach:** fishworker unions and cooperatives.

#### E17 · Farmer selling produce to a commission agent on credit: 🔴 · P4 F2 S5 R3 A2 · Wtd 22

* **Who:** small farmers.
* **Today:** the commission agent's (*arhtiya's*) book.
* **In their words:** *"Arhtiye ne abhi tak poora nahi diya."* (The agent still hasn't paid in full.)
* **Pain:** each season.
* **Now → needs:** "this person owes me" for someone who is not an employer is not modelled. The jobs diary can approximate it.
* **Who pays:** low.
* **Size:** as C8.
* **Reach:** farmer producer organisations.

### F. Frontline workers and collectives

#### F1 · ASHA health worker: 🟡 · P5 F3 S4 R5 A3 · Wtd 28

* **Who:**
  * Women aged about 25–45, one per village or urban-slum area, in every state. Hindi, Marathi, Kannada, Tamil, Telugu and other languages.
  * [E] Most finished middle or secondary school.
  * [E] Many have smartphones, because health programmes increasingly run on phone apps.
* **Today:**
  * A fixed amount plus **incentives for each activity**: deliveries, immunisations, TB treatment follow-up, surveys.
  * She keeps paper registers and files monthly claims.
  * [E] Payment arrives as a lump sum in her bank account with no breakdown.
* **In their words:** *"Teen mahine baad ek saath paisa aaya — kaunse kaam ka kitna, kuch pata nahi."* (The money came in one go after three months; I have no idea which work it was for.)
* **Pain:** a burning, pan-India problem.
  * Payment delays of **two to six months** are common [F S23].
  * In Karnataka, **40,000+ ASHAs went unpaid for 2–4 months** [F S23].
  * Kerala ASHAs went on strike again in 2025 over delayed pay [F S23], and the Centre and Kerala clashed over pending incentive funds [F S23].
  * Kerala ASHAs say the full amount comes to *under ₹10,000 even if every task is met* [F S23].
* **Now → needs:**
  * *Approximation today:* the jobs diary (job = activity, charged = incentive, received = paid).
  * *What she really needs:*
    * an **activity list with the incentive for each, set per state** (we must enter that data);
    * **claim status** (claimed → approved → paid);
    * splitting a lump-sum payment across the claims it covers.
  * The NHM (National Health Mission) would act as one "employer" whose pay varies by activity.
  * **Privacy:** keep patients' names out of the record ("ek delivery", one delivery, not a person's name).
* **Who pays:**
  * Not her: [E] ₹0–20 a month at most.
  * ASHA unions and federations could pay, as could NGOs and CSR programmes.
  * A state health mission could pay, after a long procurement.
  * **Risk:** officials may see it as a tool against the government.
* **Size:** about **10 lakh ASHAs** [F S23].
* **Reach:** **the strongest of any segment.** ASHA unions and federations, monthly block-level meetings with ASHA facilitators, and existing WhatsApp groups.

#### F2 · Anganwadi worker or helper: 🔴 · P4 F2 S4 R5 A2 · Wtd 23

* **Who:** women running village childcare and nutrition centres.
* **Today:**
  * A central honorarium of **₹4,500 a month plus a ₹500 performance incentive** (2018 revision; states add top-ups) [F S24].
  * [E] She pays some centre costs herself (gas, vegetables, travel, phone recharge) and is reimbursed late.
* **In their words:** *"Gas ka paisa apni jeb se diya, abhi tak wapas nahi."* (I paid for the gas from my own pocket and haven't been paid back.)
* **Pain:** monthly.
* **Now → needs:** expense claims with a reimbursement status. Not built.
* **Who pays:** unions.
* **Size:** about 28 lakh anganwadi workers and helpers (2019) [F S23].
* **Reach:** strong: unions and the ICDS (child-development scheme) structure.

#### F3 · Self-help group (SHG) member: 🔴 · P3 F2 S5 R5 A3 · Wtd 23

* **Who:** rural women in groups of 10–20 that save and lend among themselves.
* **Today:** the group's register.
  * **LokOS has digitised 94.16 lakh SHGs with 10.03 crore members** [F S22].
  * It records savings, loans and repayments [F S22].
* **In their words:** *"Register mein kya likha, mujhe padhna nahi aata."* (I can't read what's written in the register.)
* **Pain:** monthly, and about trust.
* **Now → needs:** a group ledger, which already exists (LokOS). A voice "what's my balance?" on top of LokOS would be a different, integration-heavy product.
* **Who pays:** the national rural livelihoods mission's budgets.
* **Size:** 10.03 crore members [F S22].
* **Reach:** strong: the mission and its community resource persons.

#### F4 · SHG bookkeeper, community resource person, bank sakhi or banking agent: 🔴 · P4 F2 S3 R5 A3 · Wtd 23

* **Who:** village women who keep the books for many SHGs or handle cash for a bank.
* **Today:** LokOS has e-bookkeepers and transaction approvers [F S22], plus paper.
* **In their words:** *"Das group ka hisaab, sab haath se."* (Ten groups' accounts, all by hand.)
* **Pain:** weekly workload and reconciliation.
* **Now → needs:** voice entry into LokOS. A different integration.
* **Who pays:** the mission.
* **Size:** [E] lakhs.
* **Reach:** strong.

#### F5 · Microfinance borrower: 🔴 · P3 F2 S5 R4 A3 · Wtd 22

* **Who:** low-income women borrowing in groups.
* **Today:** a passbook and the loan officer.
* **In their words:** *"Teen jagah se loan, kis ki kist kab hai."* (Loans from three places; which instalment is due when?)
* **Pain:** weekly or monthly.
  * RBI rules cap repayments at 50% of household income [F S31].
  * The share of borrowers with three or more lenders rose again in Sep 2025 [F S31].
* **Now → needs:** "people I owe" holds the debts but has no repayment schedule.
* **Who pays:** MFIs might fund financial-literacy tools.
* **Size:** about **5.5 crore unique borrowers** (Mar 2026) [F S31]; industry leaders cite about 7 crore women [F S31].
* **Reach:** MFI centre meetings.

### G. Institutions that could reach or pay for users

#### G1 · Domestic-worker unions and NGOs: ✅ · P4 F4 S2 R5 A3 · Wtd 26

* **Who:** worker unions and NGOs. For example, the Maharashtra network of 32 member organisations that ran the 5,019-worker survey [F S3], and national bodies such as SEWA.
* **Today:** they handle members' wage disputes from memory and testimony, run registration drives, and use surveys for advocacy.
* **In their words:** *"Jab jhagda hota hai, hamare paas koi record nahi hota."* (When there's a dispute, we have no record.)
* **Pain:**
  * Disputes come up constantly.
  * Registration is low: about 70% of workers are not on the state welfare board, and over 30% are not on e-Shram [F S3].
* **Now → needs:** the worker app works as it is. They would want:
  * an opt-in, anonymised summary (e.g. "how many members had leave cut this month");
  * a training kit;
  * a registration checklist.
* **Who pays:** small grants or CSR budgets. Their real value is as **pilot partner and channel** (PITCH §11).
* **Size:** [E] tens to hundreds of organisations, each reaching thousands of workers.
* **Reach:** direct: the team can call them this week.

#### G2 · State labour departments and domestic-worker welfare boards: 🔴 · P3 F2 S2 R2 A4 · Wtd 18

* **Who:** boards in states that have them (Maharashtra, Tamil Nadu, and Karnataka by draft bill).
* **Today:**
  * Maharashtra registered 5.09 lakh domestic workers in 2011–23, but **only 1.64 lakh renewed** [F S3].
  * Karnataka's 2025 draft bill would make registration mandatory and create a new board [F S37].
* **In their words:** *"We need registrations and benefit delivery."*
* **Pain:** moderate.
* **Now → needs:** a backend, registration integration and procurement.
* **Who pays:** budgets exist.
* **Size:** a few states.
* **Reach:** slow.
* **Verdict:** a later route to scale, not a first customer.

#### G3 · Lenders, NBFCs and MFIs wanting consent-based income evidence: 🔴 · P4 F1 S3 R3 A5 · Wtd 21

* **Who:** lenders serving thin-file borrowers.
* **Today:** they estimate income, because RBI rules require an income check (the 50% cap) [F S31].
* **In their words:** *"Show me steady income for someone with no payslip."*
* **Pain:** constant.
* **Now → needs:** verified, consented data sharing (Account Aggregator-style), a backend and audit trails. A self-reported diary is weak evidence on its own.
* **Who pays:** strong.
* **Size:** [E] dozens of lenders.
* **Reach:** moderate.
* **Verdict:** the PITCH's "later" item, only once workers trust the product.

#### G4 · CSR and philanthropy programmes for women's livelihoods: 🟡 · P2 F3 S3 R3 A5 · Wtd 21

* **Who:** company CSR teams and foundations funding financial literacy and livelihoods.
* **Today:** they fund training and measure outcomes.
* **In their words:** *"We need measurable impact for women workers."*
* **Pain:** low.
* **Now → needs:** the app as it is, plus deployment, training and impact numbers (logging rate, disputes resolved).
* **Who pays:** strong.
* **Size:** [E] many programmes.
* **Reach:** grant cycles.

#### G5 · Home-help and staffing platforms, as partners: 🔴 · P3 F2 S2 R3 A5 · Wtd 20

* **Who:** Snabbit, Pronto, Urban Company and similar.
* **Today:** they need to retain workers, and the labour codes now bring gig workers into social security funded partly by platforms [F S30].
* **In their words:** *"Help our partners manage all their income, so they stay."*
* **Pain:** moderate.
* **Now → needs:** integration and co-branding. There is a risk of conflict with the "worker's own record" promise.
* **Who pays:** strong.
* **Size:** a handful of companies.
* **Reach:** moderate.

#### G6 · Legal-aid clinics and wage-claim helplines: 🟡 · P3 F3 S1 R3 A2 · Wtd 18

* **Who:** legal services authorities, labour lawyers, NGO helplines.
* **Today:** they rely on testimony.
* **In their words:** *"A dated record would help her case."*
* **Pain:** each case.
* **Now → needs:** the app already keeps raw transcripts, timestamps and edit history, which make it a useful *contemporaneous* (made at the time) record. It is still self-recorded and does not prove anything by itself.
* **Who pays:** low.
* **Size:** small.
* **Reach:** moderate.
* **Value:** a strong story for the pitch, not a market.

### H. Adjacent and accessibility segments

#### H1 · Inter-state migrant worker: 🟡 · P4 F3 S5 R3 A2 · Wtd 24

* **Who:** men and women from UP, Bihar, Odisha, Jharkhand, West Bengal and elsewhere working in other states. Many speak languages the app does not support (Bhojpuri, Bengali, Odia).
* **Today:** memory. Money sent home by UPI or through agents.
* **In their words:** *"Seth ka kitna baaki, ghar kitna bheja."* (How much the boss still owes, how much I've sent home.)
* **Pain:** monthly.
* **Now → needs:** "people I pay" covers money sent home, and the employer model covers dues. Needs day rates and more languages.
* **Who pays:** low; NGOs.
* **Size:** [E] crores. No recent census.
* **Reach:** migrant help desks, NGOs in the areas they come from.

#### H2 · Low-literacy elderly person managing household money: 🟡 · P3 F3 S4 R3 A3 · Wtd 22

* **Who:** older people in towns and cities handling their pension, rent, milk, medicines and helpers.
* **Today:** memory, and help from family.
* **In their words:** *"Doodh waale ko diya ya nahi?"* (Did I pay the milkman or not?)
* **Pain:** frequent but small.
* **Now → needs:** "people I pay" works today.
* **Who pays:** their children.
* **Size:** 10 crore elderly people in 2011, rising to 23 crore by 2036 [F S34].
* **Reach:** families, senior-citizen groups.

#### H3 · Blind or low-vision person keeping informal accounts: ✅ · P4 F4 S3 R4 A2 · Wtd 25

* **Who:** people running small businesses or households who cannot easily read screens.
* **Today:** memory, or a trusted person who reads for them.
* **In their words:** *"Har baar kisi se padhwana padta hai."* (I have to ask someone to read it for me every time.)
* **Pain:** frequent.
* **Now → needs:** the core flow needs no reading: spoken answers, a 132 px mic, tones (README). A screen-reader pass on a real phone is still to be done (plan.md, Phase 5).
* **Who pays:** low; disability organisations.
* **Size:** no count found. [E] lakhs.
* **Reach:** good: organisations of blind people and assistive-tech communities.

#### H4 · Indian domestic worker in the Gulf: 🟡 · P5 F3 S3 R2 A2 · Wtd 23

* **Who:** women from Kerala, Andhra Pradesh, Telangana, Tamil Nadu and elsewhere, working as live-in domestic workers in Gulf countries.
* **Today:** memory. The employer may hold her passport and wages [E: widely reported].
* **In their words:** *"Chaar mahine ki tankhwah nahi mili."* (I haven't been paid for four months.)
* **Pain:** severe.
* **Now → needs:** the monthly model works. An employer summary in Arabic is not supported (English is); Malayalam is not supported; a hidden mode is needed.
* **Who pays:** low; migrant NGOs.
* **Size:** [E] lakhs.
* **Reach:** pre-departure orientation programmes, migrant NGOs.

---

## 6. Ranked top-10 shortlist

**How the ranking works:**

* It starts from the weighted score (Wtd = 2P + 2F + S + R + A).
* Ties are broken by fit today, then reach, then payer.
* Each entry gives the case for, the case against, and the role the segment would play.

#### 1. A1 · Part-time domestic worker (Wtd 31)

* **For:**
  * The app was built for her. Every problem the YUVA survey found (leave cuts, advances, unpaid extras, late cash pay) is an entry type that already exists [F S3].
  * 98.5% cash pay means **voice is the only practical way to create the record at all** [F S3].
  * The payday answer plus the WhatsApp summary is the strongest demo moment.
  * Organised channels exist: unions and NGOs (G1), welfare boards, and Karnataka's draft bill would make registration mandatory [F S37].
* **Against:**
  * She will not pay.
  * Whether employers accept her record is unproven.
  * Phones are often shared.
  * Kannada, Tamil and Telugu have not been reviewed by native speakers.
  * Market-size figures disagree by 10× (§2.2).
* **Role:** **the primary target and the main demo.**

#### 2. A4 · Part-time cook (Wtd 28)

* **For:**
  * The same flow with no changes: cooking, guests and party are already in the vocabulary.
  * More "extras" to argue about.
  * [E] Higher income, smartphones more often, and the best chance that a worker pays something herself.
* **Against:**
  * No separate size data.
  * Fewer organised channels than A1.
* **Role:** run it **inside the same pilot as A1**, to test whether workers will pay.

#### 3. F1 · ASHA health worker (Wtd 28)

* **For:**
  * A documented, national, burning problem: incentives delayed 2–6 months, strikes, lump sums nobody can reconcile [F S23].
  * **The best channel of any segment:** unions and monthly block meetings.
  * One payer with variable pay per activity makes a clean demo.
  * Several organisations could pay: unions, CSR programmes, state health missions.
* **Against:**
  * Needs the activity-incentive feature (§4.2) and incentive data for each state.
  * Politically sensitive.
  * Patients' details must stay out of the record.
* **Role:** **the strongest second segment and expansion slide**, after roughly a week of building [E].

#### 4. E9 · Home tuition teacher (Wtd 27)

* **For:**
  * The employer model with only the words changed.
  * Literate, reachable, able to pay.
  * Fee-chasing is awkward, and a read-only link for parents is the natural next feature.
* **Against:**
  * They can type, so voice is a convenience rather than a necessity.
  * Pain is moderate.
* **Role:** proof that the engine generalises: **"one engine, every monthly relationship."**

#### 5. G1 · Domestic-worker unions and NGOs (Wtd 26)

* **For:**
  * Not a user, but **the channel and the likely payer for #1 and #2.** The PITCH pilot plan (50 workers for 30 days) depends on one of them.
  * They can be contacted this week.
* **Against:**
  * Small budgets.
  * They will want opt-in aggregate data and training.
* **Role:** **pilot partner.** Approach two or three: for example, the Maharashtra network behind the YUVA survey [F S3], SEWA, and a Bengaluru union.

#### 6. A2 · Full-time live-out domestic worker (Wtd 26)

* **For:** the same product with one household. Yearly bonus and leave tracking would add value.
* **Against:** with only one employer, the pain is lower.
* **Role:** part of the A1 pilot.

#### 7. E6 · Two-wheeler or garage mechanic (Wtd 26)

* **For:**
  * The persona and its vocabulary are already in the code (`src/vocab/garage.ts`), and the jobs diary knows vehicle names.
  * Dirty hands and a noisy workshop make voice **necessary**.
* **Against:**
  * No size data.
  * Needs customer names on jobs.
  * Close to the crowded khata-app space.
* **Role:** **the jobs-shape demo.**

#### 8. D4 · Independent electrician, plumber or AC/RO technician (Wtd 26)

* **For:**
  * The same jobs diary, with chronic customer credit and his own money stuck in material.
  * Brand loyalty programmes could pay [E].
* **Against:** scattered, and no size data.
* **Role:** pair with E6 as the **"trades"** segment.

#### 9. C1 · Construction daily-wage helper (Wtd 26)

* **For:**
  * The highest pain and size: 5.73 crore registered [F S15].
  * Welfare boards hold large unspent cess funds [F S15].
* **Against:**
  * Needs day rates.
  * Migrant languages are unsupported.
  * Phones and reach are hard.
* **Role:** the **big-impact roadmap** item. A demo is possible after the day-rate change.

#### 10. E10 · Small landlord or room-rent collector (Wtd 26)

* **For:** the monthly model fits, they can pay, and many are older, regional-language speakers.
* **Against:**
  * This is the stronger party's pain.
  * Deposits need a new entry type.
  * Hard to find.
* **Role:** an **optional** paid segment.

**Next five:**

| Segment | Why it is close |
|---|---|
| C2 Skilled trades | The jobs shape; overlaps with D4 |
| E8 Tiffin service | The employer model exactly |
| H3 Blind or low-vision users | Voice-only already, with a strong accessibility story |
| B1 Employer household | Large and able to pay, but pulls the product toward the employer side |
| E12 Small workshop owner | Pays, but crowded |

**Big segments left out on purpose:**

| Segment | Why it is out |
|---|---|
| Kirana (E1) | Crowded |
| SHGs (F3) | LokOS already does it [F S22] |
| Gig riders (D1) | The platform already keeps the record |
| Farm workers (C5) | Needs a different product |
| Lenders (G3) | Only after trust is earned |

### If you want one line

**[E] Our recommendation, open to change:**

* **Lead with A1**, with A4 inside the same pilot.
* Name **G1 + G4** (unions or NGOs, plus CSR) as the first payers, and an employer-side upsell (B1) as the revenue line.
* Show **F1 and E9** as proof that the engine reaches other monthly or activity-paid work.

This keeps the demo on what is already built and gives investor judges a payer and a path to grow.

> **About the judges** (from the panel screenshot; the separate decision-log session covers judges in depth):
>
> * The panel includes investors from Nexus Venture Partners, Peak XV and Together Fund, plus operators and a media editor.
> * Expect "who pays?" and "how big?" questions.
> * Nexus participated in Snabbit's 2025 round [F S29], so platform-run domestic work is a market at least one judge's firm knows.

---

## 7. Personas for the top 3

These are **composites built from the cited data, not real people.** Replace them with interview findings.

### 7.1 Mangal Kamble, 44: part-time domestic worker, Pune (A1)

* **Life:**
  * Lives in a basti in Hadapsar with her husband, who works irregularly, and two children (16 and 12).
  * She is the main earner. Over 40% of workers in the survey are their family's only earner [F S3].
  * Marathi at home; Hindi with two of her three employers.
  * Studied to Class 4: she reads numbers, not sentences. A third of workers never went to school [F S3].
* **Work:** three houses, 6–8 hours a day including travel.
  * Two houses for sweeping, mopping and dishes at ₹3,000 each.
  * One for dishes and clothes at ₹2,500.
  * [E] About ₹8,500 a month, close to the survey average of just under ₹9,000 [F S3].
* **Phone:** [E] a ₹7,000 Android shared with her son, who takes it in the evenings. She sends WhatsApp voice notes and has no data on some days.
* **Money:**
  * Cash in the first week of the next month, like 73.5% of workers [F S3].
  * House 2 cuts pay for *every* day off, like 27% of workers [F S3].
  * She took ₹2,000 from House 1 before Diwali; about 25% take advances [F S3].
  * House 3 promised ₹300 extra for the Ganpati deep-clean.
* **A bad payday (illustrative):** House 1 cuts the Diwali advance again, saying it was never deducted. House 2 counts four days off where she remembers three. House 3 forgets the ₹300. She loses about ₹2,400 (the ₹2,000 advance cut a second time, one day's pay, the ₹300 extra) and doesn't argue, because she can't prove anything and needs the job.
* **Goals:** be paid what was agreed, without fights; know exactly what each house owes; be able to *show* it.
* **Frustrations:** being told "you're wrong" with nothing to point to; feeling ashamed to ask; extras that disappear.
* **With Mera Hisaab:**
  * Walking between houses she says *"Deshpande kaku, jhaadu-pocha zhala, don hazar uchal milali"* (Deshpande aunty: sweeping and mopping done, ₹2,000 advance received).
  * She hears it read back and says *"ho"*.
  * On the 1st she asks *"Deshpande kakuncha kiti zhala?"* (How much do I have with Deshpande aunty?), hears the figure, and taps Share. The summary arrives in Marathi or English, as that house prefers.
* **What would make her stop:**
  * her son deleting the app;
  * the phone's memory filling up;
  * an employer taking offence;
  * one wrong amount;
  * the voice not understanding her Marathi.
* **Who pays:** not her. A union or NGO (G1) or a CSR programme (G4) pays for training. [E] Possibly a free employer-side view later.
* **How we reach her:** a member organisation of the Maharashtra network, at a basti meeting or welfare-board registration camp. Then her employers see the summary and its link.
* **Signs it's working:**
  * she logs 4+ days a week;
  * at least one payday is settled using the summary;
  * she tells a co-worker.

### 7.2 Shobha, 38: part-time cook, Bengaluru (A4)

* **Life:** HSR Layout area. Kannada at home, Tamil from her mother's side, and Hindi with two North-Indian employers. Studied to Class 10.
* **Work:** cooks for four flats, about 1.5 hours each. [E] ₹4,500–6,000 per flat, about ₹21,000 a month.
* **Phone:** [E] her own Android. Two houses pay by UPI, two in cash.
* **Money:** extras are her fight:
  * guests ("aaj aath log hain": eight people today);
  * birthday parties;
  * festival cooking;
  * packed lunches;
  * and weeks when a family travels and wants to cut her pay.
* **A bad payday (illustrative):** Flat B forgets two dinner parties (₹600). Flat D cuts a week while they were away, though she had agreed to keep the slot free.
* **Goals:** get paid for extras without asking awkwardly; know her monthly total across UPI and cash; look professional.
* **Frustrations:** promises made in a hurry and forgotten; arguments over away weeks.
* **With Mera Hisaab:**
  * After cooking she says, in Kannada, that Flat B had eight guests and ₹300 extra was agreed. The app reads it back.
  * At month end she asks for the total and shares one summary per flat.
* **What she would pay:** [E] ₹30–50 a month, if it gets extras paid. **Test with a real price.**
* **Risk for us:** the Kannada and Tamil reply text has not been reviewed by a native speaker (README §9). **Fix this before any Bengaluru pilot.**
* **Reach:** apartment WhatsApp groups, cooks' agencies, a Bengaluru domestic workers' union.

### 7.3 Savita Jadhav, 35: ASHA worker, a village in Latur district, Maharashtra (F1)

* **Life:** married, two children. Marathi. Studied to Class 10. Became an ASHA 9 years ago. Covers a village of about 1,000 people [E].
* **Work:**
  * Home visits, accompanying deliveries, immunisation days, TB treatment follow-up, and surveys during campaigns.
  * Paid a fixed amount plus a separate incentive for each activity. Rates vary by state.
* **Phone:** [E] a smartphone used for health apps and WhatsApp groups with her ASHA facilitator.
* **Money:**
  * She files monthly claims on paper.
  * Payment arrives **2–4 months late**, as **one lump sum** with no breakdown [F S23 for the delays; E for the lump-sum detail].
  * She cannot tell which claims were paid. By her own estimate, she is owed for "a few deliveries" from spring.
* **Goals:** know exactly what is pending; have evidence when the union raises arrears; stop keeping three registers.
* **Frustrations:** unpaid months; officials saying "it's been paid"; no time for paperwork.
* **With Mera Hisaab (after the activity feature):**
  * After work she says *"Aaj ek delivery PHC madhe, ani don lasikaran"* (one delivery at the health centre today, and two vaccinations). The app reads it back with the state rate for each activity.
  * When money arrives she says *"Aaj 4,200 aale"* (₹4,200 came today). The app matches it to the oldest claims.
  * *"Kiti baaki aahe?"* (How much is still pending?) gets: claimed, received, and pending by month.
  * **No patient names** are stored.
* **Who pays:** her union (from members' dues, or as a service), an NGO or CSR programme, or later the state health mission.
* **Reach:** her union and the monthly block meeting. One trainer can onboard about 30 ASHAs in an hour [E].
* **Signs it's working:** pending amounts she can quote in a union meeting; fewer disputed claims.

---

## 8. Open questions for real interviews

### 8.1 The riskiest assumptions, roughly in order

1. **Phone control.**
   * *To find out:* does she have a phone she controls for the whole working day, or only in the evening?
   * *Kill rule (if fewer than 3 of 5 do):* move to a model where an employer or union holds the device, or to Echo Pod-type hardware.
2. **Daily habit.**
   * *To find out:* will she speak one sentence after each house, every working day?
   * *Gate:* PITCH §11's 3 of 5 "would log daily", then 60% logging 4+ days a week in the pilot.
3. **Employer acceptance.**
   * *To find out:* will employers accept, or at least not resent, a summary she sends? Does it change the payday outcome?
   * *Gate:* 50% of paydays settled using the summary.
4. **Language in practice.**
   * *To find out:* which language does she actually speak *to the phone*? Hindi, Marathi or a mix? Are Kannada, Tamil and Telugu understood well enough?
5. **What "kitna hua" means to her.**
   * *To find out:* balance still to come, or the full amount? This is a provisional product decision: plan.md §7.1, `docs/retrieval-contract.md`.
6. **Who pays.**
   * *To find out:* will a union, NGO or CSR programme fund onboarding? Will a cook pay ₹30–50 a month? Will employers pay?
7. **Safety and privacy on shared phones.**
   * *To find out:* who else uses the phone? Would a family member or employer seeing the record cause trouble? Is a PIN needed on day one?
8. **Cash versus UPI.**
   * *To find out:* is pay really ~98% cash outside Maharashtra and outside the union-reached sample? If UPI is common, would she want UPI credits imported?
9. **ASHA specifics.**
   * *To find out:* do ASHAs know the incentive rates for their activities? Are lump sums really unitemised? Will unions back a worker-kept record, and how will block officials react?
10. **Tuition and tiffin specifics.**
    * *To find out:* is fee or subscription chasing painful enough to change habits, when they can already type?

### 8.2 Interview script: domestic worker or cook (about 10 minutes)

Use her language. Ask about **what she did last time**, not what she would do. Keep the prototype for the end. Record only with consent.

**0. Consent (30 s)**

> *"Hum ek phone app bana rahe hain jo kaam aur paise ka hisaab rakhta hai. 10 minute baat karenge? Aapka naam kahin nahi likhenge. Kya hum aawaaz record kar sakte hain, sirf hamari team sunegi?"*
>
> (We're building a phone app that keeps track of work and pay. Can we talk for 10 minutes? We won't write your name anywhere. May we record the conversation? Only our team will listen.)

**1. Her work (2 min)**

* How many houses do you work in? What do you do in each? How long have you worked there?
* How is the pay agreed: per month, per task? Who decided?

**2. How she keeps track today (2 min)**

* Last month, how did you know what each house owed you? Show me, if you write it anywhere.
* Who keeps count of your days off? What happens if you take more than agreed?
* Did you take any advance in the last six months? How was it cut?

**3. The last argument (2 min)**

* Tell me about the **last time** payday didn't match what you expected. What happened? How much? What did you do?
* Was there extra work (guests, a party, deep cleaning) that wasn't paid?

**4. Phone and language (1 min)**

* Whose phone is this? Who else uses it, and when? Do you send WhatsApp voice notes? In which language?

**5. Try it (2 min)**

Give her the phone with the app open.

* "Say what you did at one house today." Watch, and don't help.
* Then: "Now ask how much that house owes you."
* Note:
  * did the app understand her first time?
  * did she understand the read-back?
  * did she use the mic without help?

**6. The employer and the price (1 min)**

* Would you send this summary to your employer? What would they say?
* If this app were free, who would you trust to give it to you: the union, a friend, your employer?
* *(Cooks only)* If it cost ₹30 a month, would you keep it? What about ₹50?

**7. Close (30 s)**

* "Can we call you in two weeks to see if you're still using it?" Thank her.

**Write down straight after:**

* her phone situation;
* her language;
* one sentence she said, word for word (with permission it becomes a test sentence);
* her biggest money problem in her own words.

### 8.3 Extra questions for ASHA workers (replace sections 2–3)

* Which activities did you claim last month? Do you know the rate for each?
* When did your last payment arrive? Which months did it cover? How did you check?
* Where do you keep your claims: a register, the app, photos?
* Would your union use a record like this when raising arrears? Would block officials mind?
* What must **not** go in the app (patient names, phone numbers)?

### 8.4 Employer interview (B1, 5 minutes)

* How do you keep count of your staff's days off and advances?
* When did payday last turn into an argument?
* If your maid or cook sent you a monthly summary on WhatsApp, how would you feel?
* Would you use (and pay for) the same diary from your side?

### 8.5 Decision rules for after 5–10 interviews

| If we hear… | Then… |
|---|---|
| Most workers control a phone all day and logging feels quick | Keep A1 as the primary target; run the 50-worker pilot through G1 |
| Phones are shared or controlled by others | Prioritise PIN or hidden mode; try a union-held device or the Echo Pod; look harder at A4 (cooks own phones more often [E]) |
| Employers resent summaries | Keep the summary optional; present the record as *her* memory aid, not a demand |
| Cooks will pay ₹30+ | A4 becomes the first paying segment |
| ASHA unions are keen | Build the activity-incentive feature next; F1 becomes segment #2 |
| Recognition fails often in Kannada, Tamil or Telugu | Limit the pilot to Hindi and Marathi until native review and Sarvam tuning are done |

---

## 9. Sources

Fact tags in the text ([F Sn]) point here. Links were found during this research on 8 Dec 2026. Secondary reporting is marked as such.

* **S1** · e-Shram occupation table: 2,89,04,451 "Domestic and Household Workers", from a PIB release of 10 Mar 2025 as cited in the project's PRD and PITCH. The labour.gov.in copy ([pib2109828.pdf](https://labour.gov.in/sites/default/files/pib2109828.pdf)) returned HTTP 403 when fetched, so the figure is **not re-checked here**. Use S3's 2.83 crore (Dec 2023) as the verified e-Shram figure.
* **S2** · PIB backgrounder on five years of e-Shram (Aug 2026): 31.89 crore registrations, 54.28% women, largest occupation groups. [pib.gov.in PRID 2303053](https://pib.gov.in/PressReleasePage.aspx?PRID=2303053)
* **S3** · YUVA, *Situational Analysis of Domestic Workers in 15 Districts of Maharashtra* (2025), with the state network of 32 member organisations. N = 5,019. Covers houses per worker, schooling, income, cash pay, payment timing, leave cuts, advances, contracts, welfare-board registration (Table 2.77, from RTI data), and e-Shram 2.83 crore as of 31 Dec 2023. Text extracted and read for this report. [PDF](https://yuvaindia.org/wp-content/uploads/2025/05/Situational-Analysis-of-Domestic-Workers-in-15-Districts-of-Maharashtra.pdf)
* **S4** · Shankar Gopalakrishnan, *The Wire*: survey of 2,500+ women; 9 in 10 domestic workers do unpaid extra work worth ₹1,500–3,000 a month; Tamil Nadu fishworkers. [thewire.in](https://thewire.in/labour/women-labour-india-mgnregs-unpaid)
* **S5** · *Deccan Herald*: Bengaluru and Chennai survey, about six houses to reach the minimum wage; 10 of 31 states and UTs list domestic work. [deccanherald.com](https://deccanherald.com/india/domestic-workers-have-to-work-in-6-households-to-make-minimum-wage-survey-shows-1171621)
* **S6** · *Feminism in India* (Apr 2026): estimates of the number of domestic workers (government about 47.5 lakh; ILO about 2 crore, *unverified*; unions 2–5 crore). [feminisminindia.com](https://feminisminindia.com/2026/04/09/domestic-workers-and-the-law-that-still-wont-see-them/). The PLFS 2017-18 figure of about 52 lakh is from a scholarly paper: [PMC8351567](https://pmc.ncbi.nlm.nih.gov/articles/PMC8351567).
* **S7** · Crux survey (Dec 2020), 99% oral contracts in the northeast: cited in the project's PRD (`docs/PRD.pdf`). Not re-checked.
* **S8** · NITI Aayog, *India's Booming Gig and Platform Economy* (2022): 77 lakh gig workers in 2020-21, 2.35 crore by 2029-30. [PDF](https://www.niti.gov.in/sites/default/files/2022-06/Policy_Brief_India%27s_Booming_Gig_and_Platform_Economy_27062022.pdf)
* **S9** · MoSPI, PLFS Annual Report 2023-24 ([PDF](https://mospi.gov.in/sites/default/files/publication_reports/AnnualReport_PLFS2023-24L.pdf)). Shares of self-employed and casual workers as reported by *Business Standard* ([column](https://business-standard.com/amp/opinion/columns/labour-market-signals-124092501263_1.html)).
* **S10** · IAMAI–Kantar, *Internet in India* (ICUBE 2024): 886M active users; 98% use Indic content; voice-command share as summarised (check the PDF). [PDF](https://www.iamai.in/sites/default/files/research/Kantar_%20IAMAI%20report_2024_.pdf)
* **S11** · Women's phone ownership: NFHS-6 figures as reported in secondary coverage; NSO telecom survey 2025 (51.6% of rural women without a personal phone), via *Business Standard*. [business-standard.com](https://www.business-standard.com/india-news/digital-india-divide-nso-rural-women-mobile-phone-ownership-gap-125052901804_1.html)
* **S12** · GSMA, *Mobile Gender Gap Report 2025* ([PDF](https://www.gsma.com/wp-content/uploads/2025/12/The-Mobile-Gender-Gap-Report-2025.pdf)). The India figures of 81% of men and 72% of women for 2022 are from GSMA's 2023 edition, as reported by *Business Standard* ([link](https://www.business-standard.com/india-news/india-s-progress-on-digital-inclusion-stalled-in-2022-gsma-123053100983_1.html)).
* **S13** · UPI volume, 24.51 billion transactions (Aug 2026), *Inc42* citing NPCI. [inc42.com](https://inc42.com/buzz/upi-transactions-rise-4-mom-to-record-24-51-bn-in-august/)
* **S14** · Paytm, 13.7 million merchant device subscriptions (Sep 2025), *YourStory*. [yourstory.com](https://yourstory.com/2025/11/paytms-q2-ai-soundbox-cautious-postpaid-revival-bnpl-lending)
* **S15** · Construction welfare boards: 5.73 crore registered; ₹1.15 lakh crore cess collected and ₹66,000 crore spent (Labour Ministry, [PIB PRID 2092732](https://pib.gov.in/PressReleasePage.aspx?PRID=2092732)). CAG 2025 audit on registration-data discrepancies: [PDF](https://cag.gov.in/uploads/download_audit_report/2025/6-Chapter-1-0693e9ae08fcef8.04095351.pdf).
* **S16** · Sugarcane cutters: *Article-14* (8 lakh harvesters, no contracts) [link](https://tribe.article-14.com/post/sugar-s-bitter-truth-no-contracts-no-fair-wages-no-healthcare-for-migrant-workers-as-climate-risks-accidents-rise--644f1ccc1dd74); *Context* (debt bondage, advances) [link](https://www.context.news/climate-risks/indian-sugarcane-workers-face-debt-bondage-as-climate-change-bites); *ChiniMandi* (calls to end advances to contractors) [link](https://www.chinimandi.com/?p=321892); *Mongabay* (drought migration from Marathwada) [link](https://india.mongabay.com/2022/12/drought-conditions-force-marathwada-farmers-to-migrate-for-work-as-sugarcane-cutters). Headcounts range from 8 to 14 lakh across these sources.
* **S17** · Brick kilns: Anti-Slavery International and VSJ, *The Payment System* (96% took loans; wages withheld for the season) [PDF](https://www.antislavery.org/wp-content/uploads/2017/09/Slavery-In-Indias-Brick-Kilns-The-Payment-System.pdf); *Scroll* (2.3 crore workers, from NSSO 2009-10) [link](https://scroll.in/article/1048311/inside-the-hellfires-of-indias-brick-industry).
* **S18** · Census 2011: 14.43 crore landless agricultural workers (Lok Sabha answer) [PDF](https://eparlib.nic.in/bitstream/123456789/662695/1/17100.pdf); *Down To Earth* on the growth in labourers [link](https://www.downtoearth.org.in/news/farmers-have-decreased-farm-labourers-increased-census-report--40940).
* **S19** · MGNREGS: *IndiaSpend* (unpaid wages ₹974 crore in 2024-25) [link](https://indiaspend.com/data-viz/dataviz-unpaid-wages-fund-delays-persist-under-mgnregs-945157); *Down To Earth* (2026 stall, single source) [link](https://www.downtoearth.org.in/amp/story/governance/no-mgnrega-safety-net-for-migrant-workers-returning-due-to-lpg-crisis-as-scheme-comes-to-a-standstill). The 12–13.4 crore active workers are from government replies summarised in search results (check against the scheme's MIS).
* **S20** · WIEGO Statistical Brief No. 23: 4.19 crore home-based workers in 2017-18 [PDF](https://wiego.org/wp-content/uploads/2020/07/WIEGO_Statistical_Brief_N23_India%20for%20web_0.pdf). SEWA, about 75 lakh beedi workers [PDF](https://www.sewa.org/wp-content/uploads/2022/10/Home-based-Campaigns.pdf).
* **S21** · Dairy cooperatives: about 1.72 crore members, 30–35% women (Aug 2026) [link](https://news.webindia123.com/news/Articles/Business/20260804/4483157.html); NDDB Annual Report 2024-25 (automatic milk collection: 26,000+ societies, 17.3 lakh producers) [PDF](https://nddb.org/sites/default/files/pdfs/NDDB_AR_2024_25_Eng.pdf); Lok Sabha answer on payment times by milk union [PDF](https://eparlib.sansad.in/bitstream/123456789/3019670/1/AU1481_Pkiazj.pdf).
* **S22** · PIB backgrounder on LokOS (Jul 2026): 94.16 lakh SHGs, 10.03 crore members, e-bookkeepers. [pib.gov.in PRID 2280986](https://pib.gov.in/PressReleasePage.aspx?PRID=2280986)
* **S23** · ASHA and anganwadi workers:
  * *The Wire*, about 10 lakh ASHAs: [link](https://m.thewire.in/article/economy/asha-workers-two-decades-of-service-national-health-mission-dignity)
  * *Scroll*, payment delays of 2–6 months and 28 lakh anganwadi workers (2019): [link](https://scroll.in/pulse/902114/)
  * *Deccan Herald*, 40,000+ Karnataka ASHAs unpaid for 2–4 months: [link](https://www.deccanherald.com/state/anganwadi-asha-workers-across-karnataka-in-limbo-1225819.html)
  * *The News Minute*, Kerala strike (2025) and pay under ₹10,000: [link](https://www.thenewsminute.com/amp/story/kerala/delayed-pay-lack-of-retirement-benefits-drive-asha-workers-to-strike-again-in-kerala)
  * *Business Standard*, Centre–Kerala clash over incentive funds: [link](https://www.business-standard.com/politics/centre-kerala-govt-clash-over-pending-asha-workers-incentive-funds-125030500931_1.html)
* **S24** · Lok Sabha answer: anganwadi honorarium ₹4,500 plus ₹500 incentive (2018 revision). [PDF](https://eparlib.sansad.in/bitstream/123456789/2987970/1/AU902_hA8S4p.pdf)
* **S25** · PM SVANidhi: 55 lakh borrowers onboarded digitally, 841 crore transactions, UPI use 45% → 83% (government document, 2026) [PDF](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/may/doc2026530879401.pdf); restructuring with a 1.15 crore target by 2030 (*Business Standard*) [link](https://www.business-standard.com/india-news/pm-svanidhi-scheme-restructured-extended-to-benefit-11-million-vendors-125082700613_1.html).
* **S26** · Kiranas: about 1.3 crore (Invest India via *Deccan Herald*) [link](https://www.deccanherald.com/business/is-this-the-end-kiranas-struggle-to-keep-up-with-quick-commerce-3250584); 1.2–2 crore (CB Insights) [link](https://www.cbinsights.com/research/kirana-store-india-retail); OkCredit's own claim of 1 crore+ shopkeepers [link](https://okcredit.in/en/).
* **S27** · Ministry of MSME: 6.63 crore Udyam and Udyam Assist registrations (Jul 2025). [pib.gov.in PRID 2157443](https://pib.gov.in/PressReleasePage.aspx?PRID=2157443)
* **S28** · Fairwork India 2024 ratings ([blog](https://fairwork.oii.ox.ac.uk/en/fw/blog/fairwork-indias-sixth-report-examines-the-changing-nature-of-platform/); *Business Standard* [coverage](https://business-standard.com/companies/news/bigbasket-urban-company-lead-in-fair-pay-most-platforms-fall-short-124100800378_1.html)). The 2022 edition is cited for deductions.
* **S29** · Instant home help: *Business Today* (May 2026) [link](https://www.businesstoday.in/latest/corporate/story/are-snabbit-urban-company-and-pronto-fighting-indias-next-app-war-531140-2026-05-12); *TechCrunch* on Snabbit's round (Lightspeed lead, Nexus participating) [link](https://techcrunch.com/2025/05/28/lightspeed-backs-indian-home-services-startup-snabbit-as-the-next-big-consumer-trend/); *TechCrunch* on Pronto [link](https://techcrunch.com/2025/05/15/bain-bets-on-indian-domestic-work-startup-pronto-even-as-rivals-face-criticism). Booking figures are company claims.
* **S30** · Labour codes in force from 21 Nov 2025 (*Business Standard*) [link](https://www.business-standard.com/amp/india-news/labour-codes-labour-laws-ministry-of-labour-central-govt-125112100754_1.html); appointment letters and gig social security (HSF Kramer) [link](https://www.hsfkramer.com/notes/employment/2025-posts/india-labour-codes-implemented-a-landmark-reform).
* **S31** · Microfinance: SIDBI *Microfinance Pulse* (about 5.5 crore unique borrowers, Mar 2026) [link](https://www.sidbi.in/microfinance-pulse.php); *Business Today* (about 7 crore women, Feb 2026) [link](https://www.businesstoday.in/latest/economy/story/indias-microfinance-sector-past-stress-peak-portfolio-quality-improves-mfin-518542-2026-02-28); RBI Financial Stability Report on borrowers with several lenders (*Business Standard*) [link](https://www.business-standard.com/finance/news/microfinance-borrower-indebtedness-rises-sept-2025-rbi-fsr-125123100978_1.html).
* **S32** · Private security, about 89 lakh people (2022), *The Quint*. [link](https://www.thequint.com/news/india/what-or-who-are-behind-indias-unregulated-security-boom)
* **S33** · Overseas Indians, 3.43 crore (Jan 2025), *The Week* citing the MEA [link](https://www.theweek.in/news/middle-east/2025/09/06/how-many-indians-live-in-gulf-arab-countries-new-report-sheds-light-on-migrant-numbers-for-better-policy-making.html); MEA page [link](https://mea.gov.in/population-of-overseas-indians.htm). The NRI/PIO split is from secondary sources.
* **S34** · PIB document: elderly population from 10 crore (2011) to 23 crore (2036). [PDF](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/oct/doc20251028678601.pdf)
* **S35** · CMS: Education 2025 (NSS 80th round): 27% of students take private coaching, ₹3,988 urban spend (*Careers360*). [link](https://news.careers360.com/27-of-students-rely-on-private-coaching-urban-participation-higher-cms-education-survey-2025/amp)
* **S36** · NAMASTE scheme, waste-picker profiling (PIB blog) [link](https://www.pib.gov.in/blogs/blogsdescr.aspx?feaaid=565); the 84.5% SC/ST/OBC figure is from 2026 enumeration coverage ([InsightsIAS summary](https://www.insightsonindia.com/2026/02/04/waste-pickers-enumeration-under-namaste-scheme/)).
* **S37** · Karnataka draft domestic workers bill 2025 (mandatory registration, new board), *The News Minute* [link](https://www.thenewsminute.com/amp/story/karnataka/karnataka-unveils-draft-law-to-safeguard-rights-of-domestic-workers-makes-registration-mandatory); Tamil Nadu board (*Citizen Matters*) [link](https://citizenmatters.in/government-schemes-and-other-benefits-for-domestic-workers-tamil-nadu).
* **S38** · Staff attendance and salary apps for employers: PagarBook ([YourStory](https://yourstory.com/companies/pagarbook)); comparison guide ([Petpooja blog](https://blog.petpooja.com/industry-business-guides/best-attendance-payroll-software-india/)). Vendor claims.
* **S39** · Project documents: `README.md`, `PITCH.md`, `plan.md`, `docs/retrieval-contract.md` and the source files named in §1.
* **S40** · *The Star* / Thomson Reuters Foundation (2016) on platforms for domestic work in India: more than half of domestic workers cannot read and few own smartphones. Dated. [link](https://www.thestar.com.my/tech/tech-news/2016/12/30/uberisation-of-indias-domestic-work-market-has-benefits-and-risks)

### What could not be verified

* **The e-Shram figure of 2.89 crore (Mar 2025):** the PIB copy was refused (HTTP 403).
* **NFHS-6 figures:** secondary reporting only.
* **The share of internet users who use voice commands** (IAMAI): summary only.
* **No reliable national counts** were found for household drivers, cooks, car cleaners, mechanics, electricians and plumbers, tutors, landlords, or blind and low-vision people. Those sizes are marked [E].
* **Whether the labour codes cover domestic workers in private homes.**
* **All "in their words" lines and all willingness-to-pay figures** are hypotheses until interviews.

---

## 10. Second pass: owners who collect from many people (PG owners and similar)

*Added 8 Dec 2026, after review. Nothing above was changed; this section only adds.*

**Why this section exists.** The first pass missed a whole family of users: **one person who collects a monthly amount from 10–100 people** and has to remember, for each of them, the fee, the deposit, advances, fines, extras, part-payments, and who joined or left mid-month. The clearest example is the **PG (paying guest) owner**. Several first-pass segments already belong to this family (tiffin E8, tuition E9, landlord E10, car cleaner A9, newspaper and water-can A10, milk vendor E3), but they were scored one by one, and the family as a whole was never named.

Same tags as above: **[F]** is a sourced fact (sources S41 onward, in §10.8), **[E]** is our estimate. Scores use the same 1–5 scales as §3.

### 10.1 A sixth product shape: "many payers, one collector"

| | |
|---|---|
| **How the money works** | Each person owes a monthly fee (rent, mess, seat, van, class). On top: a **security deposit** held and returned at exit minus deductions; **extras** (electricity by sub-meter, guest meals, laundry); **fines** (late payment, rule breaks, late pick-up); **advances** (rent paid ahead) and **part-payments**; people **joining or leaving mid-month** (pro-rata); and often **staff the collector pays** (cook, cleaner, driver's helper), with their own advances. |
| **Who it covers** | New: I1–I15 below. Already in the first pass: E8, E9, E10, A9, A10, E3. |
| **What the app already has** (checked in `src/lib/types.ts`) | One record per counterparty with a monthly amount and dated terms (`Household`, `PayTerms`); extras and advances (`Entry`); part-payments (`SalaryPayment`); the leave rule with an optional per-day cut (`deduct_leave`), which is exactly a "mess cut" or "holiday month" rule; "people I pay" for staff (`LedgerEntry`, role `person`); raw words kept and edit history. |
| **What is missing** | (1) **Collector wording**: "Rahul ne 5,000 diya" instead of "Sharma ji se mila"; "tenant / student / member" instead of "ghar". (2) A **deposit** type: held money, refunded at exit with deductions. (3) A **fine** label (works as an "extra" today, but should say so). (4) **Pro-rata** for a mid-month join or exit, and a billing day per person (15th to 15th). (5) Room or bed numbers as names ("room 4", "B-12"). (6) A **"who hasn't paid" list** and adding many people at once. (7) Domain words in a vocabulary file (kiraya, deposit, bijli, fine, mess cut, seat), as `src/vocab/garage.ts` already does for mechanics. |
| **Effort** [E] | **M** for the bundle ("collector mode"). Items 1, 3, 5 and 7 are S; deposit, pro-rata and the unpaid list are the real work. |

**[E] The insight.** One feature bundle, "collector mode", moves about **20 segments** to a working fit: the 15 below plus the six first-pass segments of the same shape. That is the same "one engine, every monthly relationship" argument as E9, but much bigger, and this side of the market **can pay**.

**[E] The tension.** Most collectors are the **stronger party** (owner vs tenant), as E10's entry already says. The brand promise "the worker's own record" does not fit them directly. The clean answer is P-06's "pro tier for small businesses": the same engine under a separate owner-side name, paid for by owners, while workers stay free.

### 10.2 New segments at a glance

Side: **S** = self-employed collector (people owe her); **E** = also pays staff; **W** = worker.

| ID | Segment | Side | P | F | S | R | A | Sum | Wtd | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| **I** | **Collectors: many people pay one person monthly** | | | | | | | | | |
| I1 | PG or hostel owner, owner-run, 10–60 beds | S/E | 4 | 3 | 2 | 3 | 4 | 16 | 23 | 🟡 (top end crowded) |
| I2 | Home PG: a family renting 2–8 beds in its own house | S | 3 | 4 | 2 | 2 | 3 | 14 | 21 | ✅ |
| I3 | PG caretaker, warden or manager collecting cash for an absent owner | W | 4 | 3 | 2 | 2 | 3 | 14 | 21 | 🟡 |
| I4 | Hostel or PG owner in a coaching hub (Kota, Prayagraj, Patna, Indore) | S/E | 4 | 3 | 2 | 4 | 3 | 16 | 23 | 🟡 |
| I5 | Private student mess (khanaval) owner | S/E | 4 | 4 | 3 | 3 | 3 | 17 | **25** | ✅ |
| I6 | Self-study library (reading room) owner | S | 3 | 4 | 3 | 3 | 3 | 16 | 23 | ✅ |
| I7 | Private school van or auto operator paid by parents | S | 4 | 4 | 3 | 3 | 3 | 17 | **25** | ✅ |
| I8 | Home daycare or creche | S | 3 | 4 | 2 | 2 | 4 | 15 | 22 | ✅ |
| I9 | Hobby class teacher or coach (music, dance, yoga, art, cricket) | S | 3 | 4 | 3 | 3 | 3 | 16 | 23 | ✅ |
| I10 | Small gym owner | S | 3 | 3 | 2 | 3 | 4 | 15 | 21 | 🟡 (crowded) |
| I11 | Coaching centre owner with batches and instalments | S/E | 4 | 2 | 3 | 4 | 4 | 17 | 23 | 🔴 (crowded) |
| I12 | Door-to-door waste collector who collects the monthly user fee | W | 4 | 3 | 2 | 4 | 1 | 14 | 21 | 🟡 |
| I13 | Local cable or broadband operator collecting door to door | S | 3 | 2 | 2 | 4 | 3 | 14 | 19 | 🔴 |
| I14 | BC, kitty or committee organiser | S | 4 | 1 | 4 | 2 | 2 | 13 | 18 | 🔴 (legal risk) |
| I15 | Working women's hostel or worker dormitory operator | S/E | 3 | 3 | 2 | 2 | 4 | 14 | 20 | 🟡 |

### 10.3 Segment details

#### I1 · PG or hostel owner, owner-run, 10–60 beds: 🟡 · P4 F3 S2 R3 A4 · Wtd 23

* **Who:**
  * Men and women aged about 35–65 [E], often owning or leasing one or two buildings near offices or colleges. Many are older, regional-language speakers; the bigger operators have managers.
  * Bengaluru alone has **more than 20,000 PGs** by the PG Owners' Association's count [F S42]; only about **2,500 were registered** with the city against an estimated 10,000 by another count [F S43]. Sources disagree by 2×.
  * Average PG rents are about **₹11,700 single, ₹7,800 double and ₹6,600 triple sharing** a month (national average, Sep 2023) [F S45].
* **Today:**
  * A notebook, an Excel sheet kept by a child, WhatsApp, or a PG app.
  * **Much rent is still cash.** A viral Bengaluru case (Aug 2025) had a PG demanding cash-only rent and threatening 12% GST on digital payment [F S49]; tenants report "pay in cash or vacate" demands [F S49, an anecdote]. Long stays up to ₹20,000 a month per person are GST-exempt since July 2024 [F S49, secondary], so the cash push is partly a misunderstanding [E].
* **In their words** (hypotheses to test):
  * *"Room 4 wali ne aadha rent diya, baaki kab dene ka bola tha, yaad nahi."* (Room 4 paid half; I can't remember when she said she'd pay the rest.)
  * *"Deposit mein se bijli ka kaatna hai, kitna bana tha?"* (I have to cut the electricity from the deposit; how much was it?)
  * *"Cook ko is mahine do hazaar advance diya, kaatna hai."* (I gave the cook ₹2,000 advance this month; it has to be deducted.)
  * *"Late fee lagayi thi, maaf ki ya nahi?"* (I charged a late fee; did I waive it or not?)
* **Pain:** every month, with every tenant.
  * The **security deposit is the most common money dispute** between PG tenants and owners: deductions for damage, unpaid electricity, notice periods [F S48].
  * Unpaid electricity: a tenant pays the rent, assumes the account is clear, and disputes the extra charge later [F S48].
  * Non-payment and tenants leaving without paying [F S48].
  * High churn: people join and leave all month, so the owner tracks pro-rata amounts and deposits constantly [E].
  * Regulation adds pressure: Bengaluru sealed 21 PGs for non-compliance in Oct 2024 [F S44].
* **Now → needs:** monthly rent, extras, advances and part-payments work today; staff advances work through "people I pay". Needs collector mode (§10.1), above all the **deposit** and **pro-rata**.
* **Competition: real.** PG management apps exist and are growing:
  * **RentOk** says it has **20,000+ property owners, 5 lakh+ active tenants and ₹400 crore+ rent collected** (vendor claims) [F S46], with about $629K raised [F S46, PitchBook summary].
  * Others: PG Master, MyPGManager, TrackMyPG, EasyAavaas [F S47].
  * [E] These are form-and-dashboard tools aimed at online rent collection. **Our wedge** is the owner who will not fill forms: an older owner, a home PG (I2), a caretaker (I3), cash rent, and a spoken question ("room 4 ka kitna baaki?").
* **Who pays:** the owner. [E] ₹99–499 a month is plausible, given that owners already pay for PG software (test it).
* **Size:**
  * Supply of about **77 lakh PG beds** nationally (a market-research summary; the report was not opened) [F S41].
  * [E] At 20–40 beds each, that is roughly **2–4 lakh PGs**, so S = 2 on our scale (1–5 lakh).
* **Reach:** PG owners' associations (Bengaluru's is active and quoted in the press [F S42, S43]); the communities PG software firms run (RentOk sponsors meet-ups of "500+ PG owners" [F S46]); property portals; and the cooks and cleaners PGs employ, who are our A1/A4 users.
* **Why it matters beyond its score:**
  * **Judges will recognise it instantly.** Most founders and investors have lived in a PG.
  * **It links both sides of the product.** A PG owner pays a cook and a cleaner, and their advances are the same entries A1/A4 workers keep. One building holds an owner who can pay and workers who can't.
  * **The finale is in Bengaluru**, the PG capital.

#### I2 · Home PG: a family renting 2–8 beds in its own house: ✅ · P3 F4 S2 R2 A3 · Wtd 21

* **Who:** [E] a homemaker or a retired couple letting rooms to students or working women, often with meals. Regional language first. No PG software.
* **Today:** memory and a notebook; rent in cash or UPI to a family member's account.
* **In their words:** *"Do ladkiyon ka khana bhi hai, ek ne is mahine ghar gayi thi, kitna kaatun?"* (Two girls also eat here; one went home this month; how much do I cut?)
* **Pain:** monthly; small sums but awkward to ask for, as with E9.
* **Now → needs:** few people and few changes, so today's monthly model fits after a vocabulary file. Deposit still missing.
* **Who pays:** the family, a little; or a free tier.
* **Size:** no count found. [E] lakhs of households.
* **Reach:** weak and local: listing sites, college notice boards, word of mouth.
* **Why it matters:** the **most voice-shaped** PG user. Older, often low-literacy with apps, and not served by dashboards.

#### I3 · PG caretaker, warden or manager collecting cash for an absent owner: 🟡 · P4 F3 S2 R2 A3 · Wtd 21

* **Who:** [E] usually a man, often a migrant, living on site, collecting rent and deposits, buying supplies, paying the cook, and reporting to an owner who lives elsewhere.
* **Today:** a diary and phone calls to the owner. Cash passes through his hands.
* **In their words:** *"Malik bolta hai paise kam diye, maine sab likha tha, diary kho gayi."* (The owner says I handed over less; I wrote it all down, but the diary is lost.)
* **Pain:** monthly and personal: he can be accused of pocketing cash.
* **Now → needs:** this is the **worker-side** version of I1, close to Mera Hisaab's own promise. Needs collector wording plus a **"handed to owner"** entry, so that collected minus spent minus handed over is shown.
* **Who pays:** the owner (for the summary), or nobody.
* **Size:** [E] roughly one per larger PG: tens of thousands to lakhs.
* **Reach:** through owners (I1) and PG software firms.

#### I4 · Hostel or PG owner in a coaching hub: 🟡 · P4 F3 S2 R4 A3 · Wtd 23

* **Who:** owners of student hostels and PGs in Kota, Prayagraj, Patna, Indore and Delhi's coaching districts. Hindi-speaking.
* **Size and state of the market:**
  * The Kota Hostel Association's president told PTI in Jan 2023 that Kota had about **3,500 hostels and 25,000 PGs** [F S50, secondary; the PTI original was not opened].
  * Kota's coaching students fell from about **2.5 lakh to 85,000–1 lakh**; rents fell from about ₹15,000 to ₹9,000 a month, and many hostels stand empty [F S50].
* **Today:** a register, parents paying by UPI from home, a mess on site.
* **In their words:** *"Parents ne do mahine ka diya, bachcha beech mein chala gaya, refund kitna?"* (Parents paid two months; the child left midway; how much do I refund?)
* **Pain:** pro-rata refunds, parents paying from far away, mess charges, and the downturn making every rupee count.
* **Now → needs:** collector mode; parents as the payer for each student; the mess as an extra; refunds.
* **Who pays:** owners, though the downturn squeezes them.
* **Reach:** **strong and concentrated**: city hostel associations.

#### I5 · Private student mess (khanaval) owner: ✅ · P4 F4 S3 R3 A3 · Wtd 25

* **Who:** [E] often a woman or a family near colleges and coaching areas, feeding 20–150 students on a monthly card, Marathi "khanaval" style. Regional language first.
* **Today:** a card or register per student, a "mess cut" for days away, credit until the parents send money.
* **Prices:** a college mess notice prices a month of meals at **₹3,675** [F S58]; college "mess cut" rules show how days away are deducted [F S58].
* **In their words:** *"Diwali mein das din mess cut, phir bhi poora nahi diya."* (Ten days' mess cut at Diwali, and still he didn't pay in full.)
* **Pain:** monthly with every student; students leave town owing money.
* **Now → needs:** **the closest fit of all.** Mess cut = leave with `deduct_leave` on; extra meals and guests = extras; prepayment = advance; part-payment works. Needs collector wording, student names or roll numbers, and adding many people at once.
* **Who pays:** [E] the owner, ₹50–150 a month (test it).
* **Size:** no count found. [E] lakhs of messes.
* **Reach:** college areas, student WhatsApp groups, food-supply dealers.

#### I6 · Self-study library (reading room) owner: ✅ · P3 F4 S3 R3 A3 · Wtd 23

* **Who:** owners of paid study halls with 30–150 seats, booming in Bihar, Rajasthan, UP and Delhi among exam aspirants.
* **Evidence:**
  * One directory lists **1,449+ libraries and study rooms in Rajasthan** alone, with fees from about ₹500 a month [F S51, a directory's claim].
  * In Delhi, fees for libraries on upper floors rose from ₹3,000 to ₹6,000 a month [F S51].
* **Today:** a register by seat and shift; cash and UPI.
* **In their words:** *"Seat 23 wala teen hafte se nahi aaya, fees bhi nahi di."* (Seat 23 hasn't come for three weeks and hasn't paid.)
* **Pain:** monthly; shift changes, half-months, students vanishing.
* **Now → needs:** monthly fee per seat works; needs seat numbers as names, collector wording, an unpaid list.
* **Who pays:** the owner, a little.
* **Size:** [E] tens of thousands of libraries.
* **Reach:** concentrated in coaching districts; library listing sites.

#### I7 · Private school van or auto operator paid by parents: ✅ · P4 F4 S3 R3 A3 · Wtd 25

* **Who:** [E] men who own one van or auto and carry 8–20 children, charging each family monthly.
* **Prices:** about **₹500–2,500 a month** by distance [F S52]; a Pune parent reported ₹3,500, up from ₹3,200 [F S52].
* **Today:** memory and a diary; cash and UPI.
* **In their words:** *"Chhuttiyon ka paisa nahi denge bolte hain, gaadi ki EMI to deni hai."* (They say they won't pay for the holidays, but I still have the van's EMI.)
* **Pain:** monthly with every family: holiday months, siblings, late payers, fee increases [F S52].
* **Now → needs:** monthly fee per child works; a holiday month is the leave rule. Needs collector wording and child names. **Voice is necessary:** he is driving.
* **Who pays:** the operator, ₹50–100 a month [E].
* **Size:** no count found. Mumbai's school-bus owners' association alleged that **more than 5,000 vans in Mumbai** run without permits [F S52, secondary], which hints at scale. [E] lakhs nationally.
* **Reach:** school gates, van and bus owners' associations.

#### I8 · Home daycare or creche: ✅ · P3 F4 S2 R2 A4 · Wtd 22

* **Who:** [E] women running daycare for 5–25 children from home or a small space.
* **Today:** a register and WhatsApp with parents.
* **In their words:** *"Late pick-up ka fine bola tha, teen baar hua."* (We agreed a fine for late pick-up; it happened three times.)
* **Pain:** monthly fees, late fines, extra hours.
* **Now → needs:** fees, fines as extras and holidays as leave all fit. Child names in the vocabulary.
* **Who pays:** the owner; parents earn well.
* **Size and reach:** no count found; scattered. Large preschool chains run hundreds of centres [F S53, chain claims], so franchise networks could be a channel.

#### I9 · Hobby class teacher or coach: ✅ · P3 F4 S3 R3 A3 · Wtd 23

* **Who:** music, dance, yoga, art and sports teachers with 10–60 students.
* **Prices:** yoga monthly packages of **₹3,000–6,000** for private clients (one teacher-pricing guide) [F S53].
* **Now → needs:** identical to E9 (tuition): monthly fee, missed classes as leave, extra sessions as extras.
* **Who pays:** the teacher.
* **Reach:** academies, studios, parents' groups.

#### I10 · Small gym owner: 🟡 · P3 F3 S2 R3 A4 · Wtd 21

* **Who:** owners of neighbourhood gyms. Low-cost gyms charge about **₹500–1,500 a month** [F S53, an industry report summary]. Counts are unreliable: one estimate is 25,000–30,000 gyms [F S53, weak].
* **Needs:** memberships of 1, 3 or 12 months, freezes, personal-training add-ons. Gym software already exists [E]. A weak fit for voice.

#### I11 · Coaching centre owner with batches and instalments: 🔴 · P4 F2 S3 R4 A4 · Wtd 23

* **Who:** owners of coaching classes with 50–500 students.
* **Competition:** Classplus and Teachmint sell fee collection with reminders and receipts inside their class apps [F S54].
* **Verdict:** crowded, and instalments per course are a different shape. Not a target.

#### I12 · Door-to-door waste collector who collects the monthly user fee: 🟡 · P4 F3 S2 R4 A1 · Wtd 21

* **Who:** waste pickers or collectors serving 100–300 homes, where the city lets the collector take the fee directly.
* **Evidence:** one city scheme charged each household **₹25 a month, collected by the ragpickers themselves** [F S56]; Delhi's corporation has proposed fees of up to ₹300 a month [F S56].
* **In their words:** *"Teesri manzil wale ne teen mahine se nahi diya."* (The third-floor flat hasn't paid for three months.)
* **Needs:** collector mode with flat numbers, many small payers, and a handover to a cooperative or contractor.
* **Who pays:** nobody directly; waste-picker cooperatives and city programmes could.
* **Reach:** strong through waste-picker unions and cooperatives (see E15).
* **Why it matters:** worker-side, like A1, with a strong social story.

#### I13 · Local cable or broadband operator collecting door to door: 🔴 · P3 F2 S2 R4 A3 · Wtd 19

* **Who:** about **85,000 local cable operators**, by a TRAI estimate cited by EY [F S55].
* **Verdict:** billing is tied to the distributor's (MSO's) systems. A different product.

#### I14 · BC, kitty or committee organiser: 🔴 · P4 F1 S4 R2 A2 · Wtd 18

* **Who:** usually women running a monthly savings pool (BC, kameti, kitty) among 10–30 people [F S57].
* **Pain:** real. A Bengaluru organiser was arrested over a ₹5 crore kitty fraud [F S57].
* **Verdict:** a group ledger with a draw, not a monthly fee. Its legal status is unclear outside the Chit Funds Act, 1982 [F S57]. **Do not build** for it.

#### I15 · Working women's hostel or worker dormitory operator: 🟡 · P3 F3 S2 R2 A4 · Wtd 20

* **Who:** [E] operators housing factory, hospital or office workers, sometimes paid by the employer.
* **Needs:** as I1, with the employer as a second payer.
* **Evidence:** none gathered in this pass. Every field is [E].

### 10.4 Where the new segments land

On the report's own weights (Wtd = 2P + 2F + S + R + A), **no new segment passes A1 (31)**. The best new ones, the **mess owner (I5)** and the **school van operator (I7)**, score 25, level with E8 and B1. The **PG owner (I1)** scores 23, held down by size (owners, not beds) and by fit (deposit and pro-rata are missing).

**[E] With investor weights** (ability to pay doubled: 2P + 2F + S + R + 2A):

| Segment | Report weights | Investor weights |
|---|---|---|
| A1 Part-time domestic worker | 31 | 33 |
| A4 Part-time cook | 28 | 31 |
| F1 ASHA worker | 28 | 31 |
| E9 Home tuition teacher | 27 | 30 |
| E10 Small landlord | 26 | 30 |
| I5 Mess owner | 25 | 28 |
| I7 School van operator | 25 | 28 |
| I1 PG owner | 23 | 27 |
| I11 Coaching centre owner | 23 | 27 |
| I4 Coaching-hub hostel owner | 23 | 26 |

**[E] What this means:**

1. **As individual segments**, PG owners and their neighbours do not replace A1 as the lead.
2. **As a family**, they are the strongest addition in this report. "Collector mode" (§10.1) turns about 20 segments into working fits with one feature bundle, and these are users who **can pay**.
3. **The best story combines both sides:** *"Free for the worker. Paid by the owner."* A PG owner pays for the pro tier; the cook and cleaner in the same building keep their own free record.
4. **For the finale**, keep A1 as the live demo. Add one slide: "the same engine, owner side", with the PG owner as the example, since judges have lived in PGs and the finale is in Bengaluru, the city with 20,000+ PGs [F S42].

### 10.5 Persona (composite, not a real person)

#### Lakshmi Reddy, 58: owner of a 22-bed ladies' PG, Marathahalli, Bengaluru (I1, with I2 traits)

* **Life:** a widow who turned the upper floors of her house into a PG ten years ago. Telugu at home, Kannada locally, Hindi and English with tenants. Studied to Class 10.
* **The PG:** 22 beds in 9 rooms; about ₹7,000–9,000 a bed a month with meals [E, close to S45's averages]; one month's deposit; electricity from a sub-meter per room.
* **Staff:** a cook and a cleaner, both part-time domestic workers (A4 and A1). She gives them advances.
* **Phone:** her own Android. Her son built an Excel sheet; she doesn't open it. She keeps a notebook.
* **Money:** most tenants pay by UPI, some in cash; three or four join or leave every month; a ₹100-a-day late fee she often waives [E].
* **A bad month (illustrative):** a tenant leaves mid-month and disputes ₹1,800 of electricity taken from her deposit. Another says she paid half the rent in cash; Lakshmi can't find it in the notebook. She forgets she already cut the cook's ₹2,000 advance and cuts it again.
* **With Mera Hisaab (after collector mode):**
  * *"Room 4 ki Priya ne 4,000 cash diya, baaki 15 tarikh ko."* (Priya in room 4 paid ₹4,000 in cash; the rest on the 15th.) It reads it back; she says "haan".
  * *"Priya ka deposit kitna bacha?"* (How much of Priya's deposit is left?) She hears the deposit minus the electricity, and shares the breakdown on WhatsApp.
  * *"Cook ko kitna dena hai?"* (How much do I owe the cook?) The advance is already counted.
* **What would make her stop:** setting up 22 people by hand; one wrong deposit figure; Kannada or Telugu not understood.
* **What she would pay:** [E] ₹199 a month if it ends deposit fights. **Test with a real price.**

### 10.6 Interview questions for collectors (PG owners, mess owners, van operators; about 10 minutes)

**1. Their set-up (2 min)**
* How many people pay you each month? How many join or leave in a month?
* What do you charge: rent, deposit, meals, electricity, fines? Who pays you staff wages from this?

**2. How they keep track (2 min)**
* Show me how you knew who had paid last month: notebook, Excel, an app, WhatsApp?
* How much is cash and how much is UPI?

**3. The last argument (2 min)**
* Tell me about the **last** dispute over a deposit, electricity, a fine or a half-paid month. How much? How did it end?
* Have you ever lost track of an advance you gave your cook or cleaner?

**4. Tools (1 min)**
* Have you tried a PG or fee app? Why did you stop, or why do you keep it?

**5. Try it (2 min)**
* "Tell the phone what one person paid today." Then: "Ask how much that person still owes."

**6. Price (1 min)**
* Would you pay ₹99 a month for this? ₹199? What would it have to do first?

**Decision rules to add to §8.5:**

| If we hear… | Then… |
|---|---|
| Deposits and pro-rata are the main fights | Build the deposit type and pro-rata first in collector mode |
| Owners already use RentOk-type apps and are happy | Aim only at home PGs (I2), caretakers (I3), messes (I5) and van operators (I7) |
| Owners will pay ₹99+ | Collector mode becomes the paid tier that funds the free worker app |
| Owners want to send reminders to tenants | Add per-person WhatsApp summaries (the employer summary already exists, reworded) |

### 10.7 Open questions this pass could not answer

* **How many PG owners there are.** Only bed counts (77 lakh, a summary [F S41]) and city estimates (Bengaluru 10,000–20,000+ [F S42, S43]) were found. Owner counts are [E].
* **How much PG rent is paid in cash.** Only anecdotes and one viral case [F S49].
* **Counts of messes, school vans, home daycares, hobby teachers and libraries.** None found; all sizes are [E].
* **Whether the Kota figures still hold** after the downturn [F S50].
* **Whether owners will accept voice** over the dashboards they may already use.

### 10.8 Sources for §10

All found on 8 Dec 2026. Where only a search excerpt or a page summary was read, it says so.

* **S41** · Research and Markets, *India – Stay – Market Sizing and Landscape*: about 7.7 million PG beds of supply. **Search excerpt only**; the report was not opened. [link](https://www.researchandmarkets.com/reports/5319463/india-stay-market-sizing-and-landscape)
* **S42** · *Times of India*, "BBMP to bring PGs under regulations" (Nov 2023): more than 20,000 PGs in Bengaluru per the PG Owners' Association (page summary read). The search excerpt adds "over 17 lakh" occupants; not confirmed. [link](https://timesofindia.indiatimes.com/city/bengaluru/bbmp-to-bring-pgs-under-regulations/articleshow/105302332.cms)
* **S43** · *Deccan Herald*, "BBMP mulls relaxing rules to boost registration of PGs": 2,500 registered against about 10,000 estimated (page summary read). [link](https://www.deccanherald.com/india/karnataka/bengaluru/bbmp-mulls-relaxing-rules-to-boost-registration-of-pgs-3181976)
* **S44** · *The New Indian Express* (11 Oct 2024): 2,193 authorised PGs in BBMP limits; 21 sealed. Search excerpt. [link](https://www.newindianexpress.com/cities/bengaluru/2024/Oct/11/bbmp-seals-21-pg-centres-in-bengaluru-for-non-compliance-with-new-guidelines)
* **S45** · Magicbricks, *PG Report* (Sep 2023): average rents by city and sharing type. Table read in the search excerpt. [PDF](http://property.magicbricks.com/microsite/research-insights/src/pdf/PG_Report_Sep_2023.pdf)
* **S46** · RentOk: 20,000+ owners, 5 lakh+ active tenants, ₹400 crore+ rent collected (vendor claims) [link](https://rentok.com/features/10k-features); "500+ PG owners" meet-up [link](https://www.facebook.com/rentokofficial/posts/500-pg-owners-one-growing-communityrentok-proudly-sponsored-the-2nd-it-corridor-/1749412703853661/); PitchBook profile, $629K raised (summary) [link](https://pitchbook.com/profiles/company/464329-72).
* **S47** · Other PG tools: [PG Master](https://www.pgmaster.in/blog/what-to-do-when-pg-tenant-does-not-pay-rent), [MyPGManager](https://mypgmanager.com/blog/tenant-not-paying-rent-pg-what-to-do), [TrackMyPG](https://trackmypg.com/blog/pg-tenant-verification-india-guide-2026), [EasyAavaas](https://easyaavaas.com/role-based-access-control).
* **S48** · PG money disputes: deposits as "the most common money dispute" ([Ondrilla](https://www.ondrilla.in/guides/pg-deposit-and-rent-agreement)); electricity-bill disputes ([RentOk blog](https://rentok.com/blogs/property-management/tenant-not-paying-the-electricity-bill-what-pg-owners-can-do)); non-payment ([MyPGManager](https://mypgmanager.com/blog/tenant-not-paying-rent-pg-what-to-do)). Industry blogs; search excerpts.
* **S49** · GST and cash: [TaxTMI](https://www.taxtmi.com/article/detailed?id=14966) (Entry 12AA exemption; Aug 2025 Bengaluru cash-only case); [MyPGManager](https://mypgmanager.com/blog/gst-on-pg-hostel-rent-india) (₹20,000 a month exemption since July 2024); a tenant's "pay in cash or vacate" post ([Reddit](https://www.reddit.com/r/LegalAdviceIndia/comments/1lsfva2/my_pg_wants_me_to_pay_the_rent_through_cash_or/), anecdote). Search excerpts; check the GST rule against CBIC notifications before quoting it.
* **S50** · Kota: *Times of India* on the downturn (students 2.5 lakh → 85,000–1 lakh; revenue ₹6,500–7,000 crore → ₹3,500 crore; rents ₹15,000 → ₹9,000; page summary read) [link](https://timesofindia.indiatimes.com/education/news/kota-coaching-and-hostel-industry-struggles-as-student-numbers-plummet-amid-regulations-and-negative-publicity/articleshow/116126079.cms). 3,500 hostels and 25,000 PGs: the Kota Hostel Association's president to PTI (Jan 2023), as quoted by [HexaHome](https://www.hexahome.in/blog/guides/pg-in-kota-coaching-students-guide/) in a search excerpt; the page summary did not repeat it.
* **S51** · Self-study libraries: [Findstudyroom](https://findstudyroom.com/libraries/state/rajasthan) (1,449+ listed in Rajasthan, from ₹500 a month; directory claim); [Hindustan Times](https://www.hindustantimes.com/cities/delhi-news/the-struggle-for-study-spaces-in-indian-cities-101724004922023.html) (Delhi fees ₹3,000 → ₹6,000). Search excerpts.
* **S52** · School vans: ₹500–2,500 a month ([SchoolTrack guide](https://dvmtechno.in/solutions/school-van-fare-per-month)); a Pune parent paying ₹3,500 ([Hindustan Times](https://www.hindustantimes.com/cities/pune-news/school-bus-van-operators-raise-transport-fees-101780424877436.html)); 5,000+ Mumbai vans allegedly without permits, as cited by [Credence Research](https://www.credenceresearch.com/report/india-school-bus-services-market) (secondary). Search excerpts.
* **S53** · Daycare, hobby classes and gyms: preschool chains' own centre counts (social posts); yoga pricing ([Yogaboomi](https://yogaboomi.com/blog/how-much-should-a-yoga-teacher-charge-in-india)); low-cost gym fees ([report on Scribd](https://www.scribd.com/document/1061501395/Gym-Industry-in-India-Report)); gym counts from a social post (weak). Search excerpts.
* **S54** · Coaching fee tools: [Classplus](https://classplusapp.com/growth/coaching-fee-management-software/), [Teachmint](https://www.teachmint.com/en-us/fee-management).
* **S55** · EY, *State of cable TV distribution in India*: about 85,000 local cable operators, per TRAI's estimate. Search excerpt. [PDF](https://www.ey.com/content/dam/ey-unified-site/ey-com/en-in/insights/media-entertainment/documents/ey-state-of-cable-tv-distribution-in-india.pdf)
* **S56** · Waste user fees: ₹25 a month collected by ragpickers ([Clean India Journal](https://cleanindiajournal.com/door-to-door-garbage-collection/)); MCD proposal of up to ₹300 ([Hindustan Times via Magzter](https://www.magzter.com/stories/newspaper/Hindustan-Times-Gurugram/MCD-PROPOSES-UP-TO-300-AS-MONTHLY-WASTE-COLLECTION-FEE)). Search excerpts.
* **S57** · Committees and kitties: how a BC works ([Treasure](https://treasuremoney.in/blog/how-does-committee-work)); ₹5 crore Bengaluru kitty fraud ([Economic Times](https://m.economictimes.com/news/bengaluru-news/gold-gossip-and-web-of-lies-how-a-bengaluru-woman-turned-kitty-parties-into-a-rs-5-crore-scam/articleshow/122384745.cms)); legal ambiguity ([LBLO](https://lokeshbhardwajlawoffices.com/is-it-legal-chit-funds-kitty)). Search excerpts.
* **S58** · Mess charges: a college notice of ₹3,675 a month ([FAMT PDF](https://famt.ac.in/wp-content/uploads/2026/07/5.-Hostel-Mess-Monthly-Charges-Notice.pdf)); mess-cut rules ([Scribd](https://www.scribd.com/document/797220847/Mess-cut-Rules-English23-03-18)). College messes, not private ones; a proxy for prices only.
