import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, uid, validDate, type Tx, type Rule } from "../src/model";
import { commit, db, restore, validate } from "../src/db";
import {
  aggregate,
  at,
  convert,
  forecast,
  generate,
  parseMoney,
  period,
  rows,
  spent,
  totals,
} from "../src/finance";
import { normalize } from "../src/ledger";
import { csv } from "../src/export";
function fixture() {
  const d = initial(),
    food = d.cats.find((a) => a.name === "Hrana")!,
    sub = d.cats.find((a) => a.parent === food.id)!;
  const tx: Tx = {
    id: uid(),
    amount: 3000,
    currency: "EUR",
    category: sub.id,
    date: "2024-01-31",
    type: "out",
    method: 0,
    auto: null,
    created: 1,
    description: "",
    tags: "",
    notes: "",
  };
  const {
    id,
    type,
    category,
    currency,
    amount,
    method,
    description,
    tags,
    notes,
  } = tx;
  const r: Rule = {
    id: uid(),
    type,
    category,
    currency,
    amount,
    method,
    description,
    tags,
    notes,
    step: 1,
    start: tx.date,
    next: tx.date,
    end: "",
    active: true,
    unit: "month",
    last: "",
  };
  const salary: Tx = {
    ...tx,
    id: uid(),
    category: d.cats[0].id,
    type: "in",
    amount: 10000,
  };
  d.transactions.push(tx, salary);
  return { d, food, sub, tx, r, salary, id };
}
test("empty and zero income", () => {
  const { d, tx } = fixture();
  assert.deepEqual(totals(d.settings, []), {
    income: 0,
    expense: 0,
    net: 0,
    rate: null,
  });
  assert.equal(totals(d.settings, [tx]).rate, null);
  assert.equal(totals(d.settings, [tx]).net, -3000);
});
test("monthly net savings and transfer exclusion", () => {
  const { d, tx } = fixture();
  d.transactions.push({ ...tx, id: uid(), type: "move", category: null });
  assert.deepEqual(totals(d.settings, rows(d, "2024-01")), {
    income: 10000,
    expense: 3000,
    net: 7000,
    rate: 70,
  });
});
test("budgets use direct and nested expenses independently", () => {
  const { d, tx, sub, food } = fixture();
  d.transactions.push({ ...tx, id: uid(), category: food.id });
  assert.equal(spent(d, d.transactions, food.id), 6000);
  assert.equal(spent(d, d.transactions, sub.id), 3000);
  assert.equal(spent(d, d.transactions, null) / 5000, 1.2);
});
test("historical reports retain archived and renamed categories", () => {
  const { d, food } = fixture();
  food.archived = true;
  food.name = "Market";
  validate(d);
  assert.equal(aggregate(d, rows(d, "2024-01"))[0].value, 3000);
  assert.equal(aggregate(d, rows(d, "2024-01"))[0].cat.name, "Market");
  assert.equal(rows(d, "2024-02").length, 0);
});
test("invalid dates, negative amounts and missing or duplicate references rejected", () => {
  assert.equal(validDate("2023-02-29"), false);
  for (const edit of [
    { date: "2024-02-30" },
    { amount: -1 },
    { amount: 1e17 },
    { category: uid() },
  ]) {
    const { d, tx } = fixture();
    Object.assign(tx, edit);
    assert.throws(() => validate(d));
  }
  const { d, tx } = fixture();
  d.transactions.push(tx);
  assert.throws(() => validate(d));
});
test("minor units avoid binary drift and reject invalid inputs", () => {
  assert.equal(parseMoney("0,10") + parseMoney("0.2"), 30);
  assert.equal(parseMoney("999999999999.99"), 99999999999999);
  for (const s of ["0", "-1", "1.002", "Infinity", "1e5", "999999999999999999"])
    assert.throws(() => parseMoney(s));
});
test("cross currency rates and half-up rounding", () => {
  const { d, tx } = fixture();
  tx.currency = "USD";
  assert.ok(Number.isNaN(convert(d.settings, validate(d).transactions[0])));
  assert.throws(() => convert(d.settings, tx));
  d.settings.rates.USD = 1200000;
  assert.equal(convert(d.settings, tx), 2500);
  assert.equal(tx.amount, 3000);
  d.settings.rates.USD = 2000000;
  tx.amount = 1;
  assert.equal(convert(d.settings, tx), 1);
});
test("financial month boundaries", () => {
  assert.equal(period("2024-01-05", 15), "2023-12");
  assert.equal(period("2024-02-29", 31), "2024-02");
  assert.equal(at("2023-02", 31), "2023-02-28");
});
test("month-end recurring rule preserves anchor and cannot double-post", () => {
  const { d, r } = fixture();
  d.transactions = [];
  d.rules = [r];
  assert.equal(generate(d, "2024-03-31"), 3);
  assert.deepEqual(
    d.transactions.map((t) => t.date),
    ["2024-01-31", "2024-02-29", "2024-03-31"],
  );
  assert.equal(generate(d, "2024-03-31"), 0);
  d.transactions.pop();
  assert.equal(generate(d, "2024-03-31"), 0);
});
test("leap year annual recurrence", () => {
  const { d, r } = fixture();
  r.unit = "year";
  r.start = r.next = "2024-02-29";
  d.rules = [r];
  generate(d, "2028-02-29");
  assert.equal(d.transactions.at(-1)?.date, "2028-02-29");
});
test("pause, custom intervals, resume and inclusive end", () => {
  for (const [unit, n] of [
    ["day", 8],
    ["week", 2],
  ] as const) {
    const { d, r } = fixture();
    r.unit = unit;
    r.step = 2;
    r.end = "2024-02-14";
    r.active = false;
    d.rules = [r];
    assert.equal(generate(d, "2024-02-16"), 0);
    r.active = true;
    assert.equal(generate(d, "2024-02-16"), n);
    assert.equal(r.active, false);
  }
});
test("goal allocations do not alter totals", () => {
  const { d } = fixture();
  const v = totals(d.settings, d.transactions);
  d.goals.push({
    id: uid(),
    icon: "",
    name: "Test",
    description: "",
    target: 10000,
    current: 2000,
    currency: "EUR",
    opened: "2024-01-01",
    deadline: "2024-04-30",
  });
  assert.equal(
    forecast(2000, 10000, "2024-01-01", "2024-04-30", "2024-02-01").monthly,
    2667,
  );
  assert.deepEqual(totals(d.settings, d.transactions), v);
});
test("JSON round trip, unknown keys and CSV formula protection", () => {
  const { d, tx, r } = fixture();
  d.rules.push(r);
  tx.description = '=cmd("x")';
  normalize(d);
  assert.deepEqual(restore(JSON.stringify(d)), d);
  assert.throws(() => restore('{"__proto__":null}'));
  assert.throws(() => restore(JSON.stringify({ ...d, version: 999 })));
  assert.ok(csv(d, ["cash"]).includes("'=cmd"));
});
test("IndexedDB create income/expense, edit, stale revision, rollback, delete, double restore and reopen", async () => {
  const a = await commit("");
  const b = await commit(a.revision, (d) => {
    const { tx, salary } = fixture();
    d.transactions = [
      { ...tx, category: d.cats.find((a) => a.type === "out")!.id },
      { ...salary, category: d.cats.find((a) => a.type === "in")!.id },
    ];
    return d;
  });
  assert.equal(totals(b.data.settings, b.data.transactions).net, 7000);
  const c = await commit(b.revision, (d) => {
    d.transactions.find((t) => t.type === "out")!.amount = 4000;
    return d;
  });
  await assert.rejects(commit(b.revision, (d) => d));
  await assert.rejects(
    commit(c.revision, (d) => {
      d.cats = [];
      return d;
    }),
  );
  const e = await commit(c.revision, (d) => {
    d.transactions = d.transactions.filter((t) => t.type === "in");
    return d;
  });
  assert.equal(e.data.transactions.length, 1);
  const backup = JSON.stringify(c.data);
  const f = await commit(e.revision, () => restore(backup));
  await commit(f.revision, () => restore(backup));
  db.close();
  await db.open();
  const g = await commit("");
  assert.equal(g.data.transactions.length, 2);
  assert.equal(totals(g.data.settings, g.data.transactions).net, 6000);
});
