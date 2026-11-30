# Design system: single-mic interface (plan.md Phases 4–5)

The single-mic interface is the default. The classic layout stays available during the pilot: open the app with `?ui=v3`, or go to Settings → Layout → Classic. Both layouts use the same data layer, conversation hook and exactly-once saves.

| Where | What |
|---|---|
| `src/v4/v4.css` | Tokens (light and dark), type scale, the mic, the sheet, the money table, and the styles for the pages shown in the sheet |
| `src/v4/Shell.tsx`, `src/v4/Mic.tsx` | The layout and the microphone component |
| `src/lib/present.ts`, `src/components/MoneyTable.tsx` | Headline, table templates T1–T5, WhatsApp text |
| `src/v4/v4.test.ts`, `src/lib/present.test.ts`, `scripts/test-v4.mjs` | Contrast and palette checks; checks that speech, screen and WhatsApp agree; responsive QA and screenshots (`docs/screens/v4`) |

## Format rules (Phase 4)

| Content | Format |
|---|---|
| A single figure (balance, advance total) | Headline **₹300 · Advance received · Sharma ji · Nov 2026**, then the table of records behind it |
| Several records | Table, newest first. Amounts are right-aligned in tabular numerals. The money column is labelled with its direction (Received / Paid). The total row is always visible. |
| A yes / no fact | One sentence and one text action |
| Options (two Sharmas, several debts) | Numbered list. Answer by voice ("pehla", "doosra") or by name. |
| Errors and states | One sentence in words, never colour alone |

**One source.** The spoken reply, the headline, the table and the WhatsApp text all come from one answer object (`Insight`). `present.test.ts` checks that their figures agree for every measure, in all three languages.

**Templates.**

| Template | Use | Columns |
|---|---|---|
| T1 | Household statement | Item · Amount; total "Still to receive" |
| T2 | Money in or out (advances, salary, payments) | Date · Who · Words she used · Received/Paid; total "Total, *period*" |
| T3 | Money to pay | Date · Entry · Status · Amount; total "Still to pay, as of today" |
| T4 | Service jobs | Date · Job · Words · Price · Received · Balance. Unknown amounts show "—" and are left out of totals. |
| T5 | Overview | Figure · Amount · Opens |

**Stacking.** Below 560 px of *table* width (a container query, so side panels stack too), each row becomes a two-line card. Line 1 holds the first column and the amount; line 2 holds the rest. No column is dropped. The Hinglish screen shows Latin dates and labels ("29 Nov", "Advance mila"), never Devanagari.

## Tokens (Phase 5)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F5F5F7` | `#000000` | Background |
| `--surface` | `#FFFFFF` | `#1C1C1E` | Sheet, cards |
| `--ink` | `#1D1D1F` | `#F5F5F7` | Text, figures (≥ 7:1) |
| `--ink-2` | `#6E6E73` | `#A1A1A6` | Context line, labels (≥ 4.5:1) |
| `--hairline` | `#D2D2D7` | `#38383A` | Table rules |
| `--accent` | `#3C46D6` | `#7D86FF` | Mic, links, focus ring, primary button |
| `--in` | `#0B7A6F` | `#4FD1C1` | Money received, and money still to receive |
| `--out` | `#5E5CE6` | `#9E9CFF` | Money paid |
| `--owed` | `#B4530A` | `#FFB35C` | Money to pay |
| `--alert` | `#C9184A` | `#FF6B8B` | Errors, always with words |

`v4.test.ts` checks:
- every text pair against these targets, in both themes;
- that no colour is shared with the classic stylesheet.

**Type.**
- Inter with Noto Sans Devanagari, self-hosted (`src/v4/fonts.css`). Only the Latin, Latin-ext and Devanagari subsets are included, about 250 KB, and they are precached.
- Scale: figure 56 px / 700 with tabular numerals; title 22 px / 600; body 17 px; label 13 px / 500, uppercase.
- The root size is 106.25%, so the phone's text size setting scales everything.

## Layout and the mic

- **One icon.** The microphone is the only icon, centred in the thumb zone. Everything else is text.
- **Shared pages.** The pages shown in the sheet are the classic components, and their glyphs (emoji, arrows) are removed as they render (`src/v4/iconFilter.ts`). `scripts/test-v4.mjs` checks every screen for stray glyphs and icons.
- **Context line.** It names who and when is in focus, for example "Sharma ji · Nov 2026".
- **Answer space.** It shows the headline figure (which counts up once), the sentence that was spoken, the table, then "Hear again" and "Share on WhatsApp".
- **Mic states.**
  - Idle: accent fill.
  - Listening: scales to 1.06, with three rings that swell when speech is heard.
  - Thinking: a rotating arc.
  - Speaking: a breathing glow; tap to stop.
  - Error or offline: grey, with a note in words.
  - The label under the mic is one short phrase, and the mic's accessible name changes with its state.
- **No navigation bar.** Pages open by voice ("records dikhao") or from the sheet (swipe up on the answer space, or tap **Menu**). The sheet is a bottom sheet on phones and a right-hand panel from 1100 px. Escape or swipe-down closes it, and focus moves to the sheet heading.
- **Save / Change.** These text buttons appear beside the mic only when the read-back could not be played (failed, muted, unsure or interrupted). They disappear after the save.
- **Typing.** Press and hold the mic, or Menu → "Type instead of speaking".
- **Motion.** 200–300 ms, with spring easing on the mic. Everything respects `prefers-reduced-motion`.

## Known limits

- **Listening rings.** They follow speech activity (each partial transcript), not the true input level. Reading the level would need a second microphone stream alongside the recogniser.
- **Pages in the sheet.** These are the classic components, restyled and stripped of glyphs, not rewritten. Retiring them is part of rollout step 6.
- **Not run yet.** The usability test (6 workers, 2 helpers) and a screen-reader pass on a real phone still need people and devices.
