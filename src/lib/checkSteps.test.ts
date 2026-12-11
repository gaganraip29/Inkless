import { describe, expect, it } from "vitest";
import { checkSteps } from "./decide";
import { planSteps, type AgentAction } from "./agent";

const S = {
  today: new Date(2026, 11, 11),
  households: [],
  customers: [{ name: "अभिषेक", left: 0 }, { name: "गगन", left: 0 }],
  engines: new Set(["credit"]) as never,
  lastParty: null,
};
const chaiBun = [{ qty: 1, name: "चाय", price: null }, { qty: 1, name: "बन मस्का", price: null }];
const plan = (a: AgentAction[], text: string) => checkSteps(planSteps(a, text, S), text, S);

describe("the app's reading over the model's", () => {
  it("'Abhishek ne 70 diye' is money she got, even when the model wrote new udhaar with Gagan's items", () => {
    for (const text of ["Abhishek ne 70 diye", "अभिषेक ने 70 दिए"]) {
      const [st] = plan([{ tool: "credit_given", party: "Abhishek", amount: 70, items: chaiBun, when: null }], text);
      expect(st).toMatchObject({ kind: "credit", name: "अभिषेक", charged: null, received: 70, items: [] });
    }
  });
  it("keeps real udhaar and the items she named", () => {
    const [st] = plan([{ tool: "credit_given", party: "Abhishek", amount: 70, items: [{ qty: 1, name: "chai", price: null }, { qty: 2, name: "bun maska", price: null }], when: null }], "Abhishek ne 1 chai aur 2 bun maska liye, 70");
    expect(st).toMatchObject({ charged: 70, received: null });
    expect(st.kind === "credit" && st.items.map((x) => x.name)).toEqual(["chai", "bun maska"]);
  });
  it("keeps items she said in the other script ('chai' heard, 'चाय' written)", () => {
    const [st] = plan([{ tool: "credit_given", party: "Abhishek", amount: 70, items: chaiBun, when: null }], "Abhishek ne chai aur bun maska liya, 70");
    expect(st.kind === "credit" && st.items.length).toBe(2);
  });
  it("drops items she never named in this sentence", () => {
    const [st] = plan([{ tool: "credit_given", party: "Abhishek", amount: 70, items: chaiBun, when: null }], "Abhishek ne 70 ka udhaar liya");
    expect(st).toMatchObject({ charged: 70, received: null, items: [] });
  });
  it("leaves a payment the model got right alone", () => {
    const [st] = plan([{ tool: "money_received", party: "Abhishek", amount: 70, what: "payment", when: null } as AgentAction], "Abhishek ne 70 diye");
    expect(st).toMatchObject({ charged: null, received: 70 });
  });
  it("never flips when the rules see udhaar too", () => {
    const [st] = plan([{ tool: "credit_given", party: "Abhishek", amount: 500, items: [], when: null }], "Abhishek ko mujhe 500 dena hai");
    expect(st).toMatchObject({ charged: 500, received: null });
  });
});
