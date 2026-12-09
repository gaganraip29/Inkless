// Account rules shared with the server (phone number, PIN) and the sync helpers that decide what to upload.
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { maskPhone, normalizePhone, pinProblem } from "./cloud";
import { changes, fingerprint, stable, type Kind } from "./sync";

describe("phone numbers", () => {
  it("accepts the usual ways of writing an Indian mobile number", () => {
    for (const raw of ["9876543210", "98765 43210", "098765-43210", "+91 98765 43210", "919876543210"]) {
      expect(normalizePhone(raw), raw).toBe("+919876543210");
    }
  });
  it("refuses numbers that are not Indian mobiles", () => {
    for (const raw of ["", "12345", "5876543210", "98765432101", "+1 415 555 0100"]) expect(normalizePhone(raw), raw).toBeNull();
  });
  it("masks the middle digits on screen", () => {
    expect(maskPhone("+919876543210")).toBe("+91 98••••3210");
  });
});

describe("PIN rules", () => {
  it("needs exactly 6 digits", () => {
    for (const p of ["", "12345", "1234567", "12a456", "      "]) expect(pinProblem(p), p).toBe("length");
  });
  it("refuses PINs that are easy to guess", () => {
    for (const p of ["000000", "111111", "123456", "654321", "345678", "121212", "786786"]) expect(pinProblem(p), p).toBe("weak");
  });
  it("accepts an ordinary PIN", () => {
    for (const p of ["482915", "190374", "550812"]) expect(pinProblem(p), p).toBeNull();
  });
});

describe("sync: what to upload", () => {
  it("fingerprints ignore key order and undefined fields", () => {
    expect(stable({ b: 1, a: [1, { y: 2, x: 1 }] })).toBe(stable({ a: [1, { x: 1, y: 2 }], b: 1 }));
    expect(fingerprint({ a: 1, gone: undefined })).toBe(fingerprint({ a: 1 }));
    expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: 2 }));
  });

  const row = (kind: Kind, id: string, data: Record<string, unknown>) => [`${kind}:${id}`, { kind, id, data }] as const;

  it("uploads new and changed records, skips unchanged ones, and marks removed ones as deleted", () => {
    const same = { id: "h1", name: "Sharma" };
    const local = new Map([
      row("household", "h1", same),
      row("entry", "e1", { amount: 300 }),
      row("entry", "e2", { amount: 500 }),
    ]);
    const shadow = {
      "household:h1": fingerprint(same),
      "entry:e1": fingerprint({ amount: 250 }),
      "payment:p9": fingerprint({ amount: 1000 }),
    };
    const up = changes(local, shadow);
    expect(up.map((u) => [u.key, u.deleted])).toEqual([
      ["entry:e1", false],
      ["entry:e2", false],
      ["payment:p9", true],
    ]);
    const gone = up.find((u) => u.deleted)!;
    expect([gone.kind, gone.id, gone.data]).toEqual(["payment", "p9", null]);
  });
  it("keeps an id that itself contains a colon", () => {
    const up = changes(new Map(), { "entry:2026:12:01": "x" });
    expect([up[0].kind, up[0].id]).toEqual(["entry", "2026:12:01"]);
  });
});
