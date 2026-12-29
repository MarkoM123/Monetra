import test from "node:test";
import assert from "node:assert/strict";
import { schema, type Tx, uid } from "../src/model";
import { convert, totals } from "../src/finance";
import {
  defaultAccount,
  emptyData,
  snapshot,
  cashHistory,
} from "../src/ledger";
import { analysisRange, type RangeKind } from "../src/analysisRange";
import {
  cacheQuotes,
  applyCachedRates,
  enterRates,
  FrankfurterProvider,
  neededDates,
  parseNbs,
} from "../src/rates";

const day = "2024-02-29";
const sheet = [
  { date: day, base: "EUR", quote: "RSD", rate: 117.25 },
  { date: day, base: "EUR", quote: "USD", rate: 1.08 },
  { date: day, base: "EUR", quote: "CHF", rate: 0.96 },
  { date: day, base: "EUR", quote: "GBP", rate: 0.85 },
];
function fixture() {
  const d = emptyData();
  d.settings.currency = "RSD";
  d.settings.autoRates = true;
  const account = defaultAccount(d, "USD");
  const item: Tx = {
    id: uid(),
    type: "out",
    currency: "USD",
    amount: 10800,
    date: day,
    category: d.cats.find((c) => c.type === "out")!.id,
    account: account.id,
    notes: "",
    tags: "",
    auto: null,
    method: 0,
    created: 1,
    description: "Private",
    fx: snapshot(d, day),
  };
  d.transactions.push(item);
  return { d, item };
}

test("NBS rejects shifted dates, duplicates, wrong base, unsupported currencies and invalid rates", () => {
  const row = sheet[0];
  for (const invalid of [
    null,
    {},
    [],
    [row, row],
    [null],
    [{ ...row, date: "2024-02-28" }],
    [{ ...row, quote: "XXX" }],
    [{ ...row, base: "USD" }],
    ...[0, -1, 1e15, 0.0085, NaN, Infinity, "117"].map((rate) => [
      { ...row, rate },
    ]),
  ])
    assert.throws(() => parseNbs(day, invalid));
  for (const date of ["2023-02-29", "9999-01-01", "2024-02-29&other=secret"])
    assert.throws(() => parseNbs(date, [{ ...row, date }]));
});

test("Full rate bridge exposes only an ISO day and a nonce, ignoring stale replies", async () => {
  const fake = {
    monetraRate: undefined as Window["monetraRate"],
    RateBridge: {
      request(date: string, key: string) {
        assert.equal(arguments.length, 2);
        assert.equal(date, day);
        assert.match(key, /^[a-f0-9-]{36}$/);
        fake.monetraRate?.("old", "");
        fake.monetraRate?.(key, btoa(JSON.stringify(sheet)));
        return true;
      },
    },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: fake,
  });
  try {
    const provider = new FrankfurterProvider();
    assert.deepEqual((await provider.rates(day)).rates, {
      EUR: 1000000,
      RSD: 117250000,
      USD: 1080000,
      CHF: 960000,
      GBP: 850000,
    });
    assert.equal(fake.monetraRate, undefined);
    fake.RateBridge.request = () => false;
    await assert.rejects(provider.rates(day));
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
});

test("One missing date, partial response, offline completion and immutable posted values", () => {
  const { d, item } = fixture();
  d.transactions.push({ ...structuredClone(item), id: uid() });
  assert.deepEqual(neededDates(d), [[day, false]]);
  cacheQuotes(d, parseNbs(day, sheet.slice(0, 1)));
  assert.equal(applyCachedRates(d, day), 0);
  assert.ok(Number.isNaN(convert(d.settings, item)));
  cacheQuotes(d, parseNbs(day, sheet.slice(1)));
  assert.deepEqual(neededDates(d), [[day, true]]);
  assert.equal(applyCachedRates(d, day), 2);
  assert.equal(applyCachedRates(d, day), 0);
  assert.deepEqual(neededDates(d), []);
  assert.equal(convert(d.settings, item), 1172500);
  const before = structuredClone(d.transactions);
  enterRates(d, day, { RSD: "119" }, true);
  assert.equal(cacheQuotes(d, parseNbs(day, sheet)), false);
  assert.equal(snapshot(d, day).rates.RSD, 119000000);
  assert.deepEqual(snapshot(d, day).nbsQuotes, ["USD", "CHF", "GBP"]);
  assert.deepEqual(d.transactions, before);
  schema.parse(d);
});

test("Partial manual day wins and mixed transaction quotes need review", () => {
  const { d, item } = fixture();
  enterRates(d, day, { USD: "1.05" });
  item.fx = snapshot(d, day);
  cacheQuotes(d, parseNbs(day, sheet));
  assert.equal(d.rateHistory[0].rates.USD, 1050000);
  assert.equal(applyCachedRates(d, day), 0);
  assert.deepEqual(neededDates(d), []);
  assert.equal(item.fx.rates.RSD, 0);
  assert.equal(item.fx.rates.USD, 1050000);
});

test("Period bounds use inclusive local days and independent 31st payday cutoffs", () => {
  const s = { first: 1, pay: 31, noPay: false };
  const now = "2024-03-17";
  const custom = { from: "2024-02-28", to: day };
  const expected: [RangeKind, string, string][] = [
    ["day", now, now],
    ["week", "2024-03-11", now],
    ["1", "2024-03-01", now],
    ["3", "2024-01-01", now],
    ["6", "2023-10-01", now],
    ["12", "2023-04-01", now],
    ["pay", day, now],
    ["cycle", "2024-01-31", "2024-02-28"],
    ["custom", custom.from, custom.to],
  ];
  for (const [kind, from, to] of expected) {
    const r = analysisRange(s, kind, now, custom, now)!;
    assert.deepEqual([r.from, r.to], [from, to]);
  }
  assert.equal(
    analysisRange(s, "custom", now, { from: now, to: day }, now),
    null,
  );
  assert.equal(
    analysisRange(s, "custom", now, { from: "2023-02-29", to: day }, now),
    null,
  );
  assert.equal(
    analysisRange({ ...s, noPay: true }, "pay", now, custom, now),
    null,
  );
  const r = analysisRange({ ...s, first: 31 }, "1", "2024-02-28", custom, now)!;
  assert.deepEqual([r.from, r.to], ["2024-01-31", "2024-02-28"]);
});

test("Single 600 RSD expense and range-end balances agree across February", () => {
  const { d, item } = fixture();
  const account = defaultAccount(d, "RSD");
  account.opened = "2024-02-01";
  account.opening = 90000;
  Object.assign(item, { amount: 60000, account: account.id, currency: "RSD" });
  assert.equal(totals(d.settings, d.transactions).expense, 60000);
  const points = cashHistory(d, "2024-03", { from: day, to: "2024-03-01" });
  assert.deepEqual(points, [
    { date: day, balance: 30000 },
    { date: "2024-03-01", balance: 30000 },
  ]);
  schema.parse(d);
});

test("A non-zero included foreign balance requests today's sheet only until cached", () => {
  const { d, item } = fixture();
  const now = "2024-03-01";
  const fx = parseNbs(day, sheet);
  item.fx = fx;
  assert.deepEqual(neededDates(d, now, true), [[now, false]]);
  cacheQuotes(
    d,
    parseNbs(
      now,
      sheet.map((row) => ({ ...row, date: now })),
    ),
  );
  assert.deepEqual(neededDates(d, now, true), []);
  assert.deepEqual(item.fx, fx);
});
