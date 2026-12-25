import { defaultAccount } from "../src/ledger";
import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyData,
  accountBalance,
  cashSummary,
  migrate,
  availableAt,
  snapshot,
} from "../src/ledger";
import { today, totals } from "../src/finance";
import { uid, type Tx } from "../src/model";
import { suggestedAccount, options, ingest } from "../src/inbox";
import { overview } from "../src/overview";
function fixture() {
  const d = emptyData(),
    a = defaultAccount(d, d.settings.currency);
  a.currency = d.settings.currency = "RSD";
  a.opening = 18000000;
  const b = { ...a, id: uid(), default: false, opening: 15500000 },
    cash = { ...b, id: uid(), type: "cash" as const, opening: 5000000 };
  d.accounts.push(b, cash);
  d.cards = ["1234", "9999"].map((last) => ({
    id: uid(),
    name: "Visa",
    bank: "Demo",
    account: a.id,
    last,
    kind: "debit" as const,
  }));
  return { d, a, b, cash };
}
test("Two cards share one account, cash withdrawal is neutral, corrections survive restore", () => {
  const { d, a, cash } = fixture();
  assert.equal(availableAt(d), 38500000);
  const t: Tx = {
    id: uid(),
    type: "move",
    date: today(),
    created: Date.now(),
    amount: 200000,
    account: a.id,
    transfer: { to: cash.id, received: 200000 },
    cardId: d.cards![0].id,
    category: null,
    currency: "RSD",
    description: "ATM",
    notes: "",
    method: 1,
    tags: "",
    auto: null,
    fx: snapshot(d, today()),
  };
  d.transactions.push(t);
  assert.equal(accountBalance(d, cash), 5200000);
  assert.equal(accountBalance(d, a), 17800000);
  assert.equal(availableAt(d), 38500000);
  assert.equal(totals(d.settings, d.transactions).net, 0);
  cash.checks = [
    {
      id: uid(),
      at: Date.now(),
      action: "adjust",
      date: today(),
      ledger: 5200000,
      bank: 5190000,
      reason: "count",
    },
  ];
  const restored = migrate(JSON.parse(JSON.stringify(d)));
  assert.equal(availableAt(restored), 38490000);
  assert.equal(totals(restored.settings, restored.transactions).expense, 0);
  assert.equal(restored.cards?.length, 2);
});
test("Credit, exclusions and missing FX cannot create available funds", () => {
  const { d, b } = fixture();
  b.type = "credit";
  b.opening = -150000;
  b.included = true;
  assert.equal(availableAt(d), 23000000);
  assert.equal(cashSummary(d).netWorth, 22850000);
  b.type = "foreign";
  b.currency = "EUR";
  assert.ok(Number.isNaN(availableAt(d)));
  b.included = false;
  assert.equal(availableAt(d), 23000000);
});
test("3500 RSD purchase detected twice, one posting, 2500 RSD shortfall, resolution without double posting", () => {
  const { d, a } = fixture(),
    b = options(d);
  b.auto = true;
  const time = Date.now(),
    text =
      "Karticom ****1234 iznos 3500 RSD Maxi Novi Beograd trenutno raspoloživo 174000 RSD";
  for (const source of ["sms:direct:Demo", "rs.yettelbank.app"]) {
    b.mappings.push({ source, account: a.id, last: "1234" });
    ingest(d, { source, text, id: uid(), key: uid(), time });
  }
  assert.equal(d.transactions.length, 1);
  assert.equal(accountBalance(d, a), 17650000);
  assert.equal(overview(d)[0].difference, -250000);
  assert.ok(overview(d)[0].alert);
  d.transactions.push({
    ...d.transactions[0],
    id: uid(),
    created: time,
    amount: 250000,
  });
  assert.equal(overview(d)[0].alert, false);
  assert.equal(accountBalance(d, a), 17400000);
});
test("Separate balance-only alert follows push duplicate and clears on a backdated missing entry", () => {
  const { d, a } = fixture(),
    b = options(d);
  b.auto = true;
  const time = Date.now(),
    text =
      "Karticom ****1234 iznos 3500 RSD Maxi trenutno raspolozivo 176500 RSD";
  for (const source of ["sms:direct:DemoBank", "rs.yettelbank.app"]) {
    b.mappings.push({ source, account: a.id, last: "1234" });
    ingest(d, { source, text, id: uid(), key: uid(), time });
  }
  assert.equal(overview(d)[0].difference, 0);
  ingest(d, {
    source: "sms:direct:DemoBank",
    text: "Kartica ****1234 raspolozivo stanje 174000 RSD",
    id: uid(),
    key: uid(),
    time: time + 2,
  });
  assert.equal(overview(d)[0].difference, -250000);
  assert.equal(d.transactions.length, 1);
  d.transactions.push({
    ...d.transactions[0],
    created: time + 2,
    id: uid(),
    amount: 250000,
  });
  assert.equal(overview(d)[0].alert, false);
});
test("Saved card conflict and same suffix across accounts require confirmation", () => {
  for (const collision of [true, false]) {
    const { d, a, b } = fixture(),
      box = options(d);
    box.auto = true;
    if (collision) d.cards!.push({ ...d.cards![0], id: uid(), account: b.id });
    const source = "sms:direct:Demo";
    box.mappings.push({
      source,
      last: "1234",
      account: collision ? a.id : b.id,
    });
    const e = ingest(d, {
      id: uid(),
      key: uid(),
      time: Date.now(),
      source,
      text: "Karticom ****1234 iznos 3500 RSD Maxi trenutno raspolozivo 174000 RSD",
    });
    assert.equal(e?.state, "review");
    assert.equal(e?.account, undefined);
    assert.equal(d.transactions.length, 0);
    assert.ok(overview(d).every((x) => !x.alert));
  }
});

test("No implicit account on first run or after upgrade, retain used defaults", () => {
  const d = emptyData();
  assert.equal(d.accounts.length, 0);
  const a = defaultAccount(d, "EUR");
  assert.equal(migrate(d).accounts.length, 0);
  a.opening = 120;
  assert.equal(migrate(d).accounts[0].id, a.id);
  a.opening = 0;
  options(d).mappings.push({ source: "bank", last: "1234", account: a.id });
  assert.equal(migrate(d).accounts[0].id, a.id);
});
test("A card suggests a review account only when unique, without posting", () => {
  const { d, a, b } = fixture();
  options(d).auto = true;
  const e = ingest(d, {
    source: "rs.yettelbank.app",
    id: uid(),
    key: uid(),
    time: Date.now(),
    text: "Karticom ****1234 iznos 338 RSD Maxi trenutno raspolozivo 7400 RSD",
  })!;
  assert.equal(suggestedAccount(d, e), a.id);
  assert.equal(e.account, undefined);
  assert.equal(d.transactions.length, 0);
  d.cards!.push({ ...d.cards![0], id: uid(), account: b.id });
  assert.equal(suggestedAccount(d, e), undefined);
});
