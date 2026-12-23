import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { commit, db, migrationBackup } from "../src/db";
test("v4 ledger handoff: rollback on bridge failure, durable checkpoint, fail closed", async () => {
  const a = await commit("");
  const old = await commit(a.revision, (d) => {
    d.accounts[0].name = "private example";
  });
  const tokens = new Map<string, string>();
  const bridge = {
    seal: (label: string, text: string) => {
      const key = crypto.randomUUID();
      tokens.set(label + key, text);
      return key;
    },
    open: (label: string, key: string) => tokens.get(label + key) || null,
  };
  Object.defineProperty(globalThis, "window", {
    value: { LedgerVault: { ...bridge, seal: () => null } },
    configurable: true,
  });
  await assert.rejects(commit(""));
  assert.equal(
    (await db.table("accounts").toArray())[0].name,
    "private example",
  );
  window.LedgerVault = bridge;
  const migrated = await commit("");
  assert.deepEqual(migrated.data, old.data);
  assert.equal(await db.table("accounts").count(), 0);
  assert.deepEqual(
    await migrationBackup("before-vault"),
    JSON.parse(JSON.stringify(old.data)),
  );
  const reread = await commit("");
  assert.equal(reread.data.accounts[0].name, "private example");
  delete window.LedgerVault;
  await assert.rejects(commit(""));
  window.LedgerVault = bridge;
  await db.table("sealed").update("ledger", { cipher: "corrupt" });
  await assert.rejects(commit(""));
  assert.equal(await db.table("accounts").count(), 0);
});
import { checkBackupSize, backupLimit } from "../src/security";
test("export and restore share the same portable byte limit", () => {
  checkBackupSize(backupLimit);
  for (const n of [0, -1, NaN, backupLimit + 1])
    assert.throws(() => checkBackupSize(n));
});
test("allow base64 overhead only for encrypted containers", () => {
  checkBackupSize(54_000_000, true);
  assert.throws(() => checkBackupSize(54_000_000));
  assert.throws(() => checkBackupSize(70_000_001, true));
});
