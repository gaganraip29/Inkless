// Production UI regression. Build first, then run with Node 22+ and CHROME_PATH if needed.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, writeFile, mkdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { preview } from "vite";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const temp = await realpath(tmpdir());
const profile = await mkdtemp(path.join(temp, "hisaab-ui-"));
const server = await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = "http://127.0.0.1:" + server.httpServer.address().port;
const chrome = spawn(process.env.CHROME_PATH || (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "chromium"),
  ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
const exited = once(chrome, "exit");
let sock;
try {
  let endpoint;
  for (let i = 0; i < 100 && !endpoint; i++) {
    try { endpoint = (await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0].trim(); } catch { await sleep(100); }
  }
  assert.ok(endpoint, "Headless Chrome must start");
  const tabs = await (await fetch("http://127.0.0.1:" + endpoint + "/json")).json();
  sock = new WebSocket(tabs.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(resolve => sock.addEventListener("open", resolve, { once: true }));
  let sequence = 0; const pending = new Map();
  sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, m => m.error ? reject(Error(m.error.message)) : resolve(m.result));
    sock.send(JSON.stringify({ id, method, params }));
  });
  const run = async (expression) => {
    const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const wait = async (expression) => {
    for (let i = 0; i < 100; i++) { if (await run(expression)) return; await sleep(75); }
    throw Error("Timed out waiting for " + expression + "\n" + await run("document.body.innerText"));
  };
  const sel = s => "document.querySelector(" + JSON.stringify(s) + ")";
  const click = async s => { await wait(sel(s) + "!==null"); await run(sel(s) + ".click()"); };
  const test = id => '[data-testid="' + id + '"]';
  const text = s => sel(s) + "?.innerText";
  const fill = async (s, v) => {
    await run("Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(" + sel(s) + "," + JSON.stringify(v) + ");" + sel(s) + ".dispatchEvent(new Event('input',{bubbles:true}))");
  };
  const submit = async value => {
    if (!await run("!!" + sel(test("type-input")))) await click(".type-row button");
    await fill(test("type-input"), value); await run(sel(".type-form") + ".requestSubmit()");
  };
  const reply = async expected => wait(text(test("last-reply")) + "?.includes(" + JSON.stringify(expected) + ")");
  const screenshot = async name => {
    if (!process.env.DIARY_SCREENSHOTS) return;
    await run("window.scrollTo(0,0)");
    if (name === "review") await run("document.querySelector('.job-review').scrollIntoView();window.scrollBy(0,-document.querySelector('.topbar').getBoundingClientRect().height-6)");
    const { data } = await call("Page.captureScreenshot", { format: "png" });
    await mkdir(process.env.DIARY_SCREENSHOTS, { recursive: true });
    await writeFile(path.join(process.env.DIARY_SCREENSHOTS, name + ".png"), Buffer.from(data, "base64"));
  };
  await call("Emulation.setDeviceMetricsOverride", { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
  await call("Page.enable");
  await call("Page.addScriptToEvaluateOnNewDocument", {
    source: `
    window.spokenLog=[];
    const add=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(...args){
      const req=add.apply(this,args);
      if(window.failSave && this.name==="services"){window.failSave=false;queueMicrotask(()=>this.transaction.abort());}
      return req;
    };
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel(){},speak(u){window.spokenLog.push({lang:u.lang,text:u.text});if(window.failVoice){u.onerror?.({error:'synthesis-failed'});return;}u.onstart?.();setTimeout(()=>u.onend?.(),30);}}});
    class Recognition{start(){setTimeout(()=>{if(!window.nextTranscript){this.onerror?.({error:'not-allowed'});return;}const transcript=window.nextTranscript;window.nextTranscript='';const r=[{transcript}];r.isFinal=true;this.onresult?.({resultIndex:0,results:[r]});this.onend?.();},10);}abort(){}stop(){}}
    Object.defineProperty(window,'SpeechRecognition',{value:Recognition});
  `});
  await call("Page.navigate", { url: url + "/?ui=v3" }); // the classic layout (the single-mic layout has scripts/test-v4.mjs)
  await click(test("ob-welcome")); await click(test("spoken-hi")); await click(test("ob-next-1"));
  // Sign-up asks for an account only when a cloud project is set; then the kind of work; then the houses (skipped).
  await wait("!!(" + sel(test("ob-next-account")) + "||" + sel(test("cat-house_help")) + ")");
  if (await run("!!" + sel(test("ob-next-account")))) await click(test("ob-next-account"));
  await click(test("cat-house_help")); await click(test("ob-next-work")); await click(test("ob-skip")); await click(test("start")); await wait("!!" + sel(test("mic")));
  const checkLarge = async () => {
    await run("document.documentElement.style.fontSize='26px'");
    assert.ok(await run("document.documentElement.scrollWidth<=360"), "Large text must fit at 360px: " + JSON.stringify(await run("Array.from(document.querySelectorAll('body *')).filter(e=>e.getBoundingClientRect().right>361).slice(0,6).map(e=>[e.tagName,e.className,e.getAttribute('data-testid'),Math.round(e.getBoundingClientRect().right),(e.innerText||'').slice(0,40)])")));
    await run("document.documentElement.style.fontSize=''");
  };
  await screenshot("home"); await checkLarge();
  await run("{ const d = " + sel(".home details.card") + "; if (d) d.open = true; }"); // the first-house card shows the form directly
  await fill(test("new-house-name"), "Sharma"); await fill(test("new-house-pay"), "3000"); await click(test("new-house-add"));
  await submit("Sharma ji, teen sau advance mila"); await click(test("confirm")); await reply("Saved");
  await submit("Sharma ji se kitna advance mila?"); await reply("₹300");
  assert.equal(await run("window.spokenLog.at(-1).lang"), "hi-IN");
  await submit("शर्मा जींकडून किती उचल मिळाली?"); await wait("window.spokenLog.at(-1)?.lang==='mr-IN'");
  await submit("Sharma ji ka poora hisaab batao"); await reply("₹2,700");
  const raw = "आज तीन गाड़ियाँ ठीक कीं। एक्टिवा के सात सौ, स्प्लेंडर के बारह सौ और रॉयल एनफील्ड के अठारह सौ रुपये मिले।";
  await submit(raw); await wait(text(".job-totals") + "?.includes('3,700')");
  await submit("नहीं, स्प्लेंडर के तेरह सौ मिले"); await wait(text(".job-totals") + "?.includes('3,800')");
  await run("document.querySelector('[data-testid=screen-lang]').value='mr';document.querySelector('[data-testid=screen-lang]').dispatchEvent(new Event('change',{bubbles:true}))");
  await wait(text(".job-totals") + "?.includes('3,800')");
  await run("document.querySelector('[data-testid=screen-lang]').value='en';document.querySelector('[data-testid=screen-lang]').dispatchEvent(new Event('change',{bubbles:true}))");
  await screenshot("review"); await checkLarge();
  await run("window.failSave=true"); await click(test("confirm"));
  await wait("!!document.querySelector('.job-review [role=alert]')");
  assert.ok(await run("document.documentElement.scrollWidth<=360"));
  await run("const save=document.querySelector('[data-testid=confirm]');save.click();save.click()");
  await reply("Saved");
  await run("navigator.serviceWorker.ready.then(()=>true)"); await wait("!!navigator.serviceWorker.controller");
  await call("Page.reload"); await wait("!!" + sel(test("mic")));
  await submit("What did they pay for the Activa today?"); await reply("₹700");
  assert.match(await run("window.spokenLog.at(-1).text"), /seven hundred/);
  await screenshot("answer"); await checkLarge();
  await submit("What was the service total today?"); await reply("₹3,800");
  await submit("Wheel alignment charged ₹700 and received ₹500"); await click(test("confirm")); await reply("Saved");
  for (const [metric, value] of [["price", "₹700"], ["received", "₹500"], ["outstanding", "₹200"]]) {
    await submit("What is the " + metric + " for Wheel alignment?"); await reply(value);
  }
  await submit("yesterday Activa charged ₹650"); await click(test("confirm")); await reply("Saved");
  await submit("What did they pay for Activa?"); await reply("Which record");
  await submit("yesterday"); // select by date or ordinal
  await reply("not recorded");
  await submit("What did they pay for Activa yesterday?"); await reply("not recorded");
  await run("window.failVoice=true;window.nextTranscript='Fan repair paid 450'"); await click(test("mic"));
  await wait("!!" + sel(test("service-review"))); await wait(sel(test("voice-status")) + "?.dataset.status==='failed'");
  assert.equal(await run("!!document.querySelector('[data-testid=notice]')"), false);
  await click(test("mic")); await wait("!!" + sel(test("notice"))); await click(test("confirm")); await reply("Saved");
  await run("location.hash='#/settings'"); await wait("!!" + sel(test("restore-file")));
  const upload = async file => {
    const { root } = await call("DOM.getDocument");
    const { nodeId } = await call("DOM.querySelector", { nodeId: root.nodeId, selector: test("restore-file") });
    await call("DOM.setFileInputFiles", { nodeId, files: [file] });
    await wait("!!" + sel(test("restore-go"))); await click(test("restore-go")); await wait("!" + sel(test("restore-go")));
  };
  const v1 = path.join(profile, "legacy.json");
  await writeFile(v1, JSON.stringify({ app: "mera-hisaab", version: 1, households: [{ id: "older", display_name: "Older house", monthly_pay: 1500 }], entries: [] }));
  await upload(v1);
  const exportBtn = await run("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Export'))?.textContent");
  assert.ok(exportBtn);
  await run("const original=URL.createObjectURL;URL.createObjectURL=b=>{b.text().then(t=>window.diaryExport=t);return original.call(URL,b)};Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Export')).click()");
  await wait("!!window.diaryExport");
  const backup = JSON.parse(await run("window.diaryExport"));
  assert.equal(backup.services.length, 6); assert.ok(backup.households.some(h => h.id === "older"));
  const file = path.join(profile, "diary.json"); await writeFile(file, JSON.stringify(backup));
  await upload(file); await upload(file);
  await run("location.hash='#/'"); await wait("!!" + sel(test("mic")));
  await submit("What was the service total today?"); await reply("₹4,750");
  await call("Network.enable"); await call("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await call("Page.reload"); await wait("!!" + sel(test("mic")));
  await submit("Lamp repair paid ₹250"); await click(test("confirm")); await reply("Saved");
  await call("Page.reload"); await wait("!!" + sel(test("mic"))); await submit("What did they pay for Lamp repair?"); await reply("₹250");
  await run("document.documentElement.style.fontSize='26px'");
  assert.ok(await run("document.documentElement.scrollWidth<=360"), JSON.stringify(await run("Array.from(document.querySelectorAll('main *,header *')).filter(e=>e.getBoundingClientRect().right>360).map(e=>[e.tagName,e.className,e.offsetWidth])")));
  await run(sel(test("mic")) + ".focus()");
  await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", windowsVirtualKeyCode: 9 }); await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", windowsVirtualKeyCode: 9 });
  assert.ok(await run("document.activeElement!==document.body"));
  await run(sel(test("type-input")) + ".focus()");
  await call("Input.insertText", { text: "What did they pay for Lamp repair?" });
  await call("Input.dispatchKeyEvent", { type: "keyDown", text: "\r", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await wait("document.activeElement===document.querySelector('[data-testid=last-reply]')");
  console.log("Production diary flows passed at 360px, including scripted speech, denied mic, offline reload and enlarged text.");
} finally {
  sock?.close(); chrome.kill(); await exited.catch(() => { });
  await new Promise(resolve => server.httpServer.close(resolve));
  if (path.dirname(await realpath(profile)) === temp && path.basename(profile).startsWith("hisaab-ui-"))
    await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
