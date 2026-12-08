# What a listener should hear for each test sentence: digits as words and the Latin "Sharma ji" in the
# language's own script. The intelligibility score compares the judge's transcript against this.
import json

S = json.load(open("G:/voicebench/sentences.json", encoding="utf-8"))
NAME = {"hi": "शर्मा जी", "mr": "शर्मा जी", "kn": "ಶರ್ಮಾ ಜೀ", "ta": "ஷர்மா ஜி", "te": "శర్మా జీ"}
NUM = {
    "kn": {"2700": "ಎರಡು ಸಾವಿರದ ಏಳು ನೂರು", "1450": "ಒಂದು ಸಾವಿರದ ನಾಲ್ಕು ನೂರ ಐವತ್ತು", "500": "ಐನೂರು", "800": "ಎಂಟು ನೂರು"},
    "ta": {"2700": "இரண்டாயிரத்து எழுநூறு", "1450": "ஆயிரத்து நானூற்று ஐம்பது", "500": "ஐநூறு", "800": "எண்ணூறு"},
    "te": {"2700": "రెండు వేల ఏడు వందలు", "1450": "వెయ్యి నాలుగు వందల యాభై", "500": "ఐదు వందలు", "800": "ఎనిమిది వందలు"},
}
out = {}
for lang, items in S.items():
    for it in items:
        t = it["text"].replace("Sharma ji", NAME[lang])
        for d, w in NUM.get(lang, {}).items():
            t = t.replace(d, w)
        out[f"{lang}-{it['id']}"] = {"text": it["text"], "spoken": t, "has_digits": any(c.isdigit() for c in it["text"]),
                                     "has_latin": "Sharma ji" in it["text"]}
json.dump(out, open("G:/voicebench/spoken_refs.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(out))
