// Logging in during setup must switch the reply voice to Sarvam's at once (teammates heard the phone's voice until
// they changed page, then Sarvam's: "different voices in the middle"). The server is faked: no account is made.
// Build first (npm run build, with the server settings in .env.local), then:
//   node --experimental-websocket scripts/test-login-voice.mjs
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { preview } from "vite";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = await mkdtemp(path.join(await realpath(tmpdir()), "hisaab-login-"));
const server = await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = "http://127.0.0.1:" + server.httpServer.address().port;
const chrome = spawn(process.env.CHROME_PATH || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "chromium"),
  ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const exited = once(chrome, "exit");
let sock;
try {
  let endpoint;
  for (let i = 0; i < 100 && !endpoint; i++) {
    try { endpoint = (await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split(/\r?\n/)[0].trim(); } catch { await sleep(100); }
  }
  const tabs = await (await fetch("http://127.0.0.1:" + endpoint + "/json")).json();
  sock = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => sock.addEventListener("open", r, { once: true }));
  let seq = 0; const waiting = new Map();
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } };
  const call = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, (m) => (m.error ? rej(Error(m.error.message)) : res(m.result))); sock.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const wait = async (expression, what = expression) => {
    for (let i = 0; i < 160; i++) { if (await run(expression)) return; await sleep(75); }
    throw Error("Timed out waiting for " + what + "\n" + (await run("document.body.innerText")).slice(0, 600));
  };
  const sel = (s) => "document.querySelector(" + JSON.stringify(s) + ")";
  const test = (id) => '[data-testid="' + id + '"]';
  const click = async (s) => { await wait(sel(s) + "!==null", s); await run(sel(s) + ".click()"); };
  const fill = async (s, v) => run("Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(" + sel(s) + "," + JSON.stringify(v) + ");" + sel(s) + ".dispatchEvent(new Event('input',{bubbles:true}))");

  await call("Page.enable");
  await call("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.spokenLog = []; window.server = [];
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u) { window.spokenLog.push({ lang: u.lang, text: u.text }); u.onstart?.(); setTimeout(() => u.onend?.(), 20); } } });
    const realFetch = window.fetch.bind(window);
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    window.fetch = async (input, init = {}) => {
      const u = typeof input === 'string' ? input : input.url;
      if (/\\.supabase\\.co\\//.test(u)) {
        const p = new URL(u).pathname;
        window.server.push(p);
        if (p.endsWith('/functions/v1/pin-auth')) return json({ access_token: 'test-access', refresh_token: 'test-refresh', expires_in: 3600, user: { id: '00000000-0000-4000-8000-000000000001' } });
        if (p.includes('/functions/v1/sarvam/')) return json({ error: 'not in this test' }, 503); // the voice request is what we look for
        if (p.includes('/rest/v1/')) return (init.method ?? 'GET') === 'GET' ? json([]) : json([], 201);
        return json({});
      }
      if (u.startsWith('https://api.sarvam.ai/')) return json({ error: 'not in this test' }, 503);
      return realFetch(input, init);
    };
  ` });
  await call("Page.navigate", { url });

  await click(test("ob-welcome")); await click(test("spoken-hi")); await click(test("ob-next-1"));
  await wait("!!" + sel(test("acct-signup")), "the login step (needs the server settings in the build)");
  await click(test("acct-signup"));
  await fill(test("acct-phone"), "9876543210"); await fill(test("acct-pin"), "135792");
  if (await run("!!" + sel(test("acct-pin2")))) await fill(test("acct-pin2"), "135792");
  await click(test("acct-go"));
  await wait("!!" + sel(test("cat-kirana")), "the next step after logging in");
  assert.ok((await run("window.server")).some((p) => p.endsWith("/pin-auth")), "logged in through the (fake) server");
  await click(test("cat-kirana")); await click(test("ob-next-work"));
  await wait("!!(" + sel(test("ob-skip")) + "||" + sel(test("start")) + ")");
  if (await run("!!" + sel(test("ob-skip")))) await click(test("ob-skip"));
  const route = await run("location.hash");
  await click(test("start"));
  await wait("!!" + sel(test("mic")), "the diary");
  // The welcome is the first thing said after setup, on the same page (no page change in between).
  await wait("window.spokenLog.length > 0 || window.server.some((p) => p.includes('/sarvam/text-to-speech'))", "the welcome");
  await sleep(300);
  const tts = (await run("window.server")).filter((p) => p.includes("/sarvam/text-to-speech")).length;
  assert.equal(await run("location.hash"), route, "no page change before the welcome");
  assert.ok(tts > 0, "the first reply after logging in asks for Sarvam's voice (it used the phone's voice until a page change)");
  console.log(`  ✓ logged in during setup; the very first reply asked for Sarvam's voice (${tts} request) on the same page`);
} finally {
  try { sock?.close(); } catch { /* ignore */ }
  chrome.kill(); await Promise.race([exited, sleep(2000)]);
  await server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => undefined);
}
