# Frequency-matching test: results

Clips per condition: 360 (6 voices x 20 words x 3 takes). Synthetic voices, see README.md for what this does and does not show.

## All 20 words (any word possible)

Share of clips identified correctly. Chance = 5%.

| Method | quiet | babble 10 dB | babble 5 dB | babble 0 dB | kitchen 10 dB | kitchen 5 dB | kitchen 0 dB |
|---|---|---|---|---|---|---|---|
| A1. Frequency templates, her voice, 1 take per word | 98% | 30% | 18% | 12% | 44% | 25% | 16% |
| A2. Frequency templates, her voice, 3 takes per word | 100% | 30% | 18% | 13% | 43% | 26% | 16% |
| A3. Frequency templates, other people's voices (no set-up) | 67% | 16% | 11% | 9% | 15% | 14% | 12% |
| A1o. A1, but told where the word starts and ends | 98% | 87% | 79% | 70% | 85% | 79% | 71% |
| A2o. A2, but told where the word starts and ends | 100% | 94% | 86% | 78% | 90% | 86% | 78% |
| B. Vosk small Hindi, free recognition | 34% | 10% | 4% | 1% | 24% | 14% | 6% |
| C. Vosk small Hindi, limited to the 20 words | 65% | 39% | 21% | 9% | 47% | 37% | 16% |
| D. IndicConformer Hindi, free recognition | 45% | 37% | 16% | 5% | 31% | 22% | 14% |
| E. IndicConformer, text snapped to nearest diary word | 64% | 55% | 32% | 11% | 48% | 37% | 28% |

## Yes / no only (the app just asked "Sahi hai?")

Only haan or nahi is possible. Chance = 50%. A blank or other answer from a recogniser counts as wrong (the app would ask again).

| Method | quiet | babble 10 dB | babble 5 dB | babble 0 dB | kitchen 10 dB | kitchen 5 dB | kitchen 0 dB |
|---|---|---|---|---|---|---|---|
| A1. Frequency templates, her voice, 1 take per word | 100% | 72% | 72% | 58% | 75% | 69% | 72% |
| A2. Frequency templates, her voice, 3 takes per word | 100% | 75% | 69% | 67% | 83% | 64% | 69% |
| A3. Frequency templates, other people's voices (no set-up) | 89% | 56% | 58% | 50% | 53% | 64% | 53% |
| A1o. A1, but told where the word starts and ends | 100% | 97% | 97% | 97% | 97% | 97% | 94% |
| A2o. A2, but told where the word starts and ends | 100% | 100% | 97% | 100% | 100% | 100% | 100% |
| B. Vosk small Hindi, free recognition | 44% | 17% | 6% | 3% | 39% | 31% | 8% |
| C. Vosk small Hindi, limited to the 20 words | 75% | 50% | 33% | 17% | 67% | 50% | 19% |
| D. IndicConformer Hindi, free recognition | 78% | 78% | 44% | 25% | 86% | 72% | 69% |
| E. IndicConformer, text snapped to nearest diary word | 97% | 97% | 75% | 50% | 100% | 92% | 89% |
| C*. Vosk limited to only these words | 81% | 56% | 36% | 8% | 72% | 64% | 22% |

## Amount words only (the app just asked "Kitne rupaye?")

15 number words (ek ... hazaar). Chance = 7%.

| Method | quiet | babble 10 dB | babble 5 dB | babble 0 dB | kitchen 10 dB | kitchen 5 dB | kitchen 0 dB |
|---|---|---|---|---|---|---|---|
| A1. Frequency templates, her voice, 1 take per word | 97% | 41% | 29% | 20% | 50% | 36% | 23% |
| A2. Frequency templates, her voice, 3 takes per word | 100% | 38% | 28% | 16% | 50% | 31% | 18% |
| A3. Frequency templates, other people's voices (no set-up) | 63% | 14% | 12% | 10% | 15% | 14% | 12% |
| A1o. A1, but told where the word starts and ends | 97% | 86% | 80% | 69% | 83% | 76% | 68% |
| A2o. A2, but told where the word starts and ends | 100% | 93% | 89% | 76% | 89% | 84% | 76% |
| B. Vosk small Hindi, free recognition | 24% | 6% | 1% | 0% | 15% | 7% | 2% |
| C. Vosk small Hindi, limited to the 20 words | 57% | 28% | 11% | 4% | 36% | 26% | 9% |
| D. IndicConformer Hindi, free recognition | 35% | 27% | 10% | 1% | 19% | 11% | 6% |
| E. IndicConformer, text snapped to nearest diary word | 58% | 50% | 26% | 7% | 40% | 31% | 21% |
| C*. Vosk limited to only these words | 61% | 31% | 12% | 4% | 40% | 30% | 10% |

## Names only ("Kiska?")

3 household names. Chance = 33%.

| Method | quiet | babble 10 dB | babble 5 dB | babble 0 dB | kitchen 10 dB | kitchen 5 dB | kitchen 0 dB |
|---|---|---|---|---|---|---|---|
| A1. Frequency templates, her voice, 1 take per word | 100% | 89% | 76% | 67% | 96% | 85% | 78% |
| A2. Frequency templates, her voice, 3 takes per word | 100% | 89% | 72% | 70% | 94% | 85% | 70% |
| A3. Frequency templates, other people's voices (no set-up) | 100% | 74% | 52% | 50% | 65% | 67% | 48% |
| A1o. A1, but told where the word starts and ends | 100% | 100% | 98% | 98% | 100% | 100% | 100% |
| A2o. A2, but told where the word starts and ends | 100% | 100% | 98% | 100% | 100% | 100% | 100% |
| B. Vosk small Hindi, free recognition | 72% | 24% | 13% | 6% | 61% | 41% | 24% |
| C. Vosk small Hindi, limited to the 20 words | 94% | 87% | 59% | 30% | 89% | 80% | 46% |
| D. IndicConformer Hindi, free recognition | 74% | 61% | 28% | 9% | 54% | 43% | 17% |
| E. IndicConformer, text snapped to nearest diary word | 96% | 93% | 70% | 35% | 83% | 81% | 74% |

## Most common mix-ups, Hindi babble at 5 dB, all 20 words

- **A1**: aath→sharmaji ×14, chhah→sharmaji ×13, nau→sharmaji ×13, haan→sharmaji ×12, paanch→sharmaji ×12
- **A2**: aath→sharmaji ×13, haan→sharmaji ×12, paanch→sharmaji ×12, nau→sharmaji ×12, bees→sunita ×12
- **A3**: rekha→sunita ×13, nahi→sunita ×12, bees→sunita ×12, das→sunita ×11, ek→sunita ×10
- **A1o**: saath→saat ×4, haan→nau ×3, ek→das ×2, paanch→aath ×2, saat→saath ×2
- **A2o**: saath→saat ×2, pachaas→hazaar ×2, do→sau ×2, das→pachaas ×2, haan→nau ×2
- **B**: haan→(nothing / other text) ×18, ek→(nothing / other text) ×18, teen→(nothing / other text) ×18, paanch→(nothing / other text) ×18, chhah→(nothing / other text) ×18
- **C**: paanch→(nothing / other text) ×18, aath→(nothing / other text) ×18, do→(nothing / other text) ×17, ek→(nothing / other text) ×16, haan→(nothing / other text) ×15
- **D**: bees→(nothing / other text) ×18, sau→(nothing / other text) ×18, ek→(nothing / other text) ×17, das→(nothing / other text) ×17, do→(nothing / other text) ×16
- **E**: ek→(nothing / other text) ×8, nau→(nothing / other text) ×8, aath→haan ×8, das→(nothing / other text) ×7, saath→saat ×7

## Per voice (all 20 words): quiet / babble 5 dB

| Voice | A1 her templates | A3 others' templates | C Vosk 20-word list | D IndicConformer |
|---|---|---|---|---|
| kokoro-hf_alpha | 100% / 10% | 90% / 5% | 78% / 18% | 50% / 20% |
| kokoro-hf_beta | 97% / 17% | 92% / 8% | 75% / 18% | 60% / 28% |
| mms-hin | 92% / 12% | 25% / 7% | 32% / 13% | 17% / 5% |
| piper-pratham | 100% / 32% | 63% / 20% | 73% / 35% | 52% / 18% |
| piper-priyamvada | 98% / 25% | 60% / 17% | 67% / 10% | 43% / 15% |
| piper-rohan | 98% / 13% | 72% / 10% | 63% / 28% | 48% / 10% |

## What the free recognisers wrote (quiet, first voice, take 3)

| Word | B Vosk free | D IndicConformer |
|---|---|---|
| haan | यहां | हा |
| nahi | ना ही ये | नहीं ये |
| ek | ने था | दे |
| do | किंतु है | कं तो |
| teen | तीन | अ तीन |
| chaar | जारी | चार |
| paanch | जुटाएंगे | पा |
| chhah | इच्छा ही | छ ही |
| saat | शायद | इसाद |
| aath | न थे | नाथ |
| nau | इंदौर | (blank) |
| das | दाएं से | दश |
| bees | बीस | बी स |
| pachaas | पहचान से | इ प्र चास |
| saath | शायद है | साढ़ |
| sau | इस सॉन्ग है | सए |
| hazaar | यह सारी | इजार |
| sunita | इस सुनीता है | सुनीता है |
| sharmaji | शर्मा जी | शर्मा जी |
| rekha | जी हां | रेखा |

## Speed on this PC

- One template comparison (DTW): 0.52 ms in Python/numpy, one core.
- Vosk small Hindi: 0.19 s per clip of about 1.5 s on one core, including setting up the recogniser for each clip.
- IndicConformer: real-time factor 0.188 (8 threads, batches of 32).
