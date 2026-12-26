import { balanceChecks } from "../src/reconcile";
import test from "node:test";
import assert from "node:assert/strict";
import { emptyData, defaultAccount, accountBalance } from "../src/ledger";
import { options, ingest, previewMessage } from "../src/inbox";
import { uid, schema } from "../src/model";
const source = "sms:messages:ExampleBank";
const text =
  "Karticom ****1234 iznos 338 Maxi Novi Beograd trenutno raspolozivo 22.500,50 RSD";
const raw = (body = text) => ({
  source,
  text: body,
  time: Date.now(),
  id: uid(),
  key: "same conversation",
});
function setup() {
  const d = emptyData(),
    a = defaultAccount(d, "RSD");
  a.opening = 100000;
  const b = options(d);
  b.auto = true;
  b.mappings.push({ source, last: "1234", account: a.id });
  return { d, a, b };
}
test("SMS purchase separates balance and amount, maps account and category, dry run has no effect", () => {
  const { d, a, b } = setup();
  const original = structuredClone(d);
  assert.equal(previewMessage(d, source, text)?.state, "automatic");
  assert.deepEqual(d, original);
  const r = raw(),
    e = ingest(d, r)!;
  assert.equal(e.state, "automatic");
  assert.equal(e.amount, 33800);
  assert.equal(d.cats.find((c) => c.id === e.category)?.name, "Supermarket");
  assert.equal(e.merchant, "Maxi");
  assert.equal(accountBalance(d, a), 66200);
  ingest(d, r);
  assert.equal(b.events.length, 1);
  assert.equal(ingest(d, raw())?.state, "duplicate");
  assert.equal(
    ingest(
      d,
      raw(
        "Karticom ****1234 iznos 1.200,00 RSD NIS PETROL. Raspoloživo stanje 10.000 RSD",
      ),
    )?.state,
    "automatic",
  );
  assert.equal(schema.parse(d).transactions.length, 2);
});
test("Unspecified outgoing payment cannot auto-post or take balance as amount", () => {
  const { d } = setup();
  for (const t of [
    "Evidentiran je odliv sa racunaa u iznosu od 1500 raspolozivo stanje 30000 RSD",
    "Evidentiran je odliv sa računa u iznosu od 1.500,00 RSD. Trenutno raspoloživo 800 RSD",
  ]) {
    const e = ingest(d, raw(t))!;
    assert.equal(e.amount, 150000);
    assert.equal(e.type, "debit");
    assert.ok(["review", "unknown"].includes(e.state));
  }
  assert.equal(d.transactions.length, 0);
});
test("Reject secrets and defer unlinked, ambiguous and non-purchase alerts", () => {
  const { d, b } = setup();
  assert.equal(ingest(d, raw("OTP kod 123456 " + text)), undefined);
  assert.equal(b.events.length, 0);
  for (const t of [
    "Odbijena " + text,
    "Storno " + text,
    "Na čekanju " + text,
    "Bankomat " + text,
    "Prenos " + text,
    "Nije odobreno " + text,
    text.replace("1234", "5678"),
    text.replace("338", "338 EUR"),
    text.replace("338", "338 RSD 110 RSD"),
    text.replace("Maxi", "Nepoznati"),
    text.replace("****1234", "****1234 ****4321"),
    text.replace("338", "338,0.2"),
    "Stanje 15.000,00 RSD",
  ]) {
    assert.notEqual(ingest(d, raw(t))?.state, "automatic", t);
  }
  ingest(d, { ...raw(), source: "sms:messages:Other" });
  assert.equal(d.transactions.length, 0);
});
test("A second linked card posts to its own account and remembers a custom merchant", () => {
  const { d, a, b } = setup();
  const credit = {
    ...a,
    default: false,
    id: uid(),
    type: "credit" as const,
    opening: 0,
  };
  d.accounts.push(credit);
  b.mappings.push({ source, last: "9876", account: credit.id });
  const category = d.cats.find((c) => c.name === "Kafa")!.id;
  b.rules.push({ alias: "Kafe Munja", merchant: "Kafe Munja", category });
  const e = ingest(
    d,
    raw("Karticom ****9876 iznos 338 RSD Kafe Munja. Raspoloživo 300 RSD"),
  )!;
  assert.equal(e.state, "automatic");
  assert.equal(e.category, category);
  assert.equal(d.transactions[0].method, 2);
  assert.equal(accountBalance(d, credit), -33800);
  assert.equal(accountBalance(d, a), 100000);
});
test("No automatic entry before consent, with conflicting mappings or during a cash withdrawal", () => {
  const { d, b, a } = setup();
  b.auto = false;
  assert.equal(ingest(d, raw())?.state, "review");
  b.auto = true;
  assert.notEqual(
    ingest(
      d,
      raw("Podizanje gotovine na bankomatu karticom ****1234 iznos 5000 RSD."),
    )?.state,
    "automatic",
  );
  b.mappings.push({ source, last: "1234", account: a.id });
  assert.notEqual(ingest(d, raw())?.state, "automatic");
  assert.equal(d.transactions.length, 0);
});

test("Play direct new SMS uses explicit new sender mapping, not old notification mapping", () => {
  const { d, a, b } = setup();
  const source = "sms:direct:ExampleBank";
  assert.notEqual(ingest(d, { ...raw(), source })?.state, "automatic");
  assert.equal(d.transactions.length, 0);
  b.mappings.push({ source, last: "1234", account: a.id });
  const e = ingest(d, {
    ...raw("Karticom ****1234 iznos 72 RSD Maxi. Raspolozivo 300 RSD"),
    source,
  })!;
  assert.equal(e.state, "automatic");
  assert.equal(accountBalance(d, a), 92800);
  const debit = ingest(d, {
    ...raw(
      "Evidentiran je odliv sa racuna u iznosu od 1500 RSD raspolozivo stanje 30000 RSD",
    ),
    source: "sms:direct:Posted",
  })!;
  assert.equal(debit.type, "debit");
  assert.notEqual(debit.state, "automatic");
  assert.equal(d.transactions.length, 1);
});

test("BPŠ posted dinara debit becomes a review, never a card purchase", () => {
  for (const [body, amount] of [
    [
      "Evidentiran je odliv sa racuna ............ u iznosu od 700 dinara",
      70000,
    ],
    [
      "Evidentiran je odliv sa računa ****1234 u iznosu od 1.500,50 din. Raspoloživo stanje 2000 RSD",
      150050,
    ],
    [
      "Evidentiran je odliv sa racuna [redacted] u iznosu od 700 DINARA.",
      70000,
    ],
  ] as const) {
    const { d } = setup();
    const row = { ...raw(body), source: "sms:direct:posted" };
    const e = ingest(d, row)!;
    assert.equal(e.type, "debit");
    assert.equal(e.currency, "RSD");
    assert.equal(e.amount, amount);
    assert.equal(e.last, undefined);
    assert.equal(e.state, "review");
    assert.equal(ingest(d, row), undefined);
    assert.equal(schema.parse(d).transactions.length, 0);
  }
});

const postedSource = "sms:direct:POSTED";
const postedCard =
  "Placeno kart.br. 123456_0000 / 213 - MAXI 641 / NOVI BEOGRAD RS / RSD 329.96 / Raspolozivo: RSD 12,345.67";
test("POSTED card format: masked/native and raw preview, mapping, category, balance and dedup", () => {
  const { d, a, b } = setup();
  a.opening = 1300000;
  b.mappings.push({ source: postedSource, last: "0000", account: a.id });
  const row = {
    ...raw(postedCard.replace("123456_", "****")),
    source: postedSource,
  };
  const e = ingest(d, row)!;
  assert.equal(e.state, "automatic");
  assert.equal(e.type, "card");
  assert.equal(e.amount, 32996);
  assert.equal(e.last, "0000");
  assert.equal(e.merchant, "Maxi");
  assert.equal(e.available?.amount, 1234567);
  assert.equal(e.account, a.id);
  assert.equal(accountBalance(d, a), 1267004);
  assert.equal(ingest(d, row), undefined);
  assert.equal(
    ingest(d, { ...raw(postedCard), source: "rs.asseco.android.ae.bps" })
      ?.state,
    "duplicate",
  );
  assert.equal(d.transactions.length, 1);
  assert.equal(balanceChecks(d)[0].difference, -32437);
  assert.equal(balanceChecks(d)[0].alert, true);
  assert.equal(schema.parse(d).transactions.length, 1);
});
test("POSTED card format requires confirmed account and safe unambiguous receipt", () => {
  const { d, a, b } = setup();
  assert.equal(
    ingest(d, { ...raw(postedCard), source: postedSource })?.state,
    "review",
  );
  b.mappings.push({ source: postedSource, last: "0000", account: a.id });
  for (const body of [
    postedCard.replace("MAXI", "OTP"),
    postedCard.replace("MAXI", "BANKOMAT"),
    postedCard.replace("329.96", "329.96 EUR 50"),
    postedCard.replace("RSD 12,345.67", "EUR 12,345.67"),
    "Odbijeno " + postedCard,
  ]) {
    assert.notEqual(
      ingest(d, { ...raw(body), source: postedSource })?.state,
      "automatic",
    );
  }
  assert.equal(d.transactions.length, 0);
});

const ySource = "sms:direct:Yettel.Bank";
const yDeposit =
  "Na tvoj tekuci racun je uplaceno 2,500.00 RSD. Trenutno raspolozivo stanje je: 10,000.00 RSD.";
function yReceipt(time: number, card = "1111****9876") {
  const dt = new Date(time);
  const date = new Date(time - dt.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10)
    .split("-")
    .reverse()
    .join(".");
  return `Karticom ${card}, iznos: 1,234.56 RSD, ${date}, 214 - TEMPO 001 BEOGRAD . Trenutno raspolozivo: 8.765,44 RSD 0,00 EUR .`;
}
test("Yettel dotted sender: card, dated receipt, dual currencies and legacy mapping", () => {
  const { d, a, b } = setup();
  a.opening = 1000000;
  b.mappings.push({
    source: "sms:direct:YettelBank",
    last: "9876",
    account: a.id,
  });
  const r = { ...raw(), source: ySource };
  r.text = yReceipt(r.time, "****9876");
  const e = ingest(d, r)!;
  assert.equal(e.state, "automatic");
  assert.equal(e.last, "9876");
  assert.equal(e.merchant, "Tempo");
  assert.equal(e.amount, 123456);
  assert.deepEqual(e.available, { currency: "RSD", amount: 876544 });
  assert.equal(e.account, a.id);
  assert.equal(accountBalance(d, a), 876544);
  assert.equal(balanceChecks(d)[0].difference, 0);
  assert.equal(ingest(d, r), undefined);
  assert.equal(
    ingest(d, { ...r, id: uid(), source: "rs.yettelbank.app" })?.state,
    "duplicate",
  );
  assert.equal(d.transactions.length, 1);
  assert.equal(schema.parse(d).transactions.length, 1);
});
test("Yettel incoming transfer recognized and reviewed without inventing income or account", () => {
  const { d, b } = setup();
  const e = ingest(d, { ...raw(yDeposit), source: ySource })!;
  assert.equal(e.type, "deposit");
  assert.equal(e.state, "review");
  assert.equal(e.amount, 250000);
  assert.equal(e.available?.amount, 1000000);
  assert.equal(e.account, undefined);
  assert.equal(d.transactions.length, 0);
  assert.equal(b.events.length, 1);
});
test("Yettel ambiguous balances, unknown account, wrong date, and auth never auto-book", () => {
  const { d, a, b } = setup();
  const r = { ...raw(), source: ySource };
  const body = yReceipt(r.time);
  assert.equal(ingest(d, { ...r, text: body })?.state, "review");
  b.mappings.push({ source: ySource, last: "9876", account: a.id });
  for (const t of [
    body.replace("0,00 EUR", "0,00 RSD"),
    body.replace("8.765,44", "8.76.5"),
    body.replace("TEMPO", "BANKOMAT"),
    body.replace(/\d{2}\.\d{2}\.\d{4}/, "01.01.2000"),
    "OTP " + body,
  ]) {
    assert.notEqual(
      ingest(d, { ...r, id: uid(), text: t })?.state,
      "automatic",
    );
  }
  assert.equal(d.transactions.length, 0);
});

test("Intesa mixed currencies: preserve merchant, balance and actual ledger debit", () => {
  const { d, a, b } = setup();
  a.opening = 2000000;
  const source = "sms:direct:SyntheticIntesa";
  b.mappings.push({ source, last: "9876", account: a.id });
  const now = new Date();
  const date =
    [now.getDate(), now.getMonth() + 1]
      .map((n) => String(n).padStart(2, "0"))
      .join(".") +
    "." +
    now.getFullYear();
  const text = `POTROSNJA po kartici ****9876 Iznos 5,99 EUR Datum ${date} Trgovac Spotify*TEST Stockholm SE Raspolozivo 19.200,00 RSD br.odobr: [redacted]`;
  const e = ingest(d, { ...raw(text), source })!;
  assert.equal(e.amount, 599);
  assert.equal(e.currency, "EUR");
  assert.equal(e.merchant, "Spotify");
  assert.equal(e.available?.amount, 1920000);
  assert.equal(e.account, a.id);
  assert.equal(e.state, "review");
  assert.equal(d.transactions.length, 0);
});

test("POSTED sender aliases resolve a saved card rule without changing other sender identities", () => {
  const { d, a, b } = setup();
  b.mappings.push({ source: "sms:direct:PostEd", last: "0000", account: a.id });
  const event = ingest(d, {
    ...raw(postedCard.replace("123456_", "****")),
    source: "sms:direct:posted",
  })!;
  assert.equal(event.state, "automatic");
  assert.equal(event.account, a.id);
  assert.equal(d.transactions.length, 1);
  assert.equal(
    ingest(d, { ...raw(postedCard), source: postedSource })?.state,
    "duplicate",
  );
  assert.equal(d.transactions.length, 1);
});
test("BPŠ multiline account debit preserves grouped dinars, no card or automatic expense", () => {
  for (const [debit, expected] of [
    ["321,00", 32100],
    ["123.456,00", 12345600],
  ] as const) {
    const { d, a, b } = setup();
    b.mappings.push({ source: postedSource, last: "", account: a.id });
    const body =
      "Evidentiran je odliv sa racuna\n[redacted] u iznosu od " +
      debit +
      " RSD.\nRaspolozivo stanje:\n345.678,90 RSD.";
    const event = ingest(d, { ...raw(body), source: "sms:direct:posted" })!;
    assert.equal(event.account, a.id);
    assert.equal(event.type, "debit");
    assert.equal(event.amount, expected);
    assert.equal(event.available?.amount, 34567890);
    assert.equal(event.last, undefined);
    assert.equal(event.state, "review");
    assert.equal(d.transactions.length, 0);
    assert.equal(
      ingest(d, { ...raw("OTP " + body), source: postedSource }),
      undefined,
    );
  }
});
import { health, notices, sufficient } from "../src/experience";
test("listener failure never reports healthy with active SMS", () => {
  assert.equal(
    health({
      play: true,
      smsOn: true,
      smsGranted: true,
      pushOn: true,
      pushGranted: true,
      on: true,
      connected: false,
      granted: true,
      error: false,
      expired: false,
    }),
    "partial",
  );
});
test("two equal card charges with distinct balances; repeat delivery and bell", () => {
  const { d, a, b } = setup();
  b.mappings.push({ source: ySource, last: "9876", account: a.id });
  const r = { ...raw(), source: ySource, time: Date.now() - 2000 };
  r.text = yReceipt(r.time);
  assert.equal(ingest(d, r)?.state, "automatic");
  assert.equal(sufficient(d.transactions), false);
  const second = {
    ...r,
    id: uid(),
    time: r.time + 1000,
    text: r.text.replace("8.765,44", "7.530,88"),
  };
  assert.equal(ingest(d, second)?.state, "automatic");
  assert.equal(ingest(d, { ...second, id: uid() })?.state, "duplicate");
  assert.equal(notices(d, "ok", 30).filter((x) => x.tx).length, 2);
  assert.equal(d.transactions.length, 2);
});
test("POSTED Serbian grouped whole dinars", () => {
  const { d } = setup();
  const e = ingest(d, {
    ...raw(
      "Evidentiran je odliv sa racuna [redacted] u iznosu od 1.500 RSD. Raspolozivo stanje: 2.000 RSD.",
    ),
    source: postedSource,
  });
  assert.equal(e?.amount, 150000);
  assert.equal(e?.available?.amount, 200000);
  assert.equal(e?.state, "review");
});
