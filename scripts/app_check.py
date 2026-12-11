#!/usr/bin/env python3
"""
Mera Hisaab + Echo Pod: one check of the phone, the app and the pod over USB, from the laptop.

  python scripts/app_check.py                 # phone, app, login, permissions, pod, test mode, recordings
  python scripts/app_check.py --pod           # + the pod plays a sound and buzzes (find)
  python scripts/app_check.py --agent         # + types the sentences in scripts/agent_sentences.txt into the app
                                              #   and checks what it understood (needs test mode; ~1 Sarvam call each)
  python scripts/app_check.py --scenarios     # + whole conversations from scripts/agent_scenarios.txt (DEMO diary only:
                                              #   entries are really saved there; ~1 Sarvam call per line)
  python scripts/app_check.py --test-mode on  # turn test mode on (keeps every recording); "off" to stop
  python scripts/app_check.py --think        # the agent's surprise questions against the real model (~70 Sarvam calls)
  python scripts/app_check.py --pull out_dir  # copy every recording + what was heard to the laptop (then field_report.py)

Needs: adb (Android SDK platform-tools, or set ADB), USB debugging on the phone, the app open, and
`pip install websocket-client`. Nothing is saved to the diary: every entry the check opens is cancelled.
"""
import argparse, base64, json, os, re, shutil, subprocess, sys, time, urllib.request

try:
    import websocket  # websocket-client
except ImportError:
    sys.exit("Install it first:  pip install websocket-client")

sys.stdout.reconfigure(encoding="utf-8")
APP = "com.inkless.merahisaab"
PORT = 9333
HERE = os.path.dirname(os.path.abspath(__file__))
OK, BAD, WARN = "  ok  ", " FAIL ", " warn "
problems = 0


def say(mark, text):
    global problems
    if mark == BAD:
        problems += 1
    print(f"[{mark}] {text}", flush=True)


def find_adb():
    if os.environ.get("ADB"):
        return os.environ["ADB"]
    for base in [os.environ.get("ANDROID_HOME"), os.environ.get("ANDROID_SDK_ROOT"),
                 os.path.join(os.environ.get("LOCALAPPDATA", ""), "Android", "Sdk"), os.path.expanduser("~/Android/Sdk"), os.path.expanduser("~/Library/Android/sdk")]:
        if base:
            p = os.path.join(base, "platform-tools", "adb.exe" if os.name == "nt" else "adb")
            if os.path.exists(p):
                return p
    return shutil.which("adb") or sys.exit("adb not found: install Android platform-tools or set ADB=<path to adb>")


ADB = find_adb()
SERIAL = None


def adb(*a, timeout=20):
    cmd = [ADB] + (["-s", SERIAL] if SERIAL else []) + list(a)
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout).stdout.strip()


class Page:
    """The app's web view over the Chrome DevTools protocol (the app is a debug build, or WebView debugging is on)."""

    def __init__(self):
        pid = adb("shell", "pidof", APP)
        if not pid:
            raise RuntimeError("the app is not running: open Mera Hisaab on the phone")
        adb("forward", f"tcp:{PORT}", f"localabstract:webview_devtools_remote_{pid.split()[0]}")
        pages = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json", timeout=5))
        page = next((p for p in pages if p.get("type") == "page"), pages[0])
        self.ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=30, suppress_origin=True)
        self.n = 0

    def js(self, expr, timeout=30):
        self.n += 1
        self.ws.settimeout(timeout)
        self.ws.send(json.dumps({"id": self.n, "method": "Runtime.evaluate", "params": {"expression": expr, "awaitPromise": True, "returnByValue": True}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.n:
                r = m.get("result", {})
                if "exceptionDetails" in r:
                    raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description") or r["exceptionDetails"].get("text"))
                return r.get("result", {}).get("value")


# ---------------------------------------------------------------- 1. phone and app

def check_phone():
    global SERIAL
    devs = [l.split("\t")[0] for l in adb("devices").splitlines()[1:] if l.strip().endswith("device")]
    if not devs:
        say(BAD, "no phone: connect it by USB, turn on USB debugging, and tap Allow on the phone")
        sys.exit(1)
    SERIAL = os.environ.get("ANDROID_SERIAL") or devs[0]
    model = adb("shell", "getprop", "ro.product.model")
    ver = adb("shell", "getprop", "ro.build.version.release")
    say(OK, f"phone {SERIAL}: {model}, Android {ver}" + ("" if len(devs) == 1 else f"  ({len(devs)} phones connected; set ANDROID_SERIAL to pick)"))
    pkg = adb("shell", "dumpsys", "package", APP)
    if "versionName" not in pkg:
        say(BAD, "Mera Hisaab is not installed (adb install -r android/app/build/outputs/apk/debug/app-debug.apk)")
        sys.exit(1)
    vname = re.search(r"versionName=(\S+)", pkg).group(1)
    updated = re.search(r"lastUpdateTime=([\d\- :]+)", pkg)
    say(OK, f"app installed: version {vname}, updated {updated.group(1).strip() if updated else '?'}")
    for perm, why in [("BLUETOOTH_CONNECT", "the pod"), ("BLUETOOTH_SCAN", "finding the pod"), ("RECORD_AUDIO", "the phone mic")]:
        m = re.search(rf"android.permission.{perm}: granted=(true|false)", pkg)
        if m and m.group(1) == "true":
            say(OK, f"permission {perm.lower()} ({why})")
        elif int(ver.split(".")[0] or 0) < 12 and perm.startswith("BLUETOOTH"):
            say(OK, f"permission {perm.lower()}: not needed before Android 12")
        else:
            say(WARN, f"permission {perm.lower()} not granted yet ({why}): the app asks the first time; tap Allow")
    if not adb("shell", "pidof", APP):
        say(WARN, "the app is not open: opening it")
        adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
        time.sleep(4)


def check_app(p: Page):
    s = p.js("""(async () => {
      const ss = JSON.parse(localStorage.getItem('mera-hisaab-session') || 'null');
      const lab = JSON.parse(localStorage.getItem('mh-lab') || '{}');
      const E = window.Capacitor?.Plugins?.Echo;
      const pod = E ? await E.podGetState().catch((e) => ({ state: 'error ' + e })) : null;
      const count = await new Promise((ok) => { const r = indexedDB.open('mera-hisaab-lab'); r.onerror = () => ok(-1);
        r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('trials')) { ok(0); return; }
          const q = db.transaction('trials').objectStore('trials').count(); q.onsuccess = () => ok(q.result); q.onerror = () => ok(-1); }; });
      return { online: navigator.onLine, loggedIn: !!(ss && ss.access_token), expiresIn: ss?.expires_at ? Math.round(ss.expires_at - Date.now() / 1000) : null,
               lab: { enabled: !!lab.enabled, keepAudio: lab.keepAudio !== false }, pod, trials: count, hook: !!window.__mhTest };
    })()""")
    say(OK if s["online"] else WARN, "internet: " + ("yes" if s["online"] else "no (Sarvam voice and the agent need it; the rules still work)"))
    if s["loggedIn"]:
        say(OK, "logged in (Sarvam through our server: voice, agent, pod speech)")
    else:
        say(WARN, "not logged in: Settings → Account. Without it there is no Sarvam voice or agent (rules + phone voice only)")
    pod = s["pod"] or {}
    st = pod.get("state")
    if st == "connected":
        flags = f"battery {pod.get('battery')}%{' charging' if pod.get('charging') else ''}, firmware {pod.get('firmware')}, volume {pod.get('volume')}, replies on pod {'on' if pod.get('speakerMode') else 'off'}"
        say(OK if pod.get("linkOk") else WARN, f"pod {pod.get('name')} connected: {flags}" + ("" if pod.get("linkOk") else " (link not confirmed yet)"))
        if (pod.get("firmware") or 0) < 5:
            say(WARN, "pod firmware is older than 5: flash firmware/echo_pod (bash firmware/tools/flash.sh)")
        if pod.get("micFault"):
            say(BAD, "pod reports a microphone fault")
    elif pod.get("saved"):
        say(WARN, f"pod saved but {st}: switch the pod on (press the button) and keep it near the phone")
    else:
        say(WARN, "no pod paired: Menu → Echo Pod → Scan (close Echo Notes first: one app at a time)")
    lab = s["lab"]
    if lab["enabled"]:
        say(OK, f"test mode ON, keeping recordings: {'yes' if lab['keepAudio'] else 'NO (Test lab → Keep recordings)'}; {s['trials']} turns saved on the phone")
    else:
        say(WARN, f"test mode off: recordings are NOT kept ({s['trials']} turns saved). Turn on: --test-mode on")
    return s


def pod_sound(p: Page):
    r = p.js("""(async () => { const E = Capacitor.Plugins.Echo; const s = await E.podGetState(); if (s.state !== 'connected') return 'no pod';
      await E.podChime(); await new Promise(r => setTimeout(r, 1500)); await E.podFind(); return 'ok'; })()""")
    say(OK if r == "ok" else BAD, "pod sound: chime, then find (beeps + buzz). Did you hear both?" if r == "ok" else f"pod sound: {r}")


def set_test_mode(p: Page, on: bool):
    p.js(f"""(() => {{ const k = 'mh-lab'; const s = JSON.parse(localStorage.getItem(k) || '{{}}');
      localStorage.setItem(k, JSON.stringify({{ ...s, enabled: {str(on).lower()}, keepAudio: true }})); location.reload(); return 1; }})()""")
    time.sleep(5)
    say(OK, f"test mode {'ON: every voice turn is kept with its recording' if on else 'off'} (the app reloaded)")


# ---------------------------------------------------------------- 2. the agent

def summary(snap):
    """One line of what the app made of the sentence: the entry waiting for her yes, else its last reply."""
    pend = snap.get("pending")
    if pend:
        k = pend.get("kind")
        if k == "household":
            hd = pend.get("hd") or {}
            return f"add {hd.get('display_name')} monthly={hd.get('monthly_pay')}"
        if k == "ledger":
            d = pend.get("ledger") or {}
            return f"{d.get('kind')} {d.get('party_name') or d.get('party_id')} {d.get('amount')}"
        if k == "services":
            rows = (pend.get("batch") or {}).get("rows") or []
            return "; ".join(f"credit {r.get('name')} charged={r.get('charged')} received={r.get('received')}" for r in rows)
        if k == "salary":
            return f"salary {(pend.get('salary') or {}).get('amount')}"
        if k == "entry":
            d = pend.get("draft") or {}
            return f"{d.get('type')} {d.get('household_id') or d.get('household_guess')} {d.get('amount') or ''}".strip()
        return k
    app = [h["text"] for h in snap.get("history", []) if h["who"] == "app"]
    return "reply: " + (app[-1] if app else "(none)")


def wait_turn(p: Page, before: str, limit=25):
    """Wait until the app has finished answering (its state stops changing)."""
    t0, snap, last, stable = time.time(), None, None, 0
    while time.time() - t0 < limit:
        time.sleep(0.4)
        snap = p.js("window.__mhTest.snapshot()")
        cur = json.dumps(snap, ensure_ascii=False)
        busy = snap["phase"] in ("thinking", "speaking") or cur == before
        stable = stable + 1 if (cur == last and not busy) else 0
        last = cur
        if stable >= 2:
            break
    return snap or {}


def run_scenarios(p: Page, path: str, model: bool = True):
    """Multi-turn conversations (a question, her answer, a correction...). Only in the demo diary: entries are saved."""
    if not p.js("!!window.__mhTest"):
        say(BAD, "the scenario check needs test mode: run with --test-mode on first")
        return
    if p.js("localStorage.getItem('mera-hisaab-mode')") != "demo":
        say(BAD, "scenarios save entries, so they run only in the DEMO diary: open the app's demo (Settings → Try the demo) and run again")
        return
    # Fresh names each run (the diary keeps what earlier runs saved): Latin, Devanagari, Kannada.
    NAMES = [("Naveen", "नवीन", "ನವೀನ್"), ("Prakash", "प्रकाश", "ಪ್ರಕಾಶ್"), ("Mahesh", "महेश", "ಮಹೇಶ್"), ("Ganesh", "गणेश", "ಗಣೇಶ್"),
             ("Dinesh", "दिनेश", "ದಿನೇಶ್"), ("Kiran", "किरण", "ಕಿರಣ್"), ("Santosh", "संतोष", "ಸಂತೋಷ್"), ("Vinod", "विनोद", "ವಿನೋದ್"),
             ("Manoj", "मनोज", "ಮನೋಜ್"), ("Anand", "आनंद", "ಆನಂದ್"), ("Sunil", "सुनील", "ಸುನೀಲ್"), ("Rakesh", "राकेश", "ರಾಕೇಶ್")]
    taken = p.js("""(async () => { const db = await new Promise((ok) => { const r = indexedDB.open('mera-hisaab-demo'); r.onsuccess = () => ok(r.result); });
      const all = (t) => new Promise((ok) => { const q = db.transaction(t).objectStore(t).getAll(); q.onsuccess = () => ok(q.result); });
      const [hh, jobs] = await Promise.all([all('households'), all('services')]);
      return [...hh.flatMap((h) => [h.display_name, ...(h.aliases || [])]), ...jobs.map((j) => j.name)].map((x) => String(x || '').toLowerCase()); })()""") or []
    free = [n for n in NAMES if not any(x.lower() in taken for x in n)]
    if len(free) < 2:
        say(BAD, "no fresh test names left in the demo diary: reset the demo (Settings) and run again")
        return
    (n, n_hi, n_kn), (m, m_hi, m_kn) = free[0], free[1]
    fill = lambda t: t.replace("{N_hi}", n_hi).replace("{N_kn}", n_kn).replace("{N}", n).replace("{M_hi}", m_hi).replace("{M_kn}", m_kn).replace("{M}", m)
    print(f"  test people this run: {n} / {n_hi} / {n_kn}, and {m}")
    blocks, cur = [], None
    for raw in open(path, encoding="utf-8"):
        line = fill(raw.rstrip("\n"))
        if line.startswith("## "):
            cur = {"title": line[3:].strip(), "turns": []}
            blocks.append(cur)
        elif line.strip() and not line.lstrip().startswith("#") and cur is not None:
            text, _, want = line.partition("=>")
            cur["turns"].append((text.strip(), want.strip()))
    n_ok = n_all = 0
    p.js("window.__mhTest.mute(true)")
    if not model:
        p.js("window.__mhTest.model(false)")
        print("  without the model: the offline rules only (no Sarvam calls)")
    try:
        for b in blocks:
            print(f"\n  ## {b['title']}")
            p.js("window.__mhTest.cancel()")
            time.sleep(0.6)
            for text, want in b["turns"]:
                before = json.dumps(p.js("window.__mhTest.snapshot()"), ensure_ascii=False)
                p.js(f"window.__mhTest.say({json.dumps(text)})")
                got = summary(wait_turn(p, before))
                ok = all(w.strip().lower() in got.lower() for w in want.split(";") if w.strip())
                n_ok += ok
                n_all += 1
                say(OK if ok else BAD, f"{text!r}\n         -> {got}" + ("" if ok else f"\n         expected: {want}"))
            p.js("window.__mhTest.cancel()")
    finally:
        p.js("window.__mhTest.mute(false)")
        if not model:
            p.js("window.__mhTest.model(true)")
    print(f"\n  scenarios: {n_ok}/{n_all} turns as expected")


def run_agent(p: Page, path: str):
    if not p.js("!!window.__mhTest"):
        say(BAD, "the agent check needs test mode (and this app version): run with --test-mode on first")
        return
    names = p.js("""(async () => { const r = indexedDB.open('mera-hisaab'); return await new Promise((ok) => { r.onerror = () => ok([]);
      r.onsuccess = () => { try { const q = r.result.transaction('households').objectStore('households').getAll(); q.onsuccess = () => ok(q.result.filter(h => !h.demo).map(h => h.display_name)); q.onerror = () => ok([]); } catch (e) { ok([]); } }; }); })()""") or []
    a = names[0] if names else "Sharma ji"
    lines = [l.rstrip("\n") for l in open(path, encoding="utf-8") if l.strip() and not l.lstrip().startswith("#")]
    print(f"\n  {len(lines)} sentences (one Sarvam call each, voice muted; nothing is saved). {{A}} = {a}\n")
    p.js("window.__mhTest.mute(true)")
    passed = 0
    try:
        for line in lines:
            text, _, want = line.partition("=>")
            text, want = text.strip().replace("{A}", a), want.strip().replace("{A}", a)
            before = json.dumps(p.js("window.__mhTest.snapshot()"), ensure_ascii=False)
            p.js(f"window.__mhTest.say({json.dumps(text)})")
            t0, snap, last, stable = time.time(), None, None, 0
            while time.time() - t0 < 20:
                time.sleep(0.4)
                snap = p.js("window.__mhTest.snapshot()")
                cur = json.dumps(snap, ensure_ascii=False)
                busy = snap["phase"] == "thinking" or cur == before
                stable = stable + 1 if (cur == last and not busy) else 0
                last = cur
                if stable >= 2:
                    break
            got = summary(snap or {})
            ok = all(w.strip().lower() in got.lower() for w in want.split(";") if w.strip())
            passed += ok
            say(OK if ok else BAD, f"{text!r}\n         -> {got}" + ("" if ok else f"\n         expected: {want}"))
            p.js("window.__mhTest.cancel()")
            time.sleep(0.6)
    finally:
        p.js("window.__mhTest.mute(false)")
    print(f"\n  agent: {passed}/{len(lines)} understood as expected")


# ---------------------------------------------------------------- 2b. the agent's thinking (real model, sample diaries)

def run_think(p: Page, only: str = "", sets: str = "think,actions"):
    """Surprise questions and remarks (src/lib/agentEval.ts THINK) and the action set (EVAL), each with the facts
    sheet the app builds, against Sarvam's model. Uses sample diaries, never hers. About 70 short calls (~₹3)."""
    if not p.js("!!(window.__mhTest && window.__mhTest.agentEval)"):
        say(BAD, "this app build has no agent check: install the new debug build, and turn on test mode")
        return
    opts = {"sets": [x for x in sets.split(",") if x]}
    if only:
        opts["only"] = only
    print("\n  asking the model (sample diaries; a minute or two)...")
    r = p.js(f"window.__mhTest.agentEval({json.dumps(opts, ensure_ascii=False)})", timeout=900)
    for row in r["rows"]:
        mark = OK if row["ok"] else BAD
        line = f"[{row['set']}] {row['say']}"
        if row["ok"]:
            say(OK, line + (f"\n           -> {row['answer']}" if row.get("answer") else "") + (f"\n              {row['native']}" if row.get("native") and row.get("native") != row.get("answer") else ""))
        else:
            say(BAD, line + f"\n           {row['why']}" + (f"\n           said: {row['answer']}" if row.get("answer") else "") + (f"\n           got: {row['got'][:400]}" if not row.get("answer") and row.get("got") else ""))
    print(f"\n  agent: {r['ok']}/{r['total']} right · time median {r['medianMs']} ms, slowest {r['slowestMs']} ms")


# ---------------------------------------------------------------- 3. recordings

def audio_ext(kind: str) -> str:
    """Same file endings as the app's own export (src/lib/audio.ts audioExt)."""
    for pat, ext in [("wav", "wav"), ("webm", "webm"), ("ogg|opus", "ogg"), ("mp4|m4a|aac", "m4a"), ("mpeg|mp3", "mp3")]:
        if re.search(pat, kind, re.I):
            return ext
    return "wav" if not kind else "webm"


def pull(p: Page, out: str):
    os.makedirs(os.path.join(out, "audio"), exist_ok=True)
    keys = p.js("""new Promise((ok) => { const r = indexedDB.open('mera-hisaab-lab'); r.onerror = () => ok([]);
      r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('trials')) return ok([]);
        const q = db.transaction('trials').objectStore('trials').getAllKeys(); q.onsuccess = () => ok(q.result); }; })""") or []
    trials, n_audio = [], 0
    for k in keys:
        t = p.js("""new Promise((ok) => { const r = indexedDB.open('mera-hisaab-lab'); r.onsuccess = () => {
          const q = r.result.transaction('trials').objectStore('trials').get(%s); q.onsuccess = async () => { const t = q.result; if (!t) return ok(null);
            let b64 = null; if (t.audio && t.audio.size) { b64 = await new Promise((done) => { const f = new FileReader(); f.onload = () => done(String(f.result).split(',')[1]); f.readAsDataURL(t.audio); }); }
            ok({ ...t, audio: undefined, audioType: t.audioType || (t.audio && t.audio.type) || null, b64 }); }; }; })""" % json.dumps(k), timeout=60)
        if not t:
            continue
        b64 = t.pop("b64", None)
        if b64:
            ext = audio_ext(t.get("audioType") or "")
            name = f"audio/{t['id']}.{ext}"
            with open(os.path.join(out, name), "wb") as f:
                f.write(base64.b64decode(b64))
            t["audioFile"] = name
            n_audio += 1
        trials.append(t)
    trials.sort(key=lambda t: t.get("at", ""))
    with open(os.path.join(out, "trials.json"), "w", encoding="utf-8") as f:
        json.dump({"app": "mera-hisaab-lab", "version": 1, "exported": time.strftime("%Y-%m-%dT%H:%M:%S"), "trials": trials}, f, ensure_ascii=False, indent=1)
    say(OK, f"pulled {len(trials)} turns ({n_audio} recordings) to {out}  ->  python scripts/field_report.py {out}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pod", action="store_true", help="the pod plays a chime, then beeps and buzzes")
    ap.add_argument("--agent", nargs="?", const=os.path.join(HERE, "agent_sentences.txt"), help="type these sentences into the app and check them")
    ap.add_argument("--scenarios", nargs="?", const=os.path.join(HERE, "agent_scenarios.txt"), help="run multi-turn conversations (demo diary only)")
    ap.add_argument("--think", nargs="?", const="", metavar="WORDS", help="ask the real model the surprise questions (sample diaries; ~75 Sarvam calls); WORDS keeps only sentences containing one of them (a|b|c)")
    ap.add_argument("--think-sets", default="think,actions", help="with --think: think, actions, or both (default)")
    ap.add_argument("--no-model", action="store_true", help="with --scenarios: the offline rules only, no Sarvam calls")
    ap.add_argument("--test-mode", choices=["on", "off"], help="keep every voice recording (on) or stop (off)")
    ap.add_argument("--pull", metavar="DIR", help="copy all recordings and transcripts to DIR")
    a = ap.parse_args()
    print("Mera Hisaab check\n")
    check_phone()
    try:
        p = Page()
    except Exception as e:
        say(BAD, f"cannot reach the app's web view ({e}). Use a debug build, and keep the app open on screen.")
        sys.exit(1)
    if a.test_mode:
        set_test_mode(p, a.test_mode == "on")
        p = Page()
    check_app(p)
    if a.pod:
        pod_sound(p)
    if a.agent:
        run_agent(p, a.agent)
    if a.scenarios:
        run_scenarios(p, a.scenarios, model=not a.no_model)
    if a.think is not None:
        run_think(p, a.think, a.think_sets)
    if a.pull:
        pull(p, a.pull)
    print(f"\n{'ALL GOOD' if not problems else f'{problems} problem(s) above'}")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
