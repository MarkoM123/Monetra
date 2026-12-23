import { test } from "node:test";
import assert from "node:assert/strict";
import { readTable, displayData, importRates } from "../src/rates";
import { emptyData, snapshot } from "../src/ledger";
import { schema, uid } from "../src/model";
import { convert, totals } from "../src/finance";
const date = "2026-12-23";
const rows = Object.entries({ RSD: 117, GBP: 0.84, USD: 1.12, CHF: 0.96 }).map(
  ([quote, rate]) => ({ base: "EUR", date, quote, rate }),
);
test("domestic RSD works offline and a first food expense needs no FX", () => {
  const d = emptyData();
  d.settings.currency = "RSD";
  d.accounts[0].currency = "RSD";
  schema.parse(d);
  const t = {
    type: "out" as const,
    currency: "RSD" as const,
    date,
    amount: 11700,
    id: uid(),
    category: d.cats.find((x) => x.name === "Hrana")!.id,
    account: d.accounts[0].id,
    fx: snapshot(d, date),
    created: 1,
    auto: null,
    description: "",
    notes: "",
    tags: "",
    method: 0,
  };
  d.transactions.push(t);
  assert.equal(totals(d.settings, schema.parse(d).transactions).expense, 11700);
  d.settings.currency = "EUR";
  assert.ok(Number.isNaN(convert(d.settings, t)));
  const fx = readTable(rows, date);
  importRates(d, fx, date);
  assert.equal(convert(d.settings, displayData(d).transactions[0]), 100);
  assert.equal(t.fx.rates.RSD, 0);
  t.fx.rates.RSD = 120000000;
  assert.equal(displayData(d).transactions[0].fx?.rates.RSD, 120000000);
});
test("reject incomplete, future and malformed rates and preserve publication date", () => {
  assert.throws(() => readTable(rows.slice(1), date));
  assert.throws(() => readTable(rows, "2026-12-22"));
  assert.throws(() =>
    readTable([...rows.slice(1), { ...rows[0], rate: -1 }], date),
  );
  assert.equal(readTable(rows, "2026-12-24").date, date);
});
