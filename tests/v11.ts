import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import Dexie from "dexie";
import {
  initial,
  uid,
  type Tx,
  type Account,
  type Asset,
  type Rule,
} from "../src/model";
import {
  accountBalance,
  balanceHistory,
  cashSummary,
  migrate,
  normalize,
  portfolio,
  position,
  report,
  snapshot,
} from "../src/ledger";
import { convert, generate, totals, spent, rows } from "../src/finance";
import { db, commit, migrationBackup, restore } from "../src/db";
import { encryptBackup, decryptBackup } from "../src/security";
function fixture() {
  const d = normalize(initial()),
    a = d.accounts[0],
    out = d.cats.find((x) => x.type === "out")!;
  const tx: Tx = {
    id: uid(),
    type: "out",
    amount: 1000,
    currency: "EUR",
    category: out.id,
    description: "",
    notes: "",
    tags: "",
    method: 0,
    date: "2024-01-01",
    created: 1,
    auto: null,
    account: a.id,
    fx: snapshot(d, "2024-01-01"),
  };
  return { d, a, tx };
}
test("legacy backup migration preserves ID, hierarchy, signs, original values and frozen estimate", () => {
  const { d, tx } = fixture();
  const { accounts, assets, rateHistory, ...old } = d;
  void accounts;
  void assets;
  void rateHistory;
  const { account, fx, ...t } = tx;
  void account;
  void fx;
  const v1 = {
    ...old,
    version: 1,
    transactions: [{ ...t, currency: "USD", amount: 12000 }],
  };
  v1.settings.rates.USD = 1200000;
  const migrated = migrate(v1);
  assert.equal(migrated.transactions[0].id, tx.id);
  assert.deepEqual(migrated.cats, d.cats);
  assert.equal(migrated.transactions[0].fx?.source, "legacy-estimate");
  assert.equal(
    migrated.accounts.find((x) => x.id === migrated.transactions[0].account)
      ?.currency,
    "USD",
  );
  migrated.settings.rates.USD = 2400000;
  assert.equal(totals(migrated.settings, migrated.transactions).expense, 10000);
  assert.deepEqual(restore(JSON.stringify(migrated)), migrated);
});
test("actual existing Dexie v2 migration checkpoints unmodified v1 before atomic write", async () => {
  const { d, tx } = fixture();
  const { account, fx, ...legacyTx } = tx;
  void account;
  void fx;
  const prev = new Dexie("personal-finance");
  prev.version(2).stores({
    cats: "id,type,parent,order",
    transactions: "id,date,category,type,auto",
    budgets: "id,month,category",
    rules: "id,next",
    goals: "id,deadline",
    meta: "id",
  });
  await prev.open();
  await prev
    .table("meta")
    .put({ id: "state", settings: d.settings, revision: "legacy" });
  await prev.table("cats").bulkPut(d.cats);
  await prev.table("transactions").put(legacyTx);
  prev.close();
  const migrated = await commit("");
  assert.equal(migrated.data.version, 2);
  assert.equal(migrated.data.transactions[0].id, tx.id);
  assert.deepEqual(
    ((await migrationBackup()) as { transactions: unknown[] }).transactions,
    [legacyTx],
  );
  await commit(migrated.revision, () => restore(JSON.stringify(migrated.data)));
  assert.ok(await migrationBackup("before-restore"));
  db.close();
  await db.open();
  assert.equal((await commit("")).data.transactions.length, 1);
  await db.delete();
});
test("missing foreign rate is explicit, then manual override remains historical", () => {
  const { d, tx } = fixture();
  tx.currency = "USD";
  tx.account = undefined;
  tx.fx = snapshot(d, tx.date);
  d.transactions = [tx];
  normalize(d);
  assert.ok(Number.isNaN(totals(d.settings, d.transactions).expense));
  tx.fx.rates.USD = 1250000;
  tx.fx.source = "manual";
  assert.equal(convert(d.settings, tx), 800);
  d.settings.rates.USD = 1500000;
  assert.equal(convert(d.settings, tx), 800);
});
test("transfer is one event, updates both original currency balances, never income or expense", () => {
  const { d, a, tx } = fixture();
  a.opening = 10000;
  const b: Account = {
    ...a,
    id: uid(),
    currency: "RSD",
    name: "RSD",
    opening: 0,
    default: false,
  };
  d.accounts.push(b);
  d.transactions.push({
    ...tx,
    type: "move",
    category: null,
    transfer: { to: b.id, received: 117000 },
  });
  assert.equal(accountBalance(d, a), 9000);
  assert.equal(accountBalance(d, b), 117000);
  assert.deepEqual(totals(d.settings, d.transactions), {
    income: 0,
    expense: 0,
    net: 0,
    rate: null,
  });
  assert.equal(spent(d, d.transactions, null), 0);
  assert.equal(balanceHistory(d, b, "2024-01-01").at(-1)?.balance, 117000);
  assert.throws(() =>
    migrate({
      ...d,
      transactions: [
        { ...d.transactions[0], transfer: { to: a.id, received: 1000 } },
      ],
    }),
  );
});
test("recurring rate snapshots and duplicate protection even stale next date", () => {
  const { d, tx } = fixture();
  const r: Rule = {
    ...tx,
    id: uid(),
    start: tx.date,
    next: tx.date,
    end: tx.date,
    last: "",
    active: true,
    unit: "month",
    step: 1,
  };
  const { date, created, auto, fx, ...rule } = r as Rule & Tx;
  void date;
  void created;
  void auto;
  void fx;
  d.rules = [rule];
  generate(d, "2024-01-01");
  assert.equal(d.transactions.length, 1);
  d.rules[0].next = tx.date;
  d.rules[0].active = true;
  generate(d, "2024-01-01");
  assert.equal(d.transactions.length, 1);
});
test("portfolio purchase/sale affects cash atomically, not spending; unrealized and realized reconcile", () => {
  const { d, a } = fixture();
  a.opening = 100000;
  const fx = snapshot(d, "2024-01-01");
  const asset: Asset = {
    id: uid(),
    name: "Test",
    type: "ETF",
    quantity: 200000000,
    price: 100000000,
    fees: 100,
    date: "2024-01-01",
    currency: "EUR",
    fx,
    account: a.id,
    vals: [],
    sales: [],
  };
  d.assets.push(asset);
  assert.ok(Number.isNaN(portfolio(d).value));
  assert.equal(accountBalance(d, a), 79900);
  asset.vals = [{ date: "2024-02-01", price: 120000000, fx }];
  asset.sales = [
    {
      id: uid(),
      date: "2024-02-02",
      quantity: 100000000,
      price: 120000000,
      fees: 100,
      fx,
      account: a.id,
    },
  ];
  const p = portfolio(d);
  assert.equal(p.invested, 10050);
  assert.equal(p.value, 12000);
  assert.equal(p.realized, 1850);
  assert.equal(accountBalance(d, a), 91800);
  for (const point of balanceHistory(d, a))
    assert.equal(point.balance, accountBalance(d, a, point.date));
  assert.equal(totals(d.settings, []).expense, 0);
  assert.equal(cashSummary(d).netWorth, 103800);
  assert.equal(position(asset, "2024-01-02")?.remaining, 200000000);
  assert.throws(() =>
    migrate({
      ...d,
      assets: [
        { ...asset, sales: [{ ...asset.sales[0], quantity: 300000000 }] },
      ],
    }),
  );
});
test("goal allocation reduces unallocated cash only, forecast uses actual transactions", () => {
  const { d, a, tx } = fixture();
  a.opening = 10000;
  d.transactions = [tx];
  d.goals = [
    {
      id: uid(),
      name: "Goal",
      icon: "",
      target: 5000,
      current: 3000,
      currency: "EUR",
      deadline: "2024-02-01",
      description: "",
      opened: "2024-01-01",
    },
  ];
  const c = cashSummary(d);
  assert.equal(c.cash, 9000);
  assert.equal(c.available, 6000);
  assert.equal(c.netWorth, 9000);
  const r = report(d, "2024-01", "2024-01-10");
  assert.equal(r.actual.expense, 1000);
  assert.equal(r.forecastExpense, 3100);
  assert.equal(r.prev, null);
  assert.equal(rows(d, "2024-01").length, 1);
});
test("authenticated encrypted backup rejects wrong password, tampering; randomized salt and IV", async () => {
  const { d } = fixture(),
    json = JSON.stringify(d),
    pw = "long-test-password";
  const a = await encryptBackup(json, pw),
    b = await encryptBackup(json, pw);
  assert.notEqual(a, b);
  assert.equal(await decryptBackup(a, pw), json);
  await assert.rejects(decryptBackup(a, "wrong-password"));
  const obj = JSON.parse(a);
  obj.payload = (obj.payload[0] === "A" ? "B" : "A") + obj.payload.slice(1);
  await assert.rejects(decryptBackup(JSON.stringify(obj), pw));
});
test("daily balances reconcile with point-in-time ledger for unsorted and same-day entries", () => {
  const { d, a, tx } = fixture();
  a.opened = "2024-01-01";
  a.opening = 200;
  d.transactions = [
    tx,
    { ...tx, id: uid(), date: "2024-01-03" },
    { ...tx, id: uid(), type: "in", amount: 900 },
  ];
  for (const end of ["2023-12-31", "2024-01-01", "2024-01-04"]) {
    const history = balanceHistory(d, a, end);
    assert.equal(history.length, end < a.opened ? 0 : end === a.opened ? 1 : 3);
    for (const point of history)
      assert.equal(point.balance, accountBalance(d, a, point.date));
  }
  a.type = "credit";
  assert.equal(cashSummary(d).creditDebt, 900);
});
