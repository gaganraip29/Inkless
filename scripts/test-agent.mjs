// The agent, end to end in the real app, with Sarvam's chat model replaced by recorded tool calls (no key, no cost).
// Build first (npm run build), then: node --experimental-websocket scripts/test-agent.mjs   (CHROME_PATH if Chrome is elsewhere)
// Plays a shopkeeper's conversation: credit given, paid back, "who owes me", two at once, Kannada, a correction,
// a new house, "send on WhatsApp", and the model failing (the rules take over). Checks what is spoken and saved.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { preview } from "vite";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const temp = await realpath(tmpdir());
const profile = await mkdtemp(path.join(temp, "hisaab-agent-"));
const server = await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = "http://127.0.0.1:" + server.httpServer.address().port;
const chrome = spawn(process.env.CHROME_PATH || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "chromium"),
  ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const exited = once(chrome, "exit");
let sock;

// What the model "answers" for each sentence: OpenAI-style tool calls, exactly as Sarvam returns them.
const tc = (name, args) => ({ type: "function", id: "c" + Math.random().toString(36).slice(2, 8), function: { name, arguments: JSON.stringify(args) } });
const MODEL = {
  "Ramesh ne 500 rupaye liye, baad mein dega": [tc("credit_given", { party: "Ramesh", amount: 500 })],
  "Ramesh ne 200 lauta diye": [tc("money_received", { party: "Ramesh", amount: 200, what: "payment" })],
  "kisne kitna udhaar liya?": [tc("ask_money", { about: "they_owe_me" })],
  "Vijay ne 1200 ka maal liya aur Anil ne 300 liye": [tc("credit_given", { party: "Vijay", amount: 1200, item: "maal" }), tc("credit_given", { party: "Anil", amount: 300 })],
  "ರಮೇಶ್ 100 ಸಾಲ ತೆಗೆದುಕೊಂಡರು": [tc("credit_given", { party: "Ramesh", amount: 100 })],
  "Suresh ne 400 liye": [tc("credit_given", { party: "Suresh", amount: 400 })],
  "nahi, 450 the": [tc("credit_given", { party: "Suresh", amount: 450 })],
  "naya ghar Sharma ji, 3000 mahina": [tc("add_person", { name: "Sharma ji", kind: "workplace", monthly: 3000 })],
  "Sharma ji ko hisaab WhatsApp pe bhej do": [tc("send_whatsapp", { party: "Sharma ji" })],
  "Gupta uncle se kuch nahi": [tc("nothing_to_do", { why: "unclear" })],
};

try {
  let endpoint;
  for (let i = 0; i < 100 && !endpoint; i++) {
    try { endpoint = (await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0].trim(); } catch { await sleep(100); }
  }
  assert.ok(endpoint, "Headless Chrome must start");
  const tabs = await (await fetch("http://127.0.0.1:" + endpoint + "/json")).json();
  sock = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve) => sock.addEventListener("open", resolve, { once: true }));
  let seq = 0; const waiting = new Map();
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; waiting.set(id, (m) => (m.error ? reject(Error(m.error.message)) : resolve(m.result)));
    sock.send(JSON.stringify({ id, method, params }));
  });
  const run = async (expression) => {
    const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const wait = async (expression, what = expression) => {
    for (let i = 0; i < 160; i++) { if (await run(expression)) return; await sleep(75); }
    throw Error("Timed out waiting for " + what + "\n" + (await run("document.body.innerText")).slice(0, 900));
  };
  const sel = (s) => "document.querySelector(" + JSON.stringify(s) + ")";
  const test = (id) => '[data-testid="' + id + '"]';
  const click = async (s) => { await wait(sel(s) + "!==null", s); await run(sel(s) + ".click()"); };
  const fill = async (s, v) => run("Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(" + sel(s) + "," + JSON.stringify(v) + ");" + sel(s) + ".dispatchEvent(new Event('input',{bubbles:true}))");
  const spoken = () => run("window.spokenLog.map((x) => x.lang + ' ' + x.text)");
  const lastSpoken = async () => (await spoken()).slice(-1)[0] ?? "";
  const services = () => run(`new Promise((res) => { const r = indexedDB.open('mera-hisaab'); r.onsuccess = () => { const d = r.result; const q = d.transaction('services').objectStore('services').getAll(); q.onsuccess = () => { d.close(); res(q.result.map((x) => ({ name: x.name, charged: x.charged, received: x.received }))); }; }; })`);
  const households = () => run(`new Promise((res) => { const r = indexedDB.open('mera-hisaab'); r.onsuccess = () => { const d = r.result; const q = d.transaction('households').objectStore('households').getAll(); q.onsuccess = () => { d.close(); res(q.result.map((x) => ({ id: x.id, name: x.display_name, pay: x.monthly_pay, role: x.role ?? 'employer' }))); }; }; })`);

  /** Type a sentence as she would; wait until the app has answered (a new spoken line). */
  const say = async (q) => {
    const before = (await spoken()).length;
    if (!(await run("!!" + sel(test("type-input"))))) {
      await run("location.hash='#/menu'"); await wait(sel('[data-testid="menu"] h1') + "?.innerText.length>0", "menu");
      await click(test("menu-type")); await wait("!!" + sel(test("type-input")), "type box");
    }
    await fill(test("type-input"), q); await run(sel(".v4-type") + ".requestSubmit()");
    await wait(`window.spokenLog.length > ${before}`, "a reply to: " + q);
    await sleep(150);
    return lastSpoken();
  };
  const check = (cond, label, detail = "") => { assert.ok(cond, label + (detail ? "\n   " + detail : "")); console.log("  ✓ " + label); };

  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
  await call("Page.enable");
  await call("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.spokenLog = []; window.agentCalls = []; window.MODEL = ${JSON.stringify(MODEL)}; window.failModel = false;
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u) { window.spokenLog.push({ lang: u.lang, text: u.text }); u.onstart?.(); setTimeout(() => u.onend?.(), 20); } } });
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const u = typeof input === 'string' ? input : input.url;
      if (u.startsWith('https://api.sarvam.ai/v1/chat/completions')) {
        const body = JSON.parse(init.body || '{}');
        const text = body.messages?.[body.messages.length - 1]?.content ?? '';
        window.agentCalls.push({ text, tools: (body.tools || []).length, system: body.messages?.[0]?.content ?? '' });
        if (window.failModel || !body.tools) return new Response('{"error":"down"}', { status: 503 });
        const calls = window.MODEL[text];
        if (!calls) return new Response(JSON.stringify({ choices: [{ message: { content: 'unknown sentence in the test: ' + text } }] }), { status: 200 });
        return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: calls } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (u.startsWith('https://api.sarvam.ai/')) return new Response('{"error":"not in this test"}', { status: 503 });
      return realFetch(input, init);
    };
  ` });
  await call("Page.navigate", { url });

  // Sign-up: Hindi speaker, a kirana shop with a credit book, who also works at houses.
  await wait("!!" + sel(test("ob-welcome")), "onboarding");
  await click(test("ob-welcome")); await click(test("spoken-hi")); await click(test("ob-next-1"));
  await wait("!!(" + sel(test("ob-next-account")) + "||" + sel(test("cat-kirana")) + ")");
  if (await run("!!" + sel(test("ob-next-account")))) await click(test("ob-next-account"));
  await click(test("cat-kirana")); await click(test("cat-house_help")); await click(test("ob-next-work"));
  await wait("!!(" + sel(test("ob-skip")) + "||" + sel(test("start")) + ")"); if (await run("!!" + sel(test("ob-skip")))) await click(test("ob-skip")); await click(test("start"));
  await wait("!!" + sel(test("mic")), "diary");
  // A Sarvam key on the phone (any text: the test answers for Sarvam).
  await run("location.hash='#/helper'"); await wait("!!" + sel(test("sarvam-key")), "helper");
  await fill(test("sarvam-key"), "sk_test_agent_only"); await click(test("save-keys")); await sleep(300);
  await run("location.hash='#/'"); await sleep(300);

  console.log("The teammates' case: someone takes money and will pay later");
  let r = await say("Ramesh ne 500 rupaye liye, baad mein dega");
  check(/रमेश|Ramesh/.test(r) && /उधार/.test(r) && /(पाँच|पांच) सौ|500/.test(r), "read back as udhaar taken (not 'price or received?')", r);
  const card = await run("document.querySelector('[data-testid=\"draft\"]')?.innerText ?? document.body.innerText.slice(0, 600)");
  check(/Udhaar diya|Credit given \(they owe you\)/.test(card), "the card says 'Credit given (they owe you)' / 'Udhaar diya'", card);
  check(await run("!!" + sel(test("save-draft"))), "the card has a 'Haan, save karo' button");
  check((await run("window.agentCalls.length")) === 1 && (await run("window.agentCalls[0].tools")) === 13, "one agent call with the 13 tools");
  check((await run("window.agentCalls[0].system")).includes("credit book"), "the agent was told she keeps a credit book");
  r = await say("haan");
  check(/लिख लिया/.test(r) && /(पाँच|पांच) सौ/.test(r) && /लेने बाकी/.test(r), "saved; says Ramesh still owes ₹500", r);
  check((await run("window.agentCalls.length")) === 1, "'haan' stayed with the fast rules (no model call)");
  let rows = await services();
  check(rows.length === 1 && rows[0].name === "Ramesh" && rows[0].charged === 500 && rows[0].received === null, "one credit-book row: Ramesh, credit ₹500", JSON.stringify(rows));

  console.log("Paid back");
  r = await say("Ramesh ne 200 lauta diye");
  check(/मिले/.test(r) && /दो सौ/.test(r), "read back as money received", r);
  // The read-back already says the new balance, so wait for the next thing said (the save), not for the words.
  { const n = await run("window.spokenLog.length"); await click(test("save-draft")); await wait(`window.spokenLog.length > ${n}`, "balance after paying back"); }
  check(/तीन सौ रुपये लेने बाकी/.test(await lastSpoken()), "the tap saves; says ₹300 still to get", await lastSpoken());

  console.log("Who owes me");
  r = await say("kisne kitna udhaar liya?");
  check(/रमेश|Ramesh/.test(r) && /तीन सौ/.test(r), "answers from the credit book: Ramesh ₹300", r);

  console.log("Two at once");
  r = await say("Vijay ne 1200 ka maal liya aur Anil ne 300 liye");
  check(/Vijay/.test(r) && /बारह सौ|एक हज़?ार दो सौ|1200/.test(r), "first: Vijay ₹1,200", r);
  r = await say("haan");
  await wait(`window.spokenLog.slice(-1)[0]?.text.includes('Anil')`, "the second read-back");
  check(/Anil/.test(await lastSpoken()) && /तीन सौ/.test(await lastSpoken()), "then: Anil ₹300, read back on its own", await lastSpoken());
  r = await say("haan");
  rows = await services();
  check(rows.some((x) => x.name === "Vijay" && x.charged === 1200) && rows.some((x) => x.name === "Anil" && x.charged === 300), "both saved", JSON.stringify(rows));

  console.log("In Kannada");
  r = await say("ರಮೇಶ್ 100 ಸಾಲ ತೆಗೆದುಕೊಂಡರು");
  const kn = (await run("window.spokenLog.slice(-1)[0]")).lang;
  check(/ಸಾಲ/.test(r) && kn.startsWith("kn"), "read back in Kannada, in a Kannada voice", kn + " " + r);
  r = await say("ಹೌದು");
  check(/ಬರೆದುಕೊಂಡೆ/.test(r) && /ನಾನೂರು|400/.test(r), "saved; in Kannada: Ramesh now owes ₹400", r);

  console.log("A correction");
  r = await say("Suresh ne 400 liye");
  r = await say("nahi, 450 the");
  check(/चार सौ पचास/.test(r), "'nahi, 450' changes the amount", r);
  r = await say("haan");
  rows = (await services()).filter((x) => x.name === "Suresh");
  check(rows.length === 1 && rows[0].charged === 450, "saved once, with ₹450", JSON.stringify(rows));

  console.log("Saying yes in other words: 'save it', 'likh do', a longer yes, the same entry again");
  await run(`Object.assign(window.MODEL, ${JSON.stringify({
    "Mohan ne 300 liye": [tc("credit_given", { party: "Mohan", amount: 300 })],
    "Mohan ne 200 aur liye": [tc("credit_given", { party: "Mohan", amount: 200 })],
    "Mohan ne 100 aur liye": [tc("credit_given", { party: "Mohan", amount: 100 })],
    "haan bhai theek hai daal de": [tc("yes_save", {})],
    "Mohan ne 50 aur liye": [tc("credit_given", { party: "Mohan", amount: 50 })],
    "haan Mohan ke 50 likh do": [tc("credit_given", { party: "Mohan", amount: 50 })],
  })})`);
  const mohan = async () => (await services()).filter((x) => x.name === "Mohan").reduce((a, x) => a + (x.charged ?? 0), 0);
  await say("Mohan ne 300 liye");
  let n0 = await run("window.agentCalls.length");
  r = await say("save it");
  let lang = (await run("window.spokenLog.slice(-1)[0]")).lang;
  check(/लिख लिया/.test(r) && (await mohan()) === 300, "'save it' saves", r + " | " + (await spoken()).slice(-4).join(" | ") + " | calls: " + JSON.stringify(await run("window.agentCalls.slice(-2).map(x=>x.text)")));
  check(lang.startsWith("hi"), "and the answer stays in Hindi, in the same voice (not English)", lang);
  check((await run("window.agentCalls.length")) === n0, "'save it' needed no model call");
  await say("Mohan ne 200 aur liye");
  r = await say("likh do");
  check(/लिख लिया/.test(r) && (await mohan()) === 500, "'likh do' saves", r);
  await say("Mohan ne 100 aur liye");
  r = await say("haan bhai theek hai daal de");
  check(/लिख लिया/.test(r) && (await mohan()) === 600, "a longer yes, read by the agent (yes_save), saves", r);
  await say("Mohan ne 50 aur liye");
  const lines = await run("window.spokenLog.length");
  r = await say("haan Mohan ke 50 likh do");
  check(/लिख लिया/.test(r) && (await mohan()) === 650, "the same entry said again with 'likh do' saves it", r);
  check((await run("window.spokenLog.length")) === lines + 1, "and is not read back a second time");
  r = await say("Mohan ne 20 aur liye");
  r = await say("mat likho");
  check((await mohan()) === 650 && !(await run("!!" + sel(test("save-draft")))), "'mat likho' cancels", r);

  console.log("A new house and WhatsApp");
  r = await say("naya ghar Sharma ji, 3000 mahina");
  r = await say("haan");
  const sharma = (await households()).find((h) => h.name === "Sharma ji");
  check(sharma && sharma.pay === 3000 && sharma.role === "employer", "Sharma ji added, ₹3,000 a month", JSON.stringify(sharma));
  r = await say("Sharma ji ko hisaab WhatsApp pe bhej do");
  await wait("location.hash.startsWith('#/send/')", "the message preview");
  await wait("!!" + sel(test("wa-panel")), "the WhatsApp number form");
  check(/व्हाट्सऐप/.test(r) && !/खोल रही/.test(r), "shows Sharma ji's message first and asks for the WhatsApp number (first time); never says WhatsApp is opening", r);
  check(!!(await run(sel(test("summary")) + "?.textContent")), "the exact message is on screen before WhatsApp opens");
  await run("location.hash='#/'"); await sleep(300);

  console.log("The model fails: the rules take over");
  await run("window.failModel = true");
  const calls = await run("window.agentCalls.length");
  r = await say("Ramesh ne 50 lauta diye");
  check((await run("window.agentCalls.length")) === calls + 1, "the agent was tried once (no retry)");
  // Ramesh has two udhaar open, so the app asks which one the ₹50 is for; "sab" lets it clear the oldest first.
  check(/पचास/.test(r) && (/मिले/.test(r) || /किसके लिए/.test(r)) && !/कीमत/.test(r), "the offline rules read it as paid back (not 'price or received?')", r);
  if (/किसके लिए/.test(r)) { r = await say("sab"); check(/मिले/.test(r), "'sab': the money is read back as received", r); }
  r = await say("haan");
  check(/तीन सौ पचास रुपये लेने बाकी/.test(r), "saved; Ramesh now owes ₹350", r);
  r = await say("Kiran ne 250 udhaar liya");
  check(/Kiran/.test(r) && /उधार/.test(r), "offline: 'Kiran ne 250 udhaar liya' is credit given", r);
  r = await say("haan");
  await run("window.failModel = false");

  console.log("Not for the diary");
  r = await say("Gupta uncle se kuch nahi");
  check(r.length > 0 && !(await run("!!" + sel(test("save-draft")))), "nothing to save; she gets a hint instead", r);

  console.log("Chose Kannada, speaks Hinglish: 'Always answer in this language'");
  await run("location.hash='#/language'"); await click(test("set-spoken-kn")); await click(test("reply-lock")); await sleep(300);
  check(await run("localStorage.getItem('mh.replyLock') === '1'"), "the switch is saved");
  await run("location.hash='#/'"); await sleep(300);
  await run(`window.MODEL["Ramesh ne 100 aur liye"] = ${JSON.stringify([tc("credit_given", { party: "Ramesh", amount: 100 })])}`);
  r = await say("Ramesh ne 100 aur liye");
  const lockLang = (await run("window.spokenLog.slice(-1)[0]")).lang;
  check(lockLang.startsWith("kn") && /ಸಾಲ/.test(r), "Hinglish in, Kannada out", lockLang + " " + r);
  await say("cancel");
  await run("location.hash='#/language'"); await click(test("reply-lock")); await click(test("set-spoken-hi")); await run("location.hash='#/'"); await sleep(300);

  console.log(`Agent: ${(await run("window.agentCalls.length"))} model calls, every check passed.`);
} finally {
  try { sock?.close(); } catch { /* ignore */ }
  chrome.kill(); await Promise.race([exited, sleep(2000)]);
  await server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => undefined);
}
