# Mera Hisaab: win plan for the India Runs on Voice finale

*Team Inkless · written Tue 8 Dec 2026 · finale Sun 13 Dec 2026 · companion to [decision-log.md](decision-log.md)*

**How to read this:**

- **Fact** lines come with a source link.
- **Guess** lines are my judgement, labelled as such.
- Where a source could not be found or could not be checked, this document says so.
- It uses only public, professional information about the judges.

---

## 0. The short version

- **What's known about judging:**
  - The finale is an in-person build and demo in front of Wispr leadership, AI founders and investors.
  - **No judging rubric has been published.**
  - The two other Wispr Flow hackathons with published rubrics weighted these four things:
    - how well the problem fits;
    - **how Wispr Flow was used**;
    - whether the product works;
    - demo clarity.
- **The panel:**
  - Four of the eight judges are investors. Two of their firms (Peak XV and Together Fund) invested in Wispr Flow in 2026.
  - The others are:
    - a business journalist who hosts a pitch-deck show;
    - a consumer-brand co-founder;
    - a product-community founder;
    - a Microsoft AI leader;
    - Scaler's product chief.
- **Mera Hisaab's strongest cards:**
  - a real, painful, Bharat problem with hard numbers;
  - a product that already works in six languages, where every money entry is read back before it is saved;
  - honest engineering with measurements: 30/30 parse, 557 tests, 297/297 layout checks, and an offline model benchmark run on a real phone;
  - a hardware moment (the Echo Pod).
- **Mera Hisaab's biggest risks:**
  1. **No proof of building with Wispr Flow is in the repo yet**: `docs/flow/` is empty.
  2. **No real workers yet:** no interviews and no real-voice accuracy figures.
  3. The live link and deck show the *old* app: three languages, the pre-redesign screens.
  4. Several parts have never been tested on a real phone: the physical Echo Pod, realtime speech on a real phone, and Kannada, Tamil and Telugu checked by a native speaker.
- The top 10 actions are at the end, in [§10](#10-top-10-things-to-do-to-win).

---

## 1. The hackathon: what is known

### 1.1 Facts

| Item | Detail | Source |
|---|---|---|
| Name | *India Runs on Voice*, by Scaler × Wispr Flow. A third-party listing calls it "Build Out Loud" | [Official page](https://hackos.scaler.com/wispr/), [StartupGrantsIndia](https://www.startupgrantsindia.com/scaler-wispr-flow-build-out-loud-hackathon) |
| Theme | Build voice-first tools for India, "built hands-free with Wispr Flow" | [Official page](https://hackos.scaler.com/wispr/) |
| Tracks (with the page's example ideas) | Civic services (voice grievance filing) · Healthcare (symptom intake in regional languages) · Education (spoken quizzes) · **Small business ("Voice bookkeeping for shopkeepers")** · Everyday access (hands-free apps for older users) | [Official page](https://hackos.scaler.com/wispr/) |
| Who can enter | Students and working professionals in India, aged 18+. Solo or up to 3 people. The team is locked at the first submission. Any Indian language. ChatGPT, Claude, Cursor and similar tools are allowed | [Official FAQ](https://hackos.scaler.com/wispr/) |
| Rounds | **Round 1** (online warm-up, 5–26 Nov): Idea, Prompt and Impact tasks. **Round 2** (online build): problem statement 27 Nov, build submitted 29 Nov, shortlist 2 Dec. **Round 3, the finale**: 13 Dec, "build and demo in person" | [Official page](https://hackos.scaler.com/wispr/) |
| Finale format | Top 1,000 teams go to a **24-hour finale on 13 Dec at Scaler's Bengaluru campus**. They build and demo in front of a jury of industry experts. **Nexus Venture Partners and Together Fund** take part, and finalists can pitch to them | [ANI press release (via The Wire)](https://m.thewire.in/article/ptiprnews/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat), [ANI](https://www.aninews.in/news/business/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat20261118161517/) |
| Prizes | ₹30 lakh pool. 1st ₹7 L, 2nd ₹5 L, 3rd ₹3 L, 4th–15th ₹1.25 L each. Top 3 members get 12 months of Wispr Flow Pro. Also a sponsored trip to Singapore and an interview for a role at Wispr | [Official page](https://hackos.scaler.com/wispr/) |
| Judging criteria | "Shared in that round's details when it goes live." **Not public** | [Official FAQ](https://hackos.scaler.com/wispr/) |
| Wispr Flow in India | India is Wispr's fastest-growing market and second-largest by users and revenue. Hinglish model in beta; more Indian languages planned over the next 12 months. Android app since Feb 2026. India plan ₹320 a month. About 50:50 desktop and mobile use in India. An analyst calls India "the ultimate stress test for voice AI" | [TechCrunch, 9 May 2026](https://techcrunch.com/2026/05/09/voice-ai-in-india-is-hard.wispr-flow-is-betting-on-it-anyway/) |
| Wispr's investors | $280M Series B at a $2B valuation, led by Menlo. **Peak XV and Together Fund** joined | [Inc42](https://inc42.com/buzz/peak-xv-partners-together-fund-join-voice-ai-unicorn-wispr-flows-cap-table/), [YourStory](https://yourstory.com/ai-story/funding-wispr-flow-280-million-push-ai-voice-technology) |

### 1.2 Not found, or unverified (said plainly)

- **The finale's rubric, its weights, and the submission format** (demo length, repo and pitch requirements) are not on any public page I could read.
- **Wispr Flow proof:**
  - A participant's public tracker quotes the dashboard as saying "Use Wispr Flow for your submissions to qualify" ([GitHub issue](https://github.com/JannetEkka/DSProjects/issues/89)). It is not official.
  - Our own [BUILD_LOG](../../BUILD_LOG.md) says the hackathon asks every member to attach Flow usage screenshots.
  - Treat both as **a rule we must meet**.
- **Demo length:** our PRD and BUILD_LOG plan a demo video "under 3:00". That is the team's own target, not a published rule.
- **Past winners:** I found **no published winners** of this event, of Scaler hackathons generally, or of WeMakeDevs × Wispr "No Hands". There are no winning patterns to copy.
- **Judge identities:** three of the eight names on the judge card could not be matched exactly to public profiles (see §2).

### 1.3 The closest published rubrics (proxies, not this event's)

| Wispr Flow hackathon | Published weights | Source |
|---|---|---|
| WeMakeDevs × Wispr Flow, "No Hands" (Oct 2026) | Problem relevance **30%** · **How you used Wispr 30%** · Does it work **25%** · Demo clarity **15%** | Search summary, Dec 2026, of [wemakedevs.org/wispr](https://www.wemakedevs.org/wispr) (the page itself was not opened) |
| Product Space × Wispr Flow, Agentic AI Hackathon | **Wispr Flow usage 20%**, plus prototype quality and UX, AI integration, problem understanding, LinkedIn engagement and innovation | Search summary of [theproductspace.in](https://theproductspace.in/ai-hackathon-details) |

**Guess: the working rubric this plan assumes.**

| Criterion | Assumed weight |
|---|---|
| Problem fit and Bharat impact | 25% |
| Works live, voice-first | 25% |
| Use of Wispr Flow | 15–25% |
| Demo and pitch clarity | 15% |
| Innovation and depth (AI, offline, hardware) | 10% |
| Business and route to users | 10% (higher in investor pitch rooms) |

---

## 2. The judges

**Who's on the panel:**

| Group | Judges |
|---|---|
| Investors (4) | Nexus, Peak XV, Together Fund, plus CARS24's co-founder, who also angel-invests |
| Wispr's own investors (2) | Peak XV and Together Fund |
| Operators and builders (3) | Microsoft, Scaler, The Product Folks |
| Media (1) | Moneycontrol |

**Guess:** the investors will push hardest on *who uses this every day and how it spreads*. The operators will push on *does it really work and was it built well*. The journalist will push on *the human story and the claims*.

### 2.1 Pratik Poddar: Partner, Nexus Venture Partners

- **Background (fact):**
  - Partner at Nexus, according to their own speaker bio.
  - Has led investments in Turtlemint, Rapido, Whitehat Jr, Quizizz, Newton School, Allo Health and Zet ([ASU+GSV bio](https://asugsvsummit.com/speakers/pratik-poddar)).
  - Older sources give the title Principal ([Desi VC, 2021](https://thedesivc.com/the-desi-vc-podcast/2021/1/18/pratik-poddar-principal-nexus-venture-partners)).
- **Firm thesis (fact):**
  - Nexus closed a $700M eighth fund, split between US AI and software and Indian digital businesses.
  - In India it leans toward fintech, health, SaaS and consumer, from inception to Series A.
  - Nexus also takes part in this finale.
  - Sources: [TechCrunch, Dec 2025](https://techcrunch.com/2025/12/04/nexus-isnt-going-all-in-on-ai-keeping-its-new-700m-fund-balanced-with-india-bets), [ANI](https://m.thewire.in/article/ptiprnews/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat).
- **Public views (fact):**
  - Their first evaluation question is whether the company or product is "outcome oriented" ([Turnaround, 2021](https://turnaround.substack.com/p/pratik-poddar-nexus-vp-on-outcomes)).
  - On The Neon Show (Nov 2025) they discussed:
    - why good deals rarely come from consensus;
    - exceptional founders' "superpower";
    - founders who look "too early";
    - Rapido as a counterintuitive bet;
    - Meesho as a miss.
  - Source: [show notes](https://www.buzzsprout.com/1601695/episodes/18123892-the-game-vcs-play-and-win-how-vcs-spot-and-back-exceptional-founders-with-pratik-poddar-brij-bhushan). Only the show notes were readable.
- **Likely to praise (guess):**
  - a clear outcome: "she gets paid the right amount";
  - a non-consensus insight: the worker, not the employer, holds the record;
  - Bharat users at scale;
  - a path into fintech.
- **Likely to criticise (guess):**
  - "nice tool, not a company";
  - no real usage yet;
  - who pays.
- **Questions they may ask:**
  - What outcome changes for her in month 1?
  - Why would she open it every day?
  - What is the non-obvious insight?
  - Where is the money: workers, employers, partners or lenders?

### 2.2 Chandra Ranganathan: Executive Editor, Moneycontrol (Network18)

- **Identity (caveat):** I found no public profile under exactly this name and title. The closest match is **Chandra R. Srikanth**, who leads Moneycontrol's technology, startups and new-economy coverage ([search summary of the SeedToScale profile](https://www.seedtoscale.com/people/chandra-r-srikanth); the page itself returned 403). One source gives the title as Deputy Executive Editor. Confirm at the venue.
- **Background (fact, if this is the same person):**
  - Hosts **PitchCraft** (Moneycontrol with SeedToScale, curated by Accel). It looks at what makes a pitch deck persuasive, with the founders of Freshworks, Razorpay and Swiggy ([PitchCraft](https://www.seedtoscale.com/pitchcraft), [episode](https://audioboom.com/posts/8445366-freshworks-the-deck-has-to-tell-a-story)).
  - Anchored "Bits to Billions" on CNN-News18 (per the same profile summary).
  - One report of Moneycontrol's Startup Conclave 2026 credits them with a point about taking AI beyond cities, into farming. Another report credits that point to an unnamed speaker, so it is unconfirmed ([IndianTelevision](https://indiantelevision.com/mam/moneycontrol-startup-conclave-2026-explores-ai-capital-and-indias-next-growth-phase/)).
- **Likely to praise (guess):**
  - a deck that tells a story ("the deck has to tell a story" is the title of a PitchCraft episode);
  - a real person at the centre;
  - claims they can check.
- **Likely to criticise (guess):**
  - invented personas presented as real;
  - numbers without sources;
  - jargon.
- **Questions they may ask:**
  - Who is the real worker behind this?
  - Where do 2.9 crore and 99% come from?
  - What happens when the employer disputes the record?
  - Is any of this live with real users?

### 2.3 Dhruv Jain: AI investor, Peak XV

- **Identity (caveat):** I found **no public profile tying a Dhruv Jain to Peak XV**. Several people share the name; one is at Elevation Capital ([Goldi](https://goldi.ai/intelligence/vc/elevation-capital)). Use the firm's positions below and confirm at the venue.
- **Firm thesis (fact):**
  - Peak XV raised $1.3B in new funds and is investing mainly in AI, fintech and consumer ([Inc42](https://inc42.com/buzz/peak-xv-announces-three-new-funds-with-1-3-bn-capital-commitment/), [TechCrunch, Feb 2026](https://techcrunch.com/2026/02/03/peak-xv-says-internal-disagreement-led-to-partner-exits-as-it-doubles-down-on-ai)).
  - It invested in **Wispr Flow** ([Inc42](https://inc42.com/buzz/peak-xv-partners-together-fund-join-voice-ai-unicorn-wispr-flows-cap-table/)).
  - It is reported to be in talks to back voice-AI startup Ringg AI. That report quotes an industry figure of 60–70% month-on-month growth in voice AI in India, driven by WhatsApp distribution and families helping each other adopt it ([inkl/ET](https://www.inkl.com/news/peak-xv-in-talks-to-back-ringg-ai-as-voice-ai-gains-attention-sources)).
  - It runs Surge for seed-stage startups ([TechCrunch, Sep 2026](https://techcrunch.com/2026/09/28/peak-xv-goes-bigger-at-seed-with-new-surge-cohort-as-series-a-bar-rises/)).
  - Rajan Anandan has said India has more consumer AI startups than the US ([search summary](https://india.entrepreneur.com/news-and-trends/five-ai-startups-secure-peak-xv-support-to-build/502888)).
- **Likely to praise (guess):**
  - growth built into the product: every summary reaches an employer, who has other staff;
  - WhatsApp-native distribution;
  - consumer AI for the next 500 million users.
- **Likely to criticise (guess):**
  - no retention data;
  - "why won't Wispr, Google or WhatsApp do this?"
- **Questions they may ask:**
  - What is your D30 retention plan?
  - What does it cost per user per month?
  - How does it spread without paid marketing?
  - What do you own that a big platform can't copy?

### 2.4 Gajendra Jangid: Co-founder, CARS24

- **Background (fact):**
  - Co-founded CARS24 in 2015 and was its **CMO** for 11 years ([Inc42](https://inc42.com/buzz/cars24-cofounder-gajendra-jangid-steps-down-amid-top-level-exits/)).
  - Stepped back from day-to-day work in 2026, but stays involved in brand initiatives, including CARS24's road-safety programme Crashfree ([Entrepreneur](https://india.entrepreneur.com/business-news/gajendra-jangid-to-step-away-from-day-to-day-role-at-cars24)).
  - IIT Bombay graduate; previously at Schlumberger (same sources).
  - Angel investments are listed on aggregator sites only ([CB Insights](https://www.cbinsights.com/investor/gajendra-jangid)); unverified.
- **Lens (guess):**
  - CARS24 built a brand by making a low-trust transaction (a used car) feel safe. That suggests a trust-and-brand judge who will ask how two parties come to trust one record.
- **Likely to praise (guess):**
  - the read-back plus the unedited raw transcript as a trust mechanism;
  - a clear, emotional brand line ("मेरी आवाज़, मेरा रिकॉर्ड").
- **Likely to criticise (guess):**
  - an unclear go-to-market;
  - assuming employers will accept the record.
- **Questions they may ask:**
  - Why would an employer trust a record the worker keeps?
  - How do you reach the first 10,000 workers cheaply?
  - What is the brand promise in one line?

### 2.5 Kaushik Srinivasan: AI investor, Together Fund

- **Background (fact):**
  - Early-stage investor at Together Fund since Jan 2023, focused on Gen AI (SaaS and consumer), pre-seed to Series A.
  - Previously a **product manager at Urban Company** and a consultant at A.T. Kearney; BITS Pilani 2015.
  - Co-hosts Together Fund's AI mixers in Bengaluru.
  - Sources: [Stackforce](https://www.stackforce.co/talent/kaushik-srinivasan-ceo-69d5f0b726285b1c1ae97853), [Luma](https://luma.com/user/usr-G6CHveAyMocmk9C), [LinkedIn headline](https://www.linkedin.com/in/ks221/). These are self-described profiles.
- **Firm thesis (fact):**
  - Together Fund is Girish Mathrubootham's founder-first firm. It backs AI-native companies ("10x solutions, not 10% improvements") in the US–India corridor ([YourStory](https://yourstory.com/2025/03/freshworks-girish-mathrubootham-launches-together-ai-studio), [YourStory](https://yourstory.com/ai-story/together-fund-aims-speed-up-ai-companies-india-roots)).
  - It invested in **Wispr Flow** ([Inc42](https://inc42.com/buzz/peak-xv-partners-together-fund-join-voice-ai-unicorn-wispr-flows-cap-table/)).
  - It takes part in this finale ([ANI](https://m.thewire.in/article/ptiprnews/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat)).
  - A search summary credits Together Fund with the reasoning that about **60% of voice input in India is in languages other than English**. I could not open the original. **Check it before quoting it on stage.**
- **Lens (guess):** Urban Company is a platform for *service workers*. They will likely recognise the user and may test whether the team understands gig and service workers' economics.
- **Likely to praise (guess):**
  - AI-native design that is still cheap: rules first, LLM only when unsure;
  - the cost per entry measured in paise;
  - the multilingual depth.
- **Likely to criticise (guess):**
  - "rules engine, not AI";
  - "a 10% better notebook".
- **Questions they may ask:**
  - Where is the AI really needed?
  - What does each active user cost in model fees?
  - Could this become the worker's financial identity, like a partner app does for gig workers?
  - Why is it 10x better than a notebook?

### 2.6 Suhas Motwani: Co-founder, The Product Folks

- **Background (fact):**
  - Co-founded The Product Folks in May 2019 with Aditya Mohanty, Abhay Jani and Parth Batra.
  - About 240,000–250,000 members (sources differ) across 28–35 cities.
  - Launched **The Founder Folks** in 2026, an invite-only founder community that helps Indian founders enter the US.
  - Earlier: first hire at Pragmatic Leaders; PepsiCo.
  - Sources: [Outlook, Nov 2026](https://www.outlookindia.com/hub4business/suhas-motwani-built-the-largest-tech-community-in-asia-around-one-principle-keep-the-door-open), [AIM, Nov 2026](https://analyticsindiamag.com/ai-startups/the-bengaluru-founder-building-a-bridge-to-san-francisco).
- **Public views (fact):**
  - "Online is distribution; in person is conviction."
  - "Communities need to keep listening to what people want."
  - Patience: years of steady effort.
  - India has yet to produce a consumer company on the scale of Google or Meta.
  - Same sources as above.
- **Likely to praise (guess):**
  - evidence of listening to users: the 1/10 rating led to a full redesign;
  - simple onboarding;
  - community-led distribution through unions and resident welfare associations.
- **Likely to criticise (guess):** a product built *for* users without talking *to* them.
- **Questions they may ask:**
  - How many workers have you watched use it?
  - What did they get wrong?
  - Which community will carry this?

### 2.7 Kiran Bangalore: Partner General Manager, Microsoft

- **Identity (caveat):** two public matches.
  - **Kiran Bangalore:** a General Manager at Microsoft (UC Davis MBA, 2003). Leads AI-powered seller experiences and has presented "Copilots for the seller world". Won Microsoft Global Hackathon awards in 2021 and 2023 ([UC Davis](https://gsm.ucdavis.edu/blog/your-mba-ai-and-future-work), [LinkedIn post](https://www.linkedin.com/posts/kbangalore_microsoft-global-hackathon-2023-award-winner-activity-7127551061170524162-jv4f)).
  - **Dr Kiran R:** "Partner General Manager – Applied ML and ML Engineering" at Microsoft, with teams in Bangalore, Hyderabad, Noida, Israel and the US. 23 US patents ([IIMB conference bio](https://dcal.iimb.ac.in/baiconf2022/kiran.php)).
  - The card's surname matches the first; the exact title matches the second. Prepare for an applied-AI engineering judge either way.
- **Likely to praise (guess):**
  - a real evaluation method: the Test lab with word error rate per engine, and a benchmark with clear metrics (WER, CER, RTF) on a real phone;
  - guardrails: the LLM only proposes, local code validates;
  - privacy by design.
- **Likely to criticise (guess):**
  - accuracy claims without real-user data;
  - no plan for model drift or accents.
- **Questions they may ask:**
  - What is your accuracy on real users in noisy kitchens?
  - How do you stop the LLM inventing an amount?
  - What runs on-device?
  - How do you measure and improve over time?

### 2.8 Amar Srivastava: CEO Online Business and Group CPO, Scaler

- **Background (fact):**
  - Named Scaler's CEO of Online Business and Group Chief Product Officer in April 2026; previously SVP Product and Business.
  - Founded Intellify; early team at **Doubtnut** ([IndianTelevision](https://indiantelevision.com/resources/scaler-appoints-new-heads-for-its-online-and-offline-businesses/), [CXO Digital Pulse](https://www.cxodigitalpulse.com/scaler-elevates-amar-srivastava-and-vidit-jain-to-drive-ai-led-growth/)).
  - A third-party profile gives the title VP Product Management at Doubtnut, a multilingual learning app, in 2021–22 ([YourStory people](https://yourstory.com/people/amar-srivastava)); unverified.
- **Lens (guess):** the host's product chief. Has built for vernacular, mobile-first Indian users, so will likely judge the product craft: what was cut, how onboarding works, how people come back, and how much Wispr Flow shaped the build.
- **Likely to praise (guess):**
  - the redesign driven by research and tests;
  - answers in the language the user just spoke;
  - one core loop done really well.
- **Likely to criticise (guess):**
  - feature sprawl (Test lab, Echo Pod, six languages) taking attention from the core loop;
  - a thin story about using Wispr Flow.
- **Questions they may ask:**
  - What would you cut?
  - What is the activation moment?
  - How did building hands-free with Flow change how you worked?

---

## 3. What this panel will reward (synthesis, guess)

1. **A real person and a real outcome.** Pratik, Chandra, Suhas and Gajendra all centre outcomes and stories. Today the pitch uses illustrative personas only.
2. **Voice that works live, in their language, in a noisy room.** This matters for Wispr leadership, Amar, Kiran and Kaushik.
   - Have **a judge speak a sentence**: Kannada, Hindi or English.
   - The reply comes back in the language spoken.
3. **Measured, not claimed.** Kiran, Kaushik and Chandra will respect:
   - the Test lab;
   - the offline benchmark table;
   - "what we have not verified" said out loud.
4. **Built hands-free with Wispr Flow.** This is the event's own theme, and Peak XV and Together Fund are Wispr investors. Show usage numbers and a short time-lapse.
5. **A credible route to users, and someone who pays.** This is for the investors. Growth is built in (each employer summary) and partners deliver it (unions, NGOs, resident welfare associations). Workers never pay. Fintech comes later, and only with consent.

---

## 4. The demo: what to emphasise

**Start with the payoff, not with data entry.** (The pitch already says this in [PITCH §5](../../PITCH.md).)

**Live run-sheet (about 75 seconds inside the 3-minute pitch):**

| # | On stage | What it proves | Fallback |
|---|---|---|---|
| 1 | "Sharma ji ka kitna hua?" → big ₹ figure, a spoken one-sentence answer, the T1 table | Voice question answered from her own records, exactly | Type it in the ⌨️ box (same engine) |
| 2 | Tap **Share**. The WhatsApp summary arrives on **a judge's phone** (ask first) or a teammate's | The employer side needs no app | Show the summary screen |
| 3 | Echo Pod: hold, *"Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila"* → read-back → *"Nahi, teen sau"* → *"Haan"* → "Likh liya" | Hands-free logging; money read back before saving; spoken correction | Phone mic. If the pod is flaky in rehearsal, show a 10-second clip |
| 4 | **A judge speaks** a sentence in Kannada, English or Hindi | Real, unscripted multilingual voice; replies in the language spoken | Have the line written on a card |
| 5 | Someone talks over her: *"…arre suno, do sau ka doodh le aana"* | Other people's talk is not saved as money | Mention the end-to-end test result |
| 6 | Airplane mode: log an entry, hear a saved reply | Entries live on the phone; fixed replies play offline | Say "entries are saved on your phone", never "works offline" |

**Rules for the demo phone:**

- Use **Best mode** with a Sarvam key on the device. Remember 7 Dec: without a key, "Best" silently used the robotic voice.
- Use a seeded **demo diary**, not a real one.
- Turn the volume up, turn off notifications, and open the app on Today.
- Bring a **second phone** with the same build as a backup.
- Bring a recorded demo video (under 3 minutes) in case the Wi-Fi fails.

---

## 5. Decisions and figures to show (the "proof wall")

Use one slide, or the Q&A backup sheet. Each figure has its source in [decision-log.md](decision-log.md).

| Figure | What it shows | Caveat to say out loud |
|---|---|---|
| **2.89 crore** domestic workers on e-Shram; **99%** of about 12,000 surveyed had only oral contracts | The problem is real and large | Survey from six northeast states (Crux, 2020) |
| **30 / 30** test sentences parsed (target 25) · under **1 ms** each · live at `/#/bench` | Understanding is fast, private and needs no key | Test set written by the team, not field speech |
| Read-back **before any money is saved**; corrections are spoken; raw transcript never edited | Trust by design | — |
| Other people talking: the LLM ignored "₹200 doodh" from a second speaker | Works in real kitchens | One scripted clip, not field data |
| **6 languages**: en, hi, mr, kn, ta, te · replies in the language *spoken* | Built for Bharat | kn, ta and te have had no native review yet |
| **297 / 297** layout checks (360–1440 px, 130% text, six languages); redesign after a **1/10** rating | Listens to users, and checks the work | Tester's re-rating not recorded |
| **557** unit tests | Engineering quality | Per the README; re-run before the finale |
| Offline benchmark on a 2020 mid-range phone (Snapdragon 720G): **IndicConformer WER hi 10% · mr 18% · kn 20% · ta 30% · te 20%**; **Piper** speaks at RTF **0.2**; Whisper and Dolphin rejected | Serious about the next 500 million users with weak networks | Recommended path, **not yet in the app** |
| Cost: **₹0** per user with no key; about **₹0.10 per entry**, about **₹15–18 per worker per month** in Best mode, down from about ₹46 | Can afford to serve low-income users | Sarvam pay-as-you-go prices, Dec 2026 |
| Realtime speech: final text about **0.3 s** after she stops | Feels instant | Not yet timed on a real phone with a real voice |
| Docker: about **0.75 s** to serve, keyless · live link | Easy to evaluate | The live link serves the *old* `main` until it is merged |

**Decisions worth telling as stories** (each shows good judgement):

- **Rules first, the LLM only proposes** (A-01, A-02). Money is exact, and the app works with no key.
- **We threw away our own design** after a 1/10 rating and research on low-literacy users (U-10).
- **The voice follows the speaker, not the settings** (L-04).
- **We benchmarked 11 offline models on a real phone before choosing** (O-06).
- **We cancelled the Play Store launch** to get real users' voices faster (P-08).

---

## 6. Gaps to close before 13 Dec

Today is Tue 8 Dec; that leaves 4 working days.

| Priority | Gap | Why it matters | Done when |
|---|---|---|---|
| **P0** | **Wispr Flow proof** for every member | It is the event's theme, possibly a qualifying rule, and likely 15–30% of the score | `docs/flow/` has screenshots and usage stats for each member; one slide; a 20-second screen recording of building by voice |
| **P0** | **Real workers:** 5–10 interviews with consent; 50+ real sentences through the Test lab | Answers "is this real?" for six of eight judges; turns personas into people | A slide with: number of workers, "X% understood first time", "Y% saved correctly after read-back", median seconds to a saved entry, and one quote (or a short clip, with consent) |
| **P0** | **Freeze and ship the demo build:** commit the six-language and offline work; merge to `main` so Pages and the privacy page match; build the release APK | Judges will open the live link; today it shows three languages and the old design | The live link shows six languages; the APK is on two phones; the tag `finale-demo` exists |
| **P0** | **Real-phone checks:** realtime Best mode with a real voice in a noisy room; **physical Echo Pod** scan, connect and hold-to-talk; airplane-mode path | None of these has been checked end to end on real hardware | 10 clean rehearsals in a row; a written fallback for each step |
| **P0** | **Native-speaker check of Kannada** (Bengaluru judges), then Tamil, Telugu and Marathi | A judge may speak Kannada; a wrong reply on stage is costly | One native speaker per language spends 30–60 minutes with the [listening-test kit](../listening-test-kit.md); the top fixes are in |
| P1 | **Say numbers and names as words** before an offline voice reads them | The benchmark's biggest, cheapest gain (errors go from 5–27% to near the plain-sentence rate) | Offline replies say "do hazaar saat sau", not "2700" |
| P1 | **Update the deck, PITCH and README**: six languages, new screenshots, a benchmark slide, a cost slide, a link to the decision log; remove the stale "three languages" and "550 tests" | Chandra and Amar read decks closely; mismatches cost credibility | The deck matches the app; every figure has a source |
| P1 | **Demo video under 3:00**, one take on a real phone | Backup for live failure; may be required | An MP4 on the demo laptop and in the repo's release notes |
| P1 | **Business-model slide**: free for workers; partner-funded pilot; a later consent-based income record; named partner *types* and the pilot ask | Four investors are on the panel | One slide; Q&A answers rehearsed |
| P2 | Pre-made Mithi clips for the about 36 fixed replies (about 4 MB) | Natural offline voice for free; replaces paid "Save for offline" | Clips in the app for hi and mr at least |
| P2 | PIN lock for shared phones | A real risk raised in the PRD | — |

**What not to do this week:** new features outside the core loop. Every extra feature is one more thing that can break on stage.

---

## 7. The 24-hour finale build (guess at the format)

The press release says finalists "build and demonstrate" during 24 hours. **Guess:** judges will look for visible progress made at the venue.

1. **Before the finale:** freeze the demo APK on phone A. Build only on phone B and laptop B.
2. **Pick 2–3 small, demoable wins to build there**, each one shippable alone:
   - numbers and names spoken as words for offline voices, plus pre-made Mithi clips for fixed replies, so airplane mode sounds natural;
   - native-speaker fixes to Kannada, done live with a volunteer at the venue;
   - a live accuracy board from the Test lab: every judge's sentence becomes a row (heard right? understood right?).
3. **Record Wispr Flow use during the 24 hours** (screen recording plus usage stats). It shows the theme in action.
4. **Final hour:** stop coding. Rehearse the 3-minute pitch three times, with a timer.

---

## 8. The 3-minute pitch

| Time | Beat | Content |
|---|---|---|
| 0:00–0:20 | **Hook** | "It's payday. Sharma ji says ₹2,400. Sunita remembers ₹2,600. Nobody wrote anything down, and it's always the employer's notebook that wins." Replace Sunita with a real worker you interviewed, with consent. "2.9 crore domestic workers are on e-Shram, and 99% of those surveyed have only a spoken agreement." |
| 0:20–0:30 | **One line** | "Mera Hisaab is the worker's own record, kept by her own voice on her own phone, in her own language." |
| 0:30–1:45 | **Live demo** | Steps 1–5 in §4: payday answer → WhatsApp to a judge → Echo Pod log with a spoken correction → a judge speaks in Kannada → someone talks over her. |
| 1:45–2:15 | **Why it works** | "Money is never saved without her 'haan'. Rules understand the sentence in under a millisecond, with no key. Sarvam's AI only *proposes*, and it ignores other people's talk. Six languages, and it answers in the one you speak. We benchmarked 11 offline models on a 2020 mid-range phone. IndicConformer hears Hindi at 10% word error, and Piper speaks faster than real time. That is our offline path." |
| 2:15–2:35 | **Proof and the build** | Real-worker numbers from the Test lab (fill in). "Built hands-free with Wispr Flow: [N] words dictated, [N] sessions" (fill in). "557 tests, 297 layout checks." |
| 2:35–2:55 | **Route to users and the ask** | "Free for workers, always. We reach them through domestic workers' unions, NGOs and resident welfare associations. Every summary she sends reaches an employer who has a cook, a driver, a guard. Next: a 50-worker, 30-day pilot with one partner. Later, with her consent, her record becomes proof of income." |
| 2:55–3:00 | **Close** | "मेरा हिसाब — मेरी आवाज़, मेरा रिकॉर्ड।" ("My account: my voice, my record.") |

---

## 9. Q&A prep sheet

**Rules for answering:**

- Answer in one sentence, then give a figure.
- Say "we haven't measured that yet" rather than guess.
- Decide in advance who answers which topic.

### 9.1 General questions

| Question | Answer |
|---|---|
| Is anyone using it? | "[N] workers have tried it in the last week. They spoke [N] sentences: X% were understood first time, and all were saved correctly after the read-back." *If there are no interviews by then:* "Not yet in the field. The Test lab is built to measure exactly that, and the pilot design is a 50-worker, 30-day pilot with clear gates." |
| Why would an employer accept a record the worker keeps? | "Every entry keeps what was said and when, unedited; edits keep their history. The summary is short, neutral and in the employer's language. And it's 'her record', not a legal claim, so it starts a conversation instead of a fight." |
| Speech recognition gets amounts wrong. Then what? | "Money is never saved without her 'haan'. She hears the amount read back in words and corrects it by voice ('nahi, teen sau'). Numbers are also where our benchmark found the most errors, so we turn them into words before any offline voice reads them." |
| Where is the AI? Isn't this just rules? | "Rules handle the clear 90%, instantly and for free. Sarvam's 105B model checks anything unclear: several names or amounts, or someone else talking. It can only *propose*; local code checks and saves. Cheap, exact, and it never invents a rupee." |
| What does it cost to serve a user? | "₹0 with no key. In Best mode about ₹0.10 per entry, about ₹15–18 per worker per month after silence trimming and voice caching. The offline models we benchmarked cost nothing per use." |
| Does it work offline? | "Entries are always saved on the phone. On Android it uses the phone's offline recogniser when there is no network, and saved replies play offline. Our benchmark picked IndicConformer and Piper to make offline voice good. That is the next build, not live yet." |
| Where is the data? Privacy? | "On her phone. There is no server, account or cloud backup. Only the audio goes to the recogniser, and only the summary she chooses to share leaves the phone." |
| Why domestic workers and not shopkeepers (the track's example)? | "This segment has the clearest pain and data, and nobody builds for the worker's side. The parser works by persona: a garage persona is a vocabulary file, and the same parser handles it in a test." |
| How do you make money? | "Workers never pay to own their record. Pilots are funded by partners: unions, NGOs, CSR programmes. Later options: a pro tier for small businesses, and, only with the worker's consent, a proof-of-income record for lenders." |
| Why won't Wispr, Google or WhatsApp just do this? | "They build general voice input. This is a vertical record with read-back, payday maths, an employer summary, and trust built into each entry. The parts that matter are the domain and the distribution through employers." *(Guess: say it modestly; two judges invested in Wispr.)* |
| How did you use Wispr Flow? | *(Fill in with real numbers: words dictated, which parts were dictated (PRD, prompts, docs, code reviews), and one example where dictating changed the result.)* |
| Literacy: how does she know what was saved? | "Everything is spoken back. Each kind of entry has its own icon and colour, there is a tone for 'saved', and one big Yes / Change / Cancel." |
| Shared family phone? | "Edits keep their history, and deletes can be undone. An optional PIN is planned." |
| What would you cut? | "If we had to: the Test lab stays hidden from users, and the Echo Pod is an add-on. The core is speak → read-back → save → payday answer → share." |
| What did users tell you that changed the product? | "Our tester rated the first design 1/10, so we redesigned every screen around research on low-literacy users: a picture next to every word, a bottom bar, one tap for 'done'. They couldn't read Hindi, so English became the default, and replies now follow the language you speak." |
| What's next in 90 days? | "Native-speaker review of all six languages, offline voice (Piper and IndicConformer), and the 50-worker pilot with one partner, tracking: share of entries with no correction, days logged per week, and paydays settled with the summary." |

### 9.2 Questions from specific judges

| Judge | Likely question | Answer |
|---|---|---|
| Pratik Poddar | "What outcome changes for her?" | "She is paid the right amount, and can prove it, every month. Goal: 50% of pilot paydays settled using the summary." |
| Chandra (Moneycontrol) | "Are these personas real?" | "Sunita, Sharma ji and the others are illustrative, and our deck says so. [Real worker's first name] is real, and spoke to us with consent." |
| Dhruv Jain (Peak XV) | "How does it spread?" | "Each summary reaches an employer. Employers have other staff, and the summary carries a link. We grow along the relationship we serve, with a partner bringing the first users." |
| Gajendra Jangid | "Brand promise in one line?" | "मेरी आवाज़, मेरा रिकॉर्ड: my voice, my record." |
| Kaushik Srinivasan | "Is this 10x or 10% better than a notebook?" | "A notebook can't add up payday, can't speak to someone who can't read, can't be shared in the employer's language, and is lost with the bag. This takes about 10 seconds per entry, by voice, with proof." |
| Suhas Motwani | "Which community carries this?" | "Domestic workers' unions and resident welfare association groups. We start where workers already meet." |
| Kiran (Microsoft) | "How do you measure accuracy over time?" | "The Test lab logs each turn with consent: audio, engine, transcript, word error rate and whether the meaning matched. We can re-run the same clips through any engine. The offline benchmark used FLEURS clips with WER, CER and real-time factor on a real phone." |
| Amar Srivastava | "What's the activation moment?" | "Her first payday answer. That's why first use asks for one real house and gives her a sentence with that house's name in it." |

### 9.3 Things not to say

- "Works offline". Say "entries are saved on your phone", plus the offline voice facts above.
- "Accurate in six languages". Kannada, Tamil, Telugu and Marathi have had no native review.
- "Used by workers" or "validated", unless the interviews have happened.
- Any market figure that is not in the PRD's sources.

---

## 10. Top 10 things to do to win

1. **Collect and show Wispr Flow proof** for every member: screenshots, usage stats, a 20-second time-lapse. Add `docs/flow/` and one slide.
2. **Talk to 5–10 real domestic workers by Fri 11 Dec**, with consent. Record 50+ of their sentences in the Test lab. Put three real figures and one real quote in the pitch.
3. **Commit, merge and deploy** the six-language, redesigned, offline-voice build, so the live link and the privacy page match what you demo. Freeze a `finale-demo` APK on two phones.
4. **Rehearse the live demo 10 times on real phones in a noisy room:**
   - Best mode with the key on the device;
   - the physical Echo Pod;
   - airplane mode;
   - a written fallback for every step.
5. **Get a native Kannada speaker to check the Kannada replies**, then Tamil, Telugu and Marathi. Plan for a judge speaking Kannada on stage.
6. **Start the pitch with payday, not data entry:** "kitna hua?", then the WhatsApp summary arriving on a judge's phone.
7. **Let a judge speak to the app** in their own language, and show someone talking over the worker without it saving their numbers.
8. **Show the proof wall:** 30/30 parse, read-back before any money is saved, six languages, 297/297 checks, the IndicConformer and Piper benchmark on a real phone, ₹0 to ₹18 per worker per month. State each caveat.
9. **Update the deck and PITCH to match the app.** Add the benchmark and cost slides and the business-model slide (free for workers; partner-funded pilot; consent-based income record later). Record a demo video under 3 minutes as a backup.
10. **At the finale, build 2–3 small things on a second device:**
    - numbers spoken as words, plus Mithi clips, so the offline voice sounds natural;
    - Kannada fixes;
    - a live accuracy board.

    Record Flow use while building, stop coding an hour early, and rehearse the 3 minutes with a timer.

---

### Sources

- **Official pages and press:**
  - [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)
  - [ANI via The Wire](https://m.thewire.in/article/ptiprnews/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat)
  - [ANI](https://www.aninews.in/news/business/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat20261118161517/)
  - [StartupGrantsIndia](https://www.startupgrantsindia.com/scaler-wispr-flow-build-out-loud-hackathon)
  - [B Tecky](https://www.btecky.tech/blog/scaler-wispr-are-giving-away-30-lakh-india-runs-on-voice-hackathon-2026-build-win/)
  - [participant tracker (unofficial)](https://github.com/JannetEkka/DSProjects/issues/89)
- **Wispr Flow:**
  - [TechCrunch, May 2026](https://techcrunch.com/2026/05/09/voice-ai-in-india-is-hard.wispr-flow-is-betting-on-it-anyway/)
  - [Inc42](https://inc42.com/buzz/peak-xv-partners-together-fund-join-voice-ai-unicorn-wispr-flows-cap-table/)
  - [YourStory](https://yourstory.com/ai-story/funding-wispr-flow-280-million-push-ai-voice-technology)
- **Proxy rubrics:**
  - [WeMakeDevs × Wispr](https://www.wemakedevs.org/wispr)
  - [Product Space × Wispr](https://theproductspace.in/ai-hackathon-details)
- **Judges:** linked in each part of §2.
- **Our own evidence:** [decision-log.md](decision-log.md), [offline-voice-benchmark.md](../offline-voice-benchmark.md), [qa-results.json](../screens/v4/qa-results.json), [README](../../README.md), [PITCH](../../PITCH.md).
