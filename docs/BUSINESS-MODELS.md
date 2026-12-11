# Mera Hisaab: how it can earn money and still serve workers who can pay little

**What this is:** a study of every business model that could work for Mera Hisaab, with a recommendation the team can use in the pitch.
**Written:** 11 Dec 2026, for *India Runs on Voice* (Scaler × Wispr Flow).
**Status:** desk research. No worker, employer or partner has been asked to pay yet, so every price for Mera Hisaab below is a guess to test.
**Not legal or financial advice.** The sections on data protection, lending, insurance, payments and CSR summarise public sources. Check them with a lawyer or chartered accountant before acting.

**How to read it**

* **[F]** is a sourced fact. Its source number (B1, B2 …, or P1 … for this repository's own files) is listed in [§10 Sources](#10-sources).
* **[E]** is our own estimate or judgement. Each one says how it was worked out.
* **[D]** is plain arithmetic on sourced numbers. The working is shown.
* **"Unknown"** means we looked and found no public figure. We did not fill the gap with a guess.
* ₹ amounts exclude GST unless stated. 1 lakh = 1,00,000; 1 crore = 100 lakh.

---

## 0. The short version

1. **Keep the record free for every worker, forever.** Keeping, reading, correcting and sending her own record never costs her money. This is already the team's principle (pitch deck, slide 25 [P5]). It is also good business: a worker who pays nothing still brings in employers, partners and data she chooses to share.
2. **On a cheap default setup, serving her costs very little.** The cloud bill for a typical active worker is:
   * about **₹3.5 a month** when the app uses Sarvam's speech-to-text with the phone's own voice and the rules;
   * about **₹13 a month** with Sarvam's natural voice on every reply;
   * **₹0** when she works fully offline.

   See [§2](#2-what-it-costs-to-serve-one-worker). The real costs are people: onboarding, training and support.
3. **"Earn money from her too" works if she pays only small amounts, only when she gains.** Examples: ₹10 for a voice pack, ₹5–10 for a payday pack in the week she is paid, ₹50–100 for help with a welfare registration. Poor households already pay like this: Haqdarshak's agents charge ₹50–350 per government-scheme application [F B14], and Jar savers start at ₹10 a day [F B15]. She must never have to pay to keep using her record.
4. **Most of the money should come from people who can pay more.** Ranked by how soon money can arrive:
   1. **Partners** (unions, NGOs, MFIs, banks) pay a per-worker licence. The money comes from CSR budgets (₹40,794 crore spent in FY25 [F B28]) and grants. This is the first revenue, during the pilot.
   2. **Richer users of the same app** (tuition teachers, small landlords, shopkeepers, cooks) pay ₹49–99 a month for a Pro tier. One ₹79 Pro user covers the cloud cost of about **13** free workers [D, §5.4].
   3. **Employers** (the households she works for) pay for a staff ledger. Each worker's WhatsApp summary reaches about 2.5 of them [F B6].
5. **Financial products come later, and only with her consent.** Insurance and savings come first; loan referrals come last. Revenue per worker is small (for example, ₹30 for a new PMJJBY life-cover enrolment [F B24]). The risk to trust is large, and India's data-protection rules take full effect around May 2027 [F B31].
6. **Avoid advertising and selling data.** Even ShareChat earns only about ₹0.74 in ads per monthly user per month [D, §5.13]. That doesn't cover even the cheapest cost to serve. Ads beside money records, especially loan ads, would break the trust the product depends on.
7. **What the comparable apps show:** a free ledger alone does not pay. Khatabook lost about ₹116 crore in FY24 on about ₹103–114 crore of revenue [F B10]. OkCredit lost ₹23 crore in FY25 on ₹23 crore of revenue [F B11]. The companies that do earn charge someone other than the poorest user: Vyapar sells software licences to small businesses [F B12], and Apna charges employers [F B13].

**Five numbers for the pitch** (details in [§8](#8-for-the-pitch)):

| Number | What it says |
|---|---|
| **₹3.5 / month** | Cloud cost to serve a typical active worker on the default setup; ₹13 with premium voice [D] |
| **1 pays for 13** | One ₹79 Pro user covers the cloud cost of about 13 free workers [D] |
| **2.89 crore** | Domestic and household workers on e-Shram (Mar 2025). e-Shram has 31.89 crore registrations in all (Aug 2026) [F B8, B9] |
| **₹1,500–3,000** | Unpaid extra work per month reported by 9 in 10 women domestic workers [F B7]. This is the money a record helps her claim |
| **₹40,794 crore** | CSR spending in FY25 [F B28]. At ₹500 per worker-year, ₹1 crore covers 20,000 worker-years [E] |

---

## 1. The constraint: who we serve and what they can pay

### 1.1 Her money

| Fact | Figure | Source |
|---|---|---|
| Average monthly income, domestic workers in 15 Maharashtra districts | just under **₹9,000** | [F B6], N = 5,019 |
| Paid in cash | **98.5%** | [F B6] |
| Houses served by a part-time worker | **2.5** on average | [F B6] |
| Pay cut for every day off | **27.3%** | [F B6] |
| Take advances from employers | about **25%** | [F B6] |
| Unpaid extra work, valued by the workers | **₹1,500–3,000 a month**, reported by 9 in 10 women | [F B7] |
| Households with at least one smartphone (all India) | **85.5%** | [F B43] |
| Smartphone ownership, women vs men | **56.6%** vs **73.7%** | [F B43] |
| Minimum wage for domestic work | The Supreme Court refused, on 29 Jan 2026, to direct a national minimum wage | [F B34] |

**What she could pay.** The customer-segment research [P1] estimated:

* **Part-time domestic worker:** ₹0–20 a month at most [E].
* **Part-time cook:** ₹30–50 a month (cooks earn more) [E].
* **Tuition teachers and small landlords:** ₹49–99 a month [E].

None of these has been tested.

**A rule of thumb for fair prices [E]:** a worker-paid charge should stay under **0.5% of income**. On ₹9,000 a month, that is **₹45 a month at most**, and ₹10–20 is safer. Anything she pays should also be tied to a moment when she gains money: payday, a benefit arriving, extra work getting paid.

### 1.2 Reconciling "always free" with "earn from her too"

The team's slide 25 says *"the worker never pays to own her own record"* [P5]. The user's brief asks us to serve workers who can pay little, *"but somehow earn money from them too."* Both can hold if we separate three things:

| Layer | What it is | Who pays |
|---|---|---|
| **Her record** | Speak, read back, correct, save, ask "kitna hua?", send the summary on WhatsApp, export, delete | **Free, forever.** Works offline at ₹0 cloud cost |
| **Extras she chooses** | Premium natural voice, PDF statements, help with paperwork, reminders to employers, more people or businesses | **She pays a little, when she wants**, or a sponsor pays for her |
| **Value created for others** | Employers' staff ledger, partners' programmes, lenders' and insurers' leads, aggregate insights | **Others pay** |

"Earning from her" then means four things:

1. tiny optional payments for extras;
2. others paying because she uses the app;
3. her earning money *with* us, as a local agent ([§5.15](#515-assisted-services-and-a-local-agent-network-hisaab-sakhi));
4. her graduating to Pro when her work grows.

---

## 2. What it costs to serve one worker

### 2.1 What each voice turn calls

From the app's code (`src/lib/upgrades.ts`, `src/lib/agent.ts`) and the hand-over notes [P4]:

| Step | Paid service | When |
|---|---|---|
| She speaks | Sarvam speech-to-text `saaras:v4`, live stream or one upload | Every spoken turn when she is logged in or has a key; free with the phone's own recogniser |
| The app understands | Sarvam chat `sarvam-105b-conversations`, with tool calling | Logged in: every new sentence goes to the model first. Rules handle it when the model fails or she is offline |
| The app answers | Sarvam voice `bulbul:v4-flash` | "Best" mode. Each sentence is saved on the phone, so repeats ("Likh liya") are paid for once. "Low cost" mode uses the phone's voice for free |
| Account and sync | Supabase (Mumbai): login, online copy, the server functions that relay Sarvam | Every logged-in user |
| WhatsApp summary | None. Her own WhatsApp opens with the text typed in | ₹0 |

**Sarvam prices**, read from Sarvam's pricing pages on 11 Dec 2026 [F B1, B2]. They exclude GST. ₹100 of free credit comes on sign-up.

| Service | Pay as you go | Pro plan (₹9,999 / month) | Business plan (₹1,99,999 / month, credits included) |
|---|---|---|---|
| Speech-to-text (upload, live stream or batch) | **₹0.49 per minute**, billed per second | ₹0.45 | ₹0.38 |
| Voice, bulbul v4 flash | **₹2.00 per 1,000 characters** | ₹1.85 | ₹1.60 |
| Chat, sarvam-105b (and the "conversations" variant) | **₹10 input / ₹0.25 cached input / ₹25 output per million tokens**, "introductory pricing through the end of 2026" | same | same |

> ⚠️ **Price risk.** Sarvam's changelog says sarvam-105b rose to **₹29.28 / ₹10.98 / ₹73.20** per million tokens from 5 Aug 2026 [F B3]. The pricing pages read on the same day still show ₹10 / ₹0.25 / ₹25 as "introductory pricing through the end of 2026" [F B1]. **Ask Sarvam which price applies from January 2027.** Below we show both.

**Supabase** [F B4]:

* **Pro plan:** US$25 a month, with 1,00,000 monthly active users included. Each extra user costs US$0.00325.
* **Data transfer:** 250 GB included, then US$0.09 per GB.
* **Compute:** billed separately; a US$10 monthly credit covers the smallest server.
* The free plan pauses projects after a week without activity, so it is not for real users.

At about **₹92.5 per US$** (early Dec 2026 [F B5]), US$25 is about ₹2,312 a month.

### 2.2 Cost per turn

These assumptions are ours [E]. Check them against the server log.

* **One diary entry:** about 6 s of billed audio (her sentence plus "haan", silence already cut), one model call, and a read-back of about 70 characters. Half of read-backs repeat word for word (same house, same work), so they are already saved on the phone.
* **One question** ("Sharma ji ka kitna hua?"): about 3 s of audio, one model call, and a spoken answer of about 120 characters. Answers carry numbers, so they are rarely repeated.
* **One model call:** about **₹0.03** at today's price. This comes from the team's live test: 38 sentences cost "about ₹1–2" [P4]. At the changelog price it would be about ₹0.09 [D: × 2.93].
* **Low-cost mode:** the model is needed for only about 30% of sentences, because the rules read the rest [E].

| Per turn [D] | Best (natural voice) | Low cost (phone voice) |
|---|---|---|
| Diary entry | ₹0.049 listening + ₹0.070 voice + ₹0.03 model = **₹0.15** (₹0.21 at the higher model price) | ₹0.041 listening + 30% × ₹0.03 = **₹0.05** (₹0.07) |
| Question | ₹0.025 + ₹0.24 + ₹0.03 = **₹0.29** (₹0.35) | ₹0.025 + 30% × ₹0.03 = **₹0.03** (₹0.05) |

These match what the team measured before the model ran on every sentence: about ₹0.10 per entry in Best mode and ₹0.05 in Low cost [P3, P2 V-07].

**The spoken answer is the largest single cost.** 120 characters at ₹2 per 1,000 is ₹0.24.

### 2.3 Cost per active worker per month

**Usage profiles [E]:**

* **Light:** 30 entries and 5 questions a month.
* **Typical:** 60 entries and 15 questions. That is about 2.5 houses × 24 working days.
* **Heavy:** 150 entries and 30 questions.

| Profile | Best mode | Low-cost mode | Offline (phone recogniser + phone voice + rules) |
|---|---|---|---|
| Light | ₹5.9 (₹8.0) | ₹1.7 (₹2.3) | ₹0 |
| **Typical** | **₹13.4** (₹17.7) | **₹3.5** (₹4.8) | **₹0** |
| Heavy | ₹31.2 (₹41.6) | ₹8.5 (₹11.6) | ₹0 |

Figures in brackets use the higher model price. Add 18% GST if the company cannot claim it back.

* These figures agree with the team's own earlier estimate of ₹15–18 per worker per month after cutting silence and saving voice clips [P2 V-08].
* Buying a Sarvam plan cuts listening by 8–22% and voice by 7–20% [F B1], but only once volume justifies the monthly fee.

**Infrastructure per user [D]:**

| Scale | Supabase cost per user per month |
|---|---|
| 1,000-worker pilot | ₹2.3 (the US$25 plan spread over 1,000 users) |
| 10,000 users | ₹0.23 |
| 1,00,000 users | under ₹0.50, even if the total bill reaches US$500 a month |

At scale this is noise next to Sarvam.

**Cost at a glance [D]:**

| Setup | Cloud cost, typical active worker |
|---|---|
| Offline | ₹0 |
| Low-cost default | about ₹4 a month |
| Premium voice on every turn | about ₹14 a month |

### 2.4 Levers that keep the cost low, and two risks

**Levers:**

* **Make the free default "low cost" or offline-first.** Use the phone's voice for routine replies and the rules first. Today the app defaults to Best mode [P3]; changing that is a product decision for the team.
* **Keep cutting voice cost.** Read-backs can be shorter ("Sharma ji, ₹300 advance. Sahi?"). Save more clips. Use Sarvam's voice only for money read-backs.
* **Use the model only when the rules are unsure.** That was the original design (`llmParse`); the agent now runs first on every sentence.
* **Bhashini** (the government's language platform) could replace some paid calls. Its commercial terms and price are **unknown**: commercial use reportedly needs written approval [F B40].

**Risks:**

* **The daily cap is generous.** Each person may make 300 Sarvam calls a day [P4]. An account that hits the cap every day could cost roughly ₹1,000–2,000 a month [E: 300 calls × ₹0.10–0.24 × 30]. Set caps by plan, for example 40 a day free and 150 for Pro.
* **The model price may rise in 2027** (see the warning in §2.1). That adds about ₹4 to the typical Best-mode month.

### 2.5 Costs that are not per user

* **People:** field onboarding, training sessions with partners, support calls, native-speaker reviews of 11 languages.
* **Compliance:** data-protection work ([§6](#6-data-protection-and-other-rules)), and any licences for finance.
* **Play Store:** for digital goods sold inside an Android app, Google Play takes a service fee. In India, developers using alternative billing pay Google's fee minus 4 percentage points [F B37]. We assume about 15% for small subscriptions [E]; check the current India rate.
* **WhatsApp:** messages sent automatically through the WhatsApp Business API cost about ₹0.115–0.145 each for "utility" messages, plus GST and the provider's fee [F B38]. Today she sends from her own WhatsApp, which costs ₹0.

---

## 3. All the models at a glance

Scores run from 1 (low) to 5 (high).

* **Revenue** = money per user or per deal compared with the cost to serve.
* **Fit** = how well the model keeps the record free and protects the poorest worker.
* **Trust risk** = how much the model could damage her trust: L (low), M (medium), H (high).

| # | Model | Who pays | Realistic price [E unless marked] | Revenue | Fit | Time to first ₹ | Trust risk | Verdict |
|---|---|---|---|---|---|---|---|---|
| 5.1 | Freemium: free core, paid extras | Workers who want more | ₹29–49 / month for extras | 2 | 4 | 3–6 months | L | **Yes**, as the frame |
| 5.2 | Sachet / pay-per-use | Workers, a little at a time | ₹5–20 per pack; ₹50–100 per assisted service | 2 | 4 | 3–6 months | L–M | **Test in the pilot** |
| 5.3 | Pro tier for richer users (tutors, landlords, shops, cooks) | Higher-earning users | ₹49–99 / month (Vyapar ~₹3,399 / year desktop [F B12]) | 4 | 5 | 3–6 months | L | **Yes**, the cross-subsidy engine |
| 5.4 | Cross-subsidy | Pro users, employers and partners pay for the poorest | One ₹79 Pro user covers ~13 free workers [D] | 4 | 5 | with 5.3 | L | **Yes**, the principle |
| 5.5 | The other side pays (employers, households) | Households employing staff | ₹49–99 / month staff ledger | 4 | 3 | 6–12 months | M | **Yes**, carefully |
| 5.6 | B2B2C / white label through NGOs, unions, MFIs, banks | Partner (often CSR-funded) | ₹150–300 per worker per year + ₹100–200 onboarding | 4 | 5 | **0–6 months** | L | **Yes**, the first revenue |
| 5.7 | Government schemes and contracts | Labour departments, welfare boards, health missions | Unknown; tender-based | 3 | 4 | 12–24 months | M | **Later**, start a free pilot |
| 5.8 | CSR and grants | Companies' CSR, foundations, Startup India | ₹500 per worker-year; grants up to ₹20 lakh [F B30] | 3 | 5 | **0–6 months** | L | **Yes**, pays for the pilot |
| 5.9 | Embedded finance (savings, insurance, loans, income record) | Banks, insurers, MFIs (commission) | ₹1–150 per insurance sale [F B24, B25]; loan fees unknown | 3 | 2 | 18+ months | **H** | **Later**, with consent |
| 5.10 | UPI collection | Nobody directly (no fees allowed) | ₹0 | 1 | 4 | n/a | L | **Feature, not revenue** |
| 5.11 | Echo Pod hardware | Workers, sponsors, partners | Rental ₹49–99 / month; sale price unknown | 2 | 3 | 12+ months | L | **Sponsored pilot only** |
| 5.12 | Anonymised insights and research | Researchers, funders, government | Unknown, per study | 2 | 3 | 18+ months | M–H | **Later**, aggregate only |
| 5.13 | Advertising | Advertisers | ~₹0.74 / user / month at ShareChat's scale [D] | 1 | 1 | — | **H** | **No** |
| 5.14 | Marketplace and job leads | Households looking for help | ₹99–249 per connection [F B19] | 3 | 3 | 12+ months | M | **Later** |
| 5.15 | Assisted services and a local agent network ("Hisaab Sakhi") | Workers (small fees), partners | ₹50–100 per registration [E]; Haqdarshak ₹50–350 [F B14] | 3 | 4 | 6–12 months | M | **Yes**, test in the pilot |
| 5.16 | Licensing the voice-ledger engine | Other apps (MFI field apps, BC apps, unions) | Unknown, per seat | 2 | 4 | 12+ months | L | **Opportunistic** |

---

## 4. What the Indian comparables teach

| Company | What it is | Money (latest found) | Lesson for us |
|---|---|---|---|
| **Khatabook** | Free credit ledger for small shops | FY24: operating revenue ~₹102.7 crore (Inc42: ₹113.8 crore total); loss ~₹116 crore. Revenue streams: software, financial services, digital lending [F B10] | A free ledger at huge scale still lost money. Revenue came from add-ons and lending, not the ledger |
| **OkCredit** | Free credit ledger | FY25: operating revenue ₹23.3 crore (+63.6%); loss ₹23.2 crore (down 34%). Revenue mix not disclosed [F B11] | Same lesson: freemium alone is thin |
| **Vyapar** | Billing and GST app for small businesses | FY25: operating revenue ~₹69 crore (+53%), about 90% from software licence sales; still loss-making, with a ~₹63 crore loss (Entrackr headline). Mobile billing free; desktop from ~₹3,399 a year [F B12] | **Small businesses pay** for software that saves time. This is the "richer user" in our model |
| **Apna** | Jobs app for blue-collar workers | FY25: operating revenue ~₹122 crore; recruitment ₹57.1 crore (+61%); loss ~₹50 crore [F B13] | **Employers pay, workers use it free** |
| **Haqdarshak** | Helps citizens get welfare schemes | FY25 revenue ~₹40.1 crore, loss ~₹0.76 crore (secondary source). Citizens pay agents ~₹50–350 per scheme; partners pay for target groups (~60% of business, undated); agents pay ₹120 a month for the app [F B14] | **Poor people pay small fees for a concrete benefit**; partners and CSR pay for the rest; a local-agent network carries the service |
| **Jar** | Daily micro-savings in gold | FY25: operating revenue ₹208 crore, loss ₹50.5 crore, profitable in its last two quarters (company claim). Start at ₹10 a day by UPI Autopay; claims 35 million users [F B15] | **Tiny amounts work by UPI Autopay.** Money comes from financial products, not app fees. Crude: ₹208 crore ÷ 3.5 crore users ≈ ₹59 per user per year [D] |
| **Paytm Soundbox** | Speaker that announces payments for shops | Most merchants pay ₹125–150 a month rent (BofA, Jun 2025); 13.7 million device subscriptions (Sep 2025) [F B16] | **Small merchants pay monthly for a voice device tied to their money.** The nearest comparable for an Echo Pod |
| **SEWA** | National union of self-employed women | Membership ₹10 a year (SEWA's site; another source says ₹5) [F B17] | Unions are a trusted channel, **not a deep pocket**. Funding has to come from CSR and grants |
| **Snabbit** | Book house help by the hour | From ₹99 an hour [F B18]; backed by Lightspeed, with Nexus in the round [P1 S29] | Urban households **do pay** for help with domestic work |
| **ShareChat** | Social media in Indian languages | FY25 ad revenue ₹289.83 crore, falling; claims 325 million+ monthly users [F B35] | Ads pay little per user even at enormous scale |
| **Aravind Eye Care** | Eye hospitals | 30–35% of surgical patients pay and cover the 65–70% treated free [F B36] | **Cross-subsidy works** when both groups get the same quality |

---

## 5. Each model in detail

Every model below covers:

* **Who pays and why**
* **Price points**
* **Unit economics** against the cost to serve: ₹4 a month on the low-cost default, ₹14 with premium voice ([§2.3](#23-cost-per-active-worker-per-month))
* **How it serves the poorest**
* **Risks**
* **Data and rules**
* **Verdict**

### 5.1 Freemium: free core, paid extras

* **Who pays and why:** workers whose work grows: more houses, more people, more money at stake. They want natural voice, backup on two phones, statements and reminders.
* **Price points [E]:** "Plus" at ₹29–49 a month, or ₹299–399 a year.
  * Wispr Flow charges ₹320 a month in India for voice typing [F B41]. That is the top of the market, for professionals.
  * Vyapar's mobile billing is free and its desktop plans cost about ₹3,399 a year [F B12].
* **What stays free:**
  * unlimited entries and questions, offline or low-cost voice;
  * read-backs and corrections;
  * monthly totals;
  * WhatsApp summaries;
  * export and delete.
* **What could be paid:**
  * the natural Sarvam voice on every reply;
  * unlimited cloud turns above a free quota (for example 30 a month, which costs ≤ ₹4.50 [D]);
  * PDF statements;
  * automatic reminders to employers;
  * several kinds of work in one account.
* **Unit economics:** ₹39 a month, minus ~15% store fee, is about ₹33 net, against ₹14 cost in premium mode. About ₹19 margin [D].
* **How it serves the poorest:** she never needs Plus to keep her record.
* **Risks:**
  * Conversion among low-income users is **unknown**. Freemium ledgers (Khatabook, OkCredit) have not made money from the free base alone [F B10, B11].
  * If the free tier feels broken, trust suffers. "Free" must mean fully usable.
* **Verdict: Yes, as the frame for the other models.** It is not enough on its own.

### 5.2 Sachet / pay-per-use

* **Who pays and why:** the worker, a little at a time, at a moment of gain. Indian low-income households already buy this way:
  * small recharges;
  * ₹10-a-day savings on Jar [F B15];
  * ₹50–350 paid to Haqdarshak agents per scheme application [F B14].
* **Possible sachets, with our working [E, D]:**

| Sachet | Price | Our cost | Note |
|---|---|---|---|
| **Voice pack:** 50 replies in the natural voice | ₹10 | ~₹5 [D: 50 × ₹0.10 extra per entry] | ₹8.50 net after a 15% store fee, so ~₹3.50 margin |
| **Payday pack:** the month's statement for every house, natural-voice answers, one-tap send to all employers | ₹5–10 a month, only in a month she uses it | ~₹3 [D: 10 answers × ₹0.29] | Ties payment to payday |
| **Proof pack:** a signed PDF of 3–6 months of work and pay, for a welfare board, a landlord or a lender | ₹10–20 | ~₹0 | High value at a rare moment |
| **Assisted registration:** e-Shram, welfare board or pension sign-up, through a local agent ([§5.15](#515-assisted-services-and-a-local-agent-network-hisaab-sakhi)) | ₹50–100 | agent time | The agent keeps most of it |
| **Pay what you can, on payday** | voluntary ₹5–20 | — | Wikipedia-style ask, at most once a month |

* **Collecting tiny payments:**
  * Digital goods bought inside a Play Store app usually go through Google Play billing, at about 15% [E] (India allows alternative billing at Google's fee minus 4 percentage points [F B37]).
  * UPI is free for her as a payer [F B21]. A payment gateway may still charge us a platform fee (amount **unknown**).
  * Selling **prepaid credits of ₹20–50** at a time, or letting a union or agent top up for her, keeps the fee share small.
* **How it serves the poorest:** everything stays optional. A worker who pays ₹0 loses nothing she already had.
* **Risks:**
  * small-ticket payment costs and friction;
  * the feeling of "paying for my own record" (avoid this by never gating the record);
  * a money-back promise is needed if the voice fails.
* **Data and rules:** consumer-protection basics: clear price before paying, refunds.
* **Verdict: Test in the pilot** with real prices: ₹5, ₹10 and ₹20.

### 5.3 Pro tier for richer users of the same app

* **Who pays and why:** people with higher incomes and the same "who owes what this month" problem. The app already covers 16 kinds of work, including:
  * tuition;
  * PG and room rent;
  * school van;
  * gym;
  * garage;
  * kirana (corner-shop) credit;
  * electrician;
  * laundry [P4].

  For them, an unpaid fee is a direct loss and time is money.
* **Price points [E]:**
  * ₹49–99 a month, or ₹499–799 a year.
  * Comparables: the segment research estimated ₹49–99 for employers [P1, segment B1]; Vyapar charges ~₹3,399 a year for desktop billing [F B12]; PagarBook lists a $1-a-month "Prime" plan [F B20].
* **What Pro adds [E]:**
  * fee and rent reminders on WhatsApp;
  * many customers;
  * UPI "pay now" links in reminders ([§5.10](#510-upi-collection));
  * statements per customer;
  * the natural voice by default;
  * a higher daily cap.
* **Unit economics [D]:** ₹79 a month, minus 15% store fee, is ₹67.15 net. Against ₹13.30 cost in premium mode, the margin is ₹53.85 per Pro user per month.
* **How it serves the poorest:** this margin pays for free workers (see [§5.4](#54-cross-subsidy-richer-users-pay-for-poorer-ones)).
* **Risks:**
  * **Crowded markets:** shop credit has Khatabook and OkCredit, and billing has Vyapar. Tuition teachers, landlords and cooks are less crowded [P1].
  * **Pulling the roadmap away** from domestic workers.
* **Verdict: Yes.** This is the most reliable paying segment, and it needs no new technology.

### 5.4 Cross-subsidy: richer users pay for poorer ones

* **The idea:** the same product and the same quality for everyone. Those who can pay, pay, and their margin covers those who can't.
  * Aravind Eye Care runs this way: 30–35% of surgical patients pay and cover the 65–70% treated free (one source says about half) [F B36].
* **Our arithmetic [D]:**

| One Pro user's margin of ₹53.85 a month covers… | Free workers |
|---|---|
| at ₹4 each (low-cost default plus infrastructure share) | about **13** |
| at ₹13.80 each (premium voice on every turn) | about **4** |

* **Other payers in the same pot:**
  * employers paying for the staff ledger (§5.5);
  * partners' licences (§5.6);
  * CSR "sponsor a worker" money (§5.8).
* **How it serves the poorest:** directly. She gets the full product free, paid for by others.
* **Risks:**
  * **The free base can grow faster than the paying base.** Track the ratio of paid to free users every month.
  * **Self-selection fails if rich users can use the free tier forever.** Keep Pro features useful mainly to people who collect money from many customers.
* **Verdict: Yes, the guiding principle.** Pitch it as "one tutor pays for thirteen workers."

### 5.5 The other side pays: employers, households, parents, tenants

* **Who pays and why:**
  * **Households employing staff** want an end to the awkward payday argument and the mental arithmetic of leave and advances [P1, segment B1].
  * **Parents and tenants** don't pay: they are customers of a Pro user (§5.3).
  * **Snabbit's ₹99 an hour** shows urban households pay for help with domestic work [F B18].
* **What employers get:**
  * **Free:** the worker's summary on WhatsApp, which already ends with a link to the app. Every summary is distribution: a worker serves 2.5 houses on average [F B6].
  * **Paid, ₹49–99 a month [E]:**
    * a staff ledger for all their staff;
    * "salary paid" by UPI on payday, with the worker's record updated automatically if she agrees;
    * a year-end statement;
    * leave rules in one place.
* **Unit economics [D]:** ₹49, minus 15%, is ₹41.65 net, against about ₹2–5 cost (an employer mostly reads). About ₹37 margin.
* **How it serves the poorest:**
  * Faster, undisputed pay.
  * An employer who pays could also **sponsor her Plus or Payday pack** as a goodwill gesture. This is optional, and an employer can never see her other houses.
* **Risks:**
  * **Pulling the product toward the stronger side.** Slide 25 flags this [P5].
  * Her record must stay hers. An employer sees only what she sends.
  * Employers may use the app against her ("your own record says you took 3 days off").
  * **The Karnataka draft law** would make employer registration mandatory, with a welfare fee of up to 5% of wages paid digitally [F B33]. That could help (employers will need a tool) or turn the app into a compliance tool.
* **Data and rules:**
  * Employer data (names, WhatsApp numbers) is personal data under the DPDP Act ([§6](#6-data-protection-and-other-rules)).
  * A worker's data reaches an employer only through her own share.
* **Verdict: Yes, carefully.** Keep the employer view read-only and worker-initiated. Charge only for the employer's own ledger.

### 5.6 B2B2C: white label through NGOs, unions, MFIs and banks

* **Who pays and why:**

| Partner | Why they pay |
|---|---|
| **Domestic-worker unions and NGOs** | Members get a record they can use when raising arrears. The organisation gets a modern service to offer. The Maharashtra network behind the 5,019-worker survey has 32 member organisations [F B6] |
| **ASHA unions and health NGOs** | An incentive tracker for activities paid 2–6 months late [P1 S23] |
| **MFIs and small finance banks** | Financial-literacy and livelihood programmes for clients. India's microfinance sector has 6.3 crore unique borrowers and ₹3.29 lakh crore of loans (Jun 2026) [F B26] |
| **Banks and business-correspondent (BC) networks** | A voice ledger for customers and agents. BC agents need new income: 15–20% take home under ₹3,000 a month [F B22] |

  Most of these partners pay with **CSR or grant money** (§5.8), since a union funded by ₹10-a-year dues [F B17] cannot pay much itself.
* **Price points [E]:**
  * ₹150–300 per worker per year (about ₹12–25 a month);
  * plus ₹100–200 per worker for onboarding and training;
  * plus a fixed fee for the partner's own language and branding;
  * plus an aggregate dashboard: counts and trends only, no individual records.
* **Comparables:** Haqdarshak's partners pay for target beneficiaries, about 60% of its business (undated source); its agents pay ₹120 a month [F B14].
* **Unit economics [D]:** ₹25 a month against ₹4 (low-cost) or ₹14 (premium) is positive in both modes. Onboarding is a separate fee, so field costs are covered.
* **How it serves the poorest:** **completely free to her.** The partner is a trusted face, so it also solves reach and training.
* **Risks:**
  * slow sales and one-year funding cycles;
  * partners may want individual data (refuse: aggregate only, and her consent for anything else);
  * white-labelling can dilute the brand;
  * partner field staff vary in quality.
* **Data and rules:**
  * The partner may be a joint data fiduciary. Contracts must say who decides what.
  * Aggregate dashboards must not allow re-identification (no cells smaller than about 20 workers [E]).
* **Verdict: Yes, the first revenue.** Use it in the pilot: "partner-funded, free for workers."

### 5.7 Government schemes and contracts

* **Who could pay and why:**

| Payer | Why |
|---|---|
| **State labour departments and welfare boards** | About 70% of surveyed domestic workers are not on their state welfare board, and over 30% are not on e-Shram [F B6]. A worker-kept record of employers and days helps registration and claims |
| **Karnataka's draft Domestic Workers Bill (Oct 2025)** | Would make registration mandatory for workers, employers and agencies, with a welfare fee of up to 5% of wages paid digitally [F B33]. Its status in Dec 2026 is unverified |
| **e-Shram** | 31.89 crore registrations, 54.28% of them women (Aug 2026) [F B8]. The Code on Social Security took effect on 21 Nov 2025 and uses e-Shram for registration [F B32] |
| **State health missions** | ASHA incentive tracking [P1] |

* **Price points:** **unknown.** Government contracts are tendered (often on GeM, the Government e-Marketplace). Fees per registration or per-seat software contracts depend on the tender.
* **Unit economics:** unknown until a tender is seen. Large and slow when it works.
* **How it serves the poorest:** free to her, and it ties the record to benefits she is owed.
* **Risks:**
  * 12–24 month sales cycles and late payments;
  * policy changes, and the draft bill may change or stall;
  * government may want data access (needs strict limits and consent);
  * a "government app" image could scare workers who fear employers or authorities.
* **Verdict: Later.** Start with a **free pilot** alongside one welfare board or labour office to build evidence. Bid only once the app is proven.

### 5.8 CSR and grants

* **Who pays and why:**

| Payer | Size | Why |
|---|---|---|
| **Company CSR** | **₹40,794 crore in FY25**, from 29,546 companies, up ~17% (private analyses, not an official MCA release) [F B28] | Women's livelihoods, financial inclusion and digital literacy are common CSR themes, and a worker-held record gives measurable outcomes (paydays settled, disputes avoided) |
| **Startup India Seed Fund Scheme** | Grants **up to ₹20 lakh** for proof of concept and trials, through approved incubators [F B30] | One notice said applications closed on 31 May 2026. Check before applying |
| **Foundations and philanthropy** | Unknown amounts | Worker-rights and financial-inclusion funders |
| **"Sponsor a worker"** | Individuals, employers' RWAs (resident welfare associations) | Pay ₹500 for one worker's year |

* **How CSR money must flow:** a company's CSR can go to an **implementing agency**. That means:
  * a Section 8 company, a registered trust or a registered society;
  * with 12A and 80G tax registrations;
  * registered on **Form CSR-1** with the Ministry of Corporate Affairs [F B29].

  A for-profit startup cannot take CSR money directly. **The partner NGO holds the grant and buys our service** (§5.6), or the team later sets up its own Section 8 arm. Get a CA's advice.
* **Price points [E]:** ₹500 per worker-year (₹200 onboarding + ₹25 × 12 months). **₹1 crore covers 20,000 worker-years** [D].
* **How it serves the poorest:** fully free to her.
* **Risks:**
  * lumpy, one-year money;
  * heavy reporting;
  * funders' priorities change;
  * dependence (a business that lives only on grants is fragile).
* **Verdict: Yes.** Use it to pay for the pilot and the first year of partner programmes. Do not plan to live on it.

### 5.9 Embedded finance: savings, insurance, loan referrals and an income record

**Why it is tempting:** the app knows when she is paid and how much, and payday is the natural moment to save or insure.

**Why it is dangerous:** money products sold to poor workers through a "trusted diary" can harm her. Loan apps are already notorious, and a mis-sold product destroys trust.

| Product | Who pays us | Known figures | Fit |
|---|---|---|---|
| **Accident cover (PMSBY)** | Insurer pays a commission | Premium ₹20 a year; commission to BCs and agents **₹1 per new member** [F B24] | High social value, tiny revenue |
| **Life cover (PMJJBY)** | Insurer pays a commission | Premium ₹436 a year (since Jun 2022); commission **₹30** for a new enrolment, falling to ₹7.50 depending on the quarter of joining [F B24] | High value, small revenue |
| **Bima Vistaar** (life, health, accident, property in one) | Insurer pays a commission | **₹1,500** per policy proposed; **10%** agent commission (~₹150) reported; final rates unconfirmed [F B25] | Good fit, if launched as reported |
| **Pension** (Atal Pension Yojana, PM-SYM) | Bank or scheme | 8.11 crore APY enrolments (Aug 2025) [F B44]; fee per enrolment **unknown**; BCs complain of unpaid renewal commissions [F B44] | Good fit; revenue unknown |
| **Daily or payday savings** | Savings partner (spread or distribution fee) | Jar: ₹10 a day by UPI Autopay; ~₹59 per user per year, crude [D, F B15] | Good fit if the partner is regulated |
| **Loan referrals** | Lender pays a fee | Average microfinance loan **₹58,368** per account disbursed (Sep 2025) [F B26]; average interest **23.9%** (NCAER study) [F B26]; **referral fee unknown** | Risky: over-indebtedness |
| **Consent-based income record** | Lender pays per verified statement | **Unknown.** India's account aggregators have fulfilled 500 million+ consents, with 310 million+ accounts linked (Sep 2026) [F B23] | Valuable later |
| **Earned wage access** (part of pay before payday) | Employer or worker fee | One trial in a South Indian garment factory reduced informal borrowing [F B42] | Hard with household employers |

* **How the income record would work:**
  * Account aggregators move data only from regulated sources (banks, insurers) to regulated users (lenders) [F B23]. Mera Hisaab is neither, so its self-kept record can only be **supporting evidence** the worker shares herself.
  * Its strength: a dated record, acknowledged by employers on WhatsApp, and matched to UPI inflows if she later gets paid by UPI.
* **Rules (not legal advice):**
  * **Lending:** under the RBI's Digital Lending Directions 2025, an app that brings borrowers to a lender is a **lending service provider (LSP)**. Its fees must be paid by the regulated lender, not the borrower. Recovery fees cannot be charged to the borrower. An LSP may not control the flow of loan money [F B27].
  * **Insurance:** selling for a commission needs an IRDAI-registered role (for example corporate agent or insurance marketing firm), or a partner that holds one. Check the current IRDAI rules.
  * **Data:** every share needs her specific, informed and revocable consent under the DPDP Act ([§6](#6-data-protection-and-other-rules)). Bundling consent ("agree to share with lenders to use the app") is not allowed [E: reading of the Act's "free, specific… unconditional" consent; confirm with a lawyer].
* **How it serves the poorest:** protection products (accident, life, pension) can genuinely help her. Credit can help or hurt.
* **Verdict: Later (Phase 3)**, in this order: government insurance and pension → regulated savings → an income statement she controls → loans last, through one regulated partner. Never on by default. Never inside the daily diary flow.

### 5.10 UPI collection

* **The idea:** a "Pay ₹2,600 now" UPI link in the payday summary, so the employer pays in one tap and the record updates itself.
* **Who pays:** nobody, legally.
  * Person-to-person UPI is free.
  * Since 15 Oct 2026, merchant payments above ₹2,000 carry a 0.4% fee for larger merchants. Small merchants receiving up to ₹1 lakh a month by QR stay at zero [F B21].
  * Users never pay. Merchants cannot pass the fee on, and UPI apps cannot add platform fees [F B21].
  * A worker is either a person or a small merchant, so there is **no fee to share**.
* **Why build it anyway:**
  * faster, undisputed pay;
  * proof of payment;
  * more of her income going digital, which strengthens a future income record (§5.9);
  * a reason for employers to pay for the staff ledger (§5.5).
* **Risks:** moving pay from cash to UPI changes her household finances (who controls the bank account). Some workers prefer cash. Keep it optional.
* **Verdict: A feature, not a revenue line.**

### 5.11 Echo Pod hardware

* **What it is:** a Bluetooth button with two microphones and a speaker, so a worker can log hands-free with the phone in a pocket [P6].
* **Parts we could price (single units, retail, India):**

| Part | Price | Source |
|---|---|---|
| Seeed XIAO nRF52840 board | ~₹1,145 incl. GST (₹1,118–1,199 elsewhere) | [F B39] |
| INMP441 microphone (two needed) | ₹129–219 each | [F B39] |
| PAM8403 amplifier, 28 mm speaker, battery, vibration motor, button, case, circuit board, assembly | **Unknown.** We found no reliable prices. Get quotes | — |

  The parts we could price already come to **~₹1,400–1,600** [D]. A custom board at volume would cost less, but how much less is **unknown**.
* **Ways to charge:**
  * **Sale:** must cover parts, assembly, warranty and support. Price unknown until costed.
  * **Rental:** Paytm Soundbox merchants pay ₹125–150 a month [F B16]. A worker would likely pay much less, ₹49–99 [E]. At ₹79 a month and a ~₹1,500+ device, payback takes 19+ months before support costs [D]. Weak.
  * **Sponsorship:** a CSR programme, disability fund or brand buys pods for groups who need hands-free use:
    * blind or low-vision users [P1 H3];
    * cooks with wet hands;
    * workers whose phone is shared or controlled by family [P1].
  * **Lease-to-own** through an MFI or self-help group: possible, but adds a loan.
* **How it serves the poorest:** only if someone else pays. She should never need the pod; the app works without it.
* **Risks:** inventory, repairs, battery safety, support in villages, and the hiss and microphone issues already noted [P6].
* **Verdict: Sponsored pilot only.** It is a strong demo and accessibility story, not a revenue line until the unit cost is known.

### 5.12 Anonymised insights and research data (with consent)

* **Who might pay and why:**
  * **Researchers and unions:** going wages, leave practices and advance patterns by city. Only 10 of 31 states and union territories list domestic work under the Minimum Wages Act [P1 S5], so real wage data is scarce.
  * **Funders:** impact reporting for their own programmes.
  * **Government:** wage notifications and policy.
* **Product [E]:** a public "Fair Pay Index" (free, which builds the brand), plus paid custom studies for funders.
* **Price points:** **unknown.** We found no public prices for data like this.
* **How it serves the poorest:** it could make her pay visible in policy. It must never expose her.
* **Risks:**
  * re-identification in small localities;
  * sellers of data lose trust instantly;
  * funders may want row-level data.
* **Rules (not legal advice):**
  * The DPDP Act covers digital personal data. Properly anonymised aggregate statistics are generally treated as outside it, but the Act sets no anonymisation standard.
  * The Act exempts processing for **research, archiving or statistics** only when the data is not used to make decisions about the person and follows prescribed standards [E: Section 17(2)(b) of the Act; confirm with a lawyer].
  * Publish only cells of 20 or more workers [E], ask for separate opt-in consent, and never sell row-level data.
* **Verdict: Later, aggregate only.** It is more useful for advocacy and partner reports than for revenue.

### 5.13 Advertising

* **The benchmark [D]:** ShareChat earned ₹289.83 crore from ads in FY25 [F B35] and claims 325 million+ monthly users [F B35]. That is **about ₹8.9 per user per year, ₹0.74 a month**. ShareChat is a feed people scroll for long periods. A diary opened for a few seconds after each house would earn less.
* **Unit economics:** even ₹0.74 covers only about a fifth of the ₹3.5 low-cost cost.
* **Why it hurts:**
  * Ads beside money records look like the app is selling her.
  * The advertisers who pay most for low-income users are often lenders and gaming apps; the ban on real-money gaming cut ShareChat's ad income [F B35].
  * Targeted ads need consent under the DPDP Act.
* **One acceptable exception [E]:** non-commercial, unpaid notices about government schemes she qualifies for. That is information, not advertising.
* **Verdict: No.**

### 5.14 Marketplace and job leads

* **The idea:** a worker with free time slots gets introduced to households nearby. Her record (with consent) becomes a portable reference: "worked 3 years at 2 houses, no disputes."
* **Who pays:**
  * households, per connection or for verification;
  * Helpers Near Me charges ₹99 to connect and ₹249 for a background check [F B19];
  * Apna earns from employers, with recruitment revenue of ₹57.1 crore in FY25 [F B13].
* **Unit economics [E]:** ₹99–249 per successful match is high margin, but volume is unknown.
* **How it serves the poorest:** more houses means more income, and she pays nothing.
* **Risks:**
  * **Safety and verification liability** for women entering strangers' homes.
  * **Competition:** Snabbit, Urban Company and Pronto are funded rivals; Nexus, whose partner is on the judging panel, took part in Snabbit's 2025 round [P1 S29].
  * **Becoming an "aggregator":** under the Code on Social Security, aggregators owe 1–2% of annual turnover to a workers' fund (capped at 5% of payouts to workers); the start date of that payment is still to be notified [F B32]. Karnataka's draft also puts a welfare fee on platforms [F B33].
  * **Neutrality:** a platform that takes a cut from matches is no longer simply on her side.
* **Verdict: Later.** Start with a light "refer a worker" feature in employers' RWA groups, with no fee.

### 5.15 Assisted services and a local agent network ("Hisaab Sakhi")

* **The idea:** trusted local women train workers, set up their accounts and help with paperwork the record makes easier. "Earning from her" becomes "earning with her."
  * Trained agents can be union volunteers, self-help-group members or BC agents.
  * The paperwork includes e-Shram, welfare-board registration, pension enrolment, and opening a bank account through a BC.
* **Who pays:**
  * the partner or CSR programme pays agents per active worker onboarded (§5.6, §5.8);
  * workers pay agents small fees for assisted applications.
* **Comparables:**
  * Haqdarshak's agents charge citizens ₹50–350 per scheme, keep the fee, and pay the platform ₹120 a month [F B14].
  * BC agents are underpaid and looking for extra income [F B22].
* **Price points [E]:**
  * ₹50–100 per assisted registration (the agent keeps most of it);
  * ₹20–50 per active worker onboarded, paid to the agent by the partner;
  * optionally, a small monthly app fee paid by the agent.
* **How it serves the poorest:**
  * She gets help in person, in her language, from someone like her.
  * Fees are paid only when there is a clear benefit (a welfare-board card, a pension account).
  * The agent herself is often a worker earning extra.
* **Risks:**
  * agents over-charging or mis-selling;
  * quality control;
  * agents handling workers' phones and data (needs training and an audit trail).
* **Verdict: Yes, test in the pilot.** This is how the pilot can reach workers who cannot onboard themselves.

### 5.16 Licensing the voice-ledger engine

* **The idea:** the confirm-before-save voice flow, the 11 languages and the vocabulary files are reusable. Other apps could license them as a feature:
  * MFI loan-officer apps;
  * BC agent apps;
  * union apps;
  * ASHA tools.
* **Who pays:** the other app, per seat or per call.
* **Price points:** **unknown.** No public comparable found.
* **How it serves the poorest:** indirectly. More workers get voice tools inside apps they already use.
* **Risks:**
  * distraction from the core product;
  * support load;
  * the other app owns the user relationship.
* **Verdict: Opportunistic.** Take it if a partner asks. Don't build a sales team for it.

---

## 6. Data protection and other rules

**Not legal advice. Confirm each point with a lawyer before building the related feature.**

### 6.1 The DPDP Act 2023 and Rules 2025

**Timeline [F B31]:**

| When | What takes effect |
|---|---|
| **14 Nov 2025** | Rules notified. Data Protection Board provisions apply at once |
| **~13 Nov 2026** | Consent-manager rules (Rule 4) |
| **~May 2027** | The main duties (18 months after notification): notices, consent, security safeguards, breach reporting, erasure, children's data |

Penalties under the Act go up to **₹250 crore** per breach type [F B31].

**What it means for Mera Hisaab** (our reading [E]):

| Topic | What to do |
|---|---|
| **Notice** | Tell her, in her language, what is collected (audio, text, records, phone number), why, who processes it (Sarvam, Supabase) and how to withdraw or delete. The Act allows notices in English or any of the 22 scheduled languages |
| **Consent** | Separate, specific consent for each purpose: (1) the diary itself; (2) natural voice and cloud listening; (3) sharing with a partner; (4) finance referrals; (5) research. No bundling. Withdrawal as easy as giving |
| **Processors** | Sarvam (audio and text) and Supabase (records, Mumbai region) need data-processing contracts |
| **Other people's data** | Her diary holds **employers' names and WhatsApp numbers**. Whether we are a data fiduciary for that data, or whether her personal/domestic use covers it, is an **open legal question** |
| **Erasure** | `delete-account` already exists [P4]. Also define how long backups and server logs keep data |
| **Security and breaches** | Encryption, access logs, a breach-response plan, and a procedure to notify the Board and affected people |
| **Children** | Some workers may be under 18. Verifiable parental consent applies to children's data, so decide an age policy |
| **Partners** | B2B2C contracts must say who is the data fiduciary. Dashboards stay aggregate |
| **Consent managers** | When registered consent managers exist (from late 2026), sharing with lenders could go through one |

### 6.2 Other rules by model

| Model | Rule | What it means |
|---|---|---|
| 5.9 Loans | RBI Digital Lending Directions 2025 [F B27] | We would be an LSP. The lender pays our fee, never the borrower. Disclosures, grievance officer, no control over loan money |
| 5.9 Insurance | IRDAI distribution rules | Need an IRDAI-registered role or a licensed partner to earn commissions |
| 5.9 Savings | Regulated partner only | Gold or deposit schemes must be run by a regulated entity; we only distribute |
| 5.10 UPI | NPCI rules after 15 Oct 2026 [F B21] | No fee to the payer, no platform fee on top |
| 5.8 CSR | Companies (CSR Policy) Amendment Rules 2021 [F B29] | CSR money goes to a registered implementing agency (Section 8 / trust / society with 12A, 80G and CSR-1), not to a for-profit startup directly |
| 5.14 Marketplace | Code on Social Security 2020, in force 21 Nov 2025 [F B32]; Karnataka draft bill [F B33] | An aggregator may owe 1–2% of turnover to a workers' fund once notified; states may add fees |
| 5.1–5.3 Payments in the app | Google Play payments policy [F B37] | In-app digital goods use Play billing or approved alternative billing |
| Automated WhatsApp | WhatsApp Business rules and prices [F B38] | ₹0.115–0.145 per utility message, plus opt-in rules |

---

## 7. Recommendation

### 7.1 The combination

**"Free for every worker. Paid for by partners, by richer users of the same app, and by employers. Small optional extras for workers who want them. Finance only later, only with her consent."**

| Layer | Model | Role |
|---|---|---|
| 1 | **Free core for every worker** (5.1), offline-first or low-cost by default | Trust and reach. Cost ₹0–4 a month |
| 2 | **Partner-paid B2B2C** (5.6), funded by **CSR and grants** (5.8) | First revenue; pays for onboarding |
| 3 | **Pro tier** for tutors, landlords, shops and cooks (5.3) = **cross-subsidy** (5.4) | Recurring revenue that pays for free workers |
| 4 | **Employer staff ledger** (5.5), spreading through every WhatsApp summary | Second recurring line; built-in growth |
| 5 | **Sachets** (5.2) and **assisted services through local agents** (5.15) | Lets workers who can pay a little do so; gives local women income |
| 6 | **Embedded finance with consent** (5.9) and **government contracts** (5.7) | Larger revenue later, once trust and compliance are in place |
| — | **UPI collection** (5.10) as a feature; **Echo Pod** (5.11) sponsored; **insights** (5.12) aggregate-only | Support the layers above |
| ✗ | **No ads** (5.13), **no data sales** | Protect trust |

### 7.2 Phased plan

**Phase 0: the pitch (now → 13 Dec 2026)**

* Show the free-core promise, the ₹3.5 / ₹13 cost numbers, the stack above, and the pilot ask.
* Product decision for the team: make **low-cost or offline-first the free default**, and keep natural voice as a sponsored or paid extra.

**Phase 1: pilot (about Jan–Jun 2027)**

* **Who:** 50 → 500 workers with one or two partners (a domestic-workers' union or NGO, plus possibly an ASHA union), in one city.
* **Who pays:** one grant or CSR programme, through the partner NGO.
* **Cost [D]:**
  * Sarvam cost for 500 workers over 6 months is about ₹10,500 in low-cost mode, or about ₹40,000 with premium voice for everyone.
  * The real budget is field staff and training.
* **Experiments:**
  * sachet prices of ₹5, ₹10 and ₹20;
  * a free employer view against a ₹49 staff ledger;
  * Pro at ₹49, ₹79 and ₹99 with tutors and landlords;
  * 5–10 local agents paid per active worker.
* **Gate to Phase 2:**
  * 60% of workers log 4 days a week;
  * 50% of paydays are settled with the summary [P5];
  * cost to serve ≤ ₹5 per active worker;
  * at least one partner renews or pays;
  * at least 10% of workers buy a sachet once, **or** at least 3% of employers who receive a summary sign up [E].

**Phase 2: early scale (about Jul 2027 – Jun 2028)**

* **Who:** 5–10 partner organisations, 2–3 cities, 10,000–50,000 workers.
* **Launch:**
  * Pro for richer segments;
  * the employer ledger;
  * the agent network;
  * a free pilot with one state welfare board or labour office.
* **Before May 2027:** full DPDP compliance (consent records, notices in all app languages, erasure, breach plan, processor contracts).
* **Gate to Phase 3:**
  * paid revenue (Pro, employers, sachets, licences) covers all cloud costs;
  * partner renewal ≥ 70% [E];
  * no serious data incident.

**Phase 3: scale and finance (about Jul 2028 onward)**

* **Embedded finance** through licensed partners: insurance and pension first, then savings, then an income statement she controls. Loans last, through one regulated lender, under the RBI lending rules.
* **Government contracts** where the pilots worked.
* **Aggregate Fair Pay Index.**
* **Echo Pod** for sponsored accessibility programmes.

### 7.3 What this could add up to: an illustration, not a forecast

At **50,000 active workers**, with every input an assumption [E] and the arithmetic in [D]:

| Line | Assumption | Revenue per year |
|---|---|---|
| Partner licences | 60% of workers covered at ₹300 / year | ₹90.0 lakh |
| Pro users | 5,000 at ₹79 / month, after a 15% store fee | ₹40.3 lakh |
| Employers | 3% of 1.25 lakh employer households at ₹49 / month, after a 15% fee | ₹18.7 lakh |
| Sachets | 10% of workers spend ₹20 / month, after a 15% fee | ₹10.2 lakh |
| Insurance commissions | 2,000 PMJJBY at ₹30 + 500 Bima Vistaar at ₹150 | ₹1.4 lakh |
| **Total** | | **≈ ₹1.6 crore** |
| Cloud cost (Sarvam + Supabase) | free workers at ₹4, Pro at ₹13.80, employers at ₹3, per month | ≈ ₹33.6 lakh |
| **Gross margin before people** | | **≈ ₹1.27 crore (79%)** |

Not included:

* salaries;
* field onboarding (₹200 × 50,000 = ₹1 crore one-time, which the partner onboarding fee is meant to cover);
* support, compliance and marketing.

The point is the shape: **workers pay almost nothing, and the business still has a positive margin per user.**

---

## 8. For the pitch

### 8.1 The 3–5 numbers

1. **"₹3.5 a month."** The cloud cost to serve a typical active worker on our default setup; ₹13 with premium natural voice on every reply; ₹0 offline [D §2.3].
2. **"One tutor pays for thirteen workers."** A ₹79 Pro user covers the cloud cost of about 13 free workers [D §5.4].
3. **"2.89 crore."** Domestic and household workers on e-Shram (Mar 2025); e-Shram has 31.89 crore registrations in all (Aug 2026) [F B8, B9].
4. **"₹1,500–3,000 a month."** The unpaid extra work 9 in 10 women domestic workers report [F B7]. The record pays for itself many times over.
5. **"₹40,794 crore."** CSR spent in FY25 [F B28]. ₹1 crore of it serves 20,000 workers for a year [E].

### 8.2 A 20-second answer to "how do you make money?"

> "Workers never pay to keep their own record, and on our default setup a worker costs us about ₹3.50 a month to serve. Partners such as unions, NGOs and MFIs pay a per-worker licence, funded by CSR. Tutors, landlords and shopkeepers use the same app and pay ₹79 a month, and each one covers about thirteen free workers. Employers who receive her summary can pay for a staff ledger. Insurance and savings come later, and only with her consent."

### 8.3 Questions judges may ask

| Question | Short answer |
|---|---|
| "Will a domestic worker ever pay?" | Some will, a little: ₹5–20 at payday for extras, or ₹50–100 for help with a registration (Haqdarshak's users pay ₹50–350 per scheme [F B14]). We'll test real prices in the pilot. The business doesn't depend on it |
| "Khatabook has hundreds of crores and still loses money. Why will you do better?" | We are not a free ledger hoping to sell loans. Partners pay from day one, richer segments pay monthly, and our cost per worker is ₹0–4 because the rules and offline voice do most of the work |
| "Isn't credit the real business?" | Maybe later, but only with her consent and through a regulated lender that pays our fee [F B27]. Trust comes first |
| "What if Sarvam raises prices?" | The app works offline at ₹0. Sarvam's own changelog shows a possible tripling of the model price [F B3]; even then a typical worker costs ₹4.80 on the default setup [D] |

---

## 9. Open questions for the team

1. **Default mode:** should the free default switch from Best to low-cost or offline-first, keeping natural voice as a sponsored or paid extra? This is the biggest cost lever.
2. **Sarvam's 2027 price:** which sarvam-105b price applies from January 2027 (₹10 / ₹25 or ₹29.28 / ₹73.20 per million tokens)? Is there a startup or social-impact rate?
3. **Real usage:** how many entries and questions does a real worker make a month? Pull this from the server log once teammates use the app daily.
4. **The first partner:** which union or NGO is the pilot partner, and does it have (or can it reach) CSR money? Who drafts the partner agreement?
5. **Legal entity:** does the team need a Section 8 arm to receive CSR directly, or will partner NGOs hold the grants?
6. **Pro segment:** tutors, small landlords or cooks first? Which one can the team reach in January?
7. **Employers:** do we show employers a free read-only view first and charge later, or charge for the staff ledger from launch?
8. **Payments:** Play billing, or UPI prepaid credits sold through agents and partners? Check the Play policy for India.
9. **Agents:** pay "Hisaab Sakhis" per onboarding, let them charge for registrations, or both? Who trains and audits them?
10. **Echo Pod:** what does one pod cost at 100 and 1,000 units, and is there a sponsor for an accessibility pilot?
11. **DPDP:** who owns compliance before May 2027? Are we a fiduciary for employers' names and numbers stored in her diary? What is the age policy for workers under 18?
12. **Finance:** which insurance or savings partner, and what licence or agreement would let us earn a commission legally?
13. **Willingness to pay:** add the price questions to the interview script [P1]. For example: "If this cost ₹10 at payday, would you pay? What about ₹20?"

---

## 10. Sources

Accessed 10–11 Dec 2026. Where sources disagreed, the report says so. Figures from secondary or vendor sources are marked as such.

**This repository**

* **P1** · `docs/hackathon/customer-segments.md`: 66 segments, ability-to-pay estimates, personas. Its source numbers S5, S23 and S29 are quoted as "P1 Sx".
* **P2** · `docs/hackathon/decision-log.md`: V-07 (cost per entry ₹0.10 Best / ₹0.05 Low cost); V-08 (₹46 → ₹15–18 per worker per month).
* **P3** · `README.md` §8: cloud modes and Sarvam costs per entry.
* **P4** · `docs/HANDOFF.md`: the agent on every sentence, 300 calls a day per person, live test "about ₹1–2" for 38 sentences, 16 kinds of work.
* **P5** · `docs/Mera-Hisaab-Pitch-Deck.pdf`: slide 25 (business-model hypotheses, "the worker never pays to own her own record") and slide 23 (pilot gates).
* **P6** · `firmware/README.md`: Echo Pod parts and known limits.

**Costs**

* **B1** · Sarvam API pricing (docs), read 11 Dec 2026: [docs.sarvam.ai/api-reference-docs/getting-started/pricing](https://docs.sarvam.ai/api-reference-docs/getting-started/pricing)
* **B2** · Sarvam API pricing (website): [sarvam.ai/api-pricing](https://sarvam.ai/api-pricing)
* **B3** · Sarvam changelog, 18 Aug 2026 (sarvam-105b price change effective 5 Aug 2026): [docs.sarvam.ai/changelog/2026/8/18](https://docs.sarvam.ai/changelog/2026/8/18)
* **B4** · Supabase pricing: [supabase.com/docs/pricing](https://supabase.com/docs/pricing); data transfer figures: [withorb.com](https://www.withorb.com/pricing-atlas/supabase)
* **B5** · Rupee at ~92.5 per US$, *Deccan Herald*, Dec 2026: [deccanherald.com](https://www.deccanherald.com/business/rupee-rises-18-paise-to-9254-against-us-dollar-4246494)

**Workers and markets**

* **B6** · YUVA, *Situational Analysis of Domestic Workers in 15 Districts of Maharashtra* (2025), N = 5,019: [PDF](https://yuvaindia.org/wp-content/uploads/2025/05/Situational-Analysis-of-Domestic-Workers-in-15-Districts-of-Maharashtra.pdf)
* **B7** · *The Wire*, unpaid extra work worth ₹1,500–3,000 a month: [thewire.in](https://thewire.in/labour/women-labour-india-mgnregs-unpaid)
* **B8** · PIB backgrounder, five years of e-Shram (25 Aug 2026): 31.89 crore registrations, 54.28% women: [pib.gov.in PRID 2303053](https://pib.gov.in/PressReleasePage.aspx?PRID=2303053)
* **B9** · PIB, e-Shram occupation table (Mar 2025), 2,89,04,451 domestic and household workers, as cited in the PRD and pitch deck: [labour.gov.in PDF](https://labour.gov.in/sites/default/files/pib2109828.pdf). This copy returned HTTP 403 in an earlier session, so the figure is not re-checked here.
* **B43** · Smartphone ownership: MoSPI telecom survey 2025, 85.5% of households: [tele.net.in](https://tele.net.in/85-5-per-cent-of-households-in-india-possessed-at-least-one-smartphone-says-mospi-survey/); gender gap 56.6% vs 73.7%: [Ashoka CEDA](https://ceda.ashoka.edu.in/digital-dreams-gendered-realities-women-in-digital-india/)
* **B34** · NPR, 12 Feb 2026, Supreme Court declines to direct a minimum wage for domestic workers: [npr.org](https://www.npr.org/2026/02/12/g-s1-109461/domestic-workers-india-protest-minimum-wage)

**Comparables**

* **B10** · Khatabook FY24: [YourStory](https://yourstory.com/2024/11/ms-dhoni-backed-khatabook-clocks-rs-1027-cr-revenue-cuts-losses-7-in-fy24); [Inc42 financials](https://inc42.com/company/khatabook/financials/); revenue streams (secondary): [Lapaas Voice](https://voice.lapaas.com/startup/khatabook/business-model/)
* **B11** · OkCredit FY25: [Inc42](https://inc42.com/buzz/tiger-global-backed-okcredit-narrows-fy25-loss-by-34-to-inr-23-cr/)
* **B12** · Vyapar FY25: [Entrackr](https://entrackr.com/fintrackr/vyapar-posts-rs-63-cr-loss-in-fy25-cash-reserve-fades-93-10819211); pricing (secondary listings, may be dated): [ITforSME](https://www.itforsme.in/pricing/vyapar-india), [Capterra](https://www.capterra.com/p/180579/Vyapar/pricing/)
* **B13** · Apna FY25: [Inc42](https://inc42.com/buzz/apna-narrows-fy25-loss-to-inr-50-cr-even-as-revenue-dips)
* **B14** · Haqdarshak: fee model (undated): [Digital Green wiki](https://digitalgreenorg.atlassian.net/wiki/spaces/FDN/pages/242679971/Haqdarshak); [Acumen](https://acumen.org/companies/haqdarshak/); FY25 figures (secondary): [Indian Startup Times](https://www.indianstartuptimes.com/?p=29122)
* **B15** · Jar FY25: [Entrackr](https://entrackr.com/news/jar-clocks-rs-208-cr-operating-revenue-in-fy25-turns-profitable-in-h2-10478229); [Inc42](https://inc42.com/?p=532263); [TechCrunch](https://techcrunch.com/2025/09/18/indian-fintech-jar-turns-profitable-by-helping-millions-save-in-gold/)
* **B16** · Paytm Soundbox rent, BofA report (Jun 2025): [Outlook Business](https://www.outlookbusiness.com/enterprise/bofa-research-paytm-soundbox-first-to-bring-audio-based-payments-confirmations-dominates-the-market-6795); 13.7 million subscriptions: [YourStory](https://yourstory.com/2025/11/paytms-q2-ai-soundbox-cautious-postpaid-revival-bnpl-lending)
* **B17** · SEWA membership ₹10 a year: [sewa.org](https://www.sewa.org/membership-and-affiliations/), [SEWA's structure](https://sewa.org/?p=1332); ₹5 in an older, undated source: [Beautiful Trouble](https://beautifultrouble.org/toolbox/tool/bsol-self-employed-womens-association)
* **B18** · Snabbit, from ₹99 an hour (company page): [snabbit.com](https://snabbit.com/house-help)
* **B19** · Helpers Near Me, ₹99 to connect, ₹249 verification (company page): [helpersnearme.com](https://helpersnearme.com/blog/?p=699)
* **B20** · PagarBook pricing (vendor listing): [SoftwareSuggest](https://www.softwaresuggest.com/pagarbook/pricing)
* **B35** · ShareChat FY25: [Entrackr](https://entrackr.com/news/sharechat-posts-rs-723-cr-revenue-in-fy25-cuts-adjusted-ebitda-losses-by-72-10571641); ad revenue: [Inc42](https://inc42.com/features/can-sharechats-microdrama-fuelled-revival-keep-going/), [Indian Startup Times](https://www.indianstartuptimes.com/?p=25793); monthly-user claim: [Business Standard](https://business-standard.com/companies/results/sharechat-s-adjusted-ebitda-losses-fall-67-to-rs-793-crore-in-fy24-124112600635_1.html)
* **B36** · Aravind cross-subsidy: [IIM Calcutta case](https://iimcal.ac.in/sites/default/files/case_studies_portal/aravind_eye_care_system_case_march_2015-spk.pdf); [WHO Bulletin](https://scielosp.org/pdf/bwho/2001.v79n3/270-271/en); [NPR](https://www.npr.org/2011/11/29/142526263/india-eye-care-center-finds-middle-way-to-capitalism)
* **B41** · Wispr Flow India plan ₹320 a month, *TechCrunch*, 9 May 2026: [techcrunch.com](https://techcrunch.com/2026/05/09/voice-ai-in-india-is-hard.wispr-flow-is-betting-on-it-anyway/)

**Finance rails**

* **B21** · UPI fees from 15 Oct 2026: [Business Today](https://www.businesstoday.in/personal-finance/story/upi-payments-to-remain-free-for-p2p-transactions-0-4-mdr-applicable-only-on-merchant-payments-above-rs2000-555715-2026-09-15); [Inc42 explainer](https://inc42.com/features/upi-mdr-regime-explained-heres-what-will-be-charged-after-oct-15/); NPCI FAQ as reported by [Oneindia](https://www.oneindia.com/business/upi-charges-from-15-october-who-pays-0-4-percent-mdr-can-merchants-charge-customers-npci-answers-8206189.html); small merchants: [HDFC Bank](https://www.hdfc.bank.in/blogs/upi/new-upi-rules-2026)
* **B22** · Business correspondents' pay, *Business Standard*, Dec 2025: [business-standard.com](https://www.business-standard.com/finance/news/nsfi-for-relook-at-bc-payouts-use-network-for-cross-selling-125120901509_1.html)
* **B23** · Account aggregators: [Sahamati](https://sahamati.org.in/); [Department of Financial Services](https://financialservices.gov.in/account-aggregator-framework)
* **B24** · PMSBY (premium, ₹1 commission): [financialservices.gov.in/pmsby](https://financialservices.gov.in/pmsby); PMJJBY (commission by quarter): [financialservices.gov.in/pmjjby](https://financialservices.gov.in/pmjjby); 2022 premium change: [Tribune](https://www.tribuneindia.com/news/nation/government-increases-premium-for-flagship-insurance-schemes-399884)
* **B25** · Bima Vistaar ₹1,500 and 10% commission (news reports): [india.com](https://www.india.com/business/bima-vistaar-irdai-unveils-all-in-one-affordable-insurance-product-at-rs-1500-per-policy-check-premium-details-6888105/); [Business Today](https://businesstoday.in/personal-finance/insurance/story/bima-trinity-irdai-may-peg-bima-vistaar-at-rs-1500-per-individual-427185-2024-04-27)
* **B26** · Microfinance: MFIN Micrometer Q2 FY25-26: [PDF](https://mfinindia.org/assets/upload_image/publications/MicrometerSynopsis/Micrometer%20Q2_FY_25-26_Synopsis.pdf); Q1 FY27 portfolio and borrowers: [Outlook Business](https://www.outlookbusiness.com/industry/beyond-credit-access-how-microfinance-can-drive-last-mile-economic-empowerment-2); NCAER study figures: [Business Standard](https://www.business-standard.com/opinion/columns/a-quiet-revolution-is-lifting-the-poor-126083000386_1.html)
* **B27** · RBI (Digital Lending) Directions, 2025: [rbi.org.in](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12848); summary: [Nishith Desai](https://nishithdesai.com/research-and-articles/hotline/regulatory-hotline/indias-new-digital-lending-law-building-trust-transparency-and-accountability-15354)
* **B42** · Earned wage access trial: [NBER paper](https://conference.nber.org/conf_papers/f212794.pdf); [UC San Diego](https://gpsnews.ucsd.edu/early-paychecks-india-economics/)
* **B44** · Atal Pension Yojana enrolments: [Tribune](https://www.tribuneindia.com/news/business/atal-pension-yojana-crosses-8-crore-total-gross-enrolments-adds-39-lakh-new-subscribers-in-fy-2025-26); BCs and APY renewal commission: [Business Standard](https://www.business-standard.com/industry/banking/biz-correspondents-body-to-raise-atal-yojana-renewal-commission-with-banks-125050900440_1.html)

**Funding and government**

* **B28** · CSR FY25 ₹40,794 crore (Sattva / India Data Insights, via ANI): [ThePrint](https://theprint.in/ani-press-releases/indias-csr-spending-reaches-rs-40794-crore-in-fy25-funding-remains-unevenly-distributed-against-need-sattva-consulting-report/3081507/); 29,546 companies: [India CSR](https://indiacsr.in/indias-csr-hits-record-crore-in-fy-2024-25/)
* **B29** · CSR implementing agencies and Form CSR-1: [Taxmann](https://www.taxmann.com/post/blog/corporate-social-responsibility-and-implementation-agencies-legal-analysis/); [Give](https://give.do/discover/news/mandatory-criteria-for-csr-implementing-agency/)
* **B30** · Startup India Seed Fund Scheme: [myScheme](https://myscheme.gov.in/schemes/sisfs-fs); application status: [Cashfree](https://www.cashfree.com/blog/startup-india-seed-fund-scheme-sisfs-eligibility-how-to-apply/)
* **B32** · Code on Social Security in force 21 Nov 2025: [PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2200767); aggregator contribution 1–2%: [Angel One](https://www.angelone.in/news/economy/gig-workers-welfare-swiggy-urban-company-uber-required-to-contribute-1-2-of-annual-turnover); start date still to be notified: [Chambers](https://chambers.com/articles/epf-compliance-in-the-gig-economy-is-indias-new-social-security-framework-enough)
* **B33** · Karnataka draft Domestic Workers Bill (Oct 2025): [The News Minute](https://www.thenewsminute.com/karnataka/karnataka-unveils-draft-law-to-safeguard-rights-of-domestic-workers-makes-registration-mandatory); 5% welfare fee: [The Logical Indian](https://thelogicalindian.com/karnataka-to-introduce-domestic-workers-bill-ensuring-wages-social-security-and-5-welfare-fee/)

**Data protection, platforms, hardware**

* **B31** · DPDP Rules 2025: [PIB backgrounder](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655); 18-month rollout: [YourStory](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months); rule-by-rule summary: [SCC Online](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)
* **B37** · Google Play billing in India: [Play Console help](https://support.google.com/googleplay/android-developer/answer/13306652); 2026 fee changes: [Android Developers blog](https://android-developers.googleblog.com/2026/06/play-expanded-billing.html)
* **B38** · WhatsApp Business utility message price in India: [Free Press Journal](https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1); [AiSensy](https://m.aisensy.com/blog/whatsapp-pricing-update-october-2026/)
* **B39** · Echo Pod parts: XIAO nRF52840 at [Hubtronics](https://hubtronics.in/seeed-studio/seeed-studio-xiao-nrf52840-ble?page=3); INMP441 at [Robobazar](https://robobazar.in/product/inmp441-mems-microphone-module-i2s/) and [Robocraze](https://robocraze.com/products/inmp441-mems-high-precision-omnidirectional-microphone-module-i2s)
* **B40** · Bhashini access terms (secondary): [ProductGrowth](https://productgrowth.in/insights/ai-ml/bhashini-api-integration-guide-indian-languages/)
