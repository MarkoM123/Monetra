import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { schema, uid, type Tx } from "../src/model";
import {
  emptyData,
  defaultAccount,
  accountBalance,
  snapshot,
} from "../src/ledger";
import { commit, db } from "../src/db";
import { book, checkPosting, ingest, options } from "../src/inbox";
import { layout, recurring, runway, breakdown } from "../src/planning";
function fixture() {
  const d = emptyData(),
    a = defaultAccount(d, "RSD");
  a.name = "Demo";
  a.opening = 1000000;
  d.settings.currency = "RSD";
  function tx(date: string): Tx {
    return {
      id: uid(),
      date,
      amount: 60000,
      type: "out",
      currency: "RSD",
      category: d.cats.find((x) => x.type === "out")!.id,
      description: "Test service",
      method: 1,
      notes: "",
      tags: "",
      account: a.id,
      created: Date.parse(date),
      auto: null,
    };
  }
  return { d, a, tx };
}
test("Yettel deposit confirmation, opening boundary, validation rollback and restart", async () => {
  const initial = await commit("");
  const state = await commit(initial.revision, (d) => {
    d.settings.currency = "RSD";
    const a = defaultAccount(d, "RSD");
    a.name = "Plata";
    a.opened = "2026-12-26";
    a.opening = 900000;
    ingest(d, {
      source: "sms:direct:Yettel.Bank",
      key: uid(),
      id: uid(),
      time: Date.parse("2026-12-26T12:00:00Z"),
      text: "Na tvoj tekuci racun je uplaceno 3,000.00 RSD. Trenutno raspolozivo stanje je: 12,000.00 RSD.",
    });
  });
  const a = state.data.accounts[0],
    cat = state.data.cats.find((c) => c.type === "in")!.id;
  await assert.rejects(
    commit(state.revision, (d) =>
      checkPosting(d, "in", "2026-12-25", a.id, "", cat),
    ),
    /početnog/,
  );
  assert.throws(
    () => checkPosting(state.data, "in", "2026-12-26", a.id, "", ""),
    /prihoda/,
  );
  await commit(state.revision, (d) => {
    const e = options(d).events[0];
    checkPosting(d, "in", e.date, a.id, "", cat);
    book(d, e, {
      id: uid(),
      date: e.date,
      currency: "RSD",
      amount: e.amount!,
      account: a.id,
      type: "in",
      auto: null,
      method: 3,
      notes: "",
      tags: "",
      description: e.merchant,
      category: cat,
      created: e.time,
      fx: snapshot(d, e.date),
    });
  });
  db.close();
  await db.open();
  const { data } = await commit("");
  assert.equal(data.transactions.length, 1);
  assert.equal(data.transactions[0].amount, 300000);
  assert.equal(data.inbox!.events[0].posted, data.transactions[0].id);
  assert.equal(accountBalance(data, a, "2026-12-26"), 1200000);
});
test("one expense visible, transfer excluded and range respected", () => {
  const { d, tx } = fixture();
  d.transactions = [
    tx("2026-02-04"),
    tx("2026-03-02"),
    { ...tx("2026-02-04"), type: "move", category: null },
  ];
  const r = breakdown(d, "2026-02-01", "2026-02-28", "merchant");
  assert.equal(r.data.length, 1);
  assert.equal(r.data[0].value, 60000);
  assert.equal(r.net, -60000);
});
test("recurring suggestion requires three consistent months, no side effects or existing schedule", () => {
  const { d, tx } = fixture();
  d.transactions = ["2026-01-31", "2026-02-28", "2026-03-31"].map(tx);
  const [r] = recurring(d, "2026-04-01");
  assert.equal(r.next, "2026-04-30");
  assert.equal(d.rules.length, 0);
  d.rules.push({ ...r, id: uid() });
  assert.equal(recurring(d, "2026-04-01").length, 0);
  d.rules = [];
  d.transactions[1].amount *= 4;
  assert.equal(recurring(d, "2026-04-01").length, 0);
  d.transactions.pop();
  assert.equal(recurring(d, "2026-04-01").length, 0);
});
test("runway applies the tighter cap without subtracting the same bill twice", () => {
  const { d, tx } = fixture();
  d.settings.pay = 15;
  d.settings.noPay = false;
  d.settings.first = 1;
  d.settings.reserve = { currency: "RSD", amount: 100000 };
  d.budgets.push({
    id: uid(),
    month: "2026-06",
    amount: 800000,
    currency: "RSD",
    category: null,
  });
  const t = tx("2026-06-07");
  d.rules.push({
    type: "out",
    id: uid(),
    category: t.category,
    account: t.account,
    description: "Bill",
    amount: 100000,
    currency: "RSD",
    method: 3,
    notes: "",
    tags: "",
    step: 1,
    unit: "month",
    start: t.date,
    next: t.date,
    active: true,
    end: "",
    last: "",
  });
  const r = runway(d, "2026-06-05");
  assert.equal(r?.daily, 70000);
  assert.equal(runway(d, "2026-06-15")?.n, 0);
  d.settings.noPay = true;
  assert.equal(runway(d), undefined);
});
test("old layout defaults, restored ordering and new settings round trip", () => {
  const { d } = fixture();
  assert.deepEqual(layout(d).slice(0,3), ["alerts", "balance", "flow"]);
  d.settings.homeOrder = ["recent", "accounts"];
  d.settings.homeHidden = ["daily"];
  const copy = schema.parse(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(layout(copy).slice(0,5), ["alerts", "recent", "accounts", "balance", "flow"]);
  assert.deepEqual(copy.settings.homeHidden, ["daily"]);
});

import { owner } from "../src/planning";
import { totals } from "../src/finance";
test("family attribution survives backup, explicit override, shared and transfer excluded", () => {
  const { d, a, tx } = fixture();
  assert.equal(owner(d, tx("2026-12-01")), "shared");
  const first = uid(),
    second = uid();
  d.settings.members = [
    { id: first, name: "A" },
    { id: second, name: "B" },
  ];
  a.member = first;
  d.transactions = [tx("2026-12-02"), { ...tx("2026-12-03"), member: second }];
  const copy = schema.parse(JSON.parse(JSON.stringify(d)));
  const entries = [
    ...copy.transactions,
    { ...tx("2026-12-04"), type: "move" as const },
  ];
  assert.deepEqual(
    [first, second, "shared"].map(
      (id) =>
        totals(
          copy.settings,
          entries.filter((t) => owner(copy, t) === id),
        ).expense,
    ),
    [60000, 60000, 0],
  );
  assert.equal(totals(copy.settings, entries).expense, 120000);
  copy.settings.members = [];
  assert.equal(schema.safeParse(copy).success, false);
});

import { exchange } from "../src/family";
import { encryptBackup, decryptBackup } from "../src/security";
test("two household devices exchange only encrypted totals, converge after stale and repeated imports, reject other groups", async () => {
  function phone(name: string) {
    const { d, a, tx } = fixture(),
      id = uid();
    d.settings.members = [{ name, id }];
    a.member = id;
    d.transactions = [tx("2020-01-10")];
    return { d, id, tx };
  }
  const a = phone("A"),
    b = phone("B"),
    c = phone("C"),
    m = "2020-01",
    password = "synthetic only";
  const first = exchange(a.d, m, a.id);
  const raw = JSON.stringify(first);
  assert.ok(!raw.includes("Test service") && !raw.includes(a.d.accounts[0].id));
  const file = await encryptBackup(raw, password);
  await assert.rejects(decryptBackup(file, "invalid password"));
  const both = exchange(
    b.d,
    m,
    b.id,
    JSON.parse(await decryptBackup(file, password)),
  );
  assert.equal(both.people.length, 2);
  b.d.transactions.push(b.tx("2020-01-12"));
  const update = exchange(b.d, m, b.id);
  exchange(a.d, m, a.id, update);
  const latest = exchange(a.d, m, a.id, both);
  assert.equal(latest.people.length, 2);
  assert.equal(latest.people.find((p) => p.id === b.id)?.expense, 120000);
  assert.equal(a.d.transactions.length, 1);
  assert.throws(() => exchange(a.d, m, a.id, exchange(c.d, m, c.id)), /scope/);
  assert.throws(() => exchange(a.d, "2020-02", a.id, both), /scope/);
  schema.parse(a.d);
});
