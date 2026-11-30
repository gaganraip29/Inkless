# Testing Mera Hisaab

No API keys or environment variables are needed for anything on this page.

## 1. One-command verification

| Platform | Command | What it checks |
|---|---|---|
| Linux / macOS / WSL | `bash scripts/verify.sh` | install → type-check → 87 unit tests → production build → Docker build, run and HTTP probes |
| Windows PowerShell | `powershell -ExecutionPolicy Bypass -File scripts/verify.ps1` | the same |
| Docker only | `docker build -f Dockerfile.test -t mera-hisaab-test .` | type-check + all unit tests inside a container |

The script prints `ALL CHECKS PASSED` at the end, or stops at the first failure. Docker checks are skipped if `docker` is not installed (`SKIP_DOCKER=1` skips them on purpose).

## 2. Run the app

```bash
docker build -t mera-hisaab .
docker run --rm -p 8080:8080 mera-hisaab        # → http://localhost:8080   (health: /healthz)
```

or, without Docker: `npm install && npm run dev` → http://localhost:5173

Use **Chrome** (Android or desktop). Allow the microphone when asked. Speech recognition works on `localhost` and `https` only.

## 3. Manual test script (5 minutes)

Live link: **https://gaganraip29.github.io/Inkless/**. Choose **English**, **हिंदी** or **मराठी** (first screen or **EN / हिं / मरा** in the top bar). The choice switches the screen, the listening language and the voice together. English test lines: `Sharma ji, sweeping and dishes done, got 500 advance` → `no, 300` → `yes` → `How much does Sharma ji owe me?` → `Where did I work today?`.


Each line can be **spoken** after tapping 🎤, or **typed** in **⌨️ Likh kar** (the type box uses the same dialogue engine).

| # | Do / say | Expected result |
|---|---|---|
| 1 | Open the app, tap **हिंदी** | Home screen; three households (Gupta, Sharma, Verma); welcome line spoken in a female voice |
| 2 | `Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila` | Read-back: *Sharma ji — jhaadu, bartan, paanch sau rupaye advance. Sahi hai?* + ✓ / ✗ buttons |
| 3 | `nahi, teen sau` | Read-back again with **teen sau** |
| 4 | `haan` | ✅ *Likh liya ✓* + chime; Sharma card shows ₹300 advance |
| 5 | `Aaj Verma ji ke yahan chutti` → `ho` | Leave saved for Verma, today |
| 6 | `Gupta ji ke yahan party ka kaam, do sau extra` → `haan` | Extra ₹200 saved for Gupta |
| 7 | `Mehra ji ke yahan bartan ho gaya` | *"mehra" nahi mila. Kaunse ghar? Gupta, Sharma ya Verma?* → say `Verma` → read-back → `ho` |
| 8 | `Sharma ji ka kitna hua?` | Spoken answer with days, leave, advance, extra and **Aapka hisaab: ₹…** |
| 9 | `Aaj kahan kaam kiya?` | Today's recap across households |
| 10 | `Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti` → `haan` | A new household card "Mehta ji" appears |
| 11 | Tap **Sharma ji** card | Payday card with formula, employer summary (switch English / हिंदी / मराठी), 📤 Share opens the share sheet or WhatsApp |
| 12 | Tap an entry → ✏️ edit the amount → 💾 | Amount changes; tapping the entry shows the original words and the edit history |
| 13 | Reload the page / close and reopen the tab | Everything is still there |
| 14 | ⚙️ → **Load a sample month** | Realistic balances on every card |
| 15 | ⚙️ → **मराठी**, then say `गुप्ते काकूंकडून पाचशे रुपये उचल घेतली` → `हो` | Marathi read-back and save |
| 16 | Open `/#/bench` | **30 / 30 sentences parsed correctly**; type any sentence to see the parsed JSON |

Correction variants to try at step 3: `nahi, Verma ji` (changes household), `nahi, kal` (changes date to yesterday), plain `nahi` (the app asks what to change).

## 4. Hooks for automated (AI / headless) evaluation

* Stable selectors: `[data-testid=lang-en]` / `lang-hi` / `lang-mr` (language switch), `[data-testid=pick-en]` (English on the first screen), `[data-testid=mic]`, `type-input`, `conversation-log`, `turn-me`, `turn-app`, `confirm-bar`, `household-h-sharma`, `payday-card`, `owed`, `summary`, `entry-row`, `bench-score`, `bench-input`, `bench-json`.
* Headless browsers have no microphone: drive the flow through `[data-testid=type-input]` + Enter. The app works the same; read-back appears as text in `conversation-log` (speech output is skipped when the browser has no voices).
* `/#/bench` needs no setup and shows the score in `[data-testid=bench-score]`.
* Example (Playwright):

```js
await page.goto("http://localhost:8080/");
await page.getByText("हिंदी").first().click();
await page.getByRole("button", { name: /Likh kar/ }).click();
const say = async (t) => { await page.getByTestId("type-input").fill(t); await page.keyboard.press("Enter"); };
await say("Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila");
await expect(page.getByTestId("conversation-log")).toContainText("paanch sau rupaye advance. Sahi hai?");
await say("nahi, teen sau");
await expect(page.getByTestId("conversation-log")).toContainText("teen sau rupaye advance");
await say("haan");
await say("Sharma ji ka kitna hua?");
await expect(page.getByTestId("conversation-log")).toContainText("Aapka hisaab");
await page.goto("http://localhost:8080/#/bench");
await expect(page.getByTestId("bench-score")).toContainText("30 / 30");
```

## 5. Voice output

The read-back uses the phone's own voice, **no key needed**. The app picks the most natural **female** voice installed: Google हिन्दी (Android/Chrome), Microsoft Swara / Aarohi "Natural" (Edge/Windows), Apple Lekha / Kiyara (iOS/macOS); known male voices are skipped, and the pace and pitch are tuned for a warmer sound. ⚙️ Settings shows which voice was chosen. If a phone has no Hindi voice, install "Google Speech Services" → Hindi. An optional Sarvam key switches to Sarvam's neural voice.
