// LIVE check of the agent against Sarvam's chat model. Skipped unless LIVE_CLOUD=1: it creates (and at the end
// deletes) a throwaway account and makes ~70 chat calls (about ₹3).
//   $env:LIVE_CLOUD="1"; npx vitest run src/lib/agent.live.test.ts
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { deleteAccount, getSession, pinAuth, pinProblem } from "./cloud";
import { CLOUD_KEY } from "./cloud";
import { runAgentEval } from "./agentEvalRun";
import type { Keys } from "./upgrades";

const live = process.env.LIVE_CLOUD === "1";
const digits = (n: number) => Array.from(webcrypto.getRandomValues(new Uint8Array(n)), (x) => String(x % 10)).join("");


describe.skipIf(!live)("live agent (creates and deletes one test account)", () => {
  it("turns her sentences into the right actions", { timeout: 600_000 }, async () => {
    let pin = digits(6);
    while (pinProblem(pin)) pin = digits(6);
    const phone = "+9199999" + digits(5);
    expect((await pinAuth("signup", phone, pin)).ok).toBe(true);
    const keys = { sarvam: CLOUD_KEY } as Keys;
    let res: Awaited<ReturnType<typeof runAgentEval>>;
    try {
      res = await runAgentEval(keys);
    } finally {
      if (!getSession()) await pinAuth("login", phone, pin);
      expect(await deleteAccount()).toBe(true);
    }
    console.log(res.rows.filter((r) => !r.ok).map((r) => `✗ [${r.set}] ${r.say}\n     ${r.why}${r.answer ? `\n     said: ${r.answer}` : ""}`).join("\n"));
    console.log(`  ${res.ok}/${res.total} right · time median ${res.medianMs} ms, slowest ${res.slowestMs} ms`);
    expect(res.ok / res.total).toBeGreaterThanOrEqual(0.9);
  });
});
