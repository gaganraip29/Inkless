You are continuing work on **Mera Hisaab**, a voice-first, offline-capable Android work-and-pay diary for Indian domestic workers. It is our entry in the Scaler × Wispr Flow hackathon.

The code is at https://github.com/gaganraip29/Inkless, branch `android-app`; the local checkout is `G:\PROJECTS\mera hisab`.

**First read `docs/HANDOFF.md` completely.** It has the full context, the toolchain, the open issues and the rules I want kept. Then read:
- `README.md`;
- `docs/hackathon/win-plan.md`;
- `docs/hackathon/decision-log.md`;
- `docs/hackathon/customer-segments.md`;
- `docs/offline-voice-benchmark.md`.

Current state and what I want next (deadline 13 Dec):
1. **The agent:** try credit sentences on my phone ("Ramesh ne 500 udhaar liya, baad mein dega").
2. **Check on my phone:** a spoken Kannada turn through the new live relay (words should appear while I speak), and "Send on WhatsApp" to a real number. Then fix the slow phone voice start (cache the TTS voices in `Speaker.kt`).
3. **Hackathon:** help me pick the target customer segment from `customer-segments.md`, then work through the top-10 "things to do to win" in `win-plan.md`: pitch, demo script (account, kinds of work, 11 languages, WhatsApp send, live Sarvam), proof wall, Q&A prep and the deck update.
4. **Housekeeping:** rotate the two Sarvam keys after the finale; get native-speaker reviews of the translations.

Rules: never read or print secrets (`.env`, keystore); ask before spending Sarvam credits, driving apps on my phone, committing or pushing; remind me that translations need a native-speaker review. Keep a short task list and tell me plainly what is verified and what isn't.
