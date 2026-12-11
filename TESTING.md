# Testing Mera Hisaab

No API keys or environment variables are needed for anything on this page.

## 1. One-command verification

| Platform | Command | What it checks |
|---|---|---|
| Linux / macOS / WSL | `bash scripts/verify.sh` | install → type-check → 557 unit tests → production build → Docker build, run, HTTP and content-type probes |
| Windows PowerShell | `powershell -ExecutionPolicy Bypass -File scripts/verify.ps1` | the same |
| Docker only | `docker build -f Dockerfile.test -t mera-hisaab-test .` | type-check + all unit tests inside a container |

The script prints `ALL CHECKS PASSED` at the end, or stops at the first failure. Docker checks are skipped if `docker` is not installed (`SKIP_DOCKER=1` skips them on purpose).

## 1a. Phone + Echo Pod + agent, from the laptop

The full guide is [docs/TEST-GUIDE.md](docs/TEST-GUIDE.md). In short, with the phone on USB and the app open:
`python scripts/app_check.py --pod` (phone, app, login, pod), `--agent` (does it understand free sentences),
`--test-mode on` + `--pull DIR` (keep and copy every recording), then `python scripts/field_report.py DIR` for accuracy numbers.

## 1b. Test lab on a phone (real voices)

Settings → Advanced → 🧪 Test lab (or open `#/lab`). Turn on test mode, speak to the app (or turn on the reading script and read its sentences), then review each turn: play it, mark heard / understood right or wrong, type the real words, re-run other engines, and export a ZIP with a CSV of every turn. Details in the README, "Test lab".

## 2. Run the app

```bash
docker build -t mera-hisaab .
docker run --rm -p 8080:8080 mera-hisaab        # → http://localhost:8080   (health: /healthz)
```

or, without Docker: `npm install && npm run dev` → http://localhost:5173

Use **Chrome** (Android or desktop). Allow the microphone when asked. Speech recognition works on `localhost` and `https` only.

## 3. Manual test script (5 minutes)

On first run pick the **spoken** language (हिंदी or मराठी) and the **screen** language (English, Hinglish or मराठी). They are independent; the screen language can be changed any time from the selector in the top bar without losing an unsaved draft.

Each line can be **spoken** after tapping **Speak**, or **typed** in **⌨️ Type instead** (the type box uses the same dialogue engine).

| # | Do / say | Expected result |
|---|---|---|
| 1 | Open the app, tap **हिंदी**, tap **🔊 Test voice** | The phone plays one line; the app asks *"Did you hear it?"* — it never assumes you did |
| 2 | **Start**, then add `Sharma`, `3000` by hand (or say `Naya ghar, Sharma ji, teen hazaar mahina`) | One real household card with **Worked / Leave / Advance / Extra** |
| 3 | `Sharma ji, paanch sau advance mila` | Confirmation card: **₹500**, **Advance**, **Sharma ji**, Today — big; original words under "What you said" |
| 4 | `nahi, teen sau` | Card changes to **₹300** and is read again |
| 5 | Tap **✓ Confirm** twice quickly | One ₹300 advance saved; "Saved ✓" appears only after the write |
| 6 | On the Sharma card tap **Advance**, type `450`, then switch the screen language | The 450 is still there; **Next** → confirmation |
| 7 | **🔇** while it is speaking; then **🔊 Hear again** | Voice stops at once; Hear again says it is muted; unmute → Hear again plays |
| 8 | Tap **Sharma ji** → **＋ Salary received** `2000` | Due / Received / Balance at the top; "Still to get" updates |
| 9 | **Change pay or leave terms** → from next month → `3600` | This month unchanged; ▶ next month shows ₹3,600 "from <month>" |
| 10 | **📤 Share on WhatsApp**, then cancel the share sheet | You stay on the summary ("Not shared.") |
| 11 | ⚙️ → **Export backup**, then **Restore backup** with the same file | "0 added (N already here)"; nothing duplicated |
| 12 | ⚙️ → spoken **मराठी**, say `गुप्ते काकूंकडून पाचशे रुपये उचल घेतली` → `हो` | Marathi read-back and save |
| 13 | Open `/#/bench` | **30 / 30 sentences parsed correctly** |

Correction variants: `nahi, Verma ji` (household), `nahi, kal` (date), plain `nahi` (asks what to change), or **✏️ Correct** to fix it by hand.

## 4. Hooks for automated (AI / headless) evaluation

* Stable selectors: `screen-lang`, `mute`, `mic`, `type-input`, `draft-card`, `draft-amount`, `draft-type`, `draft-house`, `confirm`, `correct`, `correct-amount`, `hear-again`, `voice-status` (with `data-status`), `notice`, `household-<id>`, `quick-<type>-<id>`, `quick-amount-<id>`, `quick-next-<id>`, `payday-card`, `owed`, `received`, `balance`, `add-payment`, `payment-amount`, `payment-save`, `change-terms`, `terms-from`, `terms-pay`, `terms-save`, `summary`, `share`, `export`, `restore-file`, `restore-plan`, `restore-go`, `test-voice-btn`, `bench-score`.
* Headless browsers have no microphone: drive the flow through `[data-testid=type-input]` + Enter, or replace `window.SpeechRecognition` **and** `window.webkitSpeechRecognition` (Chrome now has the unprefixed one) with a scripted fake.
* Playback-failure check: replace `speechSynthesis.speak` with a no-op; after ~3.5 s `voice-status` has `data-status="failed"`, the draft stays with Confirm/Correct, and the recogniser is not started again.

### Browser checks run for v2 (Chrome, desktop)

1. **Language change mid-draft:** Advance → type 450 → switch screen to मराठी → value still 450; Next → Correct → 425 → switch to Hinglish → value 425, card ₹425.
2. **Offline manual entry (production build):** `npm run build && npx vite preview --port 8080`; open once online and wait for the service worker (`navigator.serviceWorker.ready`); stop the server (or use airplane mode on a phone); reload → app opens (JS/CSS served from cache storage); Advance 250 → Confirm → reload → the entry is still shown.

### Redesigned interface (DESIGN.md)

Run `npm run build`, then `node scripts/test-v4.mjs` (headless Chrome; Node 22+, or Node 20 with `node --experimental-websocket`).

What it checks:
- Onboarding, Today, the answer card, Houses, a house page (calendar), Money, All entries and Settings at 360, 390, 768 and 1440 px, at 100% and 130% text, in Hinglish, Marathi and English, with a long household name.
- No horizontal scroll; no clipped figure, total, title, button or table cell; no emoji or symbol glyphs as text (icons are SVG, always next to a word, and hidden from screen readers); one microphone.
- A complete draft shows Yes / Change / Cancel, also when the read-back could not be played, and a double tap saves once.

Screenshots go to `docs/screens/v4/` (or `V4_SCREENS`). The classic layout is still reachable with `?ui=v3`.

## 5. Voice output

The read-back uses the phone's own voice, **no key needed**. The app picks the most natural **female** voice installed: Google हिन्दी (Android/Chrome), Microsoft Swara / Aarohi "Natural" (Edge/Windows), Apple Lekha / Kiyara (iOS/macOS); known male voices are skipped, and the pace and pitch are tuned for a warmer sound. ⚙️ Settings shows which voice was chosen. If a phone has no Hindi voice, install "Google Speech Services" → Hindi. An optional Sarvam key switches to Sarvam's neural voice.
