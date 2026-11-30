"""Builds docs/Mera-Hisaab-Pitch-Deck.pdf: a 16:9 visual deck (screenshots, stat cards, diagrams).
Run:  python scripts/build_deck.py      (needs: pip install pymupdf)
Content mirrors PITCH.md, spread over many slides so no slide is a wall of text.
"""
import os
import fitz  # PyMuPDF

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(ROOT, "docs", "screens")
V4 = os.path.join("v4", "")
OUT = os.path.join(ROOT, "docs", "Mera-Hisaab-Pitch-Deck.pdf")

W, H = 960, 540
GREEN, GREEN2, CREAM, GOLD, RED, INK, MUTED, WHITE = (
    (15 / 255, 81 / 255, 50 / 255), (25 / 255, 135 / 255, 84 / 255), (246 / 255, 243 / 255, 234 / 255),
    (224 / 255, 165 / 255, 38 / 255), (192 / 255, 57 / 255, 43 / 255), (29 / 255, 29 / 255, 27 / 255),
    (107 / 255, 106 / 255, 99 / 255), (1, 1, 1))
LIGHT = (231 / 255, 241 / 255, 236 / 255)
YELLOW = (1, 244 / 255, 214 / 255)

CSS = """
* { font-family: sans-serif; color: #1d1d1b; }
p, li { font-size: 14px; line-height: 1.35; margin: 0 0 6px 0; }
ul, ol { margin: 0; padding-left: 18px; }
b { color: #0f5132; }
.big { font-size: 18px; }
.muted { color: #6b6a63; font-size: 12px; }
.quote { font-size: 17px; font-style: italic; color: #0f5132; }
table { border-collapse: collapse; width: 100%; }
td, th { border: 1px solid #d8d2bf; padding: 4px 6px; font-size: 11.5px; vertical-align: top; }
th { background-color: #e7f1ec; color: #0f5132; text-align: left; }
h3 { font-size: 15px; color: #0f5132; margin: 0 0 4px 0; }
code { font-family: monospace; font-size: 12px; }
"""

doc = fitz.open()
n_slide = 0


def new_slide(title, kicker=""):
    global n_slide
    n_slide += 1
    pg = doc.new_page(width=W, height=H)
    pg.draw_rect(fitz.Rect(0, 0, W, H), color=None, fill=CREAM)
    pg.draw_rect(fitz.Rect(0, 0, W, 64), color=None, fill=GREEN)
    pg.draw_rect(fitz.Rect(0, 64, W, 68), color=None, fill=GOLD)
    html(pg, fitz.Rect(28, 10, W - 120, 62),
         f"<p style='font-size:24px;color:#ffffff;font-weight:bold;margin:0'>{title}</p>"
         + (f"<p style='font-size:11px;color:#d9f2e1;margin:0'>{kicker}</p>" if kicker else ""))
    html(pg, fitz.Rect(W - 170, 22, W - 20, 50),
         "<p style='font-size:12px;color:#ffffff;text-align:right;margin:0'>मेरा हिसाब · Mera Hisaab</p>")
    html(pg, fitz.Rect(28, H - 24, W - 28, H - 6),
         f"<p class='muted' style='margin:0'>Team Inkless · India Runs on Voice, Round 2 · {n_slide}</p>")
    return pg


def html(pg, rect, body, scale_ok=True):
    pg.insert_htmlbox(rect, body, css=CSS, scale_low=0.5 if scale_ok else 1)


def card(pg, rect, fill=WHITE, border=(0.86, 0.82, 0.75)):
    pg.draw_rect(rect, color=border, fill=fill, width=0.8, radius=0.08)


def stat(pg, rect, num, label, fill=WHITE, numcolor="#0f5132"):
    card(pg, rect, fill)
    html(pg, fitz.Rect(rect.x0 + 8, rect.y0 + 10, rect.x1 - 8, rect.y1 - 6),
         f"<p style='font-size:30px;font-weight:bold;color:{numcolor};text-align:center;margin:0'>{num}</p>"
         f"<p style='font-size:12.5px;text-align:center;margin:4px 0 0 0'>{label}</p>")


def phone(pg, name, rect):
    """Screenshot inside a dark phone frame."""
    path = os.path.join(SCR, name)
    pg.draw_rect(rect, color=None, fill=INK, radius=0.09)
    inner = fitz.Rect(rect.x0 + 7, rect.y0 + 14, rect.x1 - 7, rect.y1 - 14)
    if os.path.exists(path):
        pg.insert_image(inner, filename=path, keep_proportion=True)
    pg.draw_rect(fitz.Rect((rect.x0 + rect.x1) / 2 - 18, rect.y0 + 5, (rect.x0 + rect.x1) / 2 + 18, rect.y0 + 9),
                 color=None, fill=(0.3, 0.3, 0.3), radius=0.5)


def arrow(pg, x0, y0, x1, y1, color=GREEN):
    pg.draw_line(fitz.Point(x0, y0), fitz.Point(x1, y1), color=color, width=2)
    pg.draw_polyline([fitz.Point(x1 - 7, y1 - 5), fitz.Point(x1, y1), fitz.Point(x1 - 7, y1 + 5)], color=color, width=2)


def flow(pg, y, steps, fills=None, h=74):
    n = len(steps)
    gap = 22
    w = (W - 56 - gap * (n - 1)) / n
    for i, s in enumerate(steps):
        x = 28 + i * (w + gap)
        r = fitz.Rect(x, y, x + w, y + h)
        card(pg, r, (fills[i] if fills else WHITE))
        html(pg, fitz.Rect(r.x0 + 5, r.y0 + 6, r.x1 - 5, r.y1 - 4), f"<p style='font-size:12px;text-align:center;margin:0'>{s}</p>")
        if i < n - 1:
            arrow(pg, r.x1 + 2, y + h / 2, r.x1 + gap - 2, y + h / 2)


# ---------------------------------------------------------------- 1 title
n_slide += 1
pg = doc.new_page(width=W, height=H)
pg.draw_rect(fitz.Rect(0, 0, W, H), color=None, fill=GREEN)
pg.draw_rect(fitz.Rect(0, H - 10, W, H), color=None, fill=GOLD)
html(pg, fitz.Rect(56, 90, 600, 470), """
<p style='font-size:54px;font-weight:bold;color:#ffffff;margin:0'>मेरा हिसाब</p>
<p style='font-size:34px;font-weight:bold;color:#e0a526;margin:0 0 14px 0'>Mera Hisaab</p>
<p style='font-size:21px;color:#ffffff;margin:0 0 6px 0'><i>"Bolo, hisaab likh jayega."</i></p>
<p style='font-size:15px;color:#d9f2e1;margin:0 0 26px 0'>Say it, and the record keeps itself.</p>
<p style='font-size:16px;color:#ffffff;margin:0'>A voice-first work diary for India's domestic workers.<br/>Hindi · Hinglish · Marathi · on her own phone.</p>
<p style='font-size:13px;color:#d9f2e1;margin:28px 0 0 0'>Team Inkless · India Runs on Voice (Scaler × Wispr Flow), Round 2</p>
""")
phone(pg, V4 + "390-answer.png", fitz.Rect(660, 40, 880, 505))

# ---------------------------------------------------------------- 2 one sentence
pg = new_slide("In one sentence")
html(pg, fitz.Rect(40, 90, W - 40, 200), """
<p class='big'>After each house she says <b>one short sentence</b>, in Hindi, Hinglish or Marathi. The app keeps her own
dated record of <b>work, leave, advances and extra tasks</b>. On payday it answers <b>"kitna hua?"</b> out loud and sends the
employer a clear summary on WhatsApp.</p>""")
for i, (ic, t, d) in enumerate([
        ("🧾", "Her own record", "Not the employer's notebook. The person with no payslip finally holds the proof."),
        ("🗣️", "Her own voice", "No typing, no English, no reading. One sentence, read back, confirmed by 'haan'."),
        ("📱", "Her own phone", "No account, no server. Entries are saved on her phone and leave only when she shares.")]):
    x = 40 + i * 298
    r = fitz.Rect(x, 230, x + 280, 470)
    card(pg, r, WHITE)
    html(pg, fitz.Rect(r.x0 + 14, r.y0 + 16, r.x1 - 14, r.y1 - 10),
         f"<p style='font-size:40px;text-align:center;margin:0'>{ic}</p><h3 style='text-align:center;font-size:19px'>{t}</h3>"
         f"<p style='text-align:center'>{d}</p>")

# ---------------------------------------------------------------- 3 problem stats
pg = new_slide("The problem: pay settled from someone else's memory", "Sources: PIB 10 Mar 2025; Crux survey Dec 2020 (cited in the PRD)")
html(pg, fitz.Rect(40, 86, W - 40, 170), """
<p class='big'>Domestic workers are paid on <b>spoken agreements</b>. Nothing is written down: not the monthly amount, not the days off,
not the ₹500 taken mid-month, not the Sunday party she stayed late for. On payday it is settled from memory, usually the
<b>employer's</b> memory and the <b>employer's</b> notebook.</p>""")
stat(pg, fitz.Rect(40, 200, 330, 380), "2,89,04,451", "domestic &amp; household workers registered on e-Shram (3 Mar 2025). About 2.9 crore, and only the registered ones.")
stat(pg, fitz.Rect(335, 200, 625, 380), "99%", "of ~12,000 surveyed domestic workers (six northeast states) had <b>only oral contracts</b>", numcolor="#c0392b")
stat(pg, fitz.Rect(630, 200, 920, 380), "7 days", "a week is what most of them work, and most get <b>no annual leave without a pay cut</b>", numcolor="#c0392b")
html(pg, fitz.Rect(40, 400, W - 40, 500), """
<p class='quote' style='text-align:center'>A worker serving three or four households carries every day, every leave and every advance in her head, for every house and every month.</p>""")

# ---------------------------------------------------------------- 4 what goes wrong
pg = new_slide("What goes wrong every month")
items = [("🏖️", "Leave disputes", "Pay is cut for leave that the worker remembers differently. Nobody can check."),
         ("💸", "Advances", "Money taken mid-month is forgotten, or it is counted twice."),
         ("🎉", "Unpaid extras", "A party, guests, deep cleaning before Diwali: unpaid, because nothing was agreed in writing."),
         ("📒", "Tools for the other side", "Salary and attendance apps are built for the employer to keep. The weakest party has no record at all.")]
for i, (ic, t, d) in enumerate(items):
    x = 40 + (i % 2) * 445
    y = 95 + (i // 2) * 200
    r = fitz.Rect(x, y, x + 430, y + 180)
    card(pg, r, WHITE if i % 3 else YELLOW)
    html(pg, fitz.Rect(r.x0 + 16, r.y0 + 14, r.x1 - 16, r.y1 - 10),
         f"<p style='font-size:34px;margin:0'>{ic}</p><h3 style='font-size:20px'>{i + 1}. {t}</h3><p style='font-size:15px'>{d}</p>")

# ---------------------------------------------------------------- 5 users
pg = new_slide("Who it is for", "Personas are illustrative, to be replaced by what we hear in interviews")
for i, (ic, who, desc, need, cons) in enumerate([
        ("👩", "Sunita: the worker (the only user)", "Part-time domestic worker, 3–4 households: jhaadu-pocha, bartan, some cooking. Hindi at work, Marathi at home.",
         "Know what each house owes; prove her leave and advances; <b>say it, not type it</b>.",
         "Basic Android phone, sometimes shared with family; limited reading; short gaps between jobs; patchy data."),
        ("🏠", "Sharma ji: the employer (receives the summary)", "A household that pays Sunita a fixed monthly amount.",
         "A clear, short monthly summary, so pay is settled <b>without an argument</b>.",
         "Will not install an app. Reads WhatsApp. May prefer English or Hindi.")]):
    x = 40 + i * 445
    r = fitz.Rect(x, 92, x + 430, 490)
    card(pg, r, WHITE)
    html(pg, fitz.Rect(r.x0 + 16, r.y0 + 14, r.x1 - 16, r.y1 - 10),
         f"<p style='font-size:46px;margin:0'>{ic}</p><h3 style='font-size:19px'>{who}</h3><p>{desc}</p>"
         f"<p><b>Needs:</b> {need}</p><p><b>Constraints:</b> {cons}</p>")

# ---------------------------------------------------------------- 6 future personas
pg = new_slide("Built for more workers: a vocabulary file, not a rewrite")
for i, (ic, who, d) in enumerate([
        ("🔧", "Ravi, garage mechanic", "Log jobs, parts and udhaar (credit) by voice in a noisy workshop; ask \"is mahine kitna kamaya?\""),
        ("🧵", "Meena, home tailor", "Orders, advances and delivery dates per customer; many small orders, paid in parts.")]):
    x = 40 + i * 445
    r = fitz.Rect(x, 92, x + 430, 260)
    card(pg, r, WHITE)
    html(pg, fitz.Rect(r.x0 + 16, r.y0 + 12, r.x1 - 16, r.y1 - 8), f"<p style='font-size:34px;margin:0'>{ic}</p><h3 style='font-size:18px'>{who}</h3><p>{d}</p>")
card(pg, fitz.Rect(40, 280, W - 40, 495), LIGHT)
html(pg, fitz.Rect(58, 294, W - 58, 490), """
<h3 style='font-size:17px'>The same model for every persona</h3>
<p>A <b>person or customer</b>, <b>dated entries with an amount</b>, and <b>spoken questions</b> over them. Only the task vocabulary and the summary template change.</p>
<p>All persona words live in <code>src/vocab/domestic.ts</code>. <code>src/vocab/garage.ts</code> is a second persona, and a unit test runs
<i>"Ravi ji ki gaadi ka puncture aur oil ho gaya"</i> through the <b>same parser</b> and gets <code>[puncture, oil]</code>.</p>
<p class='muted'>Launch order: domestic workers first (clearest pain, verified data) → a second segment only once the pilot's retention holds.</p>""")

# ---------------------------------------------------------------- 7 why voice
pg = new_slide("Why voice")
html(pg, fitz.Rect(40, 95, 600, 500), """
<ul>
<li class='big' style='margin-bottom:14px'><b>No typing, no English, no reading</b> anywhere in the core flow.</li>
<li class='big' style='margin-bottom:14px'><b>Logging takes seconds</b> between homes, even with busy or wet hands.</li>
<li class='big' style='margin-bottom:14px'><b>It matches how these agreements are already made: out loud.</b> The record now takes the same form as the agreement.</li>
<li class='big' style='margin-bottom:14px'>Speaking to a phone is likely already familiar from <b>WhatsApp voice notes</b> (an assumption we will confirm in interviews).</li>
<li class='big'>The <b>only</b> control the core flow needs is the mic button. Sharing is one more tap, because sending must always be her choice.</li>
</ul>""")
phone(pg, V4 + "390-draft-voice-ok.png", fitz.Rect(680, 80, 900, 505))

# ---------------------------------------------------------------- 8 every step is spoken
pg = new_slide("Every step of the task is spoken")
html(pg, fitz.Rect(40, 86, W - 40, 505), """
<table>
<tr><th>Step</th><th>She says</th><th>The app says</th></tr>
<tr><td><b>Log</b></td><td><i>"Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila."</i></td><td>"Sharma ji — jhaadu, bartan, paanch sau rupaye advance. Sahi hai?"</td></tr>
<tr><td><b>Correct</b></td><td><i>"Nahi, teen sau."</i></td><td>"Sharma ji — jhaadu, bartan, teen sau rupaye advance. Sahi hai?"</td></tr>
<tr><td><b>Confirm</b></td><td><i>"Haan."</i></td><td>"Likh liya." + a chime</td></tr>
<tr><td><b>Missing field</b></td><td><i>"Mehra ji ke yahan bartan ho gaya."</i></td><td>"Mehra nahi mila. Kaunse ghar? Gupta, Sharma ya Verma?"</td></tr>
<tr><td><b>Payday</b></td><td><i>"Sharma ji ka kitna hua?"</i></td><td>"November: 27 din kaam, 3 chutti, 500 advance, 200 extra. Aapka hisaab: ₹2,600."</td></tr>
<tr><td><b>Recap</b></td><td><i>"Aaj kahan kaam kiya?"</i></td><td>"Aaj: Sharma ji — jhaadu, bartan; Verma ji — chutti."</td></tr>
<tr><td><b>New house</b></td><td><i>"Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti."</i></td><td>"Naya ghar: Mehta ji — chaar hazaar rupaye mahina… Sahi hai?"</td></tr>
<tr><td><b>Marathi</b></td><td><i>"गुप्ते काकूंकडून पाचशे रुपये उचल घेतली"</i></td><td>"गुप्ता जी — 500 रुपये उचल. बरोबर आहे का?"</td></tr>
</table>""")

# ---------------------------------------------------------------- 9 demo flow diagram
pg = new_slide("The demo flow: one continuous take, end to end")
flow(pg, 110, ["🎤<br/><b>Tap &amp; speak</b><br/>one sentence", "🔊<br/><b>Read-back</b><br/>\"Sahi hai?\"",
               "✏️<br/><b>Spoken fix</b><br/>\"nahi, teen sau\"", "✅<br/><b>\"Haan\"</b><br/>saved on phone",
               "💰<br/><b>\"Kitna hua?\"</b><br/>spoken total", "📤<br/><b>Share</b><br/>WhatsApp summary"],
     fills=[LIGHT, YELLOW, (1, 0.9, 0.88), (0.85, 0.95, 0.88), YELLOW, LIGHT], h=92)
card(pg, fitz.Rect(40, 230, 470, 495), WHITE)
html(pg, fitz.Rect(56, 242, 456, 490), """
<h3>Safety rules in the loop</h3>
<ul><li><b>Money is never saved without a confirm.</b></li>
<li>A wrong reading loops back through a <b>spoken correction</b>; only confirmed entries reach the payday total.</li>
<li>A missing field is asked for <b>alone</b> (house, amount or type), never the whole sentence again.</li>
<li>No answer in 5 s → asked once more → left on screen, unconfirmed, with a tap-to-confirm button.</li></ul>""")
card(pg, fitz.Rect(490, 230, W - 40, 495), YELLOW)
html(pg, fitz.Rect(506, 242, W - 56, 490), """
<h3>Lead with the payoff, not data entry</h3>
<p>The demo opens on the <b>payday question</b> and the <b>employer's WhatsApp</b>, the moment the product exists for, then shows how
one sentence a day built that record.</p>
<p class='muted'>Read-back starts the moment she stops speaking: the parser runs on the phone in under 1 ms.</p>""")

# ---------------------------------------------------------------- 10-12 screenshots
pg = new_slide("The app: one mic, read-back and spoken correction", "Real screenshots of the running app (390 px phone viewport, single-mic design)")
phone(pg, V4 + "390-onboarding.png", fitz.Rect(40, 80, 250, 505))
phone(pg, V4 + "390-draft-voice-ok.png", fitz.Rect(275, 80, 485, 505))
html(pg, fitz.Rect(510, 90, W - 40, 500), """
<h3>① First run: two choices, then Start</h3>
<p>The language she speaks (Hindi/Hinglish or Marathi) and the screen language (English, Hinglish or मराठी). Choosing <b>English</b> makes the mic and the voice English too. No account, no sample data unless she asks for the demo.</p>
<h3>② One mic. Speak, hear it back, fix it by voice</h3>
<p>The entry is shown big (<b>₹100 Advance · Sharma ji · Aaj</b>) and read back: "likh doon?". "Nahi, teen sau" changes only the amount. Nothing is saved without her yes.</p>""")

pg = new_slide("The app: the payday answer and the month at a glance")
phone(pg, V4 + "390-answer.png", fitz.Rect(40, 80, 250, 505))
phone(pg, V4 + "390-overview.png", fitz.Rect(275, 80, 485, 505))
html(pg, fitz.Rect(510, 90, W - 40, 500), """
<h3>③ "Mehta ji ka kitna hua?"</h3>
<p>One big number (<b>₹4,000 milna baaki</b>), one spoken sentence, and a small money table: salary, advances, what is due, what is left. The voice, the screen and the WhatsApp summary all use the same figures.</p>
<h3>④ Saransh: the whole month</h3>
<p>Money received, money paid, still to receive, still to pay, per household. "Phir suniye" replays the answer; "WhatsApp par bhejo" shares it.</p>""")

pg = new_slide("The app: correct by tap, money she owes, works in the dark")
phone(pg, V4 + "390-change-sheet.png", fitz.Rect(40, 80, 250, 505))
phone(pg, V4 + "390-to-pay-light.png", fitz.Rect(275, 80, 485, 505))
html(pg, fitz.Rect(510, 90, W - 40, 500), """
<h3>⑤ Check before saving</h3>
<p>"Entry badliye" shows exactly what will be saved, with <b>Haan, sahi</b>, <b>Badlo</b>, <b>Phir suno</b>, <b>Chhodo</b>. If the phone has no voice in her language, the screen says so instead of staying silent.</p>
<h3>⑥ Both directions of money</h3>
<p>"Ramesh bhai ko kitna dena baaki hai?" → <b>₹300 dena baaki</b>, with the dated payments behind it. Salary received, advances and money she owes are kept apart.</p>
<h3>⑦ History she can trust</h3>
<p>Every entry keeps the words she said; edits keep a history. Light and dark mode, large type, 360 px phones.</p>""")

# ---------------------------------------------------------------- 13 summary in 3 languages
pg = new_slide("What the employer receives, in their own language")
for i, (lang, txt) in enumerate([
        ("English", "Mera Hisaab · Sunita · November 2026 · Sharma household<br/>Days worked: 27 · Leave: 3 (2 allowed) · Advance: 500 · Extra: 200<br/>Amount due: <b>₹2,600</b><br/>Recorded by voice on Sunita's phone, entry by entry."),
        ("हिंदी", "मेरा हिसाब · Sunita · नवंबर 2026 · शर्मा परिवार<br/>काम के दिन: 27 · छुट्टी: 3 (2 की छूट) · एडवांस: 500 · एक्स्ट्रा: 200<br/>बकाया राशि: <b>₹2,600</b><br/>Sunita के फ़ोन पर, हर एंट्री बोलकर दर्ज की गई।"),
        ("मराठी", "मेरा हिशोब · Sunita · नोव्हेंबर 2026 · शर्मा कुटुंब<br/>कामाचे दिवस: 27 · सुट्ट्या: 3 (2 मान्य) · उचल: 500 · एक्स्ट्रा: 200<br/>देय रक्कम: <b>₹2,600</b><br/>Sunita यांच्या फोनवर, प्रत्येक नोंद बोलून केली.")]):
    x = 40 + i * 298
    r = fitz.Rect(x, 95, x + 280, 400)
    pg.draw_rect(r, color=None, fill=(0.86, 0.97, 0.78), radius=0.06)
    html(pg, fitz.Rect(r.x0 + 14, r.y0 + 12, r.x1 - 14, r.y1 - 10), f"<h3>💬 {lang}</h3><p style='font-size:13px'>{txt}</p>")
html(pg, fitz.Rect(40, 415, W - 40, 505), """
<p>Each household has its own employer language. The summary is <b>short and neutral</b>, so it settles pay rather than starting an argument.
It ends with a link to get the app: <b>every summary is distribution</b>, because the employer often has other staff (cook, driver).</p>""")

# ---------------------------------------------------------------- 14-15 differentiators
pg = new_slide("What makes it different (1/2)")
for i, (t, d) in enumerate([
        ("1 · The worker holds the record", "Every other attendance or salary tool is kept by the employer. This one sits in the pocket of the person who has no payslip."),
        ("2 · Read-back is mandatory for money", "Saved only after haan / ho / sahi. Corrections are spoken: \"nahi, teen sau\" or \"nahi, Verma ji\". One missing field is asked at a time."),
        ("3 · Every entry keeps what was said", "The raw transcript is stored and never edited. Edits keep a history; deletes are soft. Either side can check what was recorded and when."),
        ("4 · Real Indian speech, both scripts", "Devanagari from Chrome, typed Hinglish, Marathi suffixes (वर्मांकडे), number words (dedh, dhai, saadhe, पाचशे), dates (kal, parson, somvar, 15 tarikh).")]):
    x = 40 + (i % 2) * 445
    y = 92 + (i // 2) * 205
    r = fitz.Rect(x, y, x + 430, y + 190)
    card(pg, r, WHITE)
    html(pg, fitz.Rect(r.x0 + 16, r.y0 + 14, r.x1 - 16, r.y1 - 10), f"<h3 style='font-size:18px'>{t}</h3><p style='font-size:14.5px'>{d}</p>")

pg = new_slide("What makes it different (2/2)")
for i, (t, d, f) in enumerate([
        ("5 · Keyless, no backend", "No account, no login, no server holding anyone's data. The full product runs from a fresh clone with no keys. Keys only switch on upgrades: Sarvam speech-to-text and natural TTS, and a Claude fallback for unclear sentences.", WHITE),
        ("6 · Honest about offline", "We say \"entries are saved on your phone\", not \"works offline\". The browser decides where recognition runs and may need a connection. Records are always stored and readable offline.", YELLOW),
        ("7 · Built to extend", "A garage or tailor persona is a vocabulary file. The repository includes a garage vocabulary and a test that proves the same parser handles it.", LIGHT)]):
    x = 40 + i * 298
    r = fitz.Rect(x, 92, x + 280, 495)
    card(pg, r, f)
    html(pg, fitz.Rect(r.x0 + 14, r.y0 + 14, r.x1 - 14, r.y1 - 10), f"<h3 style='font-size:18px'>{t}</h3><p style='font-size:15px'>{d}</p>")

# ---------------------------------------------------------------- 15b what the redesign added
pg = new_slide("Beyond the MVP: what the second iteration added")
for i, (t, d, f) in enumerate([
        ("🧠 Remembers the conversation", "\"Aur batao\" reads the rows behind the last answer; \"uska advance?\" knows who \"uska\" is. Duplicate names are asked about, never guessed.", WHITE),
        ("🗣️ Voice commands", "Phir se (repeat), aur batao (detail), chup (mute), bas (stop), help, language change, and \"records dikhao\" / \"Sharma ji kholo\" to move between pages. Hands-free sessions.", LIGHT),
        ("💰 Money both ways", "Salary received vs advances vs money she owes others (\"Ramesh bhai ko 500 diye\"). Salary paid in parts; pay raises from a month onward, earlier months untouched.", YELLOW),
        ("🌐 Three languages, end to end", "English, Hinglish/हिंदी or मराठी: one choice sets the screen, the mic and the voice. Employer summaries in each household's own language.", LIGHT),
        ("🔧 Small jobs diary", "\"Splendor ki service 1200, mile 1000\": price, received and balance per job, for the garage persona.", WHITE),
        ("🛡️ Safer saving", "A save either fully happens or not at all; double taps never duplicate; demo data is kept apart from her real records; backup and restore.", (0.85, 0.95, 0.88))]):
    x = 40 + (i % 3) * 298
    y = 90 + (i // 3) * 205
    r = fitz.Rect(x, y, x + 280, y + 192)
    card(pg, r, f)
    html(pg, fitz.Rect(r.x0 + 12, r.y0 + 10, r.x1 - 12, r.y1 - 8), f"<h3 style='font-size:15px'>{t}</h3><p style='font-size:12.5px'>{d}</p>")

# ---------------------------------------------------------------- 16 proof
pg = new_slide("Proof that it works, measured today")
stats = [("30 / 30", "test sentences parsed correctly<br/>(PRD target 25/30)"), ("490 / 490", "unit tests pass,<br/>locally and in Docker"),
         ("₹2,600", "PRD worked example,<br/>exact, as a unit test"), ("&lt; 1 ms", "to understand a sentence<br/>on the phone, no network"),
         ("~0.75 s", "Docker: run → serving<br/>(nginx, /healthz)"), ("LIVE", "gaganraip29.github.io<br/>/Inkless/")]
for i, (num, lab) in enumerate(stats):
    x = 40 + (i % 3) * 205
    y = 88 + (i // 3) * 140
    stat(pg, fitz.Rect(x, y, x + 192, y + 126), num, lab, WHITE if i % 2 else LIGHT)
html(pg, fitz.Rect(40, 375, 650, 505), """
<p>✅ Repo starts with <b>no keys</b>: <code>npm install &amp;&amp; npm run dev</code> or <code>docker run</code>.</p>
<p>✅ Entries <b>survive a reload</b> and closing the tab (written the moment they are confirmed).</p>
<p>✅ Anyone can watch the parser score itself live at <code>/#/bench</code>, with no setup.</p>
<p>✅ Opens again with no internet after one visit (service worker caches the app; entries live on the phone).</p>""")
phone(pg, "7-test-bench.jpg", fitz.Rect(690, 80, 900, 505))

# ---------------------------------------------------------------- 17 architecture
pg = new_slide("How it is built: everything runs on the phone")
box = lambda r, t, f=WHITE: (card(pg, r, f), html(pg, fitz.Rect(r.x0 + 6, r.y0 + 6, r.x1 - 6, r.y1 - 4), f"<p style='font-size:12.5px;text-align:center;margin:0'>{t}</p>"))
box(fitz.Rect(40, 95, 250, 175), "🎤 <b>Speech in</b><br/>Web Speech API hi-IN / mr-IN<br/><span class='muted'>or Sarvam STT (key)</span>", LIGHT)
box(fitz.Rect(300, 95, 560, 175), "🧠 <b>Dialogue engine</b><br/>read-back · confirm · correct ·<br/>ask one missing field", YELLOW)
box(fitz.Rect(610, 95, 920, 175), "🔊 <b>Speech out</b><br/>best natural Hindi/Marathi voice + tones<br/><span class='muted'>or Sarvam neural TTS (key)</span>", LIGHT)
box(fitz.Rect(300, 215, 560, 295), "🔤 <b>Keyless parser</b> (&lt;1 ms)<br/>household · intent · amount · date · tasks<br/><span class='muted'>Claude only when unsure (key)</span>")
box(fitz.Rect(40, 215, 250, 295), "🧮 <b>Payday</b><br/>one pure, unit-tested function")
box(fitz.Rect(610, 215, 920, 295), "📤 <b>Share</b><br/>Web Share API / wa.me link → employer")
box(fitz.Rect(300, 335, 560, 415), "💾 <b>IndexedDB (Dexie)</b><br/>worker · households · entries<br/>raw_text + edit history", (0.85, 0.95, 0.88))
arrow(pg, 252, 135, 298, 135); arrow(pg, 562, 135, 608, 135)
arrow(pg, 430, 177, 430, 213); arrow(pg, 430, 297, 430, 333)
arrow(pg, 298, 255, 252, 255); arrow(pg, 562, 255, 608, 255)
html(pg, fitz.Rect(40, 430, W - 40, 505), """
<p style='text-align:center'><b>No backend. No account. Nothing stored on a server.</b> PWA (Vite + React + TypeScript), installable, app shell cached by a service worker.
Docker: multi-stage build → nginx-alpine, no Node at runtime.</p>""")

# ---------------------------------------------------------------- 18 parser pipeline
pg = new_slide("How a sentence is understood: the keyless parser")
flow(pg, 95, ["<b>1 · Normalise</b><br/>scripts, digits ५००, ₹, nukta", "<b>2 · Household</b><br/>strip ji/didi/kaku; exact, prefix, fuzzy",
              "<b>3 · Intent</b><br/>work · leave · advance · extra · total · today", "<b>4 · Amount</b><br/>sau, hazaar, dedh, dhai, saadhe, पाचशे",
              "<b>5 · Date</b><br/>aaj, kal, parson, somvar, 15 tarikh", "<b>6 · Decide</b><br/>read back, or ask the one missing field"],
     fills=[WHITE, LIGHT, WHITE, LIGHT, WHITE, YELLOW], h=96)
html(pg, fitz.Rect(40, 215, W - 40, 505), """
<table>
<tr><th>Heard (as Chrome returns it)</th><th>Understood</th></tr>
<tr><td>शर्मा जी झाड़ू बर्तन हो गया</td><td>Sharma · work · [jhaadu, bartan] · today</td></tr>
<tr><td>15 tarikh ko Verma ji se do hazaar udhaar liya</td><td>Verma · advance · ₹2,000 · 15 Nov</td></tr>
<tr><td>Sharma ji saadhe teen sau extra deep cleaning</td><td>Sharma · extra · ₹350 · [deep cleaning]</td></tr>
<tr><td>आज वर्मांकडे सुट्टी</td><td>Verma · leave · today (Marathi suffix handled)</td></tr>
<tr><td>शर्मा जी पिछले महीने का हिसाब कितना हुआ</td><td>Total · Sharma · October</td></tr>
</table>
<p class='muted'>Every keyword is stored in both scripts. Deterministic, private and testable. Claude is a fallback, never a requirement.</p>""")

# ---------------------------------------------------------------- 19 payday rule
pg = new_slide("The payday rule: transparent, tested, fair by default")
card(pg, fitz.Rect(40, 95, W - 40, 205), YELLOW)
html(pg, fitz.Rect(60, 108, W - 60, 200), """
<p style='font-size:21px;text-align:center;margin:0'><b>owed = monthly pay − advances + extras − leave deduction</b></p>
<p style='font-size:15px;text-align:center;margin:8px 0 0 0'>leave deduction = max(0, leave days − allowed leave) × round(monthly pay ÷ working days)</p>""")
flow(pg, 230, ["₹3,000<br/>monthly pay", "− ₹500<br/>advance", "+ ₹200<br/>extra", "− ₹100<br/>1 extra leave day × ₹100", "= <b>₹2,600</b><br/>owed"],
     fills=[WHITE, (1, 0.9, 0.88), (0.85, 0.95, 0.88), (1, 0.9, 0.88), YELLOW], h=70)
html(pg, fitz.Rect(40, 320, W - 40, 505), """
<ul>
<li>The deduction applies <b>only if that household opted in</b>. By default, leave is shown and nothing is deducted.</li>
<li>Whole rupees; the per-day rate is rounded to the nearest rupee. Two entries on one day count as one day.</li>
<li><b>Only confirmed entries count</b>; unconfirmed ones are shown separately. Deleted entries and other months are ignored.</li>
<li>Always presented as <b>"your record"</b>, never as a legal entitlement. The app keeps a record; it does not rule on who is right.</li>
</ul>""")

# ---------------------------------------------------------------- 20 trust
pg = new_slide("Trust and privacy")
for i, (ic, t, d) in enumerate([
        ("🔒", "No server stores entries", "Only two things leave the phone: speech audio sent to the recogniser, and the summary she chooses to share."),
        ("🙅", "No account, no login", "The privacy line is stated on first run, in her language."),
        ("📜", "An audit trail", "Raw words kept; edits keep history; deletes are soft. Export to JSON gives her a portable copy."),
        ("👪", "Shared phones", "A real risk. History today; an optional 4-digit PIN lock is on the roadmap (P2).")]):
    x = 40 + (i % 2) * 445
    y = 92 + (i // 2) * 205
    r = fitz.Rect(x, y, x + 430, y + 190)
    card(pg, r, WHITE if i % 3 else LIGHT)
    html(pg, fitz.Rect(r.x0 + 16, r.y0 + 14, r.x1 - 16, r.y1 - 10), f"<p style='font-size:32px;margin:0'>{ic}</p><h3 style='font-size:18px'>{t}</h3><p style='font-size:14.5px'>{d}</p>")

# ---------------------------------------------------------------- 21 dependencies
pg = new_slide("What the product depends on, stated openly")
html(pg, fitz.Rect(40, 90, W - 40, 505), """
<table>
<tr><th>Dependency</th><th>How we handle it</th></tr>
<tr><td><b>1.</b> Speech recognition accuracy on real accents and noisy kitchens</td><td>Mandatory read-back for money; spoken correction; one-field follow-ups; fuzzy household matching; optional Sarvam STT</td></tr>
<tr><td><b>2.</b> An Android phone with Chrome and some mobile data</td><td>Entries are stored offline regardless; an offline voice queue is next on the roadmap</td></tr>
<tr><td><b>3.</b> A Hindi or Marathi voice on the phone for read-back</td><td>The app picks the most natural installed voice; falls back to text + tones; Sarvam neural TTS with a key</td></tr>
<tr><td><b>4.</b> Employers accepting a worker-held record</td><td>Short, neutral summary in the employer's language; raw transcripts kept; pilot through partners employers trust</td></tr>
<tr><td><b>5.</b> Workers trusting that the record stays on their phone</td><td>No server, no account; stated on first run in her language; export her own data</td></tr>
</table>""")

# ---------------------------------------------------------------- 22 launch
pg = new_slide("Launch plan: validate, pilot, then grow")
phases = [("0 · Validate", "3–5 interviews + hands-on tries, 10 min each, with consent", "≥3 of 5 say they'd log daily"),
          ("1 · Pilot", "50 workers, one city, 30 days, via a domestic workers' union, NGO or RWA", "60% log ≥4 days/week; 50% of paydays settled with the summary"),
          ("2 · Grow", "More cities via the same partners; employers refer their other staff", "Retention holds beyond 60 days"),
          ("3 · New segment", "Garage mechanics or tailors: new vocabulary + summary template", "Phase 2 retention holds")]
pg.draw_line(fitz.Point(60, 150), fitz.Point(W - 60, 150), color=GOLD, width=4)
for i, (t, d, g) in enumerate(phases):
    x = 40 + i * 222
    pg.draw_circle(fitz.Point(x + 100, 150), 12, color=None, fill=GREEN)
    html(pg, fitz.Rect(x, 95, x + 210, 135), f"<h3 style='text-align:center;font-size:17px'>{t}</h3>")
    r = fitz.Rect(x, 175, x + 210, 420)
    card(pg, r, WHITE)
    html(pg, fitz.Rect(r.x0 + 10, r.y0 + 10, r.x1 - 10, r.y1 - 8), f"<p>{d}</p><p><b>Gate:</b> {g}</p>")
html(pg, fitz.Rect(40, 432, W - 40, 505), """
<p><b>Distribution is built in:</b> every summary a worker sends reaches an employer, who often has other household staff. The summary
carries a short line and a link to get the app. The product spreads along the exact relationship it serves.</p>""")

# ---------------------------------------------------------------- 23 validation
pg = new_slide("Customer validation: what we ask, and what success looks like")
card(pg, fitz.Rect(40, 90, 500, 500), WHITE)
html(pg, fitz.Rect(56, 102, 486, 495), """
<h3 style='font-size:17px'>Interview questions (10 minutes, with consent)</h3>
<ol>
<li>How do you keep track of days, leave and advances today?</li>
<li>When did a payday last end in a disagreement, and what happened?</li>
<li>Would you say one sentence into your phone after each house? <i>(Then let her try the prototype.)</i></li>
<li>Would your employer accept a WhatsApp summary from you?</li>
<li>Who else uses this phone?</li>
</ol>
<p class='muted'>With permission, her answers and a few spoken test sentences become real test utterances for the parser.</p>""")
for i, (num, lab) in enumerate([("90%", "of real entries need no correction"), ("&lt; 10 s", "median, tap to saved entry"),
                                ("60%", "of workers log ≥4 days a week"), ("50%", "of paydays settled with the summary")]):
    y = 90 + i * 103
    stat(pg, fitz.Rect(520, y, W - 40, y + 95), num, lab, LIGHT if i % 2 == 0 else WHITE)

# ---------------------------------------------------------------- 24 business model
pg = new_slide("Business model: hypotheses to test, none validated yet")
html(pg, fitz.Rect(40, 88, W - 40, 470), """
<table>
<tr><th>Option</th><th>Who pays</th><th>Why they might</th><th>Main risk</th></tr>
<tr><td><b>Free for workers, always</b></td><td>Nobody</td><td>Trust and adoption come first</td><td>Needs another revenue line</td></tr>
<tr><td><b>Partner-funded</b></td><td>NGOs, unions, CSR programmes</td><td>A worker-rights tool whose impact they can measure</td><td>Slow, grant-based sales</td></tr>
<tr><td><b>Pro for small businesses</b></td><td>Garage owners, tailors, small shops</td><td>Jobs, credit and customer records by voice save time and money</td><td>Different needs from the domestic-worker MVP</td></tr>
<tr><td><b>Employer staff ledger</b></td><td>Households with several staff</td><td>One place to settle pay for all staff</td><td>Can pull the product back toward the employer's side</td></tr>
<tr><td><b>Consent-based income record</b></td><td>Lenders or insurers, with the worker's opt-in</td><td>Proof of steady income for people with no payslip</td><td>Sensitive data and regulation; only after trust is earned</td></tr>
</table>""")
html(pg, fitz.Rect(40, 470, W - 40, 510), "<p class='quote' style='text-align:center'>The principle: the worker never pays to own her own record.</p>")

# ---------------------------------------------------------------- 25 risks
pg = new_slide("Risks and mitigations")
html(pg, fitz.Rect(40, 86, W - 40, 505), """
<table>
<tr><th>Risk</th><th>Impact</th><th>Mitigation</th></tr>
<tr><td>Recognition mishears names or amounts</td><td>A wrong money record</td><td>Mandatory read-back; spoken correction; one-field follow-ups; fuzzy matching; optional Sarvam</td></tr>
<tr><td>Browser speech needs a connection</td><td>False "works offline" claim</td><td>"Entries are saved on your phone"; entries always stored offline; offline voice queue (P2)</td></tr>
<tr><td>No Hindi/Marathi voice, or a robotic one</td><td>Silent or unnatural read-back</td><td>Best natural voice auto-selected; text + tones fallback; Sarvam neural TTS with a key</td></tr>
<tr><td>Employers reject a worker-held record</td><td>Low payday use</td><td>Short neutral summary in their language; raw transcripts; pilot through trusted partners</td></tr>
<tr><td>Shared phone exposes or alters records</td><td>Loss of trust</td><td>Edit history; soft deletes; optional PIN (P2)</td></tr>
<tr><td>Judges see "just a ledger"</td><td>Lower score</td><td>Demo leads with the spoken payday answer and the WhatsApp summary; every step is voice</td></tr>
<tr><td>Scope creep across segments</td><td>No working flow</td><td>MVP is domestic workers only; other personas are vocabulary files</td></tr>
</table>""")

# ---------------------------------------------------------------- 26 roadmap
pg = new_slide("Roadmap")
for i, (t, items, f) in enumerate([
        ("✅ Now: built and live", ["Full voice loop in English, Hinglish/Hindi and Marathi", "Spoken payday answer + money tables", "Employer summary in 3 languages",
                                 "Voice commands, follow-up questions", "Money she owes, salary paid in parts", "On-device storage, backup, edit history", "Installable PWA, keyless, live link"], (0.85, 0.95, 0.88)),
        ("⏭️ Next", ["Offline voice queue (record now, transcribe later)", "Month close and archive", "Optional 4-digit PIN",
                    "Native-speaker review of the Marathi lexicon", "Pilot with 50 workers", "Bengali and Tamil (engine-supported, untested)"], YELLOW),
        ("🔭 Later", ["Garage and tailor personas via vocabulary files", "Employer read-only view through a link (still no employer app)",
                     "Consent-based income record"], LIGHT)]):
    x = 40 + i * 298
    r = fitz.Rect(x, 92, x + 280, 495)
    card(pg, r, f)
    html(pg, fitz.Rect(r.x0 + 14, r.y0 + 14, r.x1 - 14, r.y1 - 10), f"<h3 style='font-size:18px'>{t}</h3><ul>" + "".join(f"<li>{x}</li>" for x in items) + "</ul>")

# ---------------------------------------------------------------- 27 compliance + how to try
pg = new_slide("Hackathon compliance, and how to try it in one minute")
html(pg, fitz.Rect(40, 86, 560, 505), """
<table>
<tr><th>Rule</th><th>How Mera Hisaab meets it</th></tr>
<tr><td>Main task done by speaking</td><td>Log, confirm, correct, ask the total, daily recap: all spoken. The mic is the only control needed.</td></tr>
<tr><td>One core flow, end to end</td><td>Log → read-back → correct → confirm → ask total → share summary</td></tr>
<tr><td>Public GitHub, no secret keys</td><td>Keyless mode; .env.example lists optional keys only; Docker needs no env vars</td></tr>
<tr><td>Pitch: problem, users, dependencies, launch</td><td>Slides 3–6, 22, 23–24</td></tr>
<tr><td>Live link (bonus)</td><td><b>gaganraip29.github.io/Inkless/</b> (GitHub Pages, redeployed on every push); Docker serves the same build on :8080</td></tr>
</table>""")
card(pg, fitz.Rect(580, 86, W - 40, 505), INK)
html(pg, fitz.Rect(596, 98, W - 56, 500), """
<p style='color:#e0a526;font-size:15px;font-weight:bold'>Try it</p>
<p style='color:#ffffff;font-size:12.5px'>Live: <b style='color:#e0a526'>gaganraip29.github.io/Inkless/</b></p>
<p style='color:#ffffff;font-family:monospace;font-size:12px'>docker build -t mera-hisaab .<br/>docker run -p 8080:8080 mera-hisaab</p>
<p style='color:#d9f2e1;font-size:12px'>Hindi + screen English → Start. Menu → Try the demo diary, or add a house first. Tap 🎤 (or Menu → Type) and say:</p>
<p style='color:#ffffff;font-size:12.5px'>1. New house, Sharma ji, 3000 a month<br/>2. Sharma ji, sweeping and dishes done, got 500 advance<br/>3. no, 300 → yes<br/>4. How much does Sharma ji owe me?</p>
<p style='color:#d9f2e1;font-size:12px'>Parser score live: <b style='color:#e0a526'>/#/bench</b><br/>All tests: <code style='color:#ffffff'>npm test</code></p>""")

# ---------------------------------------------------------------- 28 the ask
n_slide += 1
pg = doc.new_page(width=W, height=H)
pg.draw_rect(fitz.Rect(0, 0, W, H), color=None, fill=GREEN)
pg.draw_rect(fitz.Rect(0, H - 10, W, H), color=None, fill=GOLD)
html(pg, fitz.Rect(70, 80, W - 70, 470), """
<p style='font-size:30px;font-weight:bold;color:#e0a526;margin:0 0 18px 0'>The ask</p>
<p style='font-size:20px;color:#ffffff'>Mera Hisaab gives one of India's largest invisible workforces something it has never had:
<b style='color:#e0a526'>a record of its own work, kept in its own words.</b></p>
<p style='font-size:17px;color:#d9f2e1'>We are asking for the chance to take it from a working prototype to a <b style='color:#ffffff'>50-worker pilot</b>
with a partner organisation, and to prove that one spoken sentence a day can end the payday argument.</p>
<p style='font-size:30px;font-weight:bold;color:#ffffff;margin:30px 0 0 0'>मेरा हिसाब — मेरी आवाज़, मेरा रिकॉर्ड।</p>
<p style='font-size:15px;color:#d9f2e1'>My account — my voice, my record. · Team Inkless</p>""")

doc.save(OUT, deflate=True, garbage=3)
print(f"wrote {OUT}: {len(doc)} slides")
