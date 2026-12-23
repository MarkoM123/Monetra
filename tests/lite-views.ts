import test from "node:test";
import assert from "node:assert/strict";
import { createElement as el } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Context, format } from "../src/ui";
import { initial } from "../src/model";
import { today } from "../src/finance";
import { Entry } from "../src/editors";
import { Portfolio } from "../src/wealth";
import { snapshot } from "../src/ledger";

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
    'name="method"',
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
