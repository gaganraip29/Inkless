# Server setup: Supabase in Mumbai

*Written 9 Dec 2026. Pricing checked on supabase.com/pricing the same day.*

The app works with no server at all: every record lives on the phone. The server is optional and adds three things:

1. **An account**: a phone number and a 6-digit PIN. No SMS and no e-mail.
2. **A private online backup of the diary, when she asks for it.** A lost or new phone gets it back with Restore backup.
3. **A Sarvam proxy.** Natural voice and better listening work without a Sarvam key in the app. The key stays on the server.

If the build has no server settings, none of this appears and the app behaves exactly as before (keyless mode, PRD FR-15).

---

## 1. Which server, and why Supabase

| Option | Good | Not so good | Verdict |
|---|---|---|---|
| **Supabase, Mumbai region** | Postgres with Row Level Security: the *database itself* stops one person reading another's rows. Accounts, server functions, a dashboard. Data stays in India (AWS `ap-south-1`). Open source, so it can be self-hosted later with the same files. Free plan is enough for the finale and a small pilot. | The free plan pauses a project after 1 week with no use, and has no backups. | **Chosen** |
| Firebase, Mumbai region | Mature, good offline SDK | Its phone login sends SMS: a cost per message plus DLT registration in India. NoSQL, so the data model would have to be rewritten and would be locked to Google. | Second choice |
| Your own VPS (Postgres + Node API) | Full control, cheapest at large scale | You run TLS, patches, backups, log-in and rate limits yourself. Too much to make safe before 13 Dec. | Maybe later |
| PocketBase or Appwrite, self-hosted | Simple | Still a server to run and secure | No |

### What it costs

| | Free | Pro |
|---|---|---|
| Price | $0 | $25 a month (spend cap on by default) |
| Monthly active users | 50,000 | 100,000 |
| Database | 500 MB | 8 GB |
| Server function calls | 500,000 a month | 2 million a month |
| Data out (egress) | 5 GB | 250 GB |
| Backups | none | daily, kept 7 days |
| Pausing | after 1 week with no use | never |

**What that means for Mera Hisaab.** These are estimates, not measurements:

- One record is a few hundred bytes. A worker with 6 houses writes about 2,000 records a year, roughly 1 to 2 MB. So the free 500 MB holds a few hundred workers for a year.
- Syncing uses the database API, which is unlimited. Only log-in, delete account and Sarvam calls count as function calls. One spoken entry is 2 to 3 Sarvam calls.
- **Sarvam is billed separately** to whoever owns the Sarvam key. Each person is capped at `SARVAM_DAILY_LIMIT` calls a day (default 300).

**For the finale:** the free plan is fine. Use the app at least once a week so the project does not pause. **For a real pilot:** move to Pro, mainly for the daily backups.

---

## 2. What is on the server

All of it is in this repository, under `supabase/`:

```
supabase/
  config.toml                          settings for the Supabase CLI (sign-ups off, which functions need a log-in)
  migrations/20261209000000_init.sql   tables, security rules and helper functions
  migrations/20261214000000_backups.sql  the backups table ("Back up now")
  functions/pin-auth/index.ts          create account / log in / helper PIN reset
  functions/sarvam/index.ts            Sarvam proxy with a daily limit per person
  functions/sarvam-rt/index.ts         Sarvam live listening (words while she speaks), same key and limit
  functions/delete-account/index.ts    deletes the account and its online copy
```

### Tables

| Table | What it holds | Who can read it |
|---|---|---|
| `records` | Every diary record as JSON: the worker, houses, entries, payments, jobs, spending. Key: `(user_id, kind, id)`. A `rev` number goes up 1, 2, 3… per person so a phone can ask for "everything after N". Deletes keep a tombstone row (`deleted = true`, data wiped). | **Only the logged-in owner.** Row Level Security is forced on, and the `anon` role has no access at all. |
| `pin_guard` | Wrong-PIN count and lock-out time per phone number | Server functions only |
| `sarvam_usage` | Sarvam calls per person per day (India time) | Server functions only |

Limits built into the table: only the six known record kinds; an id of 1 to 200 characters; at most 64 KB per record.

### Database functions

- `records_bump_rev`: the trigger that numbers each person's writes in order. It runs with the writer's own rights, not admin rights.
- `sarvam_take(user, limit)`: counts one Sarvam call and says whether it is within today's limit. Only the service role can call it.
- `pin_user_id(email)`: finds an account for a helper's PIN reset. Only the service role can call it.

### Server functions (Edge Functions)

| Function | Called by | What it does |
|---|---|---|
| `pin-auth` | the app, before log-in (no token needed) | `signup` makes the account; `login` returns a session. 5 wrong PINs lock the number for 15 minutes, then 30, 60… up to a day. Easy PINs (`000000`, `123456`, …) are refused. `reset` is for helpers only (see §5). |
| `sarvam` | the app, logged in | Forwards only `speech-to-text`, `text-to-speech` and `v1/chat/completions` to Sarvam, adding the server's key. Stops at the daily limit. |
| `sarvam-rt` | the app, logged in (token sent in the WebSocket subprotocol) | Live speech-to-text: joins the phone's WebSocket to Sarvam's realtime stream, about 1.5 s faster per turn than uploading a recording. Checks the token itself (deployed with `--no-verify-jwt`, because a WebSocket cannot carry an Authorization header), takes one call from the daily limit, and ends each session after 30 s. If it fails, the app falls back to `sarvam` with the same recording. |
| `delete-account` | the app, logged in | Deletes the account. The online copy and usage rows go with it. The diary on the phone is kept. |

### How the PIN is protected

- The real Supabase password is `HMAC-SHA256(PIN_PEPPER, "+91…:PIN")`. `PIN_PEPPER` is a server secret. Without it, nobody can try PINs against Supabase directly: every try has to go through `pin-auth`, which counts wrong tries.
- Public sign-up is **off**. Accounts are made only by `pin-auth`.
- Each account's e-mail is an internal name such as `919876543210@phone.invalid`. The `.invalid` ending can never receive mail, so no password-reset e-mail can reach anyone.

### Secrets (set on the server, never in the app)

| Secret | Needed | What it is |
|---|---|---|
| `PIN_PEPPER` | **yes** | 32+ random characters. **Never change it after the first account exists:** every PIN would stop working. |
| `SARVAM_API_KEY` | for voice through the server | The team's Sarvam key |
| `SARVAM_API_KEY_2` | no | A backup Sarvam key, tried once when Sarvam refuses the first (out of credit, rate limit, revoked) |
| `SARVAM_DAILY_LIMIT` | no (default 300) | Sarvam calls per person per day |
| `PIN_ADMIN_SECRET` | no | 32+ random characters. Turns on helper PIN resets; leave it unset to turn them off. |
| `PIN_EMAIL_DOMAIN` | no (default `phone.invalid`) | Change it only if Supabase refuses that domain (see §6), and only before the first account. |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are given to the functions by Supabase automatically. **The service-role key must never go into the app or into git.**

### On the phone

The phone stays the main copy (`src/lib/sync.ts`):

- **When it syncs:** after log-in, every 60 seconds while the app is open, when the connection comes back, and when the app goes to the background.
- **How:** it first pulls what changed since its last revision, then pushes its own changes.
- **If both copies changed the same record:** the phone's version wins.
- **A phone tied to one account:** a diary already linked to account A is never uploaded into account B.

---

## 3. Set it up (about 20 minutes)

You need:

- a Supabase account (free);
- Node 20;
- this repository.

The Supabase CLI runs through `npx`, so there is nothing else to install.

### Step 1: create the project

1. Go to supabase.com → **New project**.
2. **Project name:** `mera-hisaab` (not your e-mail address).
3. **Database password:** choose a strong one and keep it in a password manager.
4. **Region:** click **Need a specific region?** and pick **South Asia (Mumbai)**, not "Auto". This cannot be changed later.
5. **Data access:**
   - **Enable Data API:** on. The app syncs through it.
   - **Grant API access to new tables automatically:** off. The migration grants exactly what each role needs.
   - **Enable RLS on new tables automatically:** on, as a safety net. The migration turns it on anyway.
6. Skip **Connect GitHub** and **Advanced configuration**, then **Create new project**.
7. When the project is ready, note its **project ref**: the `xxxx` in `https://xxxx.supabase.co`.

### Step 2: link this folder to it

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref YOUR_PROJECT_REF
```

### Step 3: create the tables and rules

```powershell
npx supabase db push --remote
```

Without `--remote`, newer CLI versions try a local Docker copy instead of your project.

### Step 4: set the secrets

1. Make the random values. Run this twice: once for `PIN_PEPPER`, once for `PIN_ADMIN_SECRET`.

   ```powershell
   node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
   ```

2. Put the secrets in `supabase/.env`. That file is git-ignored; never commit it. Write it yourself, in an editor:

   ```
   PIN_PEPPER=the first random value
   PIN_ADMIN_SECRET=the second random value
   SARVAM_API_KEY=your Sarvam key
   SARVAM_DAILY_LIMIT=300
   ```

3. Send them to the server:

   ```powershell
   npx supabase secrets set --env-file supabase/.env
   ```

**Keep a copy of `PIN_PEPPER` in a password manager.** If it is lost, nobody can log in again.

### Step 5: deploy the server functions

```powershell
npx supabase functions deploy pin-auth --no-verify-jwt
```

```powershell
npx supabase functions deploy sarvam
```

```powershell
npx supabase functions deploy sarvam-rt --no-verify-jwt
```

```powershell
npx supabase functions deploy delete-account
```

### Step 6: turn public sign-up off

In the dashboard, go to **Authentication → Sign In / Providers**:

- Turn off **Allow new users to sign up**.
- Under **Email**, turn off **Confirm email**.

`supabase/config.toml` says the same, but the dashboard setting is what counts on the live project. Accounts made by `pin-auth` still work with sign-up off, because they are made through the admin API.

### Step 7: tell the app where the server is

1. In the dashboard, open **Project Settings → API Keys**.
2. Copy the **Project URL** and the **anon** key (on the "Legacy API keys" tab), or the **publishable** key. Both are public by design: Row Level Security protects the data.
3. Put them in `.env.local` at the project root. That file is git-ignored.

```
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=the anon or publishable key
```

**Never put the service-role or secret key here.** Anything starting with `VITE_` is built into the app, and anyone can read it.

### Step 8: build

```powershell
npm run build
```

For the Android app, run `npx cap sync android` after the build, then build the APK as usual (README, "Android").

### Step 9: check it works

1. Open the app. On first use, there is a "Keep your diary safe" step. Create an account with your number and a PIN.
2. Add a house and mark today's work.
3. Go to **More → Account and online copy → Back up now**. It should say "Saved to the cloud."
4. In the dashboard, open **Table Editor → backups**. You should see one row for your account.
5. On a second phone, or a second browser profile, log in with the same number and PIN and tap **Restore backup**. The house and the entry should appear.
6. Type a wrong PIN 5 times. The number should be locked for 15 minutes.
7. If you set `SARVAM_API_KEY`: log in on a phone that has no Sarvam key of its own and speak an entry. The function logs under **Edge Functions → sarvam** should show the calls.

---

## 4. Turning it off

Remove the two `VITE_SUPABASE_…` lines from `.env.local` and rebuild. The account screens disappear, and the app keeps working from the phone's own copy.

---

## 5. Running it

### Reset a forgotten PIN

**Check it is really her first**, for example a call from her own number, or in person. A reset sets a new PIN and clears the lock-out. Her diary is not touched. PowerShell:

```powershell
$h = @{ "x-admin-secret" = "PIN_ADMIN_SECRET value"; "apikey" = "the anon key"; "Content-Type" = "application/json" }
Invoke-RestMethod -Method Post -Uri "https://YOUR_PROJECT_REF.supabase.co/functions/v1/pin-auth" -Headers $h -Body '{"action":"reset","phone":"+919876543210","pin":"482915"}'
```

She then logs in with the new PIN.

### Backups

- **On the Pro plan:** Supabase keeps daily backups for 7 days.
- **On the Free plan:** there are none. Take your own:

  ```powershell
  npx supabase db dump --data-only -f backup.sql
  ```

  Keep `backup.sql` private: it holds people's records.

### Watch

The dashboard shows usage and the function logs. If Sarvam spending grows, lower `SARVAM_DAILY_LIMIT`, then run `npx supabase secrets set` again.

### Rotate the Sarvam key

Make a new key at Sarvam, put it in `supabase/.env`, run `npx supabase secrets set --env-file supabase/.env`, then delete the old key at Sarvam.

**Never rotate `PIN_PEPPER`.**

### The law

India's DPDP Act 2023 applies once you hold people's data. In practice:

- say plainly what is kept and why (the privacy policy);
- let people delete their data (**Delete my account** does this);
- report breaches.

Check the current DPDP Rules before a public launch.

---

## 6. Known limits and open questions

| Limit | What it means | Way out |
|---|---|---|
| **The PIN log-in does not prove she owns the number** | Someone could open an account with another person's number first. | SMS one-time code at sign-up. It costs money per SMS and needs DLT registration in India. |
| Sign-up says "this number already has an account" | It reveals that a number uses the app. Sign-up is not rate-limited the way log-in is. | Add a per-IP limit, or the SMS step above. |
| Two phones editing the same record while offline | The last phone to sync wins for that record. | Fine for one person with one phone. Merging needs a design. |
| **Not tested against a live project yet** | The SQL, the functions and the sync were written and type-checked here, but have not run on a real Supabase project. | Run §3, step 9 first. |
| The `.invalid` e-mail domain | Supabase might refuse it. Then sign-up fails with a "server" error (the function logs show `create 422`). | Set `PIN_EMAIL_DOMAIN` to a subdomain you control that has no mail server (for example `users.your-domain.in`), **before** the first account. |
| Realtime listening | Sarvam's streaming mode needs the key on the phone, so it is not used through the server. | The server uses the normal (non-streaming) calls. |
| Free plan pauses after 1 week with no use | The app keeps working from the phone; syncing waits until the project is resumed in the dashboard. | Pro plan, or use it weekly. |
