# Mera Hisaab: setup for teammates

There are two ways to get the app with **login** (phone number + PIN). With login, the app uses the team's Sarvam account, so it understands free sentences like "Ramesh ne 500 rupaye liye, baad mein dega".

- **Way A: install the ready app (5 minutes).** For testing on your phone.
- **Way B: build from GitHub.** For working on the code.

How to tell you have the right app: the **first screen says "Step 1 of 5"**. "Step 1 of 4" means the app has no login, so it is the wrong build.

---

## Way A: install the ready app

You need the **Google Drive link** to `MeraHisaab-login.apk` (about 5.1 MB), sent to you on WhatsApp.

1. **Remove the old app first.** Long-press the Mera Hisaab icon → **App info** → **Uninstall**. Your old test entries will be deleted. Android won't install the new app over one built on a different computer.
2. Open the Drive link → tap the **download** icon (⬇) at the top right.
3. When it finishes, tap **Open**, or open **Files → Downloads → MeraHisaab-login.apk**.
4. If Android asks, allow **Install unknown apps** for Chrome / Drive / Files, then go back and tap **Install**.
5. If Play Protect warns "unsafe app", tap **More details → Install anyway**. It warns because the app is a test build, not from the Play Store.
6. Open the app. The first screen should say **Step 1 of 5**. Pick your language → **Next**.
7. **Step 2 is the login** ("Keep your diary safe"):
   - first time: **New account** → your mobile number → a 6-digit PIN → **PIN again** → **Create account**;
   - already have one: **I have an account** → number → PIN → **Log in**.
   - Don't tap **Continue without account**: without login the app can't use the team's Sarvam.
8. Choose your kind of work → **Start**.
9. Test it: tap the mic and say, or tap **Type**, and write: **"Ramesh ne 500 rupaye liye, baad mein dega"**. The app reads it back. Say **"haan"** to save it.

---

## Way B: build from GitHub

You need:
- the file **`MeraHisaab-env.txt`**, sent to you on WhatsApp. It holds the address of the login server. It is **not** on GitHub on purpose: the repo is public.
- **Node.js 20 or newer** (https://nodejs.org), **Git**, and for the Android app, **Android Studio**.

### 1. Get the code

```
git clone https://github.com/gaganraip29/Inkless.git
cd Inkless
git checkout android-app
```

If you already have it, update it instead:

```
cd Inkless
git checkout android-app
git pull
```

### 2. Add the settings file (this is what turns on the login)

1. Save `MeraHisaab-env.txt` from WhatsApp: open the chat → tap the file → **⋮ → Save** (or download it on your PC from WhatsApp Web).
2. Copy it into the **Inkless** folder (the folder that has `package.json`).
3. **Rename it to exactly `.env.local`**: a dot at the start, no `.txt` at the end.
   - **Windows:** in File Explorer turn on **View → Show → File name extensions** first, otherwise it stays `.env.local.txt` without you seeing it. Or rename it in a terminal inside the folder:
     ```
     ren MeraHisaab-env.txt .env.local
     ```
   - **Mac / Linux:**
     ```
     mv MeraHisaab-env.txt .env.local
     ```
4. Never commit this file. Git already ignores `.env.local`, so `git status` should not list it.

### 3. Try it in the browser (quickest check)

```
npm ci
npm run dev
```

Open the link it prints (for example http://localhost:5173). The first screen should say **Step 1 of 5**, and step 2 is the login. If it says **Step 1 of 4**, the file is not named `.env.local` or is in the wrong folder. Fix it, then stop (Ctrl+C) and run `npm run dev` again.

### 4. Build the Android app

```
npm run build
npx cap sync android
```

Then either:
- **Android Studio:** **File → Open** → the `android` folder → wait for Gradle → connect your phone (USB debugging on) → press **Run ▶**; or
- **Terminal:**
  - Windows: `cd android`, then `gradlew.bat assembleDebug`
  - Mac / Linux: `cd android`, then `./gradlew assembleDebug`

  The app file is `android/app/build/outputs/apk/debug/app-debug.apk`.

Run `npm run build` **after** adding `.env.local`. A build made before it has no login. Uninstall the old app on the phone before installing yours.

---

## If something is wrong

| What you see | What to do |
|---|---|
| "Step 1 of 4", no login page | Wrong build. Way A: uninstall and install the Drive file again. Way B: check that `.env.local` is in the right folder with the right name, then build again. |
| "App not installed" / "package conflicts" | Uninstall the old Mera Hisaab first. |
| Login says the PIN is wrong | After 5 wrong PINs the number is locked for a while. Wait, or make a new account with another number. |
| It answers, but in Hindi instead of Kannada | The app answers in the language you speak. To always get your chosen language: **Settings → Always answer in this language**. |
| "Price or received?" for udhaar | You are probably offline or not logged in. Log in (step 2), or say it clearly: "Ramesh ne 500 udhaar liya". |
| The mic hears nothing | Allow the microphone: App info → Permissions → Microphone → Allow. |

Each logged-in person gets 300 Sarvam calls a day. One spoken sentence uses about 2–3 of them.
