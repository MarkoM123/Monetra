import test from "node:test";
import assert from "node:assert/strict";
import { createElement as el } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Context, format } from "../src/ui";
import { initial, uid } from "../src/model";
import { today } from "../src/finance";
import { Entry } from "../src/editors";
import { Portfolio } from "../src/wealth";
import {
  snapshot,
  defaultAccount,
  unusedDefault,
  accountBalance,
  openingForBalance,
  paymentMethod,
  migrate,
} from "../src/ledger";

function fixture() {
  const d = initial(),
    s = d.settings;
  s.lang = "sr";
  const value = {
    ...format(s),
    d,
    s,
    m: "2000-01",
    open: () => {},
    go: () => {},
    save: async () => false,
  };
  return {
    d,
    render: (child: ReturnType<typeof el>) =>
      renderToStaticMarkup(el(Context.Provider, { value }, child)),
  };
}
test("Simple expense keeps manual settings out of the main form", () => {
  const { render } = fixture();
  const html = render(el(Entry, { kind: "tx" }));
  assert.doesNotMatch(html, /fx-override/);
  const names = [
    'name="amount"',
    'name="category"',
    'name="description"',
    'name="account"',
    "Dodatne opcije",
    'name="frequency"',
  ];
  for (let i = 1; i < names.length; i++)
    assert.ok(html.indexOf(names[i]) > html.indexOf(names[i - 1]));
  assert.match(
    render(el(Entry, { kind: "rule" })),
    new RegExp(
      'name="date"[^>]*min="' +
        today() +
        '"|min="' +
        today() +
        '"[^>]*name="date"',
    ),
  );
});
test("Portfolio distinguishes empty holdings from a missing price", () => {
  const { render, d } = fixture();
  assert.match(render(el(Portfolio)), /Dodaj prvu kupovinu/);
  d.assets.push({
    id: "sample",
    name: "Test",
    type: "gold",
    quantity: 100000000,
    price: 5000000,
    currency: d.settings.currency,
    date: today(),
    account: null,
    fx: snapshot(d, today()),
    fees: 0,
    vals: [],
    sales: [],
  });
  const html = render(el(Portfolio));
  assert.match(html, /Zlato/);
  assert.match(html, /Unesi cenu/);
  assert.match(html, /Detalji i istorija/);
});

test("Payment requires a named account and hides unused placeholders", () => {
  const { d, render } = fixture();
  const blank = defaultAccount(d, "EUR");
  assert.ok(unusedDefault(d, blank));
  for (const name of ["Kartica 1", "Kartica 2", "Gotovina"])
    d.accounts.push({
      ...blank,
      name,
      id: uid(),
      type: name === "Gotovina" ? "cash" : "checking",
      default: false,
    });
  const html = render(el(Entry, { kind: "tx" }));
  const select =
    html.match(/<select[^>]*name="account"[^>]*>.*?<\/select>/s)?.[0] || "";
  assert.match(select, /required/);
  assert.match(select, /Kartica 1.*Kartica 2.*Gotovina/);
  assert.doesNotMatch(select, /Glavni/);
  assert.match(select, /<option value="" selected/);
});

test("Card and cash balances stay separate across edits, correction and restore", () => {
  const { d } = fixture();
  const first = defaultAccount(d, "EUR");
  first.name = "Kartica 1";
  first.opening = 100000;
  const second = {
    ...first,
    id: uid(),
    name: "Kartica 2",
    default: false,
    opening: 200000,
  };
  const cash = {
    ...second,
    id: uid(),
    name: "Gotovina",
    type: "cash" as const,
    opening: 30000,
  };
  d.accounts.push(second, cash);
  const balances = (data = d) =>
    data.accounts.map((a) => accountBalance(data, a));
  const expense = (a: typeof first, amount: number) => ({
    id: uid(),
    type: "out" as const,
    amount,
    currency: a.currency,
    date: today(),
    category: d.cats.find((x) => x.name === "Hrana")!.id,
    account: a.id,
    method: paymentMethod(a),
    auto: null,
    description: "",
    notes: "",
    tags: "",
    created: 1,
    fx: snapshot(d, today()),
  });
  d.transactions.push(expense(first, 2000), expense(cash, 1000));
  assert.deepEqual(balances(), [98000, 200000, 29000]);
  assert.deepEqual(
    d.transactions.map((t) => t.method),
    [1, 0],
  );
  d.transactions[0] = expense(second, 2000);
  assert.deepEqual(balances(), [100000, 198000, 29000]);
  second.opening = openingForBalance(d, second, 189000);
  assert.deepEqual(
    balances(migrate(structuredClone(d))),
    [100000, 189000, 29000],
  );
  assert.equal(d.transactions.length, 2);
});
