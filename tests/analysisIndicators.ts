import test from "node:test";
import assert from "node:assert/strict";
import { analysisRange, comparison, dailyExpense } from "../src/analysisRange";
import { emptyData, snapshot } from "../src/ledger";
import { aggregate, totals } from "../src/finance";
import { uid, type Tx } from "../src/model";

test("Financial months compare matching elapsed days and complete periods", () => {
  const s = { ...emptyData().settings, first: 15 };
  const month = (to: string, now = to) =>
    analysisRange(s, "1", to, { from: to, to }, now)!;
  const r = month("2024-03-19");
  assert.equal(r.from, "2024-03-15");
  assert.deepEqual(r.previous, { from: "2024-02-15", to: "2024-02-19" });
  assert.equal(dailyExpense(625000, r), 125000);
  assert.equal(month("2024-04-13").previous, null);
  assert.deepEqual(month("2024-04-14").previous, {
    from: "2024-02-15",
    to: "2024-03-14",
  });
});
test("One entry per posting, transfers excluded, historical FX and incomplete comparison", () => {
  const d = emptyData(),
    s = d.settings;
  s.first = 1;
  s.currency = "RSD";
  s.autoRates = true;
  const to = "2024-03-04";
  const r = analysisRange(s, "1", to, { from: to, to }, to)!;
  const add = (type: Tx["type"], amount: number, date: string, rate = 0) => {
    const t: Tx = {
      id: uid(),
      type,
      amount,
      date,
      currency: rate ? "EUR" : "RSD",
      category: d.cats.find((c) => c.type === "out")!.id,
      account: uid(),
      notes: "",
      tags: "",
      auto: null,
      method: 0,
      created: 1,
      description: "Example",
      fx: snapshot(d, date),
    };
    t.fx!.rates.RSD = rate * 1000000;
    d.transactions.push(t);
    return t;
  };
  assert.equal(comparison(d, r), null);
  add("in", 1000000, "2024-02-01");
  add("move", 999999, "2024-02-02");
  const eur = add("out", 1000, "2024-02-03", 117);
  add("out", 1000, "2024-02-04", 118);
  add("out", 1000, "2024-02-05", 125);
  const p = comparison(d, r);
  assert.ok(p && !p.incomplete);
  assert.equal(p.list.length, 3);
  assert.deepEqual(p.amounts, {
    income: 1000000,
    expense: 235000,
    net: 765000,
    rate: 76.5,
  });
  assert.equal(p.categories.get(eur.category!)!.value, 235000);
  assert.equal(aggregate(d, d.transactions)[0].value, 360000);
  eur.fx!.rates.RSD = 0;
  assert.deepEqual(comparison(d, r), { incomplete: true });
  assert.equal(totals(s, [eur]).rate, null);
});
