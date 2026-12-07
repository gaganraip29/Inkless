# Mera Hisaab — redesign (December 2026)

Rated 1/10 for look and ease of use by the person testing it. This file records what was wrong, what the
research says, and the design that replaces the "single mic" interface.

## What was wrong (audit of every screen, phone size)

| Screen | Problem |
|---|---|
| Everywhere | Text only. A rule removed every icon except the mic, so nothing could be recognised without reading. |
| Everywhere | Navigation was hidden: "Swipe up for records" or a small "Menu" link opened a sheet whose page links wrapped onto two lines. |
| Home | Header crowded and wrapping ("Mera / Hisaab · / Today", "Pod / off"). Nothing showed what had been recorded today. |
| Speaking | Save / Change appeared only when the voice failed, so a person who missed the read-back had no visible way to finish. |
| Language | An English screen made the mic listen in English and the voice answer in English, whatever she spoke. |
| Voice | On the phone the Sarvam key was missing, so "Best" mode silently used the phone's own robotic voice. |
| Houses | "People & jobs" with two rows of filter chips, two of them duplicates ("Households" / "Household"). |
| House page | Month arrows were stripped by the icon rule and showed as empty circles; figures ran into labels ("Due for the month₹4,000"). Long explanations in the middle of the page. |
| Overview | Accounting words: "Received (cash) — advances ₹300, salary ₹0, jobs ₹3,500", "Expected salary (not cash)". |
| Records | A form of filters (search, two drop-downs, three buttons) before any record; rows repeated the word "Date". |
| First use | Many words, no example of what to say, nothing that says what a "diary" is. |

## What the research says

* Text-heavy screens are unusable for first-time low-literacy users and error-prone for literate novices;
  graphics plus voice and local language work best, and deep / hierarchical navigation is a barrier
  (Medhi Thies et al., Microsoft Research India, ACM ToCHI; fieldwork with domestic workers in Bangalore).
* Actionable guidelines for low-literate smartphone users (SARAL, Kapania, Tuli, Singh, IIIT-Delhi 2021):
  icons with labels, few choices per screen, consistent placement, immediate feedback, forgiving undo.
* Sarvam Saaras v4 detects the spoken language itself (`unknown` for uploads, `auto` for the live stream)
  and reports it with each sentence, so the app can answer in the language she used.

## Principles

1. **Picture + word, never word alone.** Every action and every kind of record has an icon and a colour;
   the word is always next to it.
2. **Four places, always visible.** A bottom bar: Today · Houses · (Mic) · Money · More. The mic sits in the
   middle of the bar on every screen.
3. **One tap for the common thing.** "Work done today" for each house is one tap on Today; speaking is the
   other way, never the only way.
4. **Always a visible way to finish.** Every entry waiting for a "yes" shows big Save and Change buttons.
5. **Her language.** The screen language is her choice in the top bar; the voice answers in whatever
   language she just spoke (Hindi, Marathi or English), every sentence.
6. **Honest status.** If the natural Sarvam voice is not active, the app says so and how to turn it on.

## Visual system

* Warm paper background, white cards with soft shadows, 18 px corners; a dark theme with the same structure.
* Brand: deep teal (`--accent`); money in green, money out coral, money owed amber, each with a soft tint.
* Type: Inter + Noto Sans Devanagari, 17 px body, 28 px titles, 40–56 px figures, tabular numbers.
* Icons: one hand-drawn stroke set (`src/v4/icons.tsx`), 24 px, 2 px stroke.
* House avatars: the first letter on a colour picked from the name, so each house looks the same everywhere.
* Touch targets at least 48 px; the mic 72 px in the bar; contrast checked in `src/v4/v4.test.ts`.

## Screens

* **Today** — greeting and date; "Today's work": each house with a one-tap Done; this month's
  "to get / received / advance" tiles; two things to try saying; entries waiting for an OK.
* **Speaking** — what she said as a bubble, the app's answer, and for a new entry a card with the type icon,
  house, date, amount and big Save / Change / Cancel buttons.
* **Houses** — cards with avatar, monthly pay and what is still to get; Add house is the first button.
* **House** — month switcher, one big "still to get" figure with salary / advance / received underneath,
  a calendar of days worked and leave, four action buttons (salary received, add, hear, share), history.
  Explanations and pay terms are folded away.
* **Money** — one big "still to get" figure (salary and jobs), three tiles (received, paid out, you owe) that
  open the matching entries, each house's progress bar, and "See every entry".
* **All entries** — search, quick chips (all / money in / money out / filter), totals, the list grouped by day
  with a kind icon per row; one entry opens on its own page with what she said and Delete / Restore.
* **More** — language, the voice, typing instead of speaking, the Echo Pod, the demo, settings.
* **Settings** — the voice first: whether the natural (Sarvam) voice is on, the key field with Paste and Save,
  Best / Low cost; then name and languages, houses, backup, and an Advanced fold for the team.
* **First use** — three steps with a progress bar: language, houses, "you're ready" with her own first house
  in the example sentence.

## Language of replies

Replies follow the language of each sentence she speaks (Hindi, Marathi or English), whatever the screen
language is. Speech recognition runs in auto-detect mode; `spokenLanguage()` then decides from the words
themselves (Marathi markers such as कडे / च्या, Hinglish words, English words), and keeps the previous
language for a bare "haan" / "ho" / "yes". The screen language only changes what she reads.

## Large text and small phones

Layouts switch with container queries measured in rem, so they follow the phone's text size: below about
21 rem of width the four house actions become a 2×2 grid, the money tiles become full-width rows and the
figures under the big amount stack. `scripts/test-v4.mjs` checks 360–1440 px at 100% and 130% text.
