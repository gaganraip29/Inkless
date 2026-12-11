// The redesigned interface (DESIGN.md): responsive QA and the screenshot set.
// Build first (npm run build), then: node scripts/test-v4.mjs   (Node 22+, CHROME_PATH if Chrome is elsewhere)
// Checks at 360, 390, 768 and 1440 px, at 100% and 130% text, in Hinglish, Marathi and English, with a long name:
//   no horizontal scroll · no clipped figure, total, title or table cell · no emoji or symbol glyphs as text
//   (icons are SVG, always next to a word) · one microphone.
// Also: a complete draft always shows Yes / Change / Cancel, and a double tap saves exactly once.
// Screenshots go to docs/screens/v4 (or V4_SCREENS).
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, writeFile, mkdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { preview } from "vite";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = process.env.V4_SCREENS || "docs/screens/v4";
const temp = await realpath(tmpdir());
const profile = await mkdtemp(path.join(temp, "hisaab-v4-"));
const server = await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = "http://127.0.0.1:" + server.httpServer.address().port;
const chrome = spawn(process.env.CHROME_PATH || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "chromium"),
  ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const exited = once(chrome, "exit");
let sock;
const results = [];
try {
  let endpoint;
  for (let i = 0; i < 100 && !endpoint; i++) {
    try { endpoint = (await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0].trim(); } catch { await sleep(100); }
  }
  assert.ok(endpoint, "Headless Chrome must start");
  const tabs = await (await fetch("http://127.0.0.1:" + endpoint + "/json")).json();
  sock = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve) => sock.addEventListener("open", resolve, { once: true }));
  let seq = 0; const pending = new Map();
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, (m) => (m.error ? reject(Error(m.error.message)) : resolve(m.result)));
    sock.send(JSON.stringify({ id, method, params }));
  });
  const run = async (expression) => {
    const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const wait = async (expression, what = expression) => {
    for (let i = 0; i < 120; i++) { if (await run(expression)) return; await sleep(75); }
    throw Error("Timed out waiting for " + what + "\n" + (await run("document.body.innerText")).slice(0, 800));
  };
  const sel = (s) => "document.querySelector(" + JSON.stringify(s) + ")";
  const test = (id) => '[data-testid="' + id + '"]';
  const click = async (s) => { await wait(sel(s) + "!==null", s); await run(sel(s) + ".click()"); };
  const fill = async (s, v) => run("Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(" + sel(s) + "," + JSON.stringify(v) + ");" + sel(s) + ".dispatchEvent(new Event('input',{bubbles:true}))");
  const choose = async (s, v) => run("Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(" + sel(s) + "," + JSON.stringify(v) + ");" + sel(s) + ".dispatchEvent(new Event('change',{bubbles:true}))");
  const shot = async (name) => {
    await mkdir(OUT, { recursive: true });
    const { data } = await call("Page.captureScreenshot", { format: "png" });
    await writeFile(path.join(OUT, name + ".png"), Buffer.from(data, "base64"));
  };
  const size = async (w) => call("Emulation.setDeviceMetricsOverride", { width: w, height: w >= 1100 ? 900 : w >= 700 ? 1024 : 800, deviceScaleFactor: 1, mobile: w < 700 });
  const scale = async (pct) => run(`document.documentElement.style.fontSize='${(106.25 * pct) / 100}%'`);
  const dark = async (on) => call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: on ? "dark" : "light" }] });

  // The checks run in the page: overflow, clipping, glyphs, and icons other than the microphone.
  const QA = `(() => {
    const vw = document.documentElement.clientWidth;
    const ICON = /[\\u{1F000}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{2B00}-\\u{2BFF}\\u{2190}-\\u{21FF}\\u{25A0}-\\u{25FF}\\u{23E9}-\\u{23FA}\\u{FF0B}\\u{2713}-\\u{2717}]/u;
    const shown = (el) => { if (el.closest('[inert]') || el.closest('.sr-only')) return false; const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const clipped = [];
    document.querySelectorAll('.mt th, .mt td, .v4-figure, .v4-hero-amt, .v4-tile-amt, .v4-row-title, .v4-entry-what, .v4-entry-amt, .v4-btn, .v4-text-btn, .v4-action, .v4-page h1, main h1').forEach((el) => {
      if (!shown(el)) return;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1 || el.scrollWidth > el.clientWidth + 2) clipped.push(el.className + ': ' + el.innerText.slice(0, 40));
    });
    const glyphs = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (ICON.test(n.nodeValue) && n.parentElement && shown(n.parentElement)) glyphs.push(n.nodeValue.trim().slice(0, 30));
    // Every icon is decorative (aria-hidden) or names itself; none stands for a word on its own.
    const icons = [...document.querySelectorAll('svg')].filter((e) => shown(e) && e.getAttribute('aria-hidden') !== 'true' && !e.getAttribute('aria-label')).length;
    const totals = [...document.querySelectorAll('[data-testid$="-total"]')].filter(shown).map((t) => t.innerText.replace(/\\s+/g, ' ').trim());
    const wide = document.documentElement.scrollWidth > vw ? [...document.querySelectorAll('main *')].filter((e) => shown(e) && e.getBoundingClientRect().right > vw + 1).slice(-4).map((e) => e.className + ' ' + Math.round(e.getBoundingClientRect().width) + ': ' + (e.innerText || '').slice(0, 40)) : [];
    return { vw, hScroll: document.documentElement.scrollWidth > vw, wide, clipped, glyphs, icons, mics: document.querySelectorAll('.v4-mic').length, totals };
  })()`;
  const qa = async (label, needTotal = false) => {
    await run("document.fonts.ready.then(() => true)"); // measure with the real fonts, not the fallback shown while they load
    const r = await run(QA);
    const ok = !r.hScroll && !r.clipped.length && !r.glyphs.length && r.icons === 0 && r.mics <= 1 && (!needTotal || r.totals.length > 0);
    results.push({ label, ok, ...r });
    if (!ok) console.error("FAIL", label, JSON.stringify(r));
  };
  const toMenu = async () => { await run("location.hash='#/menu'"); await wait(sel('[data-testid="menu"] h1') + "?.innerText.length>0", "menu"); };
  const setLang = async (l) => { await run("location.hash='#/language'"); await click(test("lang-" + l)); await sleep(150); await run("location.hash='#/'"); await sleep(350); };
  const ask = async (q) => {
    await toMenu(); await click(test("menu-type")); await wait("!!" + sel(test("type-input")), "type box");
    await fill(test("type-input"), q); await run(sel(".v4-type") + ".requestSubmit()");
    await wait(sel(test("figure")) + "?.dataset.value>0", "answer for " + q); await sleep(400); // let the count-up finish
  };

  await size(390);
  await dark(false); // headless Chrome may report a dark preference; the set is light unless named "dark"
  await call("Page.enable");
  await call("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.spokenLog = [];
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u) { window.spokenLog.push({ lang: u.lang, text: u.text }); if (window.failVoice) { u.onerror?.({ error: 'synthesis-failed' }); return; } u.onstart?.(); setTimeout(() => u.onend?.(), 30); } } });
    class Recognition { start() { setTimeout(() => { if (!window.nextTranscript) { this.onerror?.({ error: 'not-allowed' }); return; } const transcript = window.nextTranscript; window.nextTranscript = ''; const r = [{ transcript }]; r.isFinal = true; this.onresult?.({ resultIndex: 0, results: [r] }); this.onend?.(); }, 10); } abort() {} stop() {} }
    Object.defineProperty(window, 'SpeechRecognition', { value: Recognition });
  ` });
  await call("Page.navigate", { url });

  // Onboarding, in the new design
  await wait("!!" + sel(test("ob-welcome")), "onboarding");
  await qa("390 onboarding"); await shot("390-onboarding");
  await click(test("ob-welcome")); await click(test("spoken-hi")); await click(test("ob-next-1"));
  // Sign-up asks for an account only when a cloud project is set; then the kind of work; then the houses (skipped).
  await wait("!!(" + sel(test("ob-next-account")) + "||" + sel(test("cat-house_help")) + ")");
  if (await run("!!" + sel(test("ob-next-account")))) await click(test("ob-next-account"));
  await click(test("cat-house_help")); await click(test("ob-next-work")); await click(test("ob-skip")); await click(test("start")); await wait("!!" + sel(test("mic")), "diary");
  await qa("390 empty diary"); await shot("390-idle");

  // Demo diary, with one household renamed to a long name (long names must wrap, never clip)
  await toMenu(); await click(test("try-demo")); await wait("!!" + sel(test("demo-bar")), "demo");
  await run(`new Promise((res) => { const r = indexedDB.open('mera-hisaab-demo'); r.onsuccess = () => { const d = r.result; const t = d.transaction('households', 'readwrite'); const s = t.objectStore('households'); const g = s.get('demo-mehta'); g.onsuccess = () => { s.put({ ...g.result, display_name: 'Shrimati Venkataraghavan Subramaniam Mehta ji' }); }; t.oncomplete = () => { d.close(); res(true); }; }; })`);
  await call("Page.reload"); await wait("!!" + sel(test("mic")), "reload");

  const Q = {
    hi: "Mehta ji ka kitna hua?",
    mr: "मेहता जींचा हिशोब किती झाला?",
    en: "How much does Mehta ji owe me?",
    kn: "ಮೆಹ್ತಾ ಅವರ ಲೆಕ್ಕ ಎಷ್ಟು?",
    ta: "மேத்தா கணக்கு எவ்வளவு?",
    te: "మెహతా గారి లెక్క ఎంత?",
  };
  for (const w of [360, 390, 768, 1440]) {
    await size(w);
    for (const l of ["hi", "mr", "en", "kn", "ta", "te"]) {
      await setLang(l);
      for (const pct of [100, 130]) {
        await scale(pct);
        await ask(Q[l]);
        await qa(`${w} ${l} ${pct}% answer (T1, long name)`, true);
        if (pct === 100 && l === "hi") await shot(`${w}-answer`);
        if (pct === 100 && l === "hi" && w === 390) { await dark(true); await sleep(150); await qa("390 hi answer dark"); await shot("390-answer-dark"); await dark(false); }
        if (w === 360 && l === "mr" && pct === 130) await shot("360-marathi-130-answer");
        if (w === 390 && pct === 100 && (l === "kn" || l === "ta" || l === "te")) await shot(`390-${l}-answer`);
        await run("location.hash='#/overview'"); await wait("!!" + sel(test("money")) + "&&!!" + sel(test("ov-to-get")), "money");
        await qa(`${w} ${l} ${pct}% money`);
        if (pct === 100 && l === "hi") await shot(`${w}-overview`);
        await run("location.hash='#/people/job/activa'"); await wait("!!" + sel(test("customer-page")) + "&&!!" + sel(test("formula")), "job");
        await qa(`${w} ${l} ${pct}% job page`, true);
        if (pct === 100 && l === "en" && (w === 360 || w === 1440)) await shot(`${w}-job`);
        await run("location.hash='#/records'"); await wait("!!" + sel(test("records-table")), "records");
        await qa(`${w} ${l} ${pct}% records`);
        if (pct === 100 && l === "hi") await shot(`${w}-records`);
        await run("location.hash='#/people'"); await wait("!!" + sel(test("houses")), "houses");
        await qa(`${w} ${l} ${pct}% houses`);
        if (pct === 100 && l === "en") await shot(`${w}-houses`);
        await run("location.hash='#/people/demo-sharma'"); await wait("!!" + sel(test("calendar")), "house page");
        await qa(`${w} ${l} ${pct}% house page`);
        if (pct === 100 && l === "en") await shot(`${w}-house`);
        await run("location.hash='#/'"); await sleep(300);
      }
      await scale(100);
    }
  }

  // Money to pay (T3) and the dark theme
  await size(390); await setLang("hi");
  await ask("Ramesh bhai ko kitna dena baaki hai?"); await qa("390 to pay (T3)", true); await shot("390-to-pay-light");
  await dark(true); await sleep(200); await qa("390 to pay dark"); await shot("390-to-pay-dark");

  // Settings: the natural-voice card comes first
  await run("location.hash='#/settings'"); await wait("!!" + sel(test("voice-card")), "settings"); await qa("390 settings"); await shot("390-settings");

  // A complete draft shows Yes / Change / Cancel (also when the read-back could not be played); the save happens once
  await dark(false);
  await run("window.failVoice = true");
  await toMenu(); await click(test("menu-type")); await fill(test("type-input"), "Sharma ji se 200 advance mila"); await run(sel(".v4-type") + ".requestSubmit()");
  await wait("!!" + sel(test("save-draft")), "Save after failed playback");
  assert.ok(await run("!!" + sel(test("change-draft"))), "Change appears with Save");
  await qa("390 draft, voice failed"); await shot("390-draft-voice-failed");
  await click(test("change-draft")); await wait("!!" + sel(".v4-editor"), "editor"); await qa("390 change page"); await shot("390-change-page");
  await run("location.hash='#/'"); await wait("!!" + sel(test("save-draft")), "back to the draft");
  const count = `new Promise((res) => { const r = indexedDB.open('mera-hisaab-demo'); r.onsuccess = () => { const d = r.result; const q = d.transaction('entries').objectStore('entries').count(); q.onsuccess = () => { d.close(); res(q.result); }; }; })`;
  const before = await run(count);
  await run(sel(test("save-draft")) + ".click();" + sel(test("save-draft")) + "?.click()");
  await wait(sel(test("reply")) + "?.innerText.includes('Likh liya')", "saved reply");
  assert.equal(await run(count), before + 1, "one tap pair saves exactly once");
  assert.ok(await run("!" + sel(test("save-draft"))), "Save disappears after the save");
  await run("window.failVoice = false");
  // With playback working the buttons are there too: she can answer by voice or by tap.
  await toMenu(); await click(test("menu-type")); await fill(test("type-input"), "Sharma ji se 100 advance mila"); await run(sel(".v4-type") + ".requestSubmit()");
  await wait("!!" + sel(test("draft")), "draft"); await sleep(400);
  assert.ok(await run("!!" + sel(test("save-draft")) + "&&!!" + sel(test("change-draft")) + "&&!!" + sel(test("cancel-draft"))), "Yes / Change / Cancel with the voice working");
  await shot("390-draft-voice-ok");
  await click(test("cancel-draft")); await wait("!" + sel(test("draft")), "draft cancelled");

  // Desktop: one centred column
  await size(1440); await run("location.hash='#/records'"); await sleep(500); await qa("1440 records"); await shot("1440-records");

  const failed = results.filter((r) => !r.ok);
  await writeFile(path.join(OUT, "qa-results.json"), JSON.stringify(results.map(({ label, ok, vw, hScroll, clipped, glyphs, icons, totals }) => ({ label, ok, vw, hScroll, clipped, glyphs, icons, totals })), null, 2));
  assert.equal(failed.length, 0, failed.map((f) => f.label).join(", "));
  console.log(`Redesigned interface: ${results.length} responsive checks passed (360/390/768/1440 px, 100% and 130% text, Hinglish/Marathi/English/Kannada/Tamil/Telugu, long name); no glyph icons, one mic; Yes/Change/Cancel on every draft; saved once.`);
} finally {
  try { sock?.close(); } catch { /* ignore */ }
  chrome.kill(); await Promise.race([exited, sleep(2000)]);
  await server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => undefined);
}
