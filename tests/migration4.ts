import "fake-indexeddb/auto";
import Dexie from "dexie";
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/ledger";
import { commit, db, restore } from "../src/db";
import { options } from "../src/inbox";
test("v3 ledger opens intact, persists extension and restores with auto disabled", async () => {
  const previous = new Dexie("personal-finance"),
    d = emptyData();
  previous
    .version(3)
    .stores({
      cats: "id,type,parent,order",
      transactions: "id,date,category,type,auto",
      budgets: "id,month,category",
      rules: "id,next",
      goals: "id,deadline",
      meta: "id",
      accounts: "id,currency,type",
      assets: "id,type,currency",
      rateHistory: "date",
      migrationBackup: "id",
    });
  await previous
    .table("meta")
    .put({ id: "state", version: 2, revision: "old", settings: d.settings });
  await previous.table("cats").bulkPut(d.cats);
  await previous.table("accounts").bulkPut(d.accounts);
  previous.close();
  const loaded = await commit("");
  assert.deepEqual(loaded.data.accounts, d.accounts);
  assert.equal(loaded.data.cats.length, d.cats.length);
  assert.equal(db.verno, 6);
  assert.equal(await db.table("processed").count(), 0);
  assert.equal(db.table("processed").schema.primKey.keyPath, "id");
  await commit(loaded.revision, (data) => {
    options(data).auto = true;
  });
  db.close();
  await db.open();
  const next = await commit("");
  assert.equal(next.data.inbox?.auto, true);
  assert.equal(restore(JSON.stringify(next.data)).inbox?.auto, false);
});
