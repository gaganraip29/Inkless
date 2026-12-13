// "Continue with Google": the token exchange with Supabase, and that the session survives like a PIN one.
import { afterEach, describe, expect, it, vi } from "vitest";

async function load() {
  vi.resetModules();
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "eyJ-test-anon-key-long-enough");
  return import("./cloud");
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("googleAuth", () => {
  it("sends the ID token and nonce, and keeps the e-mail through a refresh", async () => {
    const cloud = await load();
    const fetch = vi.fn()
      .mockResolvedValueOnce(reply(200, { access_token: "a1", refresh_token: "r1", expires_in: 0, user: { id: "u1", email: "a@example.com" } }))
      .mockResolvedValueOnce(reply(200, { access_token: "a2", refresh_token: "r2", expires_in: 3600, user: { id: "u1" } }));
    vi.stubGlobal("fetch", fetch);

    const r = await cloud.googleAuth("id-token", "raw-nonce");
    expect(r.ok).toBe(true);
    expect(fetch.mock.calls[0][0]).toBe("https://example.supabase.co/auth/v1/token?grant_type=id_token");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ provider: "google", id_token: "id-token", nonce: "raw-nonce" });
    expect(cloud.getSession()).toMatchObject({ user_id: "u1", phone: "", email: "a@example.com" });

    expect(await cloud.accessToken()).toBe("a2");
    expect(cloud.getSession()).toMatchObject({ email: "a@example.com", phone: "" });
  });

  it("does not log in when Supabase refuses the token", async () => {
    const cloud = await load();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(400, { error: "bad_jwt" })));
    expect(await cloud.googleAuth("bad", "n")).toEqual({ ok: false, error: "server" });
    expect(cloud.getSession()).toBeNull();
  });
});

describe("the Google button", () => {
  async function render(clientId: string, platform: string) {
    await load();
    vi.stubEnv("VITE_GOOGLE_WEB_CLIENT_ID", clientId);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const { Capacitor } = await import("@capacitor/core");
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue(platform);
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { AccountForm } = await import("../v4/Account");
    return renderToStaticMarkup(createElement(AccountForm, { onDone: () => {} }));
  }

  it("shows on Android when a client ID is set, above the phone number", async () => {
    const html = await render("id.apps.googleusercontent.com", "android");
    expect(html.indexOf("acct-google")).toBeGreaterThan(-1);
    expect(html.indexOf("acct-google")).toBeLessThan(html.indexOf("acct-phone"));
  });
  it("is absent without a client ID, or outside Android: phone and PIN only, as before", async () => {
    for (const [id, platform] of [["", "android"], ["id.apps.googleusercontent.com", "web"]]) {
      const html = await render(id, platform);
      expect(html).not.toContain("acct-google");
      expect(html).toContain("acct-phone");
      expect(html).toContain("acct-pin");
    }
  });
});
