# Matching sound to words: what "frequency matching" can do for Mera Hisaab

*Research note, 11 December 2026.*

This started as "can we use silent speech, like Telepath?". The team then made the question clearer: can we
**identify words by matching their frequency pattern**, the way the Telepath picture suggests, and what would that
improve? This note answers that question.

- Telepath and silent speech get a short section (§1) and an appendix, for questions at the pitch.
- Everything marked *our test* was measured on this PC (§3). Everything else has a source with a date (§9).
- "Unknown" means no source gives the number.

---

## Summary

- **What Telepath shows.** Telepath is made by Beyond Human Labs, San Francisco, and launched on 10 Dec 2026.
  - It is a clip-on for glasses. It sends out radio waves and reads the *movement* of silently mouthed lips.
  - Its "representation in radio frequency" is a picture of that radio signal. A machine-learning model turns
    the picture into words.
  - Price: a $99 deposit towards $350. First units are expected in Q3 2027, and only if the FCC authorises it.
  - There are no accuracy figures and it is English only. Its own site says "today the vocabulary is limited".
- **Our app already does the sound version of this.** Every speech recogniser, Sarvam included, first turns sound
  into a frequency picture: which pitches are loud, moment by moment (a *spectrogram*). A neural network then
  matches that picture to words. So "match the frequency to identify the word" is already how the pipeline
  works. The new part would be **a matcher of our own, for the few words that matter most**.
- **Replacing Sarvam with our own frequency matching would make the app worse.** Matching stored frequency
  patterns works for a **short, fixed list of words from one known person**. It cannot follow open sentences,
  new names, other speakers or code-mixed talk. In our benchmark Sarvam got only 2.2% of Hindi words wrong on
  real speech (`docs/offline-voice-benchmark.md`).
- **Our test.** 720 synthetic Hindi clips, 20 diary words, quiet plus 6 noise conditions, all offline (§3).
  - **In quiet,** her own stored frequency patterns identified the word **98% of the time from one take, and
    100% from three**. Off-the-shelf offline recognisers got 34–65% on the same single words.
  - **In noise,** the plain method fell to 12–44%. Almost all of that drop is from not finding *where the word
    is*. When it was told the word's start and end, 3 takes reached **86% on all 20 words** in loud Hindi babble,
    and **97–100% on yes/no even with noise as loud as her voice**.
  - **Limiting the choice to what fits the moment** helps general recognisers too: IndicConformer snapped to
    haan/nahi scored 97% in quiet and in babble at 10 dB.
  - **What this means:** the matching works. The part to build is a reliable "she is speaking now" signal.
- **Recommendation: augment, don't replace.** Sarvam keeps the open sentences. A small on-device matcher handles
  the moments where the app already knows which few words can come next. Ranked ideas (§6):
  1. **Paisa pakka**: a second, independent check on every amount. Sarvam's new word timings (26 Nov 2026) tell
     us where the amount was said. A local matcher re-hears just those words. If the two disagree, the app asks
     "saat ya saath?" instead of a plain "sahi hai?".
  2. **Turant haan**: "haan / nahi / dobara" answered on the phone in milliseconds, offline, in any language or
     mix she speaks.
  3. **Meri awaaz**: the app acts only on *her* voice, not the employer's, the TV's or a passer-by's. It also
     knows *when* she is speaking, which is what keeps ideas 1, 2 and 4 accurate in noise.
  4. **Naam pehchaan**: her own recording of each person's name, to pick the right person when the text is
     garbled.
  5. **Pod samjhe**: the same small matcher running on the pod's own chip.
- **Build first:** ideas 2 and 1, in phone code only. No new hardware, no firmware change, about ₹0.
  1. Week 1: record 5 real voices and repeat this test (§8).
  2. Week 2: add the matcher to Test lab and measure it.
- **Real vs hype:** see §8.

---

## 1. Telepath, and what "frequency" means in its picture

| | Telepath (gettelepath.com) |
|---|---|
| Maker | Beyond Human Labs, Inc., San Francisco. One founder is named Ayush. Funding unknown |
| What it senses | Lip and mouth movement while words are mouthed without sound, using radio waves. "No camera. No microphone." |
| Form | A sleeve that clips onto the arm of glasses you already own |
| The four steps on its site | (1) you mouth it, (2) "representation in radio frequency", (3) "machine learning breaks it into tokens", (4) it types the words |
| Accuracy, latency, battery | Not published |
| Languages | English only. Vocabulary "limited" today. It promises "all of English" by shipping |
| Set-up | A "short calibration". Details not given |
| Price and status | $99 refundable deposit towards $350. First units "estimated Q3 2027". Ships only after FCC authorisation, which it does not yet have |

**Where Telepath sits.** It is one of several radio-based "silent speech" products announced in the same weeks.
None has published independent accuracy figures yet.

| Product | Status |
|---|---|
| Tacit | $499 headphones. Closed beta since about 1 Dec 2026, ships in autumn 2027. Has raised $93.5 million |
| Subvocal | Y Combinator F26. $499 glasses, Q1 2027. Claims over 200 words per minute |
| AlterEgo (MIT spin-out) | Demonstrated in Sep 2025. Reported "90% accurate" after per-user training |
| Q.ai (Israel) | Bought by Apple in Jan 2026. The price was reported at about $2 billion (one outlet said $1.6 billion). Optical sensing of facial micro-movements |

**A detail that matters at this hackathon.** Wispr, whose Flow dictation app the hackathon is about, was founded
in 2021 to build a silent-speech wearable. After about three years it moved to the software layer it had built,
which became Flow. By its own account, the AI of the time was not good enough for the wearable.

**What "frequency" means for us.**

- Telepath's frequency picture is **radio** bouncing off the lips.
- Ours is **sound**: the pod's microphones already capture it.

The machine-learning step is the same idea in both: a frequency-over-time picture goes in, and words come out.
That is why the right question for us is not "should we add radio?" but "**where should our own matching of
sound patterns sit next to Sarvam?**".

---

## 2. How matching sound frequencies to words works

```
 her voice ──► microphone ──► frequency picture ──────────► pattern features ──► matcher ──► "paanch"
              (pod / phone)   (spectrogram: which pitches    (MFCC: 13 numbers   (compare with
                               are loud, every 10 ms)          per 10 ms)          stored patterns,
                                                                                   or a neural network)
```

There have been three generations of this idea.

1. **Stored patterns (1950s–1980s).**
   - Bell Labs' *Audrey* (1952) recognised the ten digits from their frequency peaks (formants). Secondary
     sources report about 97% accuracy, but only for the voice it was tuned to.
   - IBM's *Shoebox* (1962) knew 16 words using three frequency bands.
   - Later systems stretched a stored example in time to line up with a new one: *dynamic time warping* (DTW),
     so a slow "paanch" still matches a fast one.
   - This works for one known voice and a short word list.
2. **Statistical models (1980s–2010s).** These learned, from many people, how each sound unit tends to look.
   The word list could grow, and anyone could use the system.
3. **Neural networks (today).** Sarvam saaras:v4, IndicConformer and Whisper learn the whole mapping from
   thousands of hours of speech. They handle any sentence and anyone's voice. They are large and need a lot of
   data in each language.

**Why plain frequency matching struggles with words:**

- **A word never sounds the same twice.** Speed, pitch, tiredness and distance from the mic all change it.
- **People sound different.** Each person's voice has its own pitch and resonances, so one woman's "saat" is a
  different pattern from another's.
- **Noise adds its own frequencies on top.** Clatter, the pressure-cooker hiss and a TV are all in the same
  picture as her voice.
- **Hindi numbers are hard.** Nearly every number from 1 to 99 is its own irregular word (Wikipedia, *Hindustani
  numerals*). Some differ by a single sound: saat (7) and saath (60). Short ones like do (2) and nau (9) are easy
  to lose in noise.
- **Shazam-style "fingerprints" are the wrong tool.** Shazam matches peaks in the frequency picture against the
  *same recording*: the song on the radio is the song in its database (Wang 2003). A word spoken again is never
  the same recording.

### The approaches compared

| Approach | Example | Words it knows | Who it works for | Set-up data | Size | Can run on | Published accuracy | Ready? |
|---|---|---|---|---|---|---|---|---|
| **Stored patterns (MFCC + DTW)** | Audrey, Shoebox; *our test A1–A3* | 10–50 fixed words | one enrolled person, in any language | 1–3 takes per word | ~30 KB for 20 words (our estimate) | pod or phone | ~97% on digits for its own speaker (Audrey, secondary sources); our test: see §3 | yes, decades old |
| **Tiny keyword network** | Google *micro_speech* ("yes" / "no") on the Arduino Nano 33 BLE Sense, which has the **same nRF52840 chip as our pod**; *Hello Edge* DS-CNN | 2–12 fixed words | everyone | thousands of recordings per word | ~18–70 KB | pod | 95.4% on 12 English commands (Hello Edge, 2017) | English yes; no ready Hindi model found |
| **Few-shot keyword spotting** | Mazumder et al. 2021 | any word, from 5 examples | most people | 5 takes per new word, plus a model pre-trained on many languages | small | phone; pod possible | 87.4% accuracy with 4.3% false alarms, 440 words in 22 languages | research code |
| **Limited-word recogniser** | Vosk small Hindi with a word list; *our test C, C\** | any word in its dictionary, chosen for each moment | everyone | none | 42 MB | phone | our test: see §3 | yes (Apache-2.0) |
| **Full offline speech-to-text** | IndicConformer 600M; *our test D* | open | everyone | none | 659 MB per language | phone | 10.2% of Hindi words wrong on FLEURS (our benchmark) | yes (MIT) |
| **Cloud speech-to-text with hint words** | Sarvam saaras:v4 + `keyterms` (up to 50, **the app already sends her diary's names**) | open, nudged towards her names | everyone | none | online; ₹0.49 per minute | cloud | 2.2% of Hindi words wrong (our benchmark, 10 clips) | in the app now |
| **Voice matching (who is speaking)** | Google Personal VAD (130K parameters), VoiceFilter-Lite (2.2 MB), ECAPA speaker embeddings | none: it tells *who*, not *what* | one enrolled person | 10–30 s of her voice | 0.1–20 MB | phone; Personal VAD possibly pod | VoiceFilter-Lite: 25.1% fewer word errors on overlapping speech. Speaker checks: about 1% error on long clips, over 10% on 1-second clips | Google research built for on-device use; open models exist |
| **Own voice from two mics** | Hearing aids: the mic nearer the mouth is louder for the wearer's own voice | none: it tells *wearer or not* | the wearer | none | trivial | pod | patent examples: 2.5 dB (low pitches) to 7.5 dB (3–4 kHz) louder at the nearer mic | mature in hearing aids; untested on our pod |
| **Audio fingerprinting** | Shazam | identical recordings only | — | — | — | — | — | not usable for words |

---

## 3. Our test: matching the diary's 20 most important words

**What we tested.**

- **Words:** 20 diary words: haan, nahi, 15 number words from ek to hazaar, and three names (Sunita, Sharma ji,
  Rekha). Two pairs sound alike on purpose: saat (7) / saath (60), and do (2) / nau (9).
- **Voices:** six offline Hindi voices stand in for six people: Piper ×3, Kokoro ×2 and Meta MMS. Each said each
  word six times, at different speeds and slightly different pitch.
- **Set-up:** takes 0–2 were recorded in quiet. Takes 3–5 are the test.
- **Conditions:** quiet, and two noises at 10, 5 and 0 dB.
  - *Hindi babble*: four real people from FLEURS talking at once.
  - *Kitchen*: generated fan hum plus utensil clatter.
  - "0 dB" means the noise is as loud as her voice.
- **Size:** 360 test clips per condition, 2,520 in all. That is 36 yes/no clips, 270 number clips and 54 name
  clips per condition.
- **Tools:** everything ran offline on this PC, at no cost. Scripts, method and limits are in
  `research/silent-speech/freq-match/`, and every table is in its `RESULTS.md`.

| Method | What it is |
|---|---|
| A1 / A2 | Her own stored patterns (MFCC + DTW): 1 or 3 takes of each word |
| A2o | A2, told where the word starts and ends. It stands for a perfect "she is speaking now" signal, so it is a best case |
| A3 | Patterns from the five *other* voices: nobody records anything |
| C / C\* | Vosk small Hindi (42 MB), allowed to answer only with the 20 words (C), or only with the words that fit the moment (C\*) |
| D / E | IndicConformer 600M, the best open offline model in our benchmark: free text (D), or its text snapped to the nearest allowed word (E) |

**All 20 words possible (share right; chance = 5%)**

| Method | quiet | babble 10 dB | babble 5 dB | babble 0 dB | kitchen 10 dB | kitchen 5 dB | kitchen 0 dB |
|---|---|---|---|---|---|---|---|
| A1 her patterns, 1 take | 98% | 30% | 18% | 12% | 44% | 25% | 16% |
| A2 her patterns, 3 takes | **100%** | 30% | 18% | 13% | 43% | 26% | 16% |
| **A2o, told where the word is** | **100%** | **94%** | **86%** | **78%** | **90%** | **86%** | **78%** |
| A3 other people's patterns | 67% | 16% | 11% | 9% | 15% | 14% | 12% |
| C Vosk, 20-word list | 65% | 39% | 21% | 9% | 47% | 37% | 16% |
| D IndicConformer, free | 45% | 37% | 16% | 5% | 31% | 22% | 14% |
| E IndicConformer, snapped | 64% | 55% | 32% | 11% | 48% | 37% | 28% |

**Only the words that fit the moment**

| Method | "Sahi hai?" (yes / no; chance 50%): quiet · babble 5 dB · kitchen 5 dB · babble 0 dB | "Kitne rupaye?" (15 number words; chance 7%): quiet · babble 5 dB · kitchen 5 dB · babble 0 dB |
|---|---|---|
| A2 her patterns, 3 takes | 100% · 69% · 64% · 67% | 100% · 28% · 31% · 16% |
| **A2o, told where the word is** | **100% · 97% · 100% · 100%** | **100% · 89% · 84% · 76%** |
| C\* Vosk, only these words | 81% · 36% · 64% · 8% | 61% · 12% · 30% · 4% |
| E IndicConformer, snapped to these words | 97% · 75% · 92% · 50% | 58% · 26% · 31% · 7% |

**What it shows**

1. **In quiet, her own patterns are nearly perfect.**
   - One take per word gave 98%. Three gave 100%: every word, all six voices.
   - The off-the-shelf offline recognisers manage 34–65% on the same single words. They are built for sentences,
     and a lone "saat" with no context is hard for them. For example, Vosk wrote "शायद" (shayad) for "saat",
     and IndicConformer wrote "इसाद".
2. **Patterns are personal.** Other people's patterns got only 67% in quiet. Her short set-up is what makes this
   work. A bonus: her patterns do not care which language she speaks.
3. **Noise breaks *finding* the word, not *matching* it.**
   - Without help, the matcher took noise for part of the word, and most mistakes became "Sharma ji", the longest
     stored pattern: 18% right in babble at 5 dB.
   - Told where the word was, the same patterns got 86%. Yes / no stayed at 97–100% even at 0 dB.
   - **So the key part to build is a "she is speaking now" signal.** Candidates are the pod's button, the
     pod's listening window after "Sahi hai?", or own-voice detection from the pod's two mics (idea 3).
4. **Limiting the choice is the cheapest big win for general recognisers.** IndicConformer snapped to haan / nahi
   got 97% in quiet and 92% in kitchen noise at 5 dB, against 78% and 72% for its free text.
5. **Close pairs stay risky.**
   - Even with known word boundaries, the most common mistake was saath (60) heard as saat (7).
   - With 3 takes and known word boundaries, 1 "nahi" in 216 noisy clips was taken as "haan".
   - So keep the safety margin and the spoken read-back (§6).
6. **It is fast.** One pattern comparison took 0.5 ms in Python on this PC, so 20 words × 3 takes is about 30 ms.
   Vosk took 0.19 s per clip on one core. IndicConformer ran at 0.19 s per second of audio (8 threads). Sarvam
   took 2.6–3.4 s per clip in our benchmark.

**Limits.**

- The voices are synthetic, the noise is mixed in digitally, and the words are spoken alone.
- The yes/no table has only 36 clips per condition, so one mistake moves it by about 3 points.
- "Told where the word is" uses the clean clip, so it is the best case for any real detector.
- Sarvam was not run.
- Real voices will score lower. Re-testing with real voices is step 1 of the plan.

---

## 4. Fit for our users

| What she needs | Does word matching help? |
|---|---|
| **Amounts right** (the money risk) | **Yes, as a second check.** A matcher that knows only number words, run on just the seconds where Sarvam heard the amount, is an independent opinion. When the two disagree, the app asks about that number only. |
| **Noisy kitchen or market** | **Yes, once the app knows when she is speaking.** Her own patterns, told where the word is, kept yes / no at 97–100% and amounts at 84–89% in noise at 5 dB. Without that, yes / no fell to 64–69% and amounts to 28–31% (§3). Limiting the choice to the moment's words also helps general recognisers. |
| **Privacy from the employer** | **Some.** Yes/no and amount checks can stay on her phone and need no internet. She still has to speak aloud. Whispering is no fix: Google's cloud recogniser got 44.7% of words wrong on whispered English (WESPER, 2023). Truly silent input needs silent-speech hardware: ~2027 at the earliest, English first, $350–$499. |
| **Names** | **Yes.** Sarvam is already nudged towards her names (`keyterms`). Her own recording of each name adds a check Sarvam cannot make: it knows how *she* says "Sharma ji". |
| **Mixing languages** | **Yes, for her own stored patterns.** They match *her* sound, whatever language it is: "haan", "ho", "houdu", "aamaa", "avunu" and "yes" are all just her patterns. Off-the-shelf recognisers need a model for each language. |
| **Speed** | **Yes.** Sarvam took 2.6–3.4 s per clip in our benchmark. A local match takes milliseconds (§3), so "haan" can save at once. |
| **No internet** | **Yes.** Yes/no and amounts keep working offline. Offline today uses the phone's recogniser plus rules. |
| **Cost** | **Small.** Each local "haan" saves one Sarvam call. Sarvam bills per second at ₹0.49 a minute, so a 2-second "haan" costs about ₹0.02. The gain is speed and working offline, not money. |
| **Cannot read or type** | Unchanged. Voice stays the input, and the read-back stays spoken. |

---

## 5. Replace or augment?

**Augment.** Our own matcher can't replace Sarvam for open sentences, and §3 shows why: open offline recognition
of single words is weak even in quiet. What it can do is take over the **narrow moments** where the app already
knows what may come next:

- "Sahi hai?" → haan / nahi / dobara.
- "Kitne rupaye?" → number words.
- "Kiska?" → the diary's names.

It also gives a **second opinion** on the amount.

```
                    ┌─────────────────────────── NEW, on the phone (later on the pod) ───────────────────────┐
 pod / phone mic ──►│ is it her voice? (3) ── the app is waiting for yes/no? ──► haan/nahi matcher (2) ──► save│
                    └───────────────┬────────────────────────────────────────────────────────────────────────┘
                                    │ open sentence
                                    ▼
                    Sarvam speech-to-text (keyterms = her names, word timings) ──► agent ──► app code
                                    │ the words that carried the amount, with their start / end times
                                    ▼
                    number-word matcher on just that audio (1) ── agrees? ── yes ─► normal read-back
                                                                └─ no ──► "saat ya saath?"
```

| When | What is realistic |
|---|---|
| **Hackathon (finale 13 Dec, 24 hours)** | Show the problem and this test's numbers, and the plan below. A live "Turant haan" demo in Test lab is possible but risky inside 24 hours. Pitch it as the next step, not as a feature. |
| **Pilot (1–3 months)** | Ideas 1–3 in phone code. Real-voice test sets in the six languages. Measure the rate of wrong amounts saved, before and after. |
| **Later (6–12 months)** | Idea 5 on the pod chip. A small multi-speaker Hindi keyword network trained on recordings from consenting pilot users. |
| **Years** | Silent input (radio, EMG, camera). Watch Tacit, Telepath and Subvocal. Revisit when one publishes independent accuracy figures and supports an Indian language. |

---

## 6. Ideas, ranked by impact × feasibility

| # | Idea | What it improves | Impact (1–5) | Feasibility (1–5) | Score |
|---|---|---|---|---|---|
| 1 | **Paisa pakka**: a second check on every amount | wrong amounts saved | 5 | 4 | **20** |
| 2 | **Turant haan**: instant, offline yes / no in her own voice | speed, offline, any language | 4 | 5 | **20** |
| 3 | **Meri awaaz**: act only on her voice, and know *when* she speaks | noise, privacy, wrong actions; makes 1, 2 and 4 work in noise (§3, finding 3) | 5 | 3 | 15 |
| 4 | **Naam pehchaan**: her own recording of each name | the right person | 3 | 4 | 12 |
| 5 | **Pod samjhe**: the matcher on the pod's chip | works without the phone app awake; pitch value | 3 | 2 | 6 |

Ideas 1, 2 and 4 share one small piece of code: a word matcher on the phone. Build it once. Idea 3 is
what keeps them accurate in noise: §3 shows the matching holds up once the app knows where her word is.

### Idea 1. Paisa pakka: a second, independent check on every amount

- **How it works.**
  1. When Sarvam turns her sentence into text, the app also asks for **word timings**
     (`timestamp_granularity=word`). This works on saaras:v4 since 26 Nov 2026, through the REST and batch
     endpoints.
  2. The app already knows which words gave the amount. It cuts out just those 0.5–2 seconds of audio.
  3. A **number-only matcher on the phone** hears that audio again and writes down the number it heard. It
     can be:
     - Vosk limited to number words (C\* in §3);
     - or her own number patterns (A2);
     - or IndicConformer, where its language is already downloaded.
  4. If the two numbers agree, the read-back is the usual one. If they disagree, the app asks about the number
     only, saying both options and showing them in big digits: "Saat sau ya saath sau?".
  5. Without word timings (the streaming path), the matcher runs on the whole sentence. It is limited to number
     words, and every other word counts as unknown. Its number sequence is then compared with Sarvam's.
- **Parts and cost:** ₹0. No hardware change.
- **Changes:**
  - **Server:** none on the REST path, because `supabase/functions/sarvam` forwards the form unchanged. The live
    WebSocket path (`sarvam-rt`) has no word timings in Sarvam's docs, so it uses the whole-sentence variant
    (step 5).
  - **App:**
    - the Vosk Android library (Apache-2.0);
    - the Hindi small model (42 MB), downloaded when she turns the check on;
    - about 150 lines to cut the audio and compare the two numbers;
    - one new read-back phrase in each language.
  - **Firmware:** none.
- **Data:** none to start, because the matcher works for anyone.
- **Privacy (DPDP):** the audio already goes to Sarvam today. The check runs on the phone, so no new data leaves
  it.
- **Two-week prototype:**
  - **Week 1: build a real test set.**
    - 5 consenting adults (team and volunteers) each speak 40 amount sentences into the pod.
    - The sentences use the risky pairs: 7 / 60 / 70, 2 / 9, 40 / 45, 1,000 / 10,000, "dhai sau" / "dedh sau".
    - Record half in a real kitchen (exhaust fan, pressure cooker, tap) and half near a TV or in a market.
    - Run Sarvam: about 200 clips × 5 s ≈ 17 minutes of audio ≈ ₹8. Run the local matcher on the same clips.
  - **Week 2: build it into Test lab** behind a switch, and replay the clips with `scripts/app_check.py`.
  - **Measure:**
    - Sarvam's amount accuracy alone.
    - How often the two numbers disagree.
    - Of the disagreements, how many were real Sarvam mistakes (caught) and how many were needless extra
      questions.
  - **Proposed bar:** at least half of Sarvam's wrong amounts are caught, with no more than 1 extra question per
    20 entries.

### Idea 2. Turant haan: instant, offline yes / no in her own voice

- **How it works.**
  - **Set-up, about 30 seconds.** She says her words for yes, no and "say again" three times each, into the pod
    or the phone. The app keeps their frequency patterns.
  - **In use.** When the app asks "Sahi hai?", the next 2 seconds of audio are matched on the phone against only
    those patterns, plus a "none of these" threshold.
    - A clear match acts at once.
    - Anything unsure goes to Sarvam, exactly as today.
  - **Any language.** The patterns are *hers*, so "haan", "ho", "houdu", "aamaa", "avunu" and "yes" all work,
    mixed or not.
  - **Without set-up, or when the room is loud,** the fallback is a general recogniser's text snapped to the
    allowed words. That was E in §3: 97% in quiet and 92% in kitchen noise at 5 dB. Online this means Sarvam's
    text; offline, IndicConformer where it is installed.
  - **Where the word is.** The pod's listening window after "Sahi hai?" gives a first boundary. A trimmed,
    louder-than-background stretch inside it is the word. Idea 3 makes this reliable in babble.
- **Safety rule.** Taking a "nahi" as a "haan" saves a wrong entry. So the match must be clearly better than the
  second-best word by a set margin. When it is not, the app asks Sarvam, and the spoken read-back stays.
- **Parts and cost:** ₹0.
- **Changes:**
  - **App:**
    - a word matcher (frequency patterns + DTW, about 200 lines);
    - a set-up screen;
    - patterns stored on the phone only.
  - **Firmware:** none. The pod already listens on its own after "Sahi hai?" (firmware README).
- **Data:** her 3 takes of each word.
- **Privacy (DPDP):**
  - The stored patterns are a sample of her voice.
  - Keep them on the phone, never upload them, and delete them with her account or when she asks.
  - The consent screen says what they are for.
- **Two-week prototype:**
  - **Week 1:**
    - 5 people × 4 words × 10 takes, in quiet and in a kitchen.
    - Repeat the §3 test on these real voices: `research/silent-speech/freq-match/`, with templates from takes
      1–3.
  - **Week 2:** wire it into Test lab and log every local decision next to what Sarvam heard.
  - **Measure:**
    - the share of yes/no turns handled locally;
    - wrong local decisions;
    - time from the end of "haan" to "saved". Today that includes Sarvam's wait of 2.6–3.4 s per clip, from
      the benchmark.
  - **Proposed bar:**
    - 0 wrong saves in 200 tries;
    - at least 80% of yes/no turns handled locally in a kitchen;
    - under 0.5 s to save.

### Idea 3. Meri awaaz: the app acts only on her voice

- **How it works. Two layers.**
  - **On the phone, now:**
    - A small speaker-matching model checks whether a recording sounds like her. She enrols with 20–30 s of
      any speech.
    - Open models of this kind exist, and sherpa-onnx, already used in our benchmark, can run them.
    - If a clip is clearly *not* her, the app does nothing and says so: "Aapki awaaz nahi lagi, phir se
      boliye?". That covers the employer talking, a TV, or a child playing with the pod.
    - Speaker checks are unreliable on 1-second clips (over 10% errors in recent papers). So use it only on
      clips of 2–3 s or more, and only to *flag*, never to silently drop her words.
  - **On the pod, later:**
    - Hearing aids tell the wearer's own voice from others because the mic nearer the mouth hears it louder.
    - Our pod has two mics, but the firmware **averages them into one channel before sending**
      (`0.5*(l+r)` in `processMicBuffer`, `firmware/echo_pod/echo_pod.ino`). The phone cannot compare them today.
    - A firmware change would send the level difference between MIC-A and MIC-B with each audio packet.
    - Whether this works depends on the pod's shape. If both mics are the same distance from her mouth, there
      is no difference to measure. Check the mic layout before coding anything.
- **Parts and cost:**
  - ₹0 for the phone layer.
  - ₹0 for the firmware change, if the mic layout gives a usable difference.
- **Changes:**
  - **App:** a speaker model (a few MB), an enrolment step, and a "not her voice" reply.
  - **Firmware (layer 2):** per-buffer MIC-A / MIC-B levels sent to the phone. MIC-B already reads lower than
    MIC-A (README), so calibrate it first.
- **Data:** 20–30 s of her voice.
- **Privacy:**
  - **India's older SPDI Rules (2011)** list "voice patterns" under *biometrics* and treat biometric data as
    sensitive. Those rules stay in force until the DPDP regime fully applies.
  - **Under the DPDP Act 2023** it is personal data that needs her clear consent. Its main obligations apply
    from about May 2027 (DPDP Rules notified 13/14 Nov 2025, 18-month phase-in).
  - **The design rule:** the model only ever answers "is this *her*?". It never identifies anyone else, and it
    never leaves her phone. An employer must not be able to use it to watch her.
- **Two-week prototype:**
  - **Week 1:**
    - Record 5 people (one enrolled at a time), a TV, and a second person speaking near the pod.
    - **Measure:** the share of other-voice clips flagged, and the share of her clips wrongly flagged.
    - **Bar:** under 2% of hers flagged.
  - **Week 2:** design the two-mic level test. It needs a firmware build; flashing Pod #2 needs the team's go-ahead.

### Idea 4. Naam pehchaan: her own recording of each name

- **How it works.**
  - When she adds a person, the app keeps the second of audio in which she said the name. Sarvam's word timings
    show where it is.
  - Later, the transcript may give a name that matches no one in her diary, or two people. The app then
    compares the audio of that name with her stored name recordings, using the same matcher as idea 2.
  - It proposes the closest person: "Sunita ji ki baat?".
  - This adds to two things the app already does: the `keyterms` hint to Sarvam, and `sameName` text matching
    across scripts.
- **Parts and cost:** ₹0.
- **Changes:**
  - **App:** a stored snippet per person, plus the shared matcher.
  - **Server:** none. The app asks for word timings on the REST call, as in idea 1.
- **Data:** collected as she uses the app. No set-up step.
- **Privacy:** these are short clips of *her* voice, so treat them like idea 2's patterns.
- **Two-week prototype:**
  - **Test set:** 5 people × 10 names that speech-to-text gets wrong (for example Kannada or Tamil names said
    inside a Hindi sentence) × 5 takes.
  - **Measure:** the right-person rate when the text name is unknown, against `sameName` alone.

### Idea 5. Pod samjhe: the matcher on the pod's own chip

- **How it works.**
  - Idea 2's yes / no patterns, and later the number words, are worked out on the phone at set-up and sent to the
    pod.
  - The pod matches "haan / nahi" itself and buzzes to confirm. It works even when the phone app is asleep, and
    it sends less audio over Bluetooth.
  - **Is the chip big enough? Our estimates, to be measured:**
    - 20 words × ~60 frames × 26 values × 1 byte ≈ 31 KB. The pod uses 55% of its 256 KB RAM and 138 KB of its
      1 MB flash (firmware README, v5 check).
    - One comparison took 0.5 ms in Python on this PC. On the pod's 64 MHz Cortex-M4F, 20 words should take
      about a tenth of a second (not measured).
    - Google's *micro_speech* yes/no model already runs on a board with the same nRF52840 chip.
- **Parts and cost:** ₹0.
- **Changes:**
  - **Firmware:** a frequency front end, the matcher, template storage, and one new Bluetooth characteristic to
    upload templates.
  - **App:** upload the templates.
- **Data:** the same as idea 2.
- **Privacy:** the patterns would be stored on the pod. Erase them when it is unpaired. A lost pod should not
  carry her voice.
- **Two-week prototype:**
  1. Port the matcher to C.
  2. Measure time and battery on Pod #2 over USB serial.
  3. Test it with idea 2's real recordings played through a speaker.

  This needs flashing the pod, so ask the team first.

**Parked:**

- *Phone-camera lip reading to confirm amounts.* It needs her face in view, is worse for privacy, and has no
  ready Indian-language model.
- *Radio or motion sensing of the jaw.* Pod #2 has no motion sensor (Appendix B), and silent speech is years
  away for our languages.

---

## 7. Risks

| Risk | Why it matters | What to do |
|---|---|---|
| **Our test used synthetic voices** | Real women in real kitchens vary more than six TTS voices. Accent, age, a cold, the pod's position and room echo all add variation. Real scores will be lower, especially for "nobody enrols" (A3) and for free recognition. | Step 1 of ideas 1 and 2 is the real-voice re-test. Don't quote §3 as field accuracy: quote it as "on synthetic voices". |
| **A wrong local "haan" saves a wrong entry** | Speed is worth nothing if money goes wrong. | A strict margin over the second-best word. If unsure, ask Sarvam. Keep the spoken read-back. Log every local decision in Test lab. |
| **Templates go stale** | A cold, a new phone, or pod vs phone mic all shift her patterns. | Refresh them from confirmed uses: each time the local match and Sarvam agree, keep the newest take. Keep separate patterns for the pod and the phone mic. |
| **She skips the set-up** | No patterns, no personal matching. | Fall back to the word list for her language (C\*). Ask for set-up later, after a few entries, as a 30-second "teach me your voice". |
| **Very loud noise** | At 0 dB every method drops (§3). | Below a noise level, don't trust local matching: ask her to come closer, or let Sarvam decide. |
| **Languages** | Vosk small models were tested only for Hindi and Telugu (benchmark). IndicConformer is 659 MB per language. | Her own patterns need no language model. Use them first. Add language word lists one at a time. |
| **App size** | Each Vosk model adds about 42 MB. | Download it on demand, only for her language. |
| **Voice data and the law** | Voice patterns count as biometrics under the SPDI Rules 2011. Under DPDP they are personal data that need consent. An employer could misuse speaker matching. | Keep it on the device. Ask for explicit consent, delete on request, never identify third parties, and never share with partners. Write this into the consent screen before the pilot. |
| **Pitch over-claim** | Saying "we built Telepath" invites a demo we can't give. | Say: "the same principle, on sound, for the words that carry money", and show §3. |
| **Time before the finale** | The 24-hour finale is on 13 Dec. A half-built feature can break the demo. | Pitch ideas 1 and 2 with this test. Build them in the pilot. |

---

## 8. Real, hype, and what to build first

**Real**

- **Matching sound patterns to words is about 70 years old, and it works** for a short list of words and a
  known voice. Our test: 98–100% in quiet, from one to three takes of her own voice.
- **With good word boundaries it holds up in noise.** In our test, yes / no stayed at 97–100% and names at
  98–100%, even with noise as loud as the speaker.
- **The building blocks exist today.**
  - Sarvam word timings arrived on 26 Nov 2026, and the app already sends keyterms.
  - Vosk word lists and IndicConformer run offline.
  - A yes/no keyword model already runs on the pod's chip family (nRF52840).
- **It is language-free when it uses her own patterns.** That suits code-mixed users better than any
  per-language model.

**Hype, or not true for us**

- **"Replace speech-to-text with frequency matching": no.** It cannot follow open sentences, new names or other
  speakers. Sarvam stays.
- **"Silent speech, like Telepath, for our users soon": no.**
  - No product has published accuracy.
  - They are English first, ship in 2027 at the earliest, and cost $350–499.
  - They need new hardware on the face.
- **"Shazam for words": no.** Fingerprints match the same recording, not a new utterance.
- **"Works in any noise": not yet.** It needs a reliable "she is speaking now" signal, which we have not built.
  Plain matching fell to 12–44% in noise.
- **"Our test proves field accuracy": no.** The voices were synthetic. Quote §3 as a lab result.

**What to build first**

1. **Week 1: the real-voice test.**
   - 5 consenting people × (haan, nahi, dobara + the 15 number words + 5 names) × 10 takes, recorded on the pod
     in a real kitchen and near a TV.
   - Re-run `research/silent-speech/freq-match/` on these recordings.
   - Also measure the pod's own listening window as the word boundary.
2. **Week 2: Turant haan in Test lab** (idea 2).
   - Her patterns in the pod's listening window.
   - When unsure, Sarvam's text snapped to the allowed words.
   - Log every decision next to what Sarvam heard.
3. **Next: Paisa pakka** (idea 1), using Sarvam's word timings.
4. **In parallel, with the team's go-ahead to flash Pod #2:** send the MIC-A / MIC-B levels, to see whether the
   pod can tell her voice from others (idea 3).

**One line for the pitch:**

> "Telepath reads your lips with radio. Our pod already hears in frequencies. We taught it to recognise *her* money
> words (yes, no, amounts, names) on the phone, in her own voice and any language, in about 30 ms. Sarvam handles
> everything else."

Say it as a tested direction, with the §3 lab numbers, not as a shipped feature.

---

## 9. Sources

"Read" = the date this note's author read the page. Where a page shows no date, only the read date is given.

**Telepath and silent-speech products**

1. Telepath product page, Beyond Human Labs. https://gettelepath.com (read 11 Dec 2026)
2. Digital Trends, "A $350 glasses clip-on wants to make voice typing completely silent", 10 Dec 2026.
   https://www.digitaltrends.com/cool-tech/a-350-glasses-clip-on-wants-to-make-voice-typing-completely-silent/
3. American Bazaar, "Tacit introduces headphones that translate silently mouthed words into text", 1 Dec 2026.
   https://americanbazaaronline.com/2026/12/01/tacit-introduces-headphones-that-translate-silently-mouthed-words-into-text-493506/
4. TechRadar on Tacit's headphones (read 11 Dec 2026).
   https://techradar.com/televisions/the-worlds-first-headphones-that-can-turn-lip-syncing-into-text-on-your-phone-are-coming-startup-tacits-over-ears-use-radio-waves-to-read-silent-speech-from-your-mouth-movements-so-you-can-communicate-without-making-noise
5. Digital Trends, "Subvocal's glasses promise to let you talk to your computer in complete silence" (read 11 Dec 2026).
   https://digitaltrends.com/computing/subvocals-glasses-promise-to-let-you-talk-to-your-computer-in-complete-silence
6. Axios, "Startup lets you query AI with silent speech" (AlterEgo), 8 Sep 2025.
   https://www.axios.com/2025/09/08/startup-query-ai-silent-speech-neural-interface
7. The Telegraph via Yahoo, AlterEgo "90% accurate", per-user training (read 11 Dec 2026).
   https://tech.yahoo.com/wearables/articles/world-first-telepathy-device-lets-165803590.html
8. Bloomberg, "Apple Buys Israeli AI Startup That Interprets Facial Movements", 29 Jan 2026.
   https://www.bloomberg.com/news/articles/2026-01-29/apple-buys-israeli-ai-startup-that-interprets-facial-movements
9. UploadVR, Apple acquired Q.ai ($1.6 billion figure) (read 11 Dec 2026). https://uploadvr.com/apple-acquired-silent-speech-startup-q-ai
10. Wispr, Wikipedia (read 11 Dec 2026). https://en.wikipedia.org/wiki/Wispr
11. Wispr Flow blog, "How Wispr Flow found PMF through a pivot" (read 11 Dec 2026). https://wisprflow.ai/post/pmf-through-pivot

**How speech recognition matches frequencies**

12. Computer History Museum, "Audrey, Alexa, Hal, and More" (read 11 Dec 2026). https://computerhistory.org/blog/audrey-alexa-hal-and-more/
13. IBM Shoebox, Wikipedia (read 11 Dec 2026). https://en.wikipedia.org/wiki/IBM_Shoebox
14. A. Wang, "An Industrial-Strength Audio Search Algorithm" (Shazam), 2003. https://www.princeton.edu/~cuff/ele201/files/Wang03-shazam.pdf
15. Hindustani numerals, Wikipedia (read 11 Dec 2026). https://en.wikipedia.org/wiki/Hindustani_numerals

**Keyword spotting, word lists, Indian-language speech**

16. Zhang et al., "Hello Edge: Keyword Spotting on Microcontrollers", arXiv 1711.07128, 2017. https://arxiv.org/abs/1711.07128
17. Google, LiteRT for Microcontrollers overview (micro_speech, Arduino Nano 33 BLE Sense) (read 11 Dec 2026).
    https://developers.google.com/edge/litert/microcontrollers/overview
18. Mazumder et al., "Few-Shot Keyword Spotting in Any Language", Interspeech 2021, arXiv 2104.01454. https://arxiv.org/abs/2104.01454
19. Javed et al., "IndicSUPERB", arXiv 2208.11761, 2022 (AAAI 2023). https://arxiv.org/abs/2208.11761
20. Vosk models list (small models allow vocabulary changes at runtime) (read 11 Dec 2026). https://alphacephei.com/vosk/models
21. Sarvam docs, "Keyterms" (saaras:v4 only, up to 50 terms of 64 characters) (read 11 Dec 2026).
    https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/keyterms
22. Sarvam docs, "Word-level timestamps" (read 11 Dec 2026).
    https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/word-level-timestamps
23. Sarvam changelog, "Word-Level Timestamps for Saaras v4", 26 Nov 2026. https://docs.sarvam.ai/changelog/2026/11/26

**Voice matching and own-voice detection**

24. Ding et al., "Personal VAD: Speaker-Conditioned Voice Activity Detection", Odyssey 2020, arXiv 1908.04284. https://arxiv.org/abs/1908.04284
25. Wang et al., "VoiceFilter-Lite", Interspeech 2020, arXiv 2009.04323. https://arxiv.org/abs/2009.04323
26. "Beyond Short Segments: Expanding Speaker Embeddings with Vector Archives", arXiv 2609.25007, 2026 (ECAPA-TDNN on 1-second clips). https://arxiv.org/abs/2609.25007
27. "ECAPA2: A Hybrid Neural Network Architecture and Training Strategy for Robust Speaker Embeddings", arXiv 2401.08342, 2024. https://arxiv.org/abs/2401.08342
28. US patent 10,142,745, "Hearing device comprising an own voice detector" (USPTO) (read 11 Dec 2026).
    https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10142745
29. "WESPER: Zero-shot and Realtime Whisper to Normal Voice Conversion", arXiv 2303.01639, 2023 (whispered speech: Google Cloud
    speech-to-text 44.7% WER on whispered wTIMIT). https://arxiv.org/abs/2303.01639

**Silent-speech research (Appendix A)**

30. "mSilent: Towards General Corpus Silent Speech Recognition Using COTS mmWave Radar", Proc. ACM IMWUT 7(1), 2023.
    https://dl.acm.org/doi/10.1145/3580838
31. "Lip-Siri: Contactless Open-Sentence Silent Speech with Wi-Fi Backscatter", arXiv 2601.18177, 26 Jan 2026. https://arxiv.org/abs/2601.18177
32. Cornell Chronicle, "AI-equipped eyeglasses can read silent speech" (EchoSpeech), Apr 2023. https://news.cornell.edu/node/326257
33. "MuteIt: Jaw Motion Based Unvoiced Command Recognition Using Earable", UbiComp 2022. https://par.nsf.gov/biblio/10358970
34. Benster et al., "A Cross-Modal Approach to Silent Speech with LLM-Enhanced Recognition" (MONA LISA), arXiv 2403.05583, 2024.
    https://arxiv.org/abs/2403.05583
35. Su, Fang, Rekimoto, "LipLearner: Customizable Silent Speech Interactions on Mobile Devices", CHI 2023, arXiv 2302.05907. https://arxiv.org/abs/2302.05907

**Law and prices**

36. PIB, Digital Personal Data Protection Rules 2025, 14 Nov 2025 (PDF).
    https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
37. YourStory, "Govt notifies Digital Personal Data Protection Rules 2025; rollout stretched over 18 months", Nov 2025.
    https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months
38. IT (Reasonable Security Practices … Sensitive Personal Data or Information) Rules 2011, WIPO Lex copy ("biometrics" includes voice
    patterns). https://www.wipo.int/wipolex/en/text/494931
39. CheapestInIndia price history, Seeed XIAO nRF52840 Sense (2025 snapshots, about ₹1,460–1,720 at Indian sellers).
    https://www.cheapestinindia.com/price-history/seeed-studio-xiao-nrf52840-sense-tinymltensorflow-lite-imu-microphone-bluetooth50--66afbdc2715636a7410f9fde

**Our own documents and code**

40. `docs/offline-voice-benchmark.md`: offline and Sarvam recognisers on real Hindi, Marathi, Kannada, Tamil and Telugu (7–8 Dec 2026).
41. `docs/BUSINESS-MODELS.md`: Sarvam prices (speech-to-text ₹0.49 per minute, billed per second), read 11 Dec 2026.
42. `firmware/README.md` and `firmware/echo_pod/echo_pod.ino` (v6): pod hardware, protocol, the mono mix, and the motion-sensor probe.
43. `src/lib/upgrades.ts` (`sarvamKeyterms`): the app already sends household names and work words to Sarvam as keyterms.
44. `research/silent-speech/freq-match/`: this note's test: scripts, README and `RESULTS.md`.

---

## Appendix A. Silent speech at a glance, for pitch questions

This was the original question; it was researched before the team narrowed it. Hindi lip-reading and
camera-based (audio-visual) recognition were **not** researched in depth after the question changed.

| How it senses | Example (year) | Words it knows | Best published result | Per-user training? | Hardware | Status |
|---|---|---|---|---|---|---|
| Radio waves from glasses or headphones | Telepath, Tacit, Subvocal (2026) | limited today; "all of English" promised | **none published** | calibration (Telepath) | $350–499 | shipping 2027, English |
| mmWave radar at a distance | mSilent (2023) | everyday sentences | 9.5% WER at 1.5 m | not stated here | radar module | research |
| Wi-Fi backscatter tags | Lip-Siri (Jan 2026 preprint) | open sentences | 36.9% WER, 15 people, 340 sentences | not stated here | tags + Wi-Fi receiver | research |
| Sonar from glasses (speaker + mic) | EchoSpeech, Cornell (2023) | 31 commands | ~95% | a few minutes per user | glasses frame | research |
| Jaw motion (two motion sensors at the ear) | MuteIt (2022) | 100 command words | 94.8% in quiet, 91% while moving, 20 people | not stated here | ear hook | research |
| Muscle signals on face and neck (EMG) | MONA LISA (2024); AlterEgo (2025) | open (MONA LISA) | 12.2% WER on the open-vocabulary benchmark; AlterEgo "90%" | yes (AlterEgo) | electrodes | research / demo |
| Phone camera lip reading | LipLearner (2023) | 25 commands, user-defined | F1 0.89 from one example per command | yes (few-shot) | phone camera | research |
| Light on facial skin | Q.ai, bought by Apple (2026) | unknown | none published | unknown | unknown | not a product |

**Verdict for Mera Hisaab:**

- Silent speech is real for **English command lists with per-user training**.
- Open-sentence accuracy is far behind sound-based recognition.
- No product supports an Indian language.
- Everything needs new hardware.
- Worth watching; not worth building now.

## Appendix B. What the pod can and cannot sense today

| Fact | Source | Meaning for these ideas |
|---|---|---|
| Pod #2 is the plain XIAO nRF52840. The firmware probes for a motion sensor (LSM6DS3) and finds none (`imu=0`) | `echo_pod.ino` `probeImu`; brief | No jaw-motion sensing on Pod #2. The Sense board adds a 6-axis motion sensor and a mic, at about ₹1,460–1,720 from Indian sellers (2025 prices) |
| Two INMP441 mics, **mixed to mono on the pod** before sending | `processMicBuffer`: `x = 0.5*(l+r)` | The phone can't compare the two mics. Idea 3's own-voice check needs a firmware change |
| MIC-B reads lower than MIC-A | firmware README, "Known limits" | Calibrate before using level differences |
| 16 kHz audio, 4-bit IMA-ADPCM over Bluetooth LE, 0 lost packets in the v5 check | firmware README | Good enough for the frequency features used here. ADPCM's effect on matching was not tested |
| RAM 55% used, flash 138 KB of 1 MB | firmware README, v5 check | Room for a small matcher (idea 5, estimated ~31 KB of patterns) |
| After "Sahi hai?" the pod listens for the answer by itself | firmware README | Idea 2 needs no pod change: the phone matches the audio the pod already sends |

**No pod experiment was run.**

- The brief suggested reading the motion sensor to look for jaw movement. Pod #2 has no motion sensor, and the
  question changed to frequency matching, which needs no pod.
- The pod was plugged in over USB (COM10) during this work but was not opened, flashed or changed.
