import test from "node:test";
import assert from "node:assert/strict";
import {
  accountBalance,
  snapshot,
  defaultAccount,
  emptyData,
  migrate,
} from "../src/ledger";
import { schema, uid } from "../src/model";
import { book, ingest, options, previewMessage } from "../src/inbox";
import {
  confirmDifference,
  undoCorrection,
  readAvailable,
  balanceChecks,
  pendingBalanceChecks,
} from "../src/reconcile";
import { overview } from "../src/overview";
import { totals } from "../src/finance";
const source = "sms:messages:Demo";
const time = new Date().setHours(10, 0, 0, 0);
const text =
  "Karticom ****1234 iznos 338 RSD Maxi Novi Beograd trenutno raspoloživo 48.500,00 RSD";
const raw = (s = text, offset = 0) => ({
  text: s,
  source,
  id: uid(),
  key: "thread",
  time: time + offset,
});
function setup() {
  const d = emptyData(),
    a = defaultAccount(d, "RSD"),
    b = options(d);
  a.opening = 5033800;
  b.mappings.push({ source, last: "1234", account: a.id });
  b.auto = true;
  return { d, a, b };
}
test("Explicit balance, independent currency, negative, zero and ambiguous formats", () => {
  for (const [s, amount] of [
    ["Raspoloživo stanje: 0,00 DIN", 0],
    ["raspolozivo RSD -1.230,50", -123050],
    ["stanje na računu je 48,500.00 RSD.", 4850000],
    ["Trenutno raspolozivo: 1500 RSD", 150000],
  ] as const)
    assert.deepEqual(readAvailable(s), { currency: "RSD", amount });
  for (const s of [
    "Stanje 12.000 RSD",
    "Stanje 12",
    "Stanje 12 EUR 15 RSD",
    "Stanje 12 EUR, stanje 13 RSD",
    "Stanje USD 3 EUR",
    "Iznos 150 RSD",
    "Raspoloživo 1,2.34 RSD",
  ])
    assert.equal(readAvailable(s), undefined, s);
});
test("Compare after posting and report 1500 RSD less without adding a transaction", () => {
  const { d, a } = setup();
  assert.equal(previewMessage(d, source, text)?.available?.amount, 4850000);
  assert.equal(balanceChecks(d).length, 0);
  const e = ingest(d, raw())!;
  assert.equal(e.state, "automatic");
  const c = balanceChecks(d)[0];
  assert.deepEqual(
    [c.ledger, c.bank, c.difference, c.alert],
    [5000000, 4850000, -150000, true],
  );
  assert.equal(accountBalance(d, a), 5000000);
  assert.equal(d.transactions.length, 1);
  assert.equal(
    totals({ ...d.settings, currency: "RSD" }, d.transactions).expense,
    33800,
  );
  e.available!.reviewedDifference = c.difference;
  assert.equal(balanceChecks(migrate(structuredClone(d)))[0].alert, false);
  a.opening -= 150000;
  assert.equal(balanceChecks(d)[0].difference, 0);
});
test("Latest trusted SMS wins even on out-of-order delivery; later transactions cannot change the comparison", () => {
  const { d } = setup();
  ingest(d, raw());
  d.transactions.push({
    ...d.transactions[0],
    id: uid(),
    created: time + 100,
    amount: 50000,
  });
  assert.equal(balanceChecks(d)[0].ledger, 5000000);
  ingest(d, raw("Kartica ****1234. Raspoloživo stanje: 49.500,00 RSD", 200));
  ingest(d, raw("Kartica ****1234. Stanje 75 RSD", 50));
  const c = balanceChecks(d)[0];
  assert.deepEqual([c.difference, c.alert, c.recent.length], [0, false, 2]);
});
test("Skip incorrect account, unconfirmed, mismatched, credit, failed and ambiguous messages", () => {
  for (const t of [
    text.replace("1234", "4321"),
    "Odbijeno " + text,
    text.replace("48.500,00 RSD", "300 EUR"),
    text.replace("Maxi", "Nepoznato"),
    "Rezervacija " + text,
    text.replace("48.500,00 RSD", "200"),
  ]) {
    const { d } = setup();
    ingest(d, raw(t));
    assert.deepEqual(balanceChecks(d), [], t);
  }
  const { d, a } = setup();
  a.type = "credit";
  ingest(d, raw());
  assert.deepEqual(balanceChecks(d), []);
});
test("An unlabeled account outflow waits for manual confirmation and uses the selected account", () => {
  const { d, a } = setup();
  const e = ingest(
    d,
    raw(
      "Evidentiran je odliv sa računa u iznosu od 1500 RSD. Raspoloživo stanje 48.838,00 RSD",
    ),
  )!;
  assert.equal(balanceChecks(d).length, 0);
  book(d, e, {
    id: uid(),
    date: e.date,
    account: a.id,
    amount: 150000,
    currency: "RSD",
    type: "out",
    auto: null,
    method: 3,
    category: d.cats.find((c) => c.name === "Hrana")!.id,
    description: "Kupovina",
    created: time + 5000,
    notes: "",
    tags: "",
  });
  assert.equal(balanceChecks(d)[0].difference, 0);
});

test("Confirmed incoming own-account transfer reconciles the destination, not the source", () => {
  const { d, a } = setup();
  const dest = {
    ...a,
    id: uid(),
    name: "Destination",
    opening: 500000,
    default: false,
  };
  d.accounts.push(dest);
  const event = ingest(d, {
    ...raw(
      "Na tvoj tekuci racun je uplaceno 2,000.00 RSD. Trenutno raspolozivo stanje je: 6,800.00 RSD.",
    ),
    source: "sms:direct:Yettel.Bank",
  })!;
  assert.equal(event.state, "review");
  const t = {
    id: uid(),
    type: "move" as const,
    account: a.id,
    amount: 200000,
    currency: "RSD" as const,
    date: event.date,
    created: Date.now(),
    category: null,
    description: "Transfer",
    method: 3,
    tags: "",
    notes: "",
    auto: null,
    fx: snapshot(d, event.date),
    transfer: { to: dest.id, received: 200000 },
  };
  book(d, event, t);
  assert.equal(event.account, dest.id);
  const c = balanceChecks(d).find((x) => x.account.id === dest.id)!;
  assert.equal(c.bank, 680000);
  assert.equal(c.ledger, 700000);
  assert.equal(c.difference, -20000);
  assert.equal(c.alert, true);
});

test("Incoming Yettel transfer without card shows bank and ledger before confirmation; confirmed transfer resolves", () => {
  const { d, a } = setup();
  a.name = "Yettel";
  a.opening = 1000000;
  const receiver = "sms:direct:YettelBank";
  const event = ingest(d, {
    ...raw(
      "Na tvoj tekuci racun je uplaceno 2,000.00 RSD. Trenutno raspolozivo stanje je: 11,800.00 RSD.",
    ),
    source: receiver,
  })!;
  assert.equal(event.state, "review");
  assert.equal(d.transactions.length, 0);
  const pending = pendingBalanceChecks(d)[0];
  assert.equal(pending.account.id, a.id);
  assert.deepEqual(
    [pending.bank, pending.ledger, pending.difference],
    [1180000, 1000000, 180000],
  );
  assert.equal(balanceChecks(d).length, 0);
  const shown = overview(d).find((x) => x.a.id === a.id)!;
  assert.equal(shown.bank, 1180000);
  assert.equal(shown.difference, 180000);
  assert.equal(shown.pending, true);
  assert.equal(shown.alert, false);
  const other = {
    ...a,
    id: uid(),
    name: "Other",
    opening: 500000,
    default: false,
  };
  d.accounts.push(other);
  book(d, event, {
    id: uid(),
    type: "move",
    account: other.id,
    amount: 200000,
    currency: "RSD",
    date: event.date,
    created: Date.now(),
    category: null,
    description: "Own transfer",
    method: 3,
    tags: "",
    notes: "",
    auto: null,
    fx: snapshot(d, event.date),
    transfer: { to: a.id, received: 200000 },
  });
  assert.equal(pendingBalanceChecks(d).length, 0);
  assert.equal(balanceChecks(d)[0].difference, -20000);
});

test("Unknown card and multiple bank accounts do not silently assign reported balance", () => {
  const { d, a } = setup();
  a.name = "Yettel";
  d.accounts.push({ ...a, id: uid(), name: "Yettel Bank", default: false });
  const e = ingest(d, {
    ...raw(
      "Na tvoj tekuci racun je uplaceno 1,000.00 RSD. Trenutno raspolozivo stanje je: 9,000.00 RSD.",
    ),
    source: "sms:direct:YettelBank",
  })!;
  assert.equal(e.available?.amount, 900000);
  assert.equal(pendingBalanceChecks(d).length, 0);
  assert.equal(d.transactions.length, 0);
});
test("Two bank balances remain independent; confirm once with reason, no invented spending", () => {
  const { d, a } = setup();
  a.name = "Jetel banka";
  a.opening = 200000;
  const second = {
    ...a,
    id: uid(),
    default: false,
    name: "Poštanska",
    opening: 300000,
  };
  d.accounts.push(second);
  const r = ingest(d, {
    ...raw("Trenutno raspolozivo: 1.234,56 RSD 0,00 EUR ."),
    source: "sms:direct:Yettel.Bank",
  })!;
  ingest(d, { ...raw("Raspolozivo: 3456 RSD"), source: "sms:direct:POSTED" });
  assert.equal(pendingBalanceChecks(d).length, 2);
  const apply = (reason: string) =>
    confirmDifference(d, r.id, a.id, 123456, 200000, reason);
  assert.throws(() => apply(" "));
  apply("Početno stanje");
  assert.throws(() => apply("ponovo"));
  assert.equal(accountBalance(d, a), 123456);
  assert.equal(accountBalance(d, second), 300000);
  assert.equal(d.transactions.length, 0);
  assert.equal(a.checks?.[0].reason, "Početno stanje");
  assert.equal(balanceChecks(d)[0].difference, 0);
  assert.equal(pendingBalanceChecks(d).length, 1);
});
test("Unlinked Yettel card suggests only a unique named bank and does not auto-post", () => {
  const { d, a } = setup();
  a.name = "Yettel Bank";
  ingest(d, {
    ...raw(
      "Karticom ****6521 iznos 338 RSD Maxi trenutno raspolozivo 7400 RSD",
    ),
    source: "sms:direct:Yettel.Bank",
  });
  assert.equal(pendingBalanceChecks(d)[0].account.id, a.id);
  assert.equal(d.transactions.length, 0);
});

test("BPŠ card receipts keep grouped purchase and balance separate, ATM stays a transfer", () => {
  for (const n of ["1.500", "1.500,00", "1\u00a0500", "1500.00", "1500,00"]) {
    const { d, a, b } = setup();
    const source = "sms:direct:POSTED";
    b.mappings.push({ source, last: "1234", account: a.id });
    const receipt = (shop: string) => ({
      ...raw("Plaćeno kart.br. ****1234 / 23 - " + shop +
        " / Beograd / RSD " + n + " / Raspoloživo: RSD 48.838"),
      source,
    });
    const item = ingest(d, receipt("Maxi"))!;
    assert.equal(item.state, "automatic", n);
    assert.equal(item.amount, 150000);
    assert.equal(item.available?.amount, 4883800);
    assert.equal(balanceChecks(d)[0].difference, 0);
    assert.equal(ingest(d, receipt("ATM"))!.type, "withdrawal");
    assert.equal(d.transactions.length, 1);
    assert.equal(ingest(d, receipt("Maxi"))!.state, "duplicate");
  }
});
test("A late push after a balance adjustment must go to review", () => {
  const { d, a } = setup();
  const e = ingest(d, raw("Karticom ****1234 trenutno raspoloživo 50.000,00 RSD"))!;
  confirmDifference(d, e.id, a.id, 5000000, 5033800, "Checked");
  assert.equal(ingest(d, raw(text.replace("48.500", "50.000"), 1000))?.state, "duplicate");
  assert.equal(d.transactions.length, 0);
  assert.equal(accountBalance(d, a), 5000000);
});
test("A different balance step is not treated as a replay of the correction", () => {
  const { d, a } = setup();
  const e = ingest(d, raw("Karticom ****1234 trenutno raspoloživo 50.000,00 RSD"))!;
  confirmDifference(d, e.id, a.id, 5000000, 5033800, "Checked");
  assert.equal(ingest(d, raw(text.replace("48.500", "49.662"), 1000))?.state, "automatic");
  assert.equal(accountBalance(d, a), 4966200);
});

test("Undo is durable and idempotent, reopens a receipt and never fabricates spending", () => {
  const {d, a} = setup();
  const e = ingest(d, raw("Karticom ****1234 trenutno raspoloživo 50.000,00 RSD"))!;
  confirmDifference(d, e.id, a.id, 5000000, 5033800, "Correction");
  const id = a.checks![0].id;
  assert.throws(() => undoCorrection(d, a.id, uid()));
  assert.throws(() => undoCorrection(d, uid(), id));
  undoCorrection(d, a.id, id);
  assert.throws(() => undoCorrection(d, a.id, id));
  assert.equal(d.transactions.length, 0);
  assert.equal(accountBalance(d, a), 5033800);
  assert.equal(e.state, "review");
  const saved = schema.parse(JSON.parse(JSON.stringify(d)));
  const check = saved.accounts[0].checks![0];
  assert.ok(check.revertedAt);
  assert.equal(check.action, "reverted");
  assert.equal(check.reason, "Correction");
  assert.equal(overview(saved)[0].difference, -33800);
  confirmDifference(saved, e.id, a.id, 5000000, 5033800, "Reviewed");
  assert.equal(saved.accounts[0].checks?.length, 2);
  assert.equal(accountBalance(saved, saved.accounts[0]), 5000000);
  assert.equal(saved.transactions.length, 0);
});
test("Manual adjustment undo restores the discrepancy and refuses an obsolete check", () => {
  const {d,a} = setup();
  const at = Date.now();
  const check = {id:uid(), date:a.opened, action:"check" as const, at, bank:5000000, ledger:a.opening, reason:""};
  const c = {...check, id:uid(), action:"adjust" as const, at:at+1, reason:"Opening"};
  a.checks = [check, c, {...check, id:uid(), at:at+2}];
  assert.throws(() => undoCorrection(d, a.id, c.id));
  a.checks.pop();
  assert.equal(overview(d)[0].difference, 0);
  undoCorrection(d, a.id, c.id);
  assert.equal(overview(d)[0].difference, -33800);
  assert.equal(overview(d)[0].alert, true);
  assert.equal(d.transactions.length, 0);
});

test("Late Cyrillic credit following a confirmed positive adjustment is reviewed once, even without the original message", () => {
  const { d, a } = setup();
  const date = new Date(time);
  const day = [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  a.checks=[{id:uid(),date:day,at:time-1000,bank:a.opening+20000,ledger:a.opening,action:"adjust",reason:"Late salary"}];
  const receipt=ingest(d,raw("Уплата 200,00 РСД ****1234"))!;
  assert.equal(receipt.type,"deposit");
  assert.equal(receipt.amount,20000);
  assert.equal(receipt.state,"duplicate");
  assert.equal(d.transactions.length,0);
  assert.equal(accountBalance(d,a),a.opening+20000);
});
