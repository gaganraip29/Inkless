# How the voice assistant works, and how it stays reliable

Mera Hisaab should behave like a good personal assistant: it understands what she means in any of her
languages, remembers each person and their details, and answers from everything she has recorded. This note
covers how it is built, what failed in the field on 2026-12-11 and why, and the process that keeps a fixed
failure from coming back.

## 1. The design: the model understands, the app does the work

```
her words ──► speech to text (Sarvam saaras:v4) ──► the agent (Sarvam sarvam-105b-conversations, tool calls)
                                                          │  sees: her people with their FULL state, the entry on
                                                          │  screen, the last few turns, today's date
                                                          ▼
                                              actions (credit_given, add_person, ask_money…)
                                                          │
                     planSteps (src/lib/agent.ts): checks and corrections in code (names, direction of money)
                                                          ▼
                     the app's own dialogue (useConversation.ts): asks what is missing, reads back, saves on "yes"
                                                          ▼
                     answers are computed from her records in code; the model never invents a number
```

- **The model chooses; code computes.** The model turns a sentence into actions. Amounts, balances and saving
  are done by the app's own code, so a model mistake can't silently change money. Every entry is read back and
  needs her "yes".
- **Model choice.** `sarvam-105b-conversations` is Sarvam's model for real-time voice agents. `sarvam-105b` is its
  flagship for harder reasoning. `sarvam-m` has been retired and is no longer accepted by the API. Recent tool-calling
  work finds single-turn tool choice mostly solved; the failures are in multi-turn state. That matches what we saw
  on the vivo. So the gains come from what the model is shown and how the app keeps state, not from a bigger model.
- **Offline**, the same dialogue runs on rules (`src/lib/parser.ts`, `assistant.ts`, `creditRules.ts`,
  `addRequest`).

## 2. What failed on 2026-12-11, and the root causes

Recorded in Test lab, Kannada and Hindi, phone mic and Echo Pod:

| What happened | Root cause | Fix |
|---|---|---|
| "अभिषेक का एक रिकॉर्ड बनाओ" and later "ಅಭಿಷೇಕ್ … ಟೆನೆಂಟ್ ರೆಕಾರ್ಡ್" made two new people | The "already in your diary?" check compared spellings exactly; the name matcher already worked across scripts | `sameName` in `src/lib/services.ts` (any script, any spelling, "ji"): one identity per person |
| ₹5,000 udhaar recorded, then "ಅಭಿಷೇಕ್ದು ಎಷ್ಟಾಯ್ತು?" → "nothing to give" | "How much" about a person looked only at what *she* owes them, never at the credit book | The answer includes the person's udhaar (any script) in both the agent and the offline path; a tenant with udhaar gets both figures |
| "ಅಭಿಷೇಕ್ ಅವರು ತಿಂಗಳಿಗೆ 10,000 ಬಾಡಿಗೆ ಕೊಡಬೇಕು" → "already in your diary" | There was no way to change a person's details | `add_person` for someone already there is an **update** (rent / fee / pay, tenant), read back and saved on her yes |
| The app asked "how much a month?"; the answer came back as Hindi gibberish, then the app said "Namaste!" | (a) Language detection is unreliable on a 2-word answer; (b) "nothing to do" from the model was answered as a greeting even while a question was waiting | (a) An answer is heard in the conversation's language (Kannada, Tamil, Telugu, Marathi); (b) with a question waiting, the app asks it again |
| Full sentence with "10,000" while it waited for the amount: saved with ₹0 | The model's step was described without the amount, so it looked like a repeat of the entry on screen | The entry on screen is described with its kind and amount; a correction keeps the same draft |
| "Open it?" → "ತೆರಿ" → "not understood" | Offers only took names or "first / second"; anything else was "not understood" | "yes / kholo / ತೆರೆ…" opens it; anything longer is read as a new request |
| Offline replay: "नवीन का एक रिकॉर्ड बनाओ" → a person called "रिकॉर्ड बनाओ"; Kannada / Marathi / Tamil / Telugu "make a record" not understood | The "add a person" rule was off while a question was open, and it knew only Hindi / English | It now runs whenever the sentence isn't a plain answer, in all six languages; names get a Latin spelling plus the spoken one |
| Offline replay: "ನವೀನ್ದು ಎಷ್ಟಾಯ್ತು?" → "Whose account?"; "Naveen ka kitna hua?" → today's job payments | The credit book's names weren't matched across scripts or with endings ("-ದು") | `personIn` finds the person in any script with endings; the answer is the person's full position |
| Offline replay: "Prakash ko mujhe 5000 dena hai" (Prakash a workplace) → she owes Prakash | The credit rule skipped workplaces; the general rule saw "dena hai" and recorded her debt | "X ko mujhe N dena hai" is never recorded as her debt; it goes to the credit book |
| Offline replay: "baad mein" answering "how much a month?" → pause | "baad mein" is also the pause command | While the app waits for an amount, it is the answer "later" |
| "1,00,000" read as ₹1 | Only Western grouping (100,000) was understood | Indian grouping (1,00,000; 10,00,000) too |
| (earlier) "Rushikesh ko muje 2000 aur dena hai" → she owes him | Speech-to-text dropped "muje"; the read-back "Rushikesh ko ₹2000 dena hai" didn't say who pays | The read-back says who pays ("Aapko Rushikesh ko…"), so "haan" can't confirm the wrong direction |

## 3. The process: a fixed failure never comes back

These are common practices from teams running AI agents in production (sources below):

1. **Every turn is recorded** (Test lab: what was heard, what the app did, what it said, and the audio). Field
   testing runs with test mode on.
2. **Every new failure gets a root cause**, not a one-off patch. A root cause gets **one test** however many
   sentences showed it.
3. **Three layers of tests**:
   - **Unit tests** (`npx vitest run`): the code that turns actions into steps, names, direction and replies.
     Today's root causes are in `src/lib/agent.test.ts` ("field failures 2026-12-11").
   - **Model evaluation set** (`src/lib/agentEval.ts`, run with `src/lib/agent.live.test.ts`): sentences → the
     right tool and fields. It includes today's sentences.
   - **Whole conversations on the phone** (`python scripts/app_check.py --scenarios`, demo diary only):
     `scripts/agent_scenarios.txt` replays real multi-turn failures (ask → answer → correct → ask how much).
     `--no-model` runs the offline rules with no Sarvam calls. On 2026-12-11: 8/17 before the fixes, 18/18 after.
4. **Before every demo or release**: unit tests + `--agent` + `--scenarios` on the phone. Nothing ships with a
   failing case.
5. **Field report**: `scripts/field_report.py` turns Test lab recordings into accuracy numbers. The worst turns
   become the next test cases.

## 4. Version 2 (2026-12-11 evening): the assistant thinks over her whole diary

**What failed.** Abhishek pays ₹4,000 rent. With ₹2,800 left, he paid ₹3,000. Then she asked "अभिषेक ने मुझे
एक्स्ट्रा कुछ दिया क्या?" and heard "Aaj abhi kuch nahi likha". She explained ("पर अभिषेक का तो 2800 ही बाकी
था, पर उसने मुझे 3000 दिया ना") and the app offered to write a new ₹3,000 udhaar. Root causes:

1. **The model could not see her records.** It saw names and one total per person, so any question beyond the
   fixed list ("did he pay extra?", "when did he last pay?", "who has not paid?") had nowhere to go. The question
   fell into "what was written today", which only looked at work days.
2. **Every sentence had to become an action.** There was no way to answer a remark or a doubt, so her
   explanation was forced into a new entry.
3. **Nothing stopped the same money being written twice**, and the read-back did not compare a payment with what
   was due.

**The design now.**

```
her sentence ─► facts sheet (src/lib/facts.ts): the people she names (any script) in full, everyone else in
               one line; every payment with its date; rent / salary due, paid, still due or EXTRA; "before the
               latest payment, ₹2,800 was due"; udhaar; what she owes; the last week's records by day; month totals
             ─► the model (sarvam-105b-conversations) with the facts, the conversation and her language
             ─► answer (a new action): a short reply in her language + Hinglish + English, from the facts
                 or a record action, as before (read back, saved only on her yes)
             ─► the app's checks (src/lib/decide.ts, useConversation.ts):
                 · every amount in an answer must be in the facts or her sentence (or the sum / difference of two);
                   otherwise the app's own computed answer is said instead
                 · a sentence that TELLS new money (an amount, not a question, not today's money, not the balance
                   the diary already shows) is never answered: the model is asked again with only the money tools
                 · the same money for the same person already written today: "Dhyaan dein: … aaj pehle hi likhe
                   hue hain" before the read-back
                 · a tenant's / workplace's payment is read back against what was due: "₹2,800 baaki tha, to
                   ₹200 zyada mile — likh doon?" / "₹800 abhi baaki rahega"
```

**Why this design (research).**
- *Retrieval for a small, exact diary.* Vector RAG returns similar text passages. That suits documents, but not exact
  amounts. For structured data, the work is to retrieve the right rows and do the sums in code, then let the
  model read them ([TAG: Text2SQL is not enough](https://arxiv.org/abs/2408.14717),
  [RAG and beyond, survey](https://arxiv.org/abs/2409.14924)). Her diary is small, so the rows for the people she
  names, plus one line for everyone else, fit easily in the model's 32K context. No search index is needed.
- *Keep the context focused.* Too much loosely related context makes models invent details
  ([text-to-SQL survey](https://arxiv.org/abs/2410.01066)). Hence full detail only for the people in her sentence.
- *Check numbers in code, not by trusting the model.* Each amount is checked against the computed facts, which is
  the same idea as checking a generated query by running it.
- *New entry, correction, or talk about an old one.* Voice assistants have to tell these apart. Research labels
  pairs of turns as new command / correction ([SAIF](https://pmc.ncbi.nlm.nih.gov/articles/PMC7582502/)), and
  LLM banking assistants mark corrections explicitly ([multimodal GUI for LLM assistants](https://arxiv.org/abs/2510.06223)).
  Here, "already written today", "the balance the diary shows" and "a question or tag (na?)" decide it in code.
- *The model.* `sarvam-105b-conversations` is built for voice agents and has no thinking delay (median 0.75 s in
  our runs). `sarvam-105b` reasons but is slower ([Sarvam docs](https://docs.sarvam.ai/api-reference-docs/getting-started/models/sarvam-105b)),
  so the sums are done in the facts sheet instead of by the model.

**How it is tested.** `src/lib/agentEval.ts` has the field diary (FIELD_DIARY: Abhishek, Rushikesh) and a fuller
one (EVAL_DIARY), with 33 surprise questions and remarks (THINK) and 41 record sentences (EVAL) in six languages.
`python scripts/app_check.py --think` runs them on the phone against the real model (sample diaries, not hers).
That's about 75 calls, roughly ₹3. `--think "word|word"` runs only the matching ones.
- First run: 68/74, and all 14 sentences of the field conversation were right.
- Errors the run found and fixed:
  - stating a balance was argued with ("No, Suresh owes you nothing") instead of written;
  - a re-plan picked "add person" or "WhatsApp" (re-plans now offer only the money tools);
  - a test expected the wrong number.
- Unit tests: `facts.test.ts`, `think.test.ts`, `decide.test.ts`.

**Known limits.**
- Sarvam's latency is spiky: single calls varied from 0.5 to 7 s on the same evening. After 9 s the offline
  rules answer instead.
- The number check can't catch a correct number attached to the wrong fact. The narrow facts sheet and the tests
  are the defence there.
- Model replies in Kannada, Tamil, Telugu and Marathi need a native speaker's review.

## 5. Next steps

- **Run `--think` after every prompt change** and grow it with each new field failure, in all six languages.
- **Offline rules**: "aaj kya likha" without the model still lists only work days. Add payments, udhaar and
  expenses.
- **Carry extra rent forward** (₹200 extra this month counted in next month's rent) if landlords want it. Today it
  is reported as "₹200 extra" in the month it was paid.

- **Run the evaluation set against the live model after each prompt change**, and keep it at 50–200 cases per
  flow (credit, rent/fees, work days, questions), in all six languages, built from real recordings.
- **Name pronunciation hints**: send the diary's names (all scripts) to Sarvam as key terms. This is already done
  for speech-to-text; check that the Kannada and Tamil spellings are included.
- **Measure**: from field recordings, the share of turns where the app did the right thing first time, by
  language. That is the number to improve, and the one for the pitch.

## Sources

- Sarvam model docs: [sarvam-105b](https://docs.sarvam.ai/api/models/sarvam-105b), [changelog (sarvam-m retired)](https://docs.sarvam.ai/changelog/2026/6/5.md), [Sarvam 30B and 105B](https://sarvam.ai/blogs/sarvam-30b-105b)
- Production failures into regression cases: [LangChain forum](https://forum.langchain.com/t/what-should-become-an-evaluation-case-after-an-agent-failure/4963.md), [LLM evals in 2026, field guide](https://dev.to/lamingsrb/llm-evals-in-2026-a-practitioners-field-guide-26if), [Splunk: tool calling and planning](https://www.splunk.com/en_us/blog/artificial-intelligence/agent-evaluation-tool-calling-planning.html), [four-layer eval stack](https://dev.to/nikhil_pareek_13/tool-call-accuracy-is-lying-to-you-a-four-layer-eval-stack-for-agents-523p)
- Matching across Indian scripts by transliterating to one script: [Google Maps transliteration](https://research.google/blog/improving-indian-language-transliterations-in-google-maps/), [IIIT Hyderabad multilingual keyword spotting](https://cdn.iiit.ac.in/cdn/cvit.iiit.ac.in/images/ConferencePapers/2025/MultilingualKWS.pdf)
