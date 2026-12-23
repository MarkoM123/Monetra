import test from "node:test";
import assert from "node:assert/strict";
import {
  accountBalance,
  defaultAccount,
  emptyData,
  migrate,
} from "../src/ledger";
import { uid } from "../src/model";
import { book, ingest, options, previewMessage } from "../src/inbox";
import { readAvailable, balanceChecks } from "../src/reconcile";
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
