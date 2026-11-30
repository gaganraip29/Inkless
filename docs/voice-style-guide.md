# Voice style guide (plan.md, Phase 2)

How Mera Hisaab speaks. Every spoken reply about money comes from one module, `src/lib/replies/index.ts`. Its tests (`src/lib/replies.test.ts`) enforce the rules below, so a template that breaks one fails the build.

## Rules

| # | Rule | Enforced by |
|---|---|---|
| 1 | **Lead with the answer.** Person and amount first. The period takes two words or fewer ("is mahine", "for last month"). | Template review |
| 2 | **Short.** At most 20 words per reply; the typical (median) reply is at most 12 words. Detail goes on screen, or is spoken after "aur batao". | `replies.test.ts`: word limits on every template in every language |
| 3 | **Direction as a verb.** *se mila* (received from), *ko diya* (paid to), *ko dena hai* (still to pay). Never *ke paas*, which can mean the other person holds the money. | `replies.test.ts`: direction verbs in read-backs; "ke paas" banned |
| 4 | **Exact money.** Digits on screen ("₹2,700"), the amount in words in speech ("दो हजार सात सौ रुपये"). Never rounded. | `replies.test.ts`: every amount checked on screen and in speech |
| 5 | **Zero is said; nothing is never zero.** A settled account says "ज़ीरो रुपये" / "शून्य रुपये" / "zero rupees". "Nothing recorded" never shows ₹0 or says zero. | `replies.test.ts`: zero and nothing-recorded cases |
| 6 | **Read-backs state who, how much, which direction and which day,** then ask one short question ("likh doon?", "लिहू का?", "shall I save it?"). The mic opens only if the phone reported that the question played. | `replies.test.ts`; existing `played()` rule |
| 7 | **Mirror her language.** Hinglish on screen is Latin script; Hindi speech is Devanagari (so the hi-IN voice pronounces it); Marathi is Marathi; English is English. Each is written natively, not translated. | `replies.test.ts`: Hinglish screen has no Devanagari; Hindi speech is Devanagari |
| 8 | **Drafts are mentioned once, briefly,** and never counted: "₹200 wali entry abhi save nahi hui, use nahi gina." | `retrieval.test.ts` |
| 9 | **Clean speech.** No dashes (some voices read them aloud). Every sentence ends with punctuation. English starts with a capital, even when it starts with a number. | `prosody()` tests |

## Reply shapes (Hinglish screen · Hindi speech)

| Situation | On screen | Spoken |
|---|---|---|
| Balance | Is mahine Sharma ji se ₹2,700 milna baaki hai. | इस महीने शर्मा जी से दो हजार सात सौ रुपये मिलना बाकी है। |
| Advance received | Is mahine Sharma ji se ₹300 advance mila. | इस महीने शर्मा जी से तीन सौ रुपये एडवांस मिला। |
| Nothing recorded | Is mahine Sharma ji se koi advance likha nahi hai. | इस महीने शर्मा जी से कोई एडवांस लिखा नहीं है। |
| Recorded zero | Ramesh bhai ko ab ₹0 dena hai — sab chuk gaya. | रमेश भाई को अब ज़ीरो रुपये देने हैं, सब चुक गया। |
| Write read-back | Aaj Sharma ji se ₹500 advance mila — likh doon? | आज शर्मा जी से पांच सौ रुपये एडवांस मिला, लिख दूँ? |
| Payment read-back | Aaj Ramesh bhai ko ₹500 diye, ₹300 baaki rahenge — likh doon? | आज रमेश भाई को पांच सौ रुपये दिए, तीन सौ रुपये बाकी रहेंगे, लिख दूँ? |
| Saved (advance) | Likh liya. Is mahine ab tak ₹800 advance. | लिख लिया। इस महीने अब तक आठ सौ रुपये एडवांस। |
| Saved (payment) | Likh liya. Ramesh bhai ko ab ₹300 dena baaki. | लिख लिया। रमेश भाई को अब तीन सौ रुपये देना बाकी। |
| Unknown person | Gupta ji aapki diary mein nahi hain. | Gupta ji आपकी डायरी में नहीं हैं। |
| No name | Kiska hisaab? Naam boliye. | किसका हिसाब? नाम बोलिए। |
| "aur batao" | Mahine ki tankhwah ₹3,000, Mila advance ₹300, Mahine ka banta ₹2,700. | महीने की तनख्वाह तीन हजार रुपये, मिला एडवांस तीन सौ रुपये, … |

The full set, in all three languages, is in [listening-test-kit.md](listening-test-kit.md).

## The brief's example, rewritten

"Sharma ji ke paas aaj ₹500 ka advance hai" is not used, because *ke paas* reads as "Sharma ji is holding ₹500". After "Sharma ji ke paas aaj mujhe 500 advance mila" the app says: **"Aaj Sharma ji se ₹500 advance mila — likh doon?"**

## Numbers

- `spokenNumber()` produces words for every amount from 0 to 1,00,000 in all three languages. This is tested for all 100,001 values.
- Hindi words round-trip through the app's own number parser: what the app says, it would also understand.
- Marathi hundreds use the "-शे" forms (दोनशे, पाचशे, नऊशे).
- Hindi says "दो हजार सात सौ" for 2,700. Everyday speech often says "सत्ताईस सौ". The listening test should tell us whether to switch.

## Not done in Phase 2

- **Amount pacing.** The plan asks for amounts to be spoken slightly slower. The browser voice has one rate per sentence, and adding commas around amounts sounded choppy in the samples, so it is left for tuning on a real phone after the listening test. The overall rate stays 0.92.
- **The listening test itself.** It needs native listeners. The kit is ready: [listening-test-kit.md](listening-test-kit.md).

## Voice commands (Phase 3)

One tap on the mic starts a **hands-free session**: after every reply that actually played, the mic opens again. A session ends on "bas", 8 seconds of silence, any tap elsewhere, a mic error, a reply the phone did not report as played, or after 40 turns.

Commands are matched only as a **whole short utterance** (5 words or fewer), so "phir se Sharma ji ko 500 diye" is a request, not "repeat". The grammar is in `src/lib/commands.ts`, with tests in `src/lib/commands.test.ts`.

| Command | Hinglish | Hindi | Marathi | English |
| --- | --- | --- | --- | --- |
| Repeat | phir se bolo, dobara | फिर से बोलो | पुन्हा सांग | say that again |
| More detail | aur batao | और बताओ | आणखी सांगा | tell me more |
| Mute / unmute | chup, awaaz band · awaaz chalu | आवाज़ बंद · आवाज़ चालू | आवाज बंद · आवाज चालू | mute · voice on |
| End session | bas, bas karo | बस | पुरे, थांब | that's all |
| Keep going | aur ek | और एक | आणखी एक नोंद | one more entry |
| Help | madad, kya bol sakti hoon | मदद | मदत | what can I say |
| Language | Marathi mein bolo | हिंदी में बोलो | मराठीत बोला | English please |
| Go to a page | records dikhao, log dikhao, overview, settings kholo, wapas jao | घर दिखाओ | नोंदी दाखवा, आढावा दाखवा | show records |
| Open a person | Sharma ji kholo | रमेश दिखाओ | रमेश भाऊ दाखवा | open Ramesh bhai |

Confirm, correct and cancel ("haan", "nahi, teen sau", "chhodo") stay part of the conversation because they act on the open draft. A command never throws a draft away.

**Not understood.** The first miss gives an example that fits what she seemed to be saying (money, adding a house, or general). The second miss says to try again or say "madad". It is never a dead end.

**Limits.** There is no voice barge-in: the browser recogniser would hear the app's own voice, so a tap is the way to interrupt. While muted, the mic opens once more so "awaaz chalu" can work, and the session ends after the next reply she could not have heard.
