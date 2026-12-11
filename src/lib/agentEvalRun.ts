// Runs the agent's evaluation sets against the real model (Sarvam), from the app (Test lab hook
// __mhTest.agentEval) or a live test. Each sentence gets the same facts sheet the app would build.
import { type AgentAction, type AgentState, type Step } from "./agent";
import { agentDecide } from "./decide";
import { EVAL, EVAL_DIARY, EVAL_STATE, FIELD_DIARY, FIELD_TODAY, THINK, type ThinkCase } from "./agentEval";
import { checkAnswer, diaryFacts, numbersIn, type Diary, type Facts } from "./facts";
import { creditByCustomer } from "./categories";
import { toPay } from "./ledger";
import { isEmployer, type ScreenLang } from "./types";
import { languageOf } from "./services";
import type { Keys } from "./upgrades";

export interface EvalRow { set: "think" | "actions"; say: string; ok: boolean; why: string; got: string; answer?: string; native?: string; ms: number | null }

function stateFor(diary: Diary, today: Date, base: Pick<AgentState, "engines">, c: { say: string; lang: ScreenLang; history?: AgentState["history"]; pending?: string; lastParty?: string }): AgentState {
  const facts = diaryFacts(diary, today, { text: c.say, lastParty: c.lastParty ?? null });
  return {
    today, households: diary.households, engines: base.engines,
    customers: creditByCustomer(diary.jobs).map((x) => ({ name: x.name, left: x.left })),
    owes: diary.households.filter((h) => !isEmployer(h)).map((h) => ({ partyId: h.id, left: toPay(diary.ledger.filter((r) => r.party_id === h.id), h.id).left })).filter((o) => o.left > 0),
    pending: c.pending ?? null, history: c.history ?? [], lastParty: c.lastParty ?? null, facts: facts.text, lang: c.lang,
  };
}

const FIELD_ENGINES: AgentState["engines"] = new Set(["fees", "credit", "spend"]);

function judge(actions: AgentAction[], steps: Step[], want: AgentAction["tool"][], says: (number | string)[] = [], not: number[] = [], facts: Facts, text: string): { ok: boolean; why: string; answer?: string; native?: string } {
  const first = actions[0];
  if (!first || !want.includes(first.tool)) return { ok: false, why: `wanted ${want.join("/")}, got ${actions.map((a) => a.tool).join(", ") || "nothing"}` };
  const st = steps.find((s) => s.kind === "answer") as Extract<Step, { kind: "answer" }> | undefined;
  if (!st) return { ok: true, why: "" };
  const all = `${st.reply} ${st.english} ${st.hinglish ?? ""}`;
  const answer = st.english;
  const native = st.hinglish ?? st.reply;
  const nums = numbersIn(all);
  const missing = says.filter((x) => (typeof x === "number" ? !nums.includes(x) : !all.toLowerCase().includes(x.toLowerCase())));
  const bad = not.filter((n) => nums.includes(n));
  const check = checkAnswer(all, facts, text);
  if (!check.ok) return { ok: false, why: `amounts not in her records: ${check.unknown.join(", ")}`, answer, native };
  if (missing.length) return { ok: false, why: `answer lacks ${missing.join(", ")}`, answer, native };
  if (bad.length) return { ok: false, why: `answer wrongly says ${bad.join(", ")}`, answer, native };
  return { ok: true, why: "", answer, native };
}

/** Both sets, a few calls at a time. `only` keeps the sentences containing it. */
export async function runAgentEval(keys: Keys, opts: { only?: string; sets?: ("think" | "actions")[] } = {}): Promise<{ ok: number; total: number; medianMs: number; slowestMs: number; rows: EvalRow[] }> {
  const sets = opts.sets ?? ["think", "actions"];
  const jobs: (() => Promise<EvalRow>)[] = [];
  const parts = (opts.only ?? "").split("|").map((x) => x.trim()).filter(Boolean);
  const wanted = (say: string) => !parts.length || parts.some((x) => say.includes(x));
  if (sets.includes("think")) for (const c of THINK) {
    if (!wanted(c.say)) continue;
    jobs.push(async () => {
      const [diary, today, base] = c.diary === "field" ? [FIELD_DIARY, FIELD_TODAY, { engines: FIELD_ENGINES }] as const : [EVAL_DIARY, EVAL_STATE.today, EVAL_STATE] as const;
      return one("think", c, stateFor(diary, today, base, c), keys, diary);
    });
  }
  if (sets.includes("actions")) for (const [say, wants] of EVAL) {
    if (!wanted(say)) continue;
    const c: ThinkCase = { diary: "eval", say, lang: languageOf(say, /[a-z]/i.test(say) && !/[^\x00-\x7F]/.test(say) ? (/\b(the|is|my|me|he|did|how|took|owes|rupees|will|pay|later)\b/i.test(say) ? "en" : "hi") : "hi"), want: [wants[0].tool], says: wants.flatMap((w) => w.says ?? []) };
    jobs.push(async () => {
      const row = await one("actions", c, stateFor(EVAL_DIARY, EVAL_STATE.today, EVAL_STATE, c), keys, EVAL_DIARY);
      if (!row.ok || !row.got) return row;
      // the step fields and the number of actions, as before
      const r = JSON.parse(row.got) as { actions: AgentAction[]; steps: Step[] };
      const tools = r.actions.map((a) => a.tool);
      const good = tools.length === wants.length && wants.every((w, i) => tools[i] === w.tool && (!w.step || Object.entries(w.step).every(([k, v]) => {
        const got = (r.steps[i] as Record<string, unknown> | undefined)?.[k];
        return typeof v === "string" && typeof got === "string" ? got.toLowerCase() === v.toLowerCase() : got === v;
      })));
      return good ? row : { ...row, ok: false, why: `wanted ${wants.map((w) => `${w.tool} ${JSON.stringify(w.step ?? {})}`).join(" + ")}` };
    });
  }
  const rows: EvalRow[] = [];
  for (let i = 0; i < jobs.length; i += 3) rows.push(...(await Promise.all(jobs.slice(i, i + 3).map((j) => j()))));
  const times = rows.map((r) => r.ms).filter((x): x is number => x != null).sort((a, b) => a - b);
  return { ok: rows.filter((r) => r.ok).length, total: rows.length, medianMs: times[Math.floor(times.length / 2)] ?? 0, slowestMs: times[times.length - 1] ?? 0, rows };
}

async function one(set: EvalRow["set"], c: ThinkCase, state: AgentState, keys: Keys, diary: Diary): Promise<EvalRow> {
  // the app's own decision (agentDecide), with one retry: a busy moment at Sarvam is not the agent's mistake
  const r = (await agentDecide(c.say, state, keys, diary)) ?? (await agentDecide(c.say, state, keys, diary));
  if (!r) return { set, say: c.say, ok: false, why: "no reply from the model in time", got: "", ms: null };
  const steps = r.steps;
  const j = judge(r.actions, steps, c.want, c.says, c.not, diaryFacts(diary, state.today, { text: c.say, lastParty: state.lastParty ?? null }), c.say);
  return { set, say: c.say, ok: j.ok, why: j.why, answer: j.answer, native: j.native, got: JSON.stringify({ actions: r.actions, steps, replanned: r.replanned }), ms: r.ms };
}
