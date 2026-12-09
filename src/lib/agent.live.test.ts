// LIVE check of the agent against Sarvam's chat model. Skipped unless LIVE_CLOUD=1: it creates (and at the end
// deletes) a throwaway account and makes ~45 short chat calls (about ₹1-2).
//   $env:LIVE_CLOUD="1"; npx vitest run src/lib/agent.live.test.ts
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { deleteAccount, getSession, pinAuth, pinProblem } from "./cloud";
import { agentPlan, planSteps, type Step } from "./agent";
import { CLOUD_KEY } from "./cloud";
import { EVAL, EVAL_STATE } from "./agentEval";
import type { Keys } from "./upgrades";

const live = process.env.LIVE_CLOUD === "1";
const digits = (n: number) => Array.from(webcrypto.getRandomValues(new Uint8Array(n)), (x) => String(x % 10)).join("");

function matches(st: Step | undefined, want: Partial<Record<string, unknown>> | undefined): boolean {
  if (!want) return true;
  if (!st) return false;
  return Object.entries(want).every(([k, v]) => {
    const got = (st as Record<string, unknown>)[k];
    return typeof v === "string" && typeof got === "string" ? got.toLowerCase() === v.toLowerCase() : got === v;
  });
}

describe.skipIf(!live)("live agent (creates and deletes one test account)", () => {
  it("turns her sentences into the right actions", { timeout: 600_000 }, async () => {
    let pin = digits(6);
    while (pinProblem(pin)) pin = digits(6);
    const phone = "+9199999" + digits(5);
    expect((await pinAuth("signup", phone, pin)).ok).toBe(true);
    const keys = { sarvam: CLOUD_KEY } as Keys;
    let ok = 0;
    const times: number[] = [];
    const wrong: string[] = [];
    try {
      const results = await Promise.all(EVAL.map(async ([text, wants], i) => {
        await new Promise((z) => setTimeout(z, i * 250)); // gentle on the rate limit
        const r = await agentPlan(text, EVAL_STATE, keys);
        return { text, wants, r };
      }));
      for (const { text, wants, r } of results) {
        if (!r) { wrong.push(`✗ ${text}\n     no answer`); continue; }
        times.push(r.ms);
        const steps = planSteps(r.actions, text, EVAL_STATE);
        const good = r.actions.length === wants.length && wants.every((w, i) => r.actions[i]?.tool === w.tool && matches(steps[i], w.step));
        if (good) ok++;
        else wrong.push(`✗ ${text}\n     got ${JSON.stringify(r.actions)}\n     steps ${JSON.stringify(steps)}`);
      }
    } finally {
      if (!getSession()) await pinAuth("login", phone, pin);
      expect(await deleteAccount()).toBe(true);
    }
    times.sort((a, b) => a - b);
    console.log(wrong.join("\n"));
    console.log(`  ${ok}/${EVAL.length} right · time median ${times[Math.floor(times.length / 2)]} ms, slowest ${times[times.length - 1]} ms`);
    expect(ok / EVAL.length).toBeGreaterThanOrEqual(0.9);
  });
});
