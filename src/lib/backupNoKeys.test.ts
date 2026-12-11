// Blueprint Screen 24: the backup file holds her records only. Keys and settings kept on the phone never go in it.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { _useDb, exportAll, firstRun, HisaabDB, setMeta } from "./db";

let n = 0;
beforeEach(() => { _useDb(new HisaabDB(`backup-keys-${n++}`)); });

describe("the backup file", () => {
  it("never contains a key saved on the phone", async () => {
    await firstRun("hi", "hi", "Sunita");
    await setMeta("keys", { sarvam: "sk_secret_should_not_leave" });
    const file = await exportAll();
    expect(file).not.toContain("sk_secret_should_not_leave");
    expect(Object.keys(JSON.parse(file)).sort()).toEqual(["app", "entries", "exported_at", "households", "ledger", "payments", "services", "version", "worker"]);
  });
});
