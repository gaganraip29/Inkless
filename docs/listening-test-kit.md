# Listening-test kit (plan.md, Phases 2–3)

Generated from `src/lib/replies/samples.ts` (one sample of every reply template), using the same code the app speaks with. To regenerate, print `SAMPLES` from that file. Rows 103–132 are the Phase 3 voice-control replies (opened, help, not understood, offline, session ended, language, muted).

## How to run it

1. **Listeners.** 5 native listeners per language (Hindi/Hinglish, Marathi, English).
2. **Laptop round.** Play each **Spoken** line with the app's voice (Settings → Test voice uses the same path), or read it aloud at a normal pace. Don't show the screen text first.
3. **Rating.** Listeners rate each line 1–5 for **Correct** (did they hear the right person, amount, direction and day?), **Natural** (would a person say it like this?) and **Length** (too long / right / too short). Note any wording they would use instead.
4. **Phone round.** Play 20 lines (a mix of answers and read-backs) on a ₹8–10k Android phone at normal media volume, in a room with background noise.
5. **Gate** (plan.md): at least 90% of lines rated correct and natural (4 or 5), 100% heard with the right amount, and every read-back heard with direction and day.

Open questions to settle in this test:
- Hindi 2,700: "दो हजार सात सौ" (current) or "सत्ताईस सौ"?
- Marathi "शर्मा जी यांच्याकडून": natural, or prefer "शर्मा जींकडून"?
- Hindi zero: "ज़ीरो रुपये" (current) or "शून्य रुपये"?

## Samples

| # | Template | Language | On screen | Spoken | Correct (1–5) | Natural (1–5) | Length | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | balance-due | Hindi | Is mahine Sharma ji se ₹2,700 milna baaki hai. | इस महीने शर्मा जी से दो हजार सात सौ रुपये मिलना बाकी है। | | | | |
| 2 | balance-due | Marathi | या महिन्यात शर्मा जी यांच्याकडून ₹2,700 मिळायचे बाकी आहेत. | या महिन्यात शर्मा जी यांच्याकडून दोन हजार सातशे रुपये मिळायचे बाकी आहेत. | | | | |
| 3 | balance-due | English | Sharma ji still owes you ₹2,700 for this month. | Sharma ji still owes you two thousand seven hundred rupees for this month. | | | | |
| 4 | balance-last-month | Hindi | Pichhle mahine Sharma ji se ₹1,800 milna baaki hai. | पिछले महीने शर्मा जी से एक हजार आठ सौ रुपये मिलना बाकी है। | | | | |
| 5 | balance-last-month | Marathi | मागच्या महिन्यात शर्मा जी यांच्याकडून ₹1,800 मिळायचे बाकी आहेत. | मागच्या महिन्यात शर्मा जी यांच्याकडून एक हजार आठशे रुपये मिळायचे बाकी आहेत. | | | | |
| 6 | balance-last-month | English | Sharma ji still owes you ₹1,800 for last month. | Sharma ji still owes you one thousand eight hundred rupees for last month. | | | | |
| 7 | balance-paid-in-full | Hindi | Is mahine Sharma ji se poora mil gaya — ₹0 baaki. | इस महीने शर्मा जी से पूरा मिल गया, ज़ीरो रुपये बाकी। | | | | |
| 8 | balance-paid-in-full | Marathi | या महिन्यात शर्मा जी यांच्याकडून पूर्ण मिळाले, ₹0 बाकी. | या महिन्यात शर्मा जी यांच्याकडून पूर्ण मिळाले, शून्य रुपये बाकी. | | | | |
| 9 | balance-paid-in-full | English | Sharma ji has paid in full for this month — ₹0 left. | Sharma ji has paid in full for this month, zero rupees left. | | | | |
| 10 | balance-excess | Hindi | Is mahine Sharma ji se ₹300 zyada mila. | इस महीने शर्मा जी से तीन सौ रुपये ज़्यादा मिला। | | | | |
| 11 | balance-excess | Marathi | या महिन्यात शर्मा जी यांच्याकडून ₹300 जास्त मिळाले. | या महिन्यात शर्मा जी यांच्याकडून तीनशे रुपये जास्त मिळाले. | | | | |
| 12 | balance-excess | English | Sharma ji paid you ₹300 more than due for this month. | Sharma ji paid you three hundred rupees more than due for this month. | | | | |
| 13 | balance-nothing | Hindi | Is mahine Sharma ji ka kuch likha nahi hai. | इस महीने शर्मा जी का कुछ लिखा नहीं है। | | | | |
| 14 | balance-nothing | Marathi | या महिन्यात शर्मा जी यांची काही नोंद नाही. | या महिन्यात शर्मा जी यांची काही नोंद नाही. | | | | |
| 15 | balance-nothing | English | Nothing is recorded for Sharma ji for this month. | Nothing is recorded for Sharma ji for this month. | | | | |
| 16 | advance-in | Hindi | Is mahine Sharma ji se ₹300 advance mila. | इस महीने शर्मा जी से तीन सौ रुपये एडवांस मिला। | | | | |
| 17 | advance-in | Marathi | या महिन्यात शर्मा जी यांच्याकडून ₹300 उचल मिळाली. | या महिन्यात शर्मा जी यांच्याकडून तीनशे रुपये उचल मिळाली. | | | | |
| 18 | advance-in | English | This month, you got ₹300 in advances from Sharma ji. | This month, you got three hundred rupees in advances from Sharma ji. | | | | |
| 19 | advance-in-last-month | Hindi | Pichhle mahine Sharma ji se ₹200 advance mila. | पिछले महीने शर्मा जी से दो सौ रुपये एडवांस मिला। | | | | |
| 20 | advance-in-last-month | Marathi | मागच्या महिन्यात शर्मा जी यांच्याकडून ₹200 उचल मिळाली. | मागच्या महिन्यात शर्मा जी यांच्याकडून दोनशे रुपये उचल मिळाली. | | | | |
| 21 | advance-in-last-month | English | Last month, you got ₹200 in advances from Sharma ji. | Last month, you got two hundred rupees in advances from Sharma ji. | | | | |
| 22 | advance-nothing | Hindi | Is mahine Sharma ji se koi advance likha nahi hai. | इस महीने शर्मा जी से कोई एडवांस लिखा नहीं है। | | | | |
| 23 | advance-nothing | Marathi | या महिन्यात शर्मा जी यांच्याकडून कोणतीही उचल नोंदलेली नाही. | या महिन्यात शर्मा जी यांच्याकडून कोणतीही उचल नोंदलेली नाही. | | | | |
| 24 | advance-nothing | English | No advance from Sharma ji is recorded for this month. | No advance from Sharma ji is recorded for this month. | | | | |
| 25 | salary-in | Hindi | Pichhle mahine Sharma ji se ₹1,000 tankhwah mili. | पिछले महीने शर्मा जी से एक हजार रुपये तनख्वाह मिली। | | | | |
| 26 | salary-in | Marathi | मागच्या महिन्यात शर्मा जी यांच्याकडून ₹1,000 पगार मिळाला. | मागच्या महिन्यात शर्मा जी यांच्याकडून एक हजार रुपये पगार मिळाला. | | | | |
| 27 | salary-in | English | Last month, Sharma ji paid you ₹1,000 in salary. | Last month, Sharma ji paid you one thousand rupees in salary. | | | | |
| 28 | salary-nothing | Hindi | Is mahine Sharma ji se koi tankhwah likhi nahi hai. | इस महीने शर्मा जी से कोई तनख्वाह लिखी नहीं है। | | | | |
| 29 | salary-nothing | Marathi | या महिन्यात शर्मा जी यांच्याकडून कोणताही पगार नोंदलेला नाही. | या महिन्यात शर्मा जी यांच्याकडून कोणताही पगार नोंदलेला नाही. | | | | |
| 30 | salary-nothing | English | No salary from Sharma ji is recorded for this month. | No salary from Sharma ji is recorded for this month. | | | | |
| 31 | to-pay | Hindi | Ramesh bhai ko ₹300 dena baaki hai. | रमेश भाई को तीन सौ रुपये देना बाकी है। | | | | |
| 32 | to-pay | Marathi | रमेश भाऊ यांना ₹300 द्यायचे बाकी आहेत. | रमेश भाऊ यांना तीनशे रुपये द्यायचे बाकी आहेत. | | | | |
| 33 | to-pay | English | ₹300 left to pay Ramesh bhai. | Three hundred rupees left to pay Ramesh bhai. | | | | |
| 34 | to-pay-zero | Hindi | Ramesh bhai ko ab ₹0 dena hai — sab chuk gaya. | रमेश भाई को अब ज़ीरो रुपये देने हैं, सब चुक गया। | | | | |
| 35 | to-pay-zero | Marathi | रमेश भाऊ यांना आता ₹0 द्यायचे आहेत, सगळे चुकते. | रमेश भाऊ यांना आता शून्य रुपये द्यायचे आहेत, सगळे चुकते. | | | | |
| 36 | to-pay-zero | English | Nothing left to pay Ramesh bhai — ₹0. | Nothing left to pay Ramesh bhai, zero rupees. | | | | |
| 37 | to-pay-nothing | Hindi | Sharma ji ko dene ka kuch likha nahi hai. | शर्मा जी को देने का कुछ लिखा नहीं है। | | | | |
| 38 | to-pay-nothing | Marathi | शर्मा जी यांना द्यायचे काही नोंदलेले नाही. | शर्मा जी यांना द्यायचे काही नोंदलेले नाही. | | | | |
| 39 | to-pay-nothing | English | Nothing is recorded as owed to Sharma ji. | Nothing is recorded as owed to Sharma ji. | | | | |
| 40 | to-pay-all | Hindi | Kul ₹1,100 dena baaki hai: Ramesh bhai ₹300, Sharma ji ₹800. | कुल एक हजार एक सौ रुपये देना बाकी है: रमेश भाई तीन सौ रुपये, शर्मा जी आठ सौ रुपये। | | | | |
| 41 | to-pay-all | Marathi | एकूण ₹1,100 द्यायचे बाकी आहेत: रमेश भाऊ ₹300, शर्मा जी ₹800. | एकूण एक हजार शंभर रुपये द्यायचे बाकी आहेत: रमेश भाऊ तीनशे रुपये, शर्मा जी आठशे रुपये. | | | | |
| 42 | to-pay-all | English | You still owe ₹1,100 in all: Ramesh bhai ₹300, Sharma ji ₹800. | You still owe one thousand one hundred rupees in all: Ramesh bhai three hundred rupees, Sharma ji eight hundred rupees. | | | | |
| 43 | paid-out | Hindi | Ab tak Ramesh bhai ko ₹500 diye. | अब तक रमेश भाई को पांच सौ रुपये दिए। | | | | |
| 44 | paid-out | Marathi | आतापर्यंत रमेश भाऊ यांना ₹500 दिले. | आतापर्यंत रमेश भाऊ यांना पाचशे रुपये दिले. | | | | |
| 45 | paid-out | English | So far, you paid Ramesh bhai ₹500. | So far, you paid Ramesh bhai five hundred rupees. | | | | |
| 46 | paid-out-nothing | Hindi | Pichhle mahine Ramesh bhai ko koi bhugtaan likha nahi hai. | पिछले महीने रमेश भाई को कोई भुगतान लिखा नहीं है। | | | | |
| 47 | paid-out-nothing | Marathi | मागच्या महिन्यात रमेश भाऊ यांना कोणताही भरणा नोंदलेला नाही. | मागच्या महिन्यात रमेश भाऊ यांना कोणताही भरणा नोंदलेला नाही. | | | | |
| 48 | paid-out-nothing | English | No payment to Ramesh bhai is recorded for last month. | No payment to Ramesh bhai is recorded for last month. | | | | |
| 49 | not-saved | Hindi | Gupta ji aapki diary mein nahi hain. | Gupta ji आपकी डायरी में नहीं हैं। | | | | |
| 50 | not-saved | Marathi | Gupta ji तुमच्या वहीत नाहीत. | Gupta ji तुमच्या वहीत नाहीत. | | | | |
| 51 | not-saved | English | Gupta ji is not in your diary yet. | Gupta ji is not in your diary yet. | | | | |
| 52 | whose | Hindi | Kiska hisaab? Naam boliye. | किसका हिसाब? नाम बोलिए। | | | | |
| 53 | whose | Marathi | कोणाचा हिशोब? नाव सांगा. | कोणाचा हिशोब? नाव सांगा. | | | | |
| 54 | whose | English | Whose account? Say the name. | Whose account? Say the name. | | | | |
| 55 | advance-read-back | Hindi | Aaj Sharma ji se ₹500 advance mila — likh doon? | आज शर्मा जी से पांच सौ रुपये एडवांस मिला, लिख दूँ? | | | | |
| 56 | advance-read-back | Marathi | आज शर्मा जी यांच्याकडून ₹500 उचल मिळाली, लिहू का? | आज शर्मा जी यांच्याकडून पाचशे रुपये उचल मिळाली, लिहू का? | | | | |
| 57 | advance-read-back | English | Sharma ji gave you an advance of ₹500 today — shall I save it? | Sharma ji gave you an advance of five hundred rupees today, shall I save it? | | | | |
| 58 | work-and-advance-read-back | Hindi | Aaj Sharma ji ke yahan jhaadu, bartan hua, aur ₹500 advance mila — likh doon? | आज शर्मा जी के यहाँ झाड़ू, बर्तन हुआ, और पांच सौ रुपये एडवांस मिला, लिख दूँ? | | | | |
| 59 | work-and-advance-read-back | Marathi | आज शर्मा जी यांच्याकडे झाडू, भांडी झालं, आणि ₹500 उचल मिळाली, लिहू का? | आज शर्मा जी यांच्याकडे झाडू, भांडी झालं, आणि पाचशे रुपये उचल मिळाली, लिहू का? | | | | |
| 60 | work-and-advance-read-back | English | Sweeping, dishes at Sharma ji today; they gave you an advance of ₹500 — shall I save it? | Sweeping, dishes at Sharma ji today; they gave you an advance of five hundred rupees, shall I save it? | | | | |
| 61 | advance-yesterday-read-back | Hindi | Kal Sharma ji se ₹300 advance mila — likh doon? | कल शर्मा जी से तीन सौ रुपये एडवांस मिला, लिख दूँ? | | | | |
| 62 | advance-yesterday-read-back | Marathi | काल शर्मा जी यांच्याकडून ₹300 उचल मिळाली, लिहू का? | काल शर्मा जी यांच्याकडून तीनशे रुपये उचल मिळाली, लिहू का? | | | | |
| 63 | advance-yesterday-read-back | English | Sharma ji gave you an advance of ₹300 yesterday — shall I save it? | Sharma ji gave you an advance of three hundred rupees yesterday, shall I save it? | | | | |
| 64 | work-read-back | Hindi | Aaj Sharma ji ke yahan jhaadu, bartan ho gaya — likh doon? | आज शर्मा जी के यहाँ झाड़ू, बर्तन हो गया, लिख दूँ? | | | | |
| 65 | work-read-back | Marathi | आज शर्मा जी यांच्याकडे झाडू, भांडी झालं, लिहू का? | आज शर्मा जी यांच्याकडे झाडू, भांडी झालं, लिहू का? | | | | |
| 66 | work-read-back | English | Sweeping, dishes done at Sharma ji today — shall I save it? | Sweeping, dishes done at Sharma ji today, shall I save it? | | | | |
| 67 | leave-read-back | Hindi | Aaj Sharma ji ke yahan chutti — likh doon? | आज शर्मा जी के यहाँ छुट्टी, लिख दूँ? | | | | |
| 68 | leave-read-back | Marathi | आज शर्मा जी यांच्याकडे सुट्टी, लिहू का? | आज शर्मा जी यांच्याकडे सुट्टी, लिहू का? | | | | |
| 69 | leave-read-back | English | Leave at Sharma ji today — shall I save it? | Leave at Sharma ji today, shall I save it? | | | | |
| 70 | extra-read-back | Hindi | Aaj Sharma ji ke yahan party, ₹200 extra — likh doon? | आज शर्मा जी के यहाँ पार्टी, दो सौ रुपये एक्स्ट्रा, लिख दूँ? | | | | |
| 71 | extra-read-back | Marathi | आज शर्मा जी यांच्याकडे पार्टी, ₹200 जादा काम, लिहू का? | आज शर्मा जी यांच्याकडे पार्टी, दोनशे रुपये जादा काम, लिहू का? | | | | |
| 72 | extra-read-back | English | ₹200 extra for party work at Sharma ji today — shall I save it? | Two hundred rupees extra for party work at Sharma ji today, shall I save it? | | | | |
| 73 | owe-read-back | Hindi | Ramesh bhai ko ₹800 dena hai, abhi diya nahi — likh doon? | रमेश भाई को आठ सौ रुपये देना है, अभी दिया नहीं, लिख दूँ? | | | | |
| 74 | owe-read-back | Marathi | रमेश भाऊ यांना ₹800 द्यायचे आहेत, अजून दिले नाहीत, लिहू का? | रमेश भाऊ यांना आठशे रुपये द्यायचे आहेत, अजून दिले नाहीत, लिहू का? | | | | |
| 75 | owe-read-back | English | You owe Ramesh bhai ₹800, not paid yet — shall I save it? | You owe Ramesh bhai eight hundred rupees, not paid yet, shall I save it? | | | | |
| 76 | paid-read-back | Hindi | Aaj Ramesh bhai ko ₹500 diye, ₹300 baaki rahenge — likh doon? | आज रमेश भाई को पांच सौ रुपये दिए, तीन सौ रुपये बाकी रहेंगे, लिख दूँ? | | | | |
| 77 | paid-read-back | Marathi | आज रमेश भाऊ यांना ₹500 दिले, ₹300 बाकी राहतील, लिहू का? | आज रमेश भाऊ यांना पाचशे रुपये दिले, तीनशे रुपये बाकी राहतील, लिहू का? | | | | |
| 78 | paid-read-back | English | You paid Ramesh bhai ₹500 today; ₹300 will be left — shall I save it? | You paid Ramesh bhai five hundred rupees today; three hundred rupees will be left, shall I save it? | | | | |
| 79 | paid-settles-read-back | Hindi | Aaj Ramesh bhai ko ₹300 diye, sab chuk jayega — likh doon? | आज रमेश भाई को तीन सौ रुपये दिए, सब चुक जाएगा, लिख दूँ? | | | | |
| 80 | paid-settles-read-back | Marathi | आज रमेश भाऊ यांना ₹300 दिले, सगळे चुकते होईल, लिहू का? | आज रमेश भाऊ यांना तीनशे रुपये दिले, सगळे चुकते होईल, लिहू का? | | | | |
| 81 | paid-settles-read-back | English | You paid Ramesh bhai ₹300 today; that settles it — shall I save it? | You paid Ramesh bhai three hundred rupees today; that settles it, shall I save it? | | | | |
| 82 | household-read-back | Hindi | Mehta House, ₹4,000 mahina — jod doon? | Mehta House, चार हजार रुपये महीना, जोड़ दूँ? | | | | |
| 83 | household-read-back | Marathi | Mehta House, महिना ₹4,000, जोडू का? | Mehta House, महिना चार हजार रुपये, जोडू का? | | | | |
| 84 | household-read-back | English | Mehta House, ₹4,000 a month — shall I add it? | Mehta House, four thousand rupees a month, shall I add it? | | | | |
| 85 | salary-read-back | Hindi | Sharma ji se is mahine ki baaki ₹2,700 tankhwah mili — likh doon? | शर्मा जी से इस महीने की बाकी दो हजार सात सौ रुपये तनख्वाह मिली, लिख दूँ? | | | | |
| 86 | salary-read-back | Marathi | शर्मा जी यांच्याकडून या महिन्याचा बाकी ₹2,700 पगार मिळाला, लिहू का? | शर्मा जी यांच्याकडून या महिन्याचा बाकी दोन हजार सातशे रुपये पगार मिळाला, लिहू का? | | | | |
| 87 | salary-read-back | English | Sharma ji paid this month's remaining ₹2,700 salary — shall I save it? | Sharma ji paid this month's remaining two thousand seven hundred rupees salary, shall I save it? | | | | |
| 88 | saved | Hindi | Likh liya. | लिख लिया। | | | | |
| 89 | saved | Marathi | लिहून ठेवलं. | लिहून ठेवलं. | | | | |
| 90 | saved | English | Saved. | Saved. | | | | |
| 91 | saved-advance-total | Hindi | Likh liya. Is mahine ab tak ₹800 advance. | लिख लिया। इस महीने अब तक आठ सौ रुपये एडवांस। | | | | |
| 92 | saved-advance-total | Marathi | लिहून ठेवलं. या महिन्यात आतापर्यंत ₹800 उचल. | लिहून ठेवलं. या महिन्यात आतापर्यंत आठशे रुपये उचल. | | | | |
| 93 | saved-advance-total | English | Saved. ₹800 in advances this month. | Saved. eight hundred rupees in advances this month. | | | | |
| 94 | saved-ledger-left | Hindi | Likh liya. Ramesh bhai ko ab ₹300 dena baaki. | लिख लिया। रमेश भाई को अब तीन सौ रुपये देना बाकी। | | | | |
| 95 | saved-ledger-left | Marathi | लिहून ठेवलं. रमेश भाऊ यांना आता ₹300 द्यायचे बाकी. | लिहून ठेवलं. रमेश भाऊ यांना आता तीनशे रुपये द्यायचे बाकी. | | | | |
| 96 | saved-ledger-left | English | Saved. ₹300 left to pay Ramesh bhai. | Saved. three hundred rupees left to pay Ramesh bhai. | | | | |
| 97 | saved-household | Hindi | Mehta House jud gaya. | Mehta House जुड़ गया। | | | | |
| 98 | saved-household | Marathi | Mehta House जोडले. | Mehta House जोडले. | | | | |
| 99 | saved-household | English | Mehta House added. | Mehta House added. | | | | |
| 100 | detail | Hindi | Mahine ki tankhwah ₹3,000, Mila advance ₹300, Mahine ka banta ₹2,700. | महीने की तनख्वाह तीन हजार रुपये, मिला एडवांस तीन सौ रुपये, महीने का बनता दो हजार सात सौ रुपये। | | | | |
| 101 | detail | Marathi | मासिक पगार ₹3,000, मिळालेली उचल ₹300, महिन्याचे देय ₹2,700. | मासिक पगार तीन हजार रुपये, मिळालेली उचल तीनशे रुपये, महिन्याचे देय दोन हजार सातशे रुपये. | | | | |
| 102 | detail | English | Monthly salary ₹3,000, Advances received ₹300, Due for the month ₹2,700. | Monthly salary three thousand rupees, Advances received three hundred rupees, Due for the month two thousand seven hundred rupees. | | | | |
| 103 | opened-records | Hindi | Records khol diye. | रिकॉर्ड खोल दिए। | | | | |
| 104 | opened-records | Marathi | नोंदी उघडल्या. | नोंदी उघडल्या. | | | | |
| 105 | opened-records | English | Opened your records. | Opened your records. | | | | |
| 106 | opened-person | Hindi | Sharma ji ka page khol diya. | Sharma ji का पेज खोल दिया। | | | | |
| 107 | opened-person | Marathi | Sharma ji यांचे पान उघडले. | Sharma ji यांचे पान उघडले. | | | | |
| 108 | opened-person | English | Opened Sharma ji. | Opened Sharma ji. | | | | |
| 109 | help | Hindi | Aise boliye: 'Sharma ji se ₹500 advance mila', 'Sharma ji ka kitna hua', ya 'records dikhao'. | ऐसे बोलिए: 'Sharma ji से पाँच सौ एडवांस मिला', 'Sharma ji का कितना हुआ', या 'रिकॉर्ड दिखाओ'। | | | | |
| 110 | help | Marathi | असं सांगा: 'Sharma ji कडून पाचशे उचल मिळाली', 'Sharma ji चा हिशोब किती झाला', किंवा 'नोंदी दाखवा'. | असं सांगा: 'Sharma ji कडून पाचशे उचल मिळाली', 'Sharma ji चा हिशोब किती झाला', किंवा 'नोंदी दाखवा'. | | | | |
| 111 | help | English | Try: 'Sharma ji gave me 500 advance', 'how much does Sharma ji owe me', or 'show records'. | Try: 'Sharma ji gave me 500 advance', 'how much does Sharma ji owe me', or 'show records'. | | | | |
| 112 | help-draft | Hindi | Save ke liye 'haan', badalne ke liye 'nahi, teen sau', hatane ke liye 'chhodo' boliye. | सेव के लिए 'हाँ', बदलने के लिए 'नहीं, तीन सौ', हटाने के लिए 'छोड़ो' बोलिए। | | | | |
| 113 | help-draft | Marathi | जतन करायला 'हो', बदलायला 'नाही, तीनशे', काढायला 'रद्द' सांगा. | जतन करायला 'हो', बदलायला 'नाही, तीनशे', काढायला 'रद्द' सांगा. | | | | |
| 114 | help-draft | English | Say 'yes' to save, 'no, three hundred' to change it, or 'cancel'. | Say 'yes' to save, 'no, three hundred' to change it, or 'cancel'. | | | | |
| 115 | not-understood-money | Hindi | Samajh nahi aaya. Aise boliye: 'Sharma ji se ₹500 advance mila'. | समझ नहीं आया। ऐसे बोलिए: 'Sharma ji से पाँच सौ एडवांस मिला'। | | | | |
| 116 | not-understood-money | Marathi | समजलं नाही. असं सांगा: 'Sharma ji कडून पाचशे उचल मिळाली'. | समजलं नाही. असं सांगा: 'Sharma ji कडून पाचशे उचल मिळाली'. | | | | |
| 117 | not-understood-money | English | I didn't catch that. Try 'Sharma ji gave me 500 advance'. | I didn't catch that. Try 'Sharma ji gave me 500 advance'. | | | | |
| 118 | not-understood-twice | Hindi | Abhi bhi samajh nahi aaya. Phir se boliye, ya 'madad' boliye. | अभी भी समझ नहीं आया। फिर से बोलिए, या 'मदद' बोलिए। | | | | |
| 119 | not-understood-twice | Marathi | अजूनही समजलं नाही. पुन्हा सांगा, किंवा 'मदत' म्हणा. | अजूनही समजलं नाही. पुन्हा सांगा, किंवा 'मदत' म्हणा. | | | | |
| 120 | not-understood-twice | English | Still didn't catch that. Say it again, or say 'help'. | Still didn't catch that. Say it again, or say 'help'. | | | | |
| 121 | offline | Hindi | Abhi internet nahi hai. Button se likhiye, ya baad mein boliye. | अभी इंटरनेट नहीं है। बटन से लिखिए, या बाद में बोलिए। | | | | |
| 122 | offline | Marathi | आत्ता इंटरनेट नाही. बटणं वापरा, किंवा नंतर बोला. | आत्ता इंटरनेट नाही. बटणं वापरा, किंवा नंतर बोला. | | | | |
| 123 | offline | English | No internet right now. Use the buttons, or speak again later. | No internet right now. Use the buttons, or speak again later. | | | | |
| 124 | session-ended | Hindi | Theek hai, ab nahi sunungi. | ठीक है, अब नहीं सुनूँगी। | | | | |
| 125 | session-ended | Marathi | ठीक आहे, आता ऐकणं थांबवते. | ठीक आहे, आता ऐकणं थांबवते. | | | | |
| 126 | session-ended | English | Okay, I'll stop listening. | Okay, I'll stop listening. | | | | |
| 127 | language-switched | Hindi | Theek hai, ab Hindi mein bolungi. | ठीक है, अब हिंदी में बोलूँगी। | | | | |
| 128 | language-switched | Marathi | ठीक आहे, आता मराठीत बोलते. | ठीक आहे, आता मराठीत बोलते. | | | | |
| 129 | language-switched | English | Okay, I'll speak English now. | Okay, I'll speak English now. | | | | |
| 130 | muted | Hindi | Awaaz band. Phir sunne ke liye 'awaaz chalu' boliye. | आवाज़ बंद। फिर सुनने के लिए 'आवाज़ चालू' बोलिए। | | | | |
| 131 | muted | Marathi | आवाज बंद. पुन्हा ऐकायला 'आवाज चालू' सांगा. | आवाज बंद. पुन्हा ऐकायला 'आवाज चालू' सांगा. | | | | |
| 132 | muted | English | Voice off. Say 'voice on' to hear me again. | Voice off. Say 'voice on' to hear me again. | | | | |
