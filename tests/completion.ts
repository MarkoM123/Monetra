import { enterRates, completeConversion, missingRates } from "../src/rates";
import test from "node:test";
import assert from "node:assert/strict";
import { schema, uid, type Tx } from "../src/model";
import { emptyData, defaultAccount, accountBalance, snapshot } from "../src/ledger";
import { ingest, options, transferPair, confirmPair } from "../src/inbox";
import { exchange } from "../src/family";
import { replicate, prefixFor } from "../src/replica";
import { monthly } from "../src/monthly";
import { today, totals } from "../src/finance";
function fixture(name = "A") {
  const d = emptyData(),
    a = defaultAccount(d, "RSD"),
    id = uid();
  d.settings.members = [{ id, name }];
  d.settings.currency = "RSD";
  a.name = name;
  a.member = id;
  a.opening = 100000;
  function tx(date: string, amount = 100): Tx {
    return {
      id: uid(),
      date,
      amount,
      currency: "RSD",
      type: "out",
      category: d.cats.find((x) => x.type === "out")!.id,
      description: "Private",
      account: a.id,
      auto: null,
      method: 0,
      tags: "",
      notes: "",
      created: Date.now(),
    };
  }
  return { d, a, id, tx };
}
test("POSTED Cyrillic debit and Yettel deposit require one explicit paired transfer", () => {
  const { d, a } = fixture();
  const b = { ...a, id: uid(), name: "B", default: false };
  d.accounts.push(b);
  const from = "sms:direct:POSTED",
    to = "sms:direct:Yettel.Bank";
  options(d).mappings.push(
    { account: a.id, source: from, last: "" },
    { account: b.id, source: to, last: "" },
  );
  const raw = (source: string, text: string) => ({
    id: uid(),
    time: Date.now(),
    source,
    key: uid(),
    text,
  });
  assert.equal(ingest(d, raw(from, "Код 123456 за уплату 100 РСД")), undefined);
  const debit = ingest(
    d,
    raw(
      from,
      "Евидентиран је одлив са рачуна **** у износу од 100,00 РСД. Расположиво стање: 900,00 РСД.",
    ),
  )!;
  const credit = ingest(
    d,
    raw(
      to,
      "Na tvoj tekuci racun je uplaceno 100.00 RSD. Trenutno raspolozivo stanje je: 1,100.00 RSD.",
    ),
  )!;
  assert.equal(d.transactions.length, 0);
  assert.ok(transferPair(d, credit));
  const extra = { ...credit, id: uid() };
  options(d).events.push(extra);
  assert.equal(transferPair(d, debit), undefined);
  options(d).events.pop();
  confirmPair(d, debit.id, credit.id);
  assert.throws(() => confirmPair(d, credit.id, debit.id));
  assert.equal(accountBalance(d, a), 90000);
  assert.equal(accountBalance(d, b), 110000);
  assert.equal(totals(d.settings, d.transactions).expense, 0);
  assert.equal(debit.posted, credit.posted);
  schema.parse(d);
});
test("income and outgoing payment with equal amounts are not duplicates", () => {
  const { d, tx } = fixture();
  d.transactions = [tx(today(), 10000)];
  const e = ingest(d, {
    id: uid(),
    key: uid(),
    source: "sms:direct:YettelBank",
    time: Date.now(),
    text: "Na tvoj tekuci racun je uplaceno 100.00 RSD. Trenutno raspolozivo stanje je: 1,100.00 RSD.",
  });
  assert.equal(e?.state, "review");
});
test("closed statement, billing day, cumulative costs, change and budget", () => {
  const { d, tx } = fixture();
  d.settings.first = 15;
  d.transactions = [1, 2, 3].flatMap((i) => [
    tx("2025-12-2" + i),
    tx("2026-01-2" + i, 200),
  ]);
  d.budgets = [
    {
      id: uid(),
      amount: 500,
      currency: "RSD",
      month: "2026-01",
      category: null,
    },
  ];
  const r = monthly(d, "2026-02", "2026-02-20");
  assert.equal(r.expense, 600);
  assert.equal(r.previous?.expense, 300);
  assert.equal(r.changes[0].delta, 300);
  assert.equal(r.cumulative.at(-1), 600);
  assert.equal(r.budgets[0].left, -100);
});
test("encrypted folder converges, unchanged devices stay idle, invalid inputs leave local data intact", async () => {
  const a = fixture(),
    b = fixture("B"),
    m = "2025-10",
    password = "synthetic file test";
  a.d.transactions.push(a.tx(m + "-01", 400));
  const invite = exchange(a.d, m, a.id);
  exchange(b.d, m, b.id, invite);
  const prefix = prefixFor(invite.group, m);
  const x = await replicate(a.d, m, password, []);
  const file = [prefix + x.suffix + ".mtr", x.body!];
  a.d.settings.family = x.family;
  b.d.transactions.push(b.tx(m + "-12", 300));
  const y = await replicate(b.d, m, password, [file]);
  const other = [prefix + y.suffix + ".mtr", y.body!];
  const next = await replicate(a.d, m, password, [file, other]);
  assert.equal(next.body, null);
  assert.equal(next.family.reports[0].people.length, 2);
  a.d.settings.family = next.family;
  const stable = await replicate(a.d, m, password, [file, other]);
  assert.equal(stable.changed, false);
  assert.equal(stable.body, null);
  await assert.rejects(replicate(a.d, m, password, [["wrong", other[1]]]));
  await assert.rejects(replicate(a.d, m, "different password", [file]));
  assert.equal(a.d.transactions.length, 1);
  schema.parse(a.d);
});

import { report } from "../src/ledger";
test("a one-off spike is counted in full but does not repeat each week", () => {
  const { d, tx } = fixture();
  d.transactions = [1, 3, 5, 7, 9].map((i) =>
    tx("2025-01-0" + i, i === 9 ? 100000 : 100),
  );
  const r = report(d, "2025-01", "2025-01-10");
  assert.equal(r.actual.expense, 100400);
  assert.equal(r.forecastExpense, 101870);
});
test("fees are proposed with an expense category and never posted on their own", () => {
  const { d } = fixture();
  const e = ingest(d, {
    id: uid(),
    key: uid(),
    source: "sms:direct:POSTED",
    time: Date.now(),
    text: "Bankarska naknada 120,00 RSD. Raspolozivo stanje: 500,00 RSD.",
  });
  assert.equal(e?.type, "fee");
  assert.equal(e?.amount, 12000);
  assert.equal(
    d.cats.find((c) => c.id === e?.category)?.name,
    "Bankarske naknade",
  );
  assert.equal(d.transactions.length, 0);
});

import { historyRows, invalidRange } from "../src/history";
import { notices } from "../src/experience";
test("Pending SMS is searchable and deep linked but never enters the ledger totals", () => {
  const { d, a, tx } = fixture();
  const entry = tx(today(), 33000);
  d.transactions.push(entry);
  const source = "sms:direct:Yettel.Bank";
  options(d).mappings.push({ source, last: "", account: a.id });
  const e = ingest(d, {
    id: uid(),
    time: Date.now(),
    source,
    key: uid(),
    text: "Na tvoj tekuci racun je uplaceno 3,000.00 RSD. Trenutno raspolozivo stanje je: 3,500.00 RSD.",
  })!;
  const f = {
    status: "review",
    source: "SMS",
    account: a.id,
    min: "3000",
    max: "3000,00",
    type: "in",
    all: "1",
  };
  const result = historyRows(d, "", f);
  assert.deepEqual(
    result.pending.map((x) => x.id),
    [e.id],
  );
  assert.equal(
    notices(d, "ok", 30).find((x) => x.receipt === e.id)?.target,
    "inbox",
  );
  assert.equal(result.v.net, 0);
  assert.equal(historyRows(d, "", { all: "1" }).v.net, -33000);
  for (const change of [
    { source: "manual" },
    { type: "out" },
    { account: uid() },
    { min: "3000,01" },
    { max: "2999,99" },
  ])
    assert.equal(historyRows(d, "", { ...f, ...change }).pending.length, 0);
  assert.ok(invalidRange({ min: "10", max: "9" }));
  assert.ok(invalidRange({ from: "2026-12-01", to: "2026-01-01" }));
  assert.ok(invalidRange({ max: "3,000.00" }));
});
test("History search, daily totals and chronological order across 100 to 50000 rows", () => {
  const { d, tx } = fixture(),
    base = tx("2026-12-01");
  for (const count of [100, 1000, 10000, 50000]) {
    d.transactions = Array.from({ length: count }, (_, i) => ({
      ...base,
      id: String(i),
      created: i,
      date: i % 2 ? "2026-12-02" : "2026-12-01",
      description: i % 2 ? "Štednja" : "Shop",
    }));
    const start = performance.now();
    const result = historyRows(d, "2026-12", {
      group: "date",
      sort: "old",
      all: "1",
    });
    assert.equal(result.list.length, count);
    assert.equal(result.list[0].created, 0);
    assert.equal(result.daily.get("2026-12-02"), count * 50);
    assert.equal(
      historyRows(d, "", { all: "1", merchant: "stednja", source: "manual" })
        .list.length,
      count / 2,
    );
    console.info(
      count,
      "history rows, sort and search ms",
      Math.round(performance.now() - start),
    );
  }
});

import { divide, frequent, inverseEntry } from "../src/entry";
test("Manual split conserves the expense, rejects invalid shares, undo restores the original", () => {
  const { d, tx, a } = fixture(),
    original = tx(today(), 60000);
  d.transactions.push(original);
  const before = structuredClone(d);
  const other = d.cats.find(
    (c) => c.type === "out" && c.id !== original.category,
  )!;
  assert.throws(() => divide(d, original, other.id, 60000));
  assert.throws(() => divide(d, original, original.category!, 100));
  divide(d, original, other.id, 15000);
  schema.parse(d);
  assert.equal(accountBalance(d, a), accountBalance(before, a));
  assert.equal(totals(d.settings, d.transactions).expense, 60000);
  assert.equal(frequent(d, "out").length, 2);
  const restore = inverseEntry(before, d, before.transactions[0])!;
  restore(d);
  assert.deepEqual(d.transactions, before.transactions);
});

import { problems, recordIncidents, readIncidents, serviceNotices } from "../src/serviceHistory";
import { health } from "../src/experience";
test("Listener outages persist across restarts and recur only after recovery", () => {
  const v = {
    play: true, on: true, granted: true, smsGranted: true, smsOn: true,
    pushOn: true, pushGranted: true, connected: false, error: false, expired: false,
  };
  assert.equal(health(v), "partial");
  const active = problems(v);
  assert.deepEqual(active, ["listener"]);
  const first = recordIncidents([], active, 7, 1000);
  const restart = readIncidents(JSON.stringify(first));
  assert.equal(recordIncidents(restart, active, 7, 2000), restart);
  assert.equal(serviceNotices(restart, "en")[0].id, "s:listener:1000");
  const recovered = recordIncidents(restart, problems({ ...v, connected: true }), 7, 3000);
  assert.equal(recovered[0].end, 3000);
  const next = recordIncidents(recovered, active, 7, 4000);
  assert.equal(next.length, 2);
  assert.equal(recordIncidents(next, active, 7, 8 * 86400000).length, 1);
  const revoked = { ...v, smsLost: true, smsOn: false, smsGranted: false, connected: true };
  assert.equal(health(revoked), "partial");
  assert.deepEqual(problems(revoked), ["sms"]);
  assert.deepEqual(readIncidents("broken"), []);
});

import { selectExpense, sharedExpenses } from "../src/family";
import { familyPacket } from "../src/model";
test("Two phones exchange only selected items, revise without changing totals and withdraw without duplicate spending", async () => {
  const a = fixture("A"), b = fixture("B"), m = "2025-10", pwd = "synthetic-household";
  const purchase = a.tx(m + "-03", 45000);
  purchase.notes = "Private note";
  a.d.transactions.push(purchase, a.tx(m + "-04", 15000));
  const invite = exchange(a.d, m, a.id);
  assert.ok(!("items" in invite.people[0]));
  exchange(b.d, m, b.id, invite);
  const publish = async () => {
    const next = await replicate(a.d, m, pwd, files);
    assert.ok(next.body);
    a.d.settings.family = next.family;
    files = [[prefixFor(invite.group, m) + next.suffix + ".mtr", next.body]];
    b.d.settings.family = (await replicate(b.d, m, pwd, files)).family;
    const peer = b.d.settings.family.reports[0].people.find((p) => p.id === a.id)!;
    assert.equal(peer.expense, 60000);
    assert.equal(b.d.transactions.length, 0);
    assert.equal((await replicate(a.d, m, pwd, files)).body, null);
    return peer;
  };
  let files: string[][] = [];
  selectExpense(a.d, m, purchase.id, "food");
  const first = await publish();
  assert.equal(first.items?.length, 1);
  assert.equal(first.items?.[0].amount, 45000);
  for (const value of [purchase.id, purchase.description, purchase.notes, a.a.id])
    assert.ok(!JSON.stringify(first).includes(value));
  selectExpense(a.d, m, purchase.id, "home");
  const revised = await publish();
  assert.equal(revised.items?.[0].purpose, "home");
  assert.equal(revised.items?.[0].id, first.items?.[0].id);
  assert.ok(revised.revision > first.revision);
  const item = revised.items![0];
  assert.throws(() => familyPacket.parse({ ...invite, people: [{ ...revised, items: [item, item] }] }));
  assert.throws(() => familyPacket.parse({ ...invite, people: [{ ...revised, items: [{ ...item, amount: 60001 }] }] }));
  assert.throws(() => selectExpense(a.d, "2025-09", purchase.id, "kids"));
  assert.throws(() => selectExpense(b.d, m, purchase.id, "kids"));
  selectExpense(a.d, m, purchase.id);
  assert.equal((await publish()).items, undefined);
  assert.equal(sharedExpenses(a.d, m).length, 0);
  schema.parse(a.d);
  schema.parse(b.d);
});

import { balanceHistory, cashHistory, availableAt } from "../src/ledger";
test("Daily cash history agrees with as-of balances, including transfers, changes and missing FX", () => {
  const { d, a, tx } = fixture();
  d.settings.first = 28;
  a.opened = "2024-02-01";
  const b = { ...a, default: false, id: uid(), opening: 0, name: "Wallet" };
  d.accounts.push(b);
  d.transactions = [
    tx("2024-02-23", 2500),
    tx("2024-02-28", 60000),
    { ...tx("2024-02-29", 5000), type: "move", category: null, transfer: { to: b.id, received: 5000 } },
    { ...tx("2024-03-01", 4000), type: "in" },
  ];
  a.checks = [{ id: uid(), date: "2024-03-04", at: Date.now(), action: "adjust", reason: "Check", bank: 35000, ledger: 36500 }];
  for (const p of balanceHistory(d, a, "2024-03-27"))
    assert.equal(p.balance, accountBalance(d, a, p.date));
  const list = cashHistory(d, "2024-02");
  assert.equal(list.length, 29);
  assert.equal(list[0].balance, 37500);
  assert.equal(list[1].balance, 37500);
  for (const p of list) assert.equal(p.balance, availableAt(d, p.date));
  b.currency = "EUR";
  assert.equal(Number.isNaN(cashHistory(d, "2024-02")[1].balance), true);
});

import { breakdown, closedPayPeriod } from "../src/planning";
test("A single RSD 600 expense has a non-zero day, week, month and year without a fake savings rate", () => {
  const { d, tx } = fixture();
  d.transactions.push(tx("2024-02-29", 60000));
  for (const by of ["day", "week", "month", "year"]) {
    const result = breakdown(d, "2024-02-01", "2024-02-29", by);
    assert.equal(result.rate, null);
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].value, 60000);
  }
});

test("manual historical FX edits preserve other currencies and posted snapshots", () => {
  const { d, tx } = fixture();
  const date = "2024-02-29";
  enterRates(d, date, { RSD: "117,125005", CHF: "0.95" });
  const posted = { ...tx(date), fx: snapshot(d, date) };
  d.transactions.push(posted);
  assert.throws(() => enterRates(d, date, { RSD: "120" }));
  enterRates(d, date, { RSD: "118", CHF: "", USD: "1.123" }, true);
  assert.equal(d.rateHistory.length, 1);
  assert.deepEqual(snapshot(d, date).rates, {
    EUR: 1000000, RSD: 118000000, USD: 1123000, CHF: 950000, GBP: 0,
  });
  assert.equal(d.transactions[0].fx?.rates.RSD, 117125005);
  assert.equal(snapshot(d, "2024-03-01").source, "configured");
  schema.parse(d);
});
test("invalid dates, incomplete and out-of-range rate updates are atomic", () => {
  const { d } = fixture();
  const date = "2024-02-29";
  for (const bad of ["2024-02-30", "2025-02-29", "9999-01-01"])
    assert.throws(() => enterRates(d, bad, { USD: "1" }));
  assert.throws(() => enterRates(d, date, {}));
  enterRates(d, date, { USD: "1" });
  const before = structuredClone(d.rateHistory);
  for (const bad of ["0", "-1", "1.0000001", "1e3", "100001"])
    assert.throws(() => enterRates(d, date, { RSD: "119", USD: bad }, true));
  assert.deepEqual(d.rateHistory, before);
});

test("repair fills only missing conversion legs on the selected entry", () => {
  const { d, tx } = fixture();
  const date = "2024-08-17";
  const item = { ...tx(date), currency: "USD" as const, fx: snapshot(d, date) };
  item.fx.rates.USD = 1100000;
  const other = { ...structuredClone(item), id: uid() };
  d.transactions = [item, other];
  assert.deepEqual(missingRates(item, "RSD"), ["RSD"]);
  completeConversion(d, item.id, { RSD: "117", USD: "999" });
  assert.equal(item.fx.rates.RSD, 117000000);
  assert.equal(item.fx.rates.USD, 1100000);
  assert.equal(other.fx.rates.RSD, 0);
  assert.throws(() => completeConversion(d, item.id, { RSD: "118" }));
  assert.equal(item.fx.rates.RSD, 117000000);
  other.fx.rates.USD = 0;
  assert.throws(() => completeConversion(d, other.id, { RSD: "117" }));
  assert.equal(other.fx.rates.RSD, 0);
  assert.deepEqual(missingRates({ ...other, type: "move" }, "RSD"), []);
  assert.equal(d.rateHistory.length, 0);
});

import { latinText, searchKey } from "../src/serbian";
import { namedBankAccount, readAvailable } from "../src/reconcile";
import { sameBankSource } from "../src/detect";
test("Serbian alphabet and digraphs, mixed case and search-only merchant spellings", () => {
  assert.equal(latinText("Ђорђе Љиљана Његош Џем Чачак Ћуприја Шабац Жарково"),
    "Đorđe Ljiljana Njegoš Džem Čačak Ćuprija Šabac Žarkovo");
  assert.equal(searchKey("МАКСИ Јетел Идеја"), searchKey("Maxi Yettel IDEA"));
  assert.equal(searchKey("ЂУРИЋ"), searchKey("Djuric"));
  assert.equal(sameBankSource("sms:direct:ПОСТЕД","sms:direct:POSTED"),false);
  assert.equal(sameBankSource("sms:direct:Јетел","sms:direct:YettelBank"),false);
});
test("BPŠ Cyrillic and Latin push duplicates preserve purchase, currency and balance", () => {
  const { d, a } = fixture("Поштанска штедионица");
  const source = "sms:direct:POSTED";
  const time = Date.now();
  assert.equal(namedBankAccount(d, source, "RSD", today())?.id, a.id);
  const box = options(d);
  box.auto = true;
  for (const src of [source, "rs.asseco.android.ae.bps"])
    box.mappings.push({source:src, last:"3241", account:a.id});
  const e = ingest(d,{id:uid(),key:"s",source,time,
    text:"Плаћено карт.бр. ****3241 / 213 - МАКСИ 641 / НОВИ БЕОГРАД РС / РСД 1.500,50 / Расположиво: РСД 56.300,20"});
  assert.equal(e?.state,"automatic");
  assert.equal(e?.merchant,"Maxi");
  assert.equal(e?.amount,150050);
  assert.equal(e?.available?.amount,5630020);
  const extra = ingest(d,{id:uid(),key:"p",source:"rs.asseco.android.ae.bps",time:time+1,
    text:"Placeno kart.br. ****3241 / 213 - MAXI 641 / NOVI BEOGRAD RS / RSD 1500.50 / Raspolozivo: RSD 56300.20"});
  assert.equal(extra?.state,"duplicate");
  assert.equal(d.transactions.length,1);
  for(const q of ["макси","Maxi","поштанска","Postanska","супермаркет"])
    assert.equal(historyRows(d,"",{q,all:"1"}).list.length,1,q);
  assert.equal(a.name,"Поштанска штедионица");
});
test("Yettel mixed alphabets support protected previews, negative balances and Cyrillic rules", () => {
  const {d, a, tx} = fixture("Јетел банка");
  const source = "sms:direct:Yettel.Bank";
  assert.equal(namedBankAccount(d,source,"RSD",today())?.id,a.id);
  const raw = (text:string) => ({id:uid(),key:uid(),source,time:Date.now(),text});
  const card = "Картицом ****7777 износ 338 РСД Maxi Нови Београд тренутно raspoloživo 8300 RSD";
  for (const word of ["Шифра","ПИН","Код","ТоКеН","Једнократна лозинка"])
    assert.equal(ingest(d,raw(word+" 123456 "+card)),undefined);
  const b = options(d);
  b.mappings.push({ source, last:"7777", account:a.id });
  b.auto = true;
  const category = tx(today()).category!;
  b.rules.push({alias:"Макси Нови Београд",merchant:"Моја продавница",category});
  const e = ingest(d,raw(card));
  assert.equal(e?.merchant,"Моја продавница");
  assert.equal(e?.state,"automatic");
  assert.equal(e?.category,category);
  assert.equal(readAvailable("Расположиво стање је −50,30 РСД")?.amount,-5030);
  const incoming = ingest(d,raw("На твој текући рачун је уплаћено 3.000,00 РСД. Тренутно расположиво стање је: 11.300,00 РСД."));
  assert.equal(incoming?.type,"deposit");
  assert.equal(incoming?.amount,300000);
  assert.equal(incoming?.available?.amount,1130000);
  assert.equal(d.transactions.length,1);
});
test("receipt search and monthly merchant groups preserve custom names in either script", () => {
  const {d,tx}=fixture();
  const date=today();
  d.transactions.push({...tx(date),description:"Љиљан џез"}, {...tx(date),description:"Ljiljan džez"});
  for (const merchant of ["љиљан ЏЕЗ","Ljiljan Dzez","Љиљан džez"])
    assert.equal(historyRows(d,"",{all:"1",merchant}).list.length,2);
  assert.equal(breakdown(d,date,date,"merchant").data.length,1);
  assert.equal(d.transactions[0].description,"Љиљан џез");
});

test("Completed payday cycles remain adjacent for leap days, short months and year changes", () => {
  assert.deepEqual(closedPayPeriod("2024-03-31",31), {
    from:"2024-02-29", to:"2024-03-30", previousFrom:"2024-01-31", previousTo:"2024-02-28",
  });
  assert.deepEqual(closedPayPeriod("2026-01-14",15), {
    from:"2025-11-15",to:"2025-12-14", previousFrom:"2025-10-15",previousTo:"2025-11-14",
  });
  assert.equal(closedPayPeriod("2025-03-12",31).to,"2025-02-27");
});
test("Monthly insights require multiple days and group Serbian labels without rewriting them", () => {
  const {d,tx}=fixture();
  d.settings.first=1;
  const review=()=>monthly(d,"2024-03","2024-04-02");
  d.transactions.push({...tx("2024-03-02",60000),description:"Макси"});
  assert.equal(review().weekendShare, null);
  assert.equal(review().topLabel, null);
  d.transactions.push({...tx("2024-03-09",30000),description:"Maxi"});
  for (const date of ["04","05","06","07"])
    d.transactions.push({...tx("2024-03-"+date,2500),description:"Lidl"});
  assert.equal(review().weekendShare,90);
  assert.deepEqual(review().topLabel,{name:"Макси",value:90000,count:2});
  d.transactions.push({...tx("2024-03-11",80000),description:"Lidl"});
  assert.equal(review().weekendShare,null);
  assert.equal(review().topLabel,null);
});
