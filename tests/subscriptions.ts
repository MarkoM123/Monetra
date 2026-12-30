import test from "node:test";
import assert from "node:assert/strict";
import { schema, uid, type Tx } from "../src/model";
import { generate } from "../src/finance";
import { emptyData, defaultAccount, accountBalance } from "../src/ledger";
import { recurring, obligations } from "../src/planning";
import { projectedRules, subscriptionTotals } from "../src/subscriptions";

function setup() {
  const d = emptyData(),
    a = defaultAccount(d, "EUR");
  const charge = (
    date: string,
    description = "Netflix",
    amount = 2000,
  ): Tx => ({
    id: uid(),
    date,
    description,
    amount,
    type: "out",
    account: a.id,
    currency: "EUR",
    method: 1,
    tags: "",
    notes: "",
    created: Date.parse(date),
    auto: null,
    category: d.cats.find((c) => c.name === "Netflix")!.id,
  });
  return { d, a, charge };
}
test("three charges produce one suggestion and corrected or removed debits update the projection without posting", () => {
  const { d, a, charge } = setup();
  d.transactions = [
    charge("2026-01-31"),
    charge("2026-02-28", "NETFLIX.COM"),
    charge("2026-03-31", "Netflix * 7785"),
  ];
  const original = structuredClone(d);
  const suggestions = recurring(d, "2026-04-01");
  assert.deepEqual(d, original);
  assert.equal(suggestions.length, 1);
  d.rules.push({ ...suggestions[0], id: uid() });
  assert.equal(recurring(d, "2026-04-01").length, 0);
  const debit = charge("2026-04-30", "Netflix Amsterdam", 2200);
  d.transactions.push(debit);
  const copy = schema.parse(JSON.parse(JSON.stringify(d)));
  const [r] = projectedRules(copy, "2026-04-30");
  assert.equal(r.charge?.id, debit.id);
  assert.equal(r.previous, 2000);
  assert.equal(r.amount, 2200);
  assert.equal(r.next, "2026-05-31");
  assert.equal(recurring(copy, "2026-04-30").length, 0);
  assert.deepEqual(
    obligations(copy, "2026-04-30", "2026-06-01").map((e) => e.date),
    ["2026-05-31"],
  );
  const balance = accountBalance(copy, a, "2026-05-31");
  generate(copy, "2027-05-31");
  assert.equal(copy.transactions.length, 4);
  assert.equal(accountBalance(copy, a, "2026-05-31"), balance);
  copy.transactions[3].amount = 2100;
  assert.equal(projectedRules(copy, "2026-04-30")[0].amount, 2100);
  copy.transactions.pop();
  assert.equal(projectedRules(copy, "2026-04-30")[0].amount, 2000);
});
test("quarterly, weekly and annual cadence, variable monthly amount and cancelled costs", () => {
  for (const [dates, unit, step] of [
    [["2026-01-01", "2026-01-08", "2026-01-15"], "week", 1],
    [["2026-01-01", "2026-04-02", "2026-07-01"], "month", 3],
    [["2026-01-01", "2026-02-01", "2026-03-01"], "month", 1],
    [["2025-01-01", "2026-01-01"], "year", 1],
  ] as const) {
    const { d, charge } = setup();
    d.transactions = dates.map((date, i) =>
      charge(date, "Netflix", unit === "year" ? 12000 : i === 2 ? 2200 : 2000),
    );
    const [r] = recurring(d, dates.at(-1)!);
    assert.equal(r.unit, unit);
    assert.equal(r.step, step);
    if (unit === "year")
      assert.deepEqual(subscriptionTotals([r]), [
        { currency: "EUR", monthly: 1000, annual: 12000 },
      ]);
    for (const subscription of ["paused", "cancelled", "declined"] as const) {
      d.rules = [{ ...r, id: uid(), active: false, subscription }];
      assert.deepEqual(subscriptionTotals(d.rules), []);
      assert.deepEqual(recurring(d, dates.at(-1)!), []);
      assert.deepEqual(obligations(d, dates.at(-1)!), []);
    }
  }
});
test("ordinary shops, inconsistent periods and separate accounts never combine", () => {
  const { d, charge } = setup();
  for (const name of ["Maxi", "МАКСИ", "Lidl", "Supermarket"]) {
    d.transactions = ["01", "02", "03"].map((m) =>
      charge("2026-" + m + "-01", name),
    );
    assert.deepEqual(recurring(d, "2026-03-02"), []);
  }
  d.transactions = [
    charge("2026-01-01"),
    charge("2026-02-19"),
    charge("2026-03-01"),
  ];
  assert.deepEqual(recurring(d, "2026-03-02"), []);
  d.transactions[1] = charge("2026-02-01");
  d.transactions[1].account = uid();
  assert.deepEqual(recurring(d, "2026-03-02"), []);
});
