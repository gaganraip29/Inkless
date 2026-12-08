# Offline voice benchmark

*Run 7–8 December 2026. Tools, scripts and raw results: `G:/voicebench` (outside this repo).*

**Question:** what can speak and listen in Hindi, Marathi, Kannada, Tamil and Telugu with no internet, on a
phone our users actually own? How close does it get to Sarvam, the app's paid online voice?

**Short answer**

- **Speaking offline:** the **phone's own Google voice** is the clearest and fastest offline voice, wherever
  its language data is installed:
  - Clarity: 0.3–2.3% of characters misheard (Hindi, Kannada, Tamil). That is better than Sarvam online.
    Amounts and "Sharma ji" come out right.
  - Speed: 0.12 s of work per second of speech.
  - The app already speaks offline replies through it.
  - On this phone, Marathi and Telugu voice data were missing.
- **Open voices** (Piper, Mithi, Kokoro, MMS) are clear on plain sentences: under 4.5% misheard, except MMS.
  But they garble **numbers and English-letter names**. Only Piper is fast enough on the phone (0.2 s per
  second of speech). They are the fallback for phones without Google voice data.
- **Listening:** **IndicConformer** (AI4Bharat) is clearly the best offline recogniser for all five languages.
  Sarvam online still hears more: 2% of Hindi words wrong against IndicConformer's 7% on the same clips.
  Whisper and Dolphin are unusable for these languages.

## How it was measured

| What | How |
|---|---|
| Phone | Redmi Note 9 Pro Max: Snapdragon 720G, 8 cores, Android 12 (a typical mid-range phone) |
| Voice test text | 10 sentences per language: replies the app really says, with amounts, dates and "Sharma ji" (`sentences.json`) |
| Clarity of a voice | Its audio is transcribed by IndicConformer and compared with the spoken form, where digits are written as words. Reported as character error rate (CER), split into plain sentences and sentences with numbers or names |
| Naturalness | UTMOS22, an automatic 1–5 score. **A hint only:** it gives real human recordings about 2.1, lower than every synthetic voice |
| Speed | Real-time factor (RTF): seconds of compute per second of audio. Below 1 means faster than real time. For Sarvam: the wait for the reply over the internet |
| Listening test | 30 real human clips per language from FLEURS (test split). Whisper and Sarvam ran on the first 10 only. Word and character error rate (WER/CER) after normalising: NFC, punctuation removed, chandrabindu → anusvara, nukta dropped |
| Google voice | A small test app (`dev.voicebench`) saved the phone's default Google voice for each language to WAV files with Android's `synthesizeToFile`. No sound, no screen |
| Sarvam | Same settings as the app: `bulbul:v4-flash` at pace 0.95. Voices: Ishita (Hindi, Marathi), Chaitra (Kannada), Gokul (Tamil), Kavitha (Telugu). Listener: `saaras:v4`, transcribe mode |

## Voices (text-to-speech)

CER = share of characters the listener misheard. Lower is better.

| Voice | Size | Licence | CER, all sentences | CER, plain sentences | Phone RTF |
|---|---|---|---|---|---|
| **Google voice on the phone** (hi, kn, ta) | built into Android; voice data per language | comes with the phone | **0.3–2.3%** | 0–2.3% | **0.116** |
| Sarvam Bulbul v4 flash (online, paid) | online | ₹2 per 1,000 characters | 0–6.4% | 0–5.3% | online: 1.3 s wait per sentence (0.8–2.0) |
| Mithi v1 Edge (Charvi, Vaidehi) | 39 MB, 11 languages | Apache-2.0 (+ espeak-ng, GPL-3) | 2.1–6.8% | 0–3.5% | 4.40 (web engine, 1 thread) |
| Mithi Tiny (Charvi, Satvik) | 13 MB, 11 languages | Apache-2.0 (+ espeak-ng, GPL-3) | 3.3–9.0% | 0–4.4% | 1.96 (web engine, 1 thread) |
| Piper (one voice per language) | 61 MB per voice | varies per voice, see below | 3.5–10.6% | 0–3.3% | 0.196 (native, 4 threads) |
| Kokoro-82M (Hindi only) | 330 MB | Apache-2.0 | 5.2–5.7% | 0.8–1.2% | not timed |
| Meta MMS-TTS | 139 MB per language | CC-BY-NC-4.0 (non-commercial) | 11.8–25.9% | 4.4–14.0% | not timed |

Clarity per language (all sentences):

| | Hindi | Marathi | Kannada | Tamil | Telugu |
|---|---|---|---|---|---|
| Google voice on the phone | **0.3%** | not installed | **2.3%** | **1.3%** | not installed |
| Sarvam (online) | 2.0% | **0.0%** | 6.4% | 2.5% | **2.2%** |
| Best open voice | 4.0% Mithi Edge Vaidehi | 2.1% Mithi Edge Vaidehi | 5.5% Mithi Tiny Satvik | 4.5% Mithi Tiny Satvik / Edge Vaidehi | 5.9% Mithi Edge Charvi / Piper Padmavathi |

Naturalness scores:

- Highest: Kokoro and Piper Rohan (Hindi), 4.3.
- Sarvam averages 3.6, ranging from 3.1 (Tamil, Gokul) to 4.0 (Kannada, Chaitra).
- The Google voice scores 3.0. The score is a hint only; native speakers' ears decide.

Other findings:

- **Numbers and names cause the errors in open voices.** On sentences with amounts or "Sharma ji", their CER
  rises to 5–27%. MMS skips digits completely ("2700" turns into silence), and every open voice garbles the
  English-letter "Sharma ji". The Google voice (0.9–2.3% on those sentences) and Sarvam (0–6.9%) handle both.
- **Audio made on the phone is as clear as audio made on the PC.** Mithi Tiny scored 6.3% on both. Piper
  scored 7.2% on the phone against 10.6% on the PC.
- **Piper licences:**
  - Telugu Padmavathi and Venkatesh: CC-BY-4.0.
  - Marathi, Kannada and Tamil (Google-data voices): CC-BY-SA-4.0.
  - Hindi Priyamvada and Pratham: non-commercial.
  - Hindi Rohan and Telugu Maya: IIT Madras licence, so ask before commercial use.

## Listening (speech-to-text) on real human speech

WER = share of words wrong. Lower is better.

| Recogniser | Hindi | Marathi | Kannada | Tamil | Telugu | Size | Phone RTF / RAM |
|---|---|---|---|---|---|---|---|
| **IndicConformer 600M** (AI4Bharat, MIT) | **10.2%** | **18.1%** | **20.1%** | **29.8%** | **20.4%** | 659 MB per language (int8) | 0.25 / 736 MB |
| Omnilingual ASR 300M (Meta, Apache-2.0) | 28.7% | 43.4% | 35.3% | 47.1% | 33.1% | 350 MB for all | 0.48 / 535 MB |
| Vosk small (Apache-2.0) | 12.8% | — | — | — | 72.6% | 42 / 58 MB | not timed |
| Dolphin base (Apache-2.0) | 34.4% | 66.3% | 101% | 70.8% | 68.3% | 81 MB | not timed |
| Whisper small (MIT), 10 clips | 74.9% | 97.3% | 100% | 79.6% | 100% | 464 MB | not timed |
| Whisper large-v3 turbo (MIT), 10 clips | 61.0% | 82.4% | 89.6% | 82.7% | 94.1% | 1.6 GB | not timed |
| Sarvam saaras:v4 (online, paid), 10 clips | 2.2% | 13.2% | 11.6% | 33.3% | 17.2% | online, ₹30 per hour | 2.6–3.4 s wait per clip |

**The same first 10 clips for every listener**, for a fair side-by-side:

| Recogniser | Hindi | Marathi | Kannada | Tamil | Telugu |
|---|---|---|---|---|---|
| Sarvam saaras:v4 (online) | **2.2%** | **13.2%** | **11.6%** | **33.3%** | **17.2%** |
| IndicConformer 600M | 7.5% | 17.0% | 19.5% | 40.7% | 17.8% |
| Vosk small | 13.5% | — | — | — | 63.3% |
| Omnilingual ASR 300M | 21.3% | 42.9% | 37.8% | 55.6% | 33.7% |
| Dolphin base | 32.2% | 73.6% | 100% | 71.0% | 65.1% |
| Whisper large-v3 turbo | 61.0% | 82.4% | 89.6% | 82.7% | 94.1% |
| Whisper small | 74.9% | 97.3% | 100% | 79.6% | 100% |

Tamil is high for every model. In one of its 10 clips (`ta/10072241588933076862.wav`) the speaker says the
sentence twice, and both Sarvam and IndicConformer write down both, while the reference has it once.
On Telugu, IndicConformer offline is as good as Sarvam.

The app's own sentences, spoken by the clear open voices and heard by IndicConformer, gave CER of:
Hindi 6.6%, Marathi 3.3%, Kannada 5.9%, Tamil 5.1%, Telugu 7.6%. Short, expected phrases are easier than
FLEURS news sentences.

## What this means for the app

1. **Keep the phone's own Google voice as the offline voice.** The app already speaks offline replies through
   Android's voice (`EchoPlugin` / `Speaker.kt`). In this test it was the clearest voice of all, Sarvam
   included, and it read amounts and names correctly. It is also the fastest, costs nothing and adds nothing
   to the app's size.
2. **Make "download the voice" part of setup, above all for Marathi and Telugu.** This phone had Google voice
   data only for Hindi, Kannada and Tamil. The app's "download voice" button (`openVoiceSetup` with
   `tts-install`, in `src/v4/OfflineVoice.tsx`) opens Google's install screen. Show it whenever the chosen
   language's voice is missing.
3. **Open voices are the fallback for phones without Google voice data:**
   - **Write numbers and names as words** in the reply's script before an open voice reads them.
   - **Piper** is the only open voice fast enough on the phone, through a native sherpa-onnx plugin. Check
     each voice's licence. Commercial use is fine today for Telugu (Padmavathi, Venkatesh) and for Marathi,
     Kannada and Tamil (CC-BY-SA). Hindi needs a licence or another voice.
   - **Pre-made Mithi clips** suit the ~36 fixed replies: about 4 MB.
4. **Online, Sarvam stays the best:**
   - Its listener is clearly ahead in Hindi, Marathi and Kannada.
   - Its voice is clear in all five languages, at about 1.3 s wait per sentence.
5. **Listening offline:** use IndicConformer, downloaded per language when the user asks for it. Omnilingual
   300M is a single, smaller fallback. First compare both with Android's own on-device recogniser, which has
   not been tested yet.
6. **Rejected:**
   - MMS: non-commercial, and skips digits.
   - Whisper: loops and invents text in these languages.
   - Dolphin: misses most words.

## Cost of this test

Sarvam was run once, with approval, for about **₹10.17** of credits:

- ₹5.10 for voices: 2,549 characters at ₹2 per 1,000.
- ₹5.07 for listening: 10.1 minutes of audio at ₹30 per hour.

Everything else ran on the PC and the phone for free.

## Not tested, and why

- **Google voice in Marathi and Telugu:** the voice data is not installed on the test phone. Install it
  from Settings → Text-to-speech → Google → Install voice data, then rerun `phoneapp` (`TtsBench`).
- **Android's own on-device recogniser:** not compared yet.
- **Indic Parler-TTS, AI4Bharat Indic-TTS, IndicF5, Svara, Veena:** too large to run on a phone.
- **ML Kit on-device GenAI speech:** Pixel 8 and newer only.

The test app `dev.voicebench` is still installed on the test phone. Remove it with
`adb uninstall dev.voicebench` when it is no longer needed.

## Reproduce

In `G:/voicebench/scripts`:

| Script or folder | What it does |
|---|---|
| `download.py`, `fleurs.py` | Fetch the models and the FLEURS clips |
| `tts_mithi.py`, `tts_other.py` | Make the voice samples |
| `sarvam.py tts`, `sarvam.py stt 10` | Sarvam voices and listening. These spend credits; the key is read from this repo's `.env` |
| `G:/voicebench/phoneapp` | The Google voice test app; run with `adb shell am instrument -w dev.voicebench/.TtsBench` |
| `stt.py fleurs <engine>` | Listening test; `LANGS=` and `CLIPS=` limit a rerun |
| `stt.py tts <engine>` | Judge the voice samples |
| `score_tts.py`, `utmos.py` | Score the voice samples |
| `phone_bench.sh`, `mithi_bench.mjs` | Phone timings |
| `build_report.py` | Builds the listening page in `report/`: play every voice on the same sentences and rate them |
