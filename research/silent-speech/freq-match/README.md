# Frequency-matching test (11 Dec 2026)

**Question:** can we identify the diary's most important words by matching the *frequency pattern* of the sound
against stored examples, instead of (or next to) full speech-to-text? How does that compare with offline
recognisers, in quiet and in noise?

The words: haan, nahi, 15 number words (ek … hazaar) and three household names. Two pairs sound alike on
purpose: saat (7) / saath (60), and do (2) / nau (9). See `words.py`.

Results: `RESULTS.md`. The report that uses them: `docs/SILENT-SPEECH-RESEARCH.md` §3.

## How it was run

Everything ran offline on this PC with the tools and models from the offline voice benchmark (`G:/voicebench`,
see `docs/offline-voice-benchmark.md`). No internet, no Sarvam calls, no cost.

```
G:/voicebench/venv/Scripts/python.exe make_audio.py  <audio_dir>                  # ~5 min: 720 clips
G:/voicebench/venv/Scripts/python.exe run_match.py   <audio_dir> <results.json>   # ~15 min (7.5 GB RAM PC)
G:/voicebench/venv/Scripts/python.exe oracle_endpoints.py <audio_dir> <results.json>  # ~2 min: adds A1o, A2o
G:/voicebench/venv/Scripts/python.exe analyze.py     <results.json> RESULTS.md
```

1. **Speakers.** Six offline Hindi voices stand in for six people: Piper priyamvada, pratham and rohan, Kokoro
   hf_alpha and hf_beta, and Meta MMS Hindi. Each word is spoken six times with a different speed. Takes 1–5 are
   also re-pitched by a random ±3%. Piper and MMS also vary on their own.
2. **Set-up ("enrolment") takes** are takes 0–2, recorded in quiet. **Test takes** are 3–5.
   That gives 360 test clips per condition.
3. **Seven conditions:**
   - Quiet.
   - Hindi babble at 10, 5 and 0 dB. The babble is four real speakers from FLEURS talking at once, like a
     market or a TV in the next room.
   - Kitchen-like noise at 10, 5 and 0 dB. This is synthetic: fan or burner hum plus utensil clatter.

   The dB figure is speech-to-noise: 0 dB means the noise is as loud as the speaker.
4. **Methods:**

   | Method | What it is | Runs where |
   |---|---|---|
   | A1 | Frequency templates (MFCC + dynamic time warping): 1 stored take of each word in *her own* voice | phone or pod |
   | A2 | The same, with 3 stored takes per word | phone or pod |
   | A3 | The same, but the templates come from the 5 *other* voices: nobody records anything | phone or pod |
   | A1o / A2o | A1 / A2, but told where the word starts and ends (taken from the clean clip). This is a best case for a "she is speaking now" detector | phone or pod |
   | B | Vosk small Hindi (42 MB), free recognition | phone |
   | C | Vosk small Hindi, allowed to answer only with one of the 20 words | phone |
   | C* | Vosk allowed only the words that fit the moment: haan/nahi, or the number words | phone |
   | D | IndicConformer 600M Hindi, the best open offline model in our benchmark, free recognition | phone (659 MB) |
   | E | D's text, snapped to the closest diary word | phone |

## What this test does and does not show

- **Synthetic voices are not real people.** Six TTS voices vary less than six real women in a kitchen do: accent,
  age, a cold, distance to the mic. Real speech will score lower, especially for A3 and the free recognisers.
- **The noise is mixed in digitally.** There is no room echo, no microphone, and no pod. The kitchen noise is
  generated, not recorded.
- **Templates were recorded in quiet** and tested in noise. That is realistic for a set-up step, and is
  the hard case for template matching.
- **Endpointing is realistic.** Every method gets the whole clip, noise included. The template method finds
  the word itself with a simple loudness threshold, which noise can fool.
- **A1o / A2o are a best case.** Their word boundaries come from the clean clip, which a real detector won't have.
- **Small yes/no sample.** There are 36 yes/no clips per condition, so one mistake moves the figure by about 3 points.
- **Sarvam was not run.** It costs money and is online. Our benchmark already shows it is the most accurate
  recogniser on real Hindi (2.2% WER on FLEURS).

The next step is the real-voice version of this test: 5 people × 20 words × 5 takes, recorded on the pod in a
real kitchen. The plan is in the report, idea 1.
