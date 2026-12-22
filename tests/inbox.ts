import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../src/ledger";
import { options, ingest } from "../src/inbox";
import { commit, db } from "../src/db";
const r = {
  time: Date.now(),
  source: "bank",
  text: "Purchase approved: EUR 12.00. Merchant: MAXI 045. ****1234",
  key: "one",
  id: "one",
};
function setup() {
  const d = emptyData(),
    b = options(d);
  b.auto = true;
  b.mappings.push({ source: "bank", last: "1234", account: d.accounts[0].id });
  return d;
}
test("confirmed rule, replay, update, separate source, statement and refund", () => {
  const d = setup(),
    b = options(d);
  b.rules.push({
    alias: "Maxi",
    merchant: "Store",
    category: d.cats.find((c) => c.name === "Hrana")!.id,
  });
  assert.equal(ingest(d, r)?.state, "automatic");
  assert.equal(d.transactions[0].description, "Store");
  ingest(d, r);
  assert.equal(b.events.length, 1);
  assert.equal(ingest(d, { ...r, id: "two" })?.state, "duplicate");
  assert.equal(
    ingest(d, { ...r, id: "three", source: "csv" }, d.accounts[0].id)?.state,
    "duplicate",
  );
  assert.equal(
    ingest(d, { ...r, id: "four", text: "Refund EUR 12" })?.related,
    d.transactions[0].id,
  );
  assert.equal(d.transactions.length, 1);
});
test("unsafe statuses and unmapped cards stay out", () => {
  const d = setup();
  for (const prefix of [
    "Pending",
    "Declined",
    "Transfer",
    "Refund",
    "ATM",
    "Reversal",
    "Balance",
    "Not approved",
  ])
    ingest(d, { ...r, id: prefix, text: prefix + " " + r.text });
  ingest(d, { ...r, text: r.text.replace("1234", "1235") });
  assert.equal(d.transactions.length, 0);
});
test("queue acknowledgement after durable commit and reopening", async () => {
  const first = await commit("");
  const next = await commit(first.revision, (d) => {
    ingest(d, r);
  });
  db.close();
  await db.open();
  const again = await commit(next.revision, (d) => {
    ingest(d, r);
  });
  assert.equal(again.data.inbox?.events.length, 1);
  assert.equal(again.data.transactions.length, 0);
});
