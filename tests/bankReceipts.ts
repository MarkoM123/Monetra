import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import { ingest, options } from "../src/inbox";
import { detect } from "../src/detect";
import { commit, db } from "../src/db";
import { delivery, postBatch } from "../src/posting";
import { defaultAccount, emptyData, accountBalance } from "../src/ledger";
import { uid, schema } from "../src/model";
import { today } from "../src/finance";

const sms = "sms:direct:Yettel.Bank",
  push = "rs.yettelbank.app";
const posted = "sms:direct:POSTED";
const bps = "rs.asseco.android.ae.bps";
const noon = Date.parse(today() + "T12:00:00");
const date = today().split("-").reverse().join(".");
const raw = (source: string, text: string, dt = 0) => ({
  source,
  text,
  id: uid(),
  key: uid(),
  time: noon + dt,
});
const maxi =
  "Karticom ****1234 iznos 338 RSD Maxi Novi Beograd trenutno raspoloživo 48.500 RSD";
const titled =
  "Yettel Bank\nKarticom ****1234, iznos: 338,00 RSD, " +
  date +
  ", 214 - MAXI NOVI BEOGRAD . Trenutno raspoloživo: 48.500 RSD 0 EUR.";
const debit =
  "Evidentiran je odliv sa racuna [redacted] u iznosu od 1.500 dinara. Raspoloživo stanje 47.338 RSD";
const deposit =
  "Na tvoj tekući račun je uplaćeno 2.000,00 RSD. Trenutno raspoloživo stanje je: 50.838 RSD.";
function setup(source = sms, last = "1234") {
  const d = emptyData(),
    a = defaultAccount(d, "RSD"),
    box = options(d);
  a.opening = 4883800;
  box.auto = true;
  box.mappings.push({ source, last, account: a.id });
  return { d, a, box };
}

for (const first of [sms, push])
  test("Yettel paired channels once, first " + first, () => {
    const { d, a } = setup();
    const rows = [raw(sms, maxi), raw(push, titled)];
    if (first === push) rows.reverse();
    const one = ingest(d, rows[0])!,
      two = ingest(d, rows[1])!;
    assert.deepEqual(
      [
        one.type,
        one.amount,
        one.currency,
        one.merchant,
        one.date,
        one.account,
        one.available?.amount,
        one.state,
      ],
      ["card", 33800, "RSD", "Maxi", today(), a.id, 4850000, "automatic"],
    );
    assert.equal(two.related, one.posted);
    assert.equal(two.state, "duplicate");
    assert.deepEqual(
      delivery(d, rows[0]).noticeId,
      delivery(d, rows[1]).noticeId,
    );
    assert.equal(d.transactions.length, 1);
    assert.equal(accountBalance(d, a), 4850000);
    schema.parse(d);
  });
test("Two actual equal purchases with consecutive balances, then late first push", () => {
  const { d, a } = setup();
  const one = ingest(d, raw(sms, maxi))!;
  const two = ingest(d, raw(push, titled.replace("48.500", "48.162"), 1000))!;
  assert.equal(two.state, "automatic");
  const late = ingest(d, raw(push, titled, 2000))!;
  assert.equal(late.related, one.posted);
  assert.equal(d.transactions.length, 2);
  assert.equal(accountBalance(d, a), 4816200);
});
test("BPŠ multiline push, Cyrillic SMS, dinars and card suffix", () => {
  const { d, a } = setup(posted);
  const m =
    "Плаћено карт.бр. ****1234 / 12 - МАКСИ / НОВИ БЕОГРАД / РСД 1.500,50 / Расположиво: РСД 47.337,50";
  const one = ingest(d, raw(bps, "BPŠ\n" + m.replaceAll(" / ", "\n")))!;
  assert.deepEqual(
    [one.amount, one.available?.amount, one.last, one.merchant, one.state],
    [150050, 4733750, "1234", "Maxi", "automatic"],
  );
  assert.equal(ingest(d, raw(posted, m))?.state, "duplicate");
  assert.equal(accountBalance(d, a), 4733750);
});
test("Account credits and debits need opt-in, explicit account and exact bank delta", () => {
  for (const [source, body, type, expected] of [
    [sms, deposit, "in", 5083800],
    [posted, debit, "out", 4733800],
  ] as const) {
    for (const mode of [
      "allow",
      "default",
      "bad-balance",
      "multi",
      "unmapped",
    ]) {
      const { d, a, box } = setup(source, "");
      if (mode !== "default") box.autoAccount = true;
      if (mode === "bad-balance") a.opening++;
      if (mode === "multi")
        d.accounts.push({ ...a, id: uid(), name: "Second" });
      if (mode === "unmapped") box.mappings = [];
      const row = ingest(d, raw(source, body))!;
      assert.equal(row.state, mode === "allow" ? "automatic" : "review", mode);
      assert.equal(
        accountBalance(d, a),
        mode === "allow" ? expected : a.opening,
        mode,
      );
      if (mode === "allow") {
        assert.equal(d.transactions[0].type, type);
        assert.equal(ingest(d, raw(source, body, 2000))!.state, "duplicate");
        assert.equal(d.transactions.length, 1);
        schema.parse(d);
      }
    }
  }
});
test("Bank status or malformed, unknown, promotional or ambiguous input never changes balances", () => {
  for (const body of [
    "Trenutno raspoloživo: 48.500 RSD",
    "Stanje 5000 RSD",
    "Pokušaj u iznosu 200 RSD",
    "Karticom ****1234 iznos Maxi trenutno raspoloživo 48.500 RSD",
    "Neuspešna transakcija\n" + maxi,
    "Ponuda\n" + maxi,
    maxi + " Akcija",
    "PIN 0000 " + maxi,
    titled.replace(date, "31.02.2026"),
    titled.replace("338,00", "1,2.34"),
    maxi.replace("338 RSD", "338 USD"),
    maxi.replace("338 RSD", "338 RSD 500 RSD"),
    maxi.replace("Maxi", "bankomat"),
    maxi.replace("Maxi", "prenos"),
    maxi.replace("Maxi", "nepoznata radnja"),
    maxi.replace("48.500", "1,2.3"),
    "Odobren limit 5000 RSD",
  ]) {
    const { d, a, box } = setup();
    box.autoAccount = true;
    ingest(d, raw(push, body));
    assert.equal(d.transactions.length, 0, body);
    assert.equal(accountBalance(d, a), a.opening);
  }
});
test("Conflicting account links and lookalike sender never auto-post", () => {
  const { d, a, box } = setup();
  const other = { ...a, id: uid(), name: "Other" };
  d.accounts.push(other);
  box.mappings.push({ source: push, last: "1234", account: other.id });
  for (const source of [
    sms,
    push,
    "sms:direct:Yettel.BankX",
    "rs.yettelbank.app.fake",
  ])
    assert.equal(ingest(d, raw(source, maxi))?.account, undefined);
  assert.equal(d.transactions.length, 0);
});
test("Balance-only, account payout, ATM, transfer and dated Intesa remain distinct", () => {
  for (const [body, type] of [
    ["Isplata sa računa 2.000 RSD. Stanje 5000 RSD", "debit"],
    [
      "Podizanje gotovine na bankomatu 2.000 RSD. Stanje 5000 RSD",
      "withdrawal",
    ],
    ["Prenos između računa 2.000 RSD. Stanje 5000 RSD", "transfer"],
    ["Uplaćeno 2.000 RSD. Stanje 5000 RSD", "deposit"],
  ]) {
    const e = detect(raw(push, body));
    assert.deepEqual([e.type, e.amount], [type, 200000]);
  }
  const balance = detect(raw(push, "Trenutno raspoloživo: 2.000 RSD"));
  assert.ok("available" in balance);
  assert.deepEqual(
    [balance.type, balance.amount, balance.available?.amount],
    ["balance", undefined, 200000],
  );
  const receipt = detect(
    raw(
      "hr.asseco.android.intesa.isbd.bib",
      "Banca Intesa\nPOTROSNJA po kartici ****9876 Iznos 5,99 EUR Datum " +
        date +
        " Trgovac Spotify*TEST Stockholm SE Raspolozivo 19,88 EUR Br.odobR: [redacted]",
    ),
  );
  assert.ok("available" in receipt);
  assert.deepEqual(
    [
      receipt.type,
      receipt.last,
      receipt.date,
      receipt.amount,
      receipt.merchant,
      receipt.available?.amount,
      receipt.risk,
    ],
    ["card", "9876", today(), 599, "Spotify", 1988, false],
  );
});
test("Concurrent SMS and push delivery, retry and fresh database connection preserve exactly one debit", async () => {
  await db.delete();
  await db.open();
  const { d, a } = setup();
  const initial = await commit("");
  await commit(initial.revision, () => d);
  const rows = [raw(sms, maxi), raw(push, titled)];
  await Promise.all(rows.map((r) => postBatch([r])));
  await postBatch(rows);
  db.close();
  await db.open();
  const reopened = (await commit("")).data;
  assert.equal(reopened.transactions.length, 1);
  assert.equal(accountBalance(reopened, a), 4850000);
  assert.deepEqual(reopened.inbox!.events.map((e) => e.state).sort(), [
    "automatic",
    "duplicate",
  ]);
  assert.equal(await db.table("processed").count(), 2);
  db.close();
});
