// LIVE check against the real Supabase project in .env.local. Skipped unless LIVE_CLOUD=1, because it creates
// (and at the end deletes) a throwaway account, and makes one tiny Sarvam voice call (about ₹0.01).
//   LIVE_CLOUD=1 npx vitest run src/lib/cloud.live.test.ts
// It drives the app's own code: pinAuth, the sync (pull + push), a "new phone" restore, the Sarvam proxy, Delete account.
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cloudConfigured, deleteAccount, getSession, pinAuth, pinProblem, rest, sarvamViaCloud, logout } from "./cloud";
import { db, newHousehold } from "./db";
import { forgetSync, syncNow } from "./sync";

const live = process.env.LIVE_CLOUD === "1";

function randomDigits(n: number): string {
  const b = webcrypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => String(x % 10)).join("");
}

describe.skipIf(!live)("live cloud (creates and deletes one test account)", () => {
  it("sign-up, sync, restore on a new phone, voice through the server, delete", { timeout: 120_000 }, async () => {
    expect(cloudConfigured()).toBe(true);
    const phone = "+9199999" + randomDigits(5);
    let pin = randomDigits(6);
    while (pinProblem(pin)) pin = randomDigits(6);
    const step = (s: string) => console.log("  ✓ " + s);

    const made = await pinAuth("signup", phone, pin);
    expect(made.ok, JSON.stringify(made)).toBe(true);
    step("account created through pin-auth");
    try {
      const again = await pinAuth("signup", phone, pin);
      expect(again).toMatchObject({ ok: false, error: "exists" });
      step("a second sign-up with the same number is refused");

      // Phone 1: one house, synced up.
      await db.households.put(newHousehold("Live Test ji", 3210));
      const first = await syncNow();
      expect(first, JSON.stringify(first)).toMatchObject({ ok: true });
      expect((first as { pushed: number }).pushed).toBeGreaterThan(0);
      step(`sync pushed ${(first as { pushed: number }).pushed} record(s)`);

      // Row Level Security: writing a row for someone else is refused.
      const other = await rest("records", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ user_id: "00000000-0000-0000-0000-000000000001", kind: "entry", id: "x", data: {} }),
      });
      expect(other.ok).toBe(false);
      step(`writing into another account is refused (${other.status})`);

      // Wrong PIN is counted, then the right PIN still works.
      await logout();
      const wrong = await pinAuth("login", phone, pin === "482915" ? "482916" : "482915");
      expect(wrong).toMatchObject({ ok: false, error: "wrong_pin", triesLeft: 4 });
      step("a wrong PIN is refused, 4 tries left");

      // Phone 2: an empty diary logs in and gets everything back.
      await db.delete();
      await db.open();
      await forgetSync();
      expect(await db.households.count()).toBe(0);
      const back = await pinAuth("login", phone, pin);
      expect(back.ok, JSON.stringify(back)).toBe(true);
      const restore = await syncNow();
      expect(restore, JSON.stringify(restore)).toMatchObject({ ok: true });
      const houses = await db.households.toArray();
      expect(houses.map((h) => [h.display_name, h.monthly_pay])).toContainEqual(["Live Test ji", 3210]);
      step(`a new phone logs in and gets the house back (${(restore as { pulled: number }).pulled} record(s) pulled)`);

      // Sarvam through the server: the key works (one short sentence).
      const tts = await sarvamViaCloud("text-to-speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "नमस्ते", target_language_code: "hi-IN", language_code: "hi-IN", output_audio_codec: "mp3" }),
      });
      const ttsBody = await tts.text();
      expect([401, 402, 403], `Sarvam refused the key: ${tts.status} ${ttsBody.slice(0, 200)}`).not.toContain(tts.status);
      step(`Sarvam through the server answered ${tts.status}${tts.ok ? " with audio" : ": " + ttsBody.slice(0, 160)}`);
    } finally {
      if (!getSession()) await pinAuth("login", phone, pin);
      const gone = await deleteAccount();
      console.log(gone ? "  ✓ test account deleted" : "  ✗ COULD NOT DELETE the test account " + phone.slice(0, 8) + "…");
      expect(gone).toBe(true);
    }
    const after = await pinAuth("login", phone, pin);
    expect(after.ok).toBe(false);
    step("after deleting, the number and PIN no longer log in");
  });
});
