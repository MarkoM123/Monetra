import { defaultAccount } from "../src/ledger";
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
  defaultAccount(d, d.settings.currency);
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
import { uid, schema } from "../src/model";
import { cashSummary } from "../src/ledger";
import { totals, today } from "../src/finance";
test("credit purchase followed by repayment counts once even for shared cards", () => {
  const d = setup(),
    a = defaultAccount(d, d.settings.currency),
    credit = { ...a, id: uid(), type: "credit" as const, default: false };
  a.opening = 5000;
  d.accounts.push(credit);
  d.cards = ["1234", "4321"].map((last) => ({
    id: uid(),
    name: "Card",
    bank: "Bank",
    kind: "credit",
    last,
    account: credit.id,
  }));
  options(d).mappings[0].account = credit.id;
  ingest(d, r);
  assert.equal(cashSummary(d).netWorth, 3800);
  d.transactions.push({
    ...d.transactions[0],
    id: uid(),
    account: a.id,
    type: "move",
    category: null,
    transfer: { to: credit.id, received: 1200 },
    date: today(),
  });
  assert.equal(d.transactions[0].cardId, d.cards[0].id);
  assert.throws(() => schema.parse(d)); // repayment cannot inherit a card from another account
  delete d.transactions[1].cardId;
  assert.equal(cashSummary(schema.parse(d)).netWorth, 3800);
  assert.equal(totals(d.settings, d.transactions).expense, 1200);
  d.cards[0].last = "1234567890123456";
  assert.throws(() => schema.parse(d));
});
import { freeze, measure } from "../src/positions";
test("date-specific FX, assets minus liabilities, immutable saved position", () => {
  const d = setup(),
    a = defaultAccount(d, d.settings.currency);
  a.opening = 400000;
  d.accounts.push({
    ...a,
    id: uid(),
    default: false,
    currency: "USD",
    opening: -60000,
    type: "credit",
  });
  const date = "2020-01-02";
  assert.throws(() => freeze(d, date));
  d.rateHistory.push({
    date,
    source: "manual",
    rates: { ...d.settings.rates, USD: 1200000 },
  });
  freeze(d, date, true);
  d.rateHistory[0].rates.USD = 1000000;
  assert.equal(measure(d, date).debt, 60000);
  assert.equal(schema.parse(d).positions![0].debt, 50000);
  assert.equal(d.positions![0].assets, 400000);
  assert.throws(() => freeze(d, date));
});
import { statement, csvRows, stage } from "../src/statement";
test("statement review, same payment, replay and invalid sign", () => {
  const d = setup();
  ingest(d, r);
  const rows = statement(
    csvRows(
      "Datum;Opis;Iznos;Valuta\n" +
        today() +
        ';"MAXI; Beograd";-12,00;EUR'.replaceAll("\\n", "\n"),
    ).map((r) => r),
  );
  stage(d, rows, d.accounts[0].id, "a");
  stage(d, rows, d.accounts[0].id, "a");
  assert.equal(d.transactions.length, 1);
  assert.equal(options(d).events[0].state, "duplicate");
  assert.throws(() =>
    statement(
      csvRows("date,description,debit,credit,currency\n2024-01-01,A,10,10,EUR"),
    ),
  );
});
test("earlier statement review acquires a matching later payment", () => {
  const d = setup();
  stage(
    d,
    [
      {
        description: "Maxi",
        date: today(),
        currency: "EUR",
        n: 1200,
        out: true,
      },
    ],
    d.accounts[0].id,
    "file",
  );
  ingest(d, r);
  assert.equal(d.transactions.length, 1);
  assert.equal(options(d).events[1].state, "duplicate");
});
