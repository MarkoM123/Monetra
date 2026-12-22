import { type Data } from "./model";
import { accountBalance, snapshot, position } from "./ledger";
import { convert, today, sum } from "./finance";
type Point = NonNullable<Data["positions"]>[number];
export function measure(d: Data, date: string, confirmed = false): Point {
  if (date > today()) throw Error("Budući datum");
  const currency = d.settings.currency,
    fx = snapshot(d, date),
    lines: Point["lines"] = [];
  function add(
    name: string,
    unit: Point["currency"],
    amount: number,
    source: Point["lines"][number]["source"],
  ) {
    if (
      amount &&
      unit !== currency &&
      date !== today() &&
      !d.rateHistory.some((r) => r.date === date)
    )
      throw Error("Nedostaje istorijski kurs");
    const base = convert(d.settings, { currency: unit, amount, fx });
    if (!Number.isFinite(base)) throw Error("Nedostaje kurs");
    lines.push({ name, currency: unit, amount, base, source });
  }
  for (const a of d.accounts)
    if (a.opened <= date)
      add(
        a.name,
        a.currency,
        accountBalance(d, a, date),
        confirmed ? "confirmed" : "ledger",
      );
  for (const a of d.assets) {
    const p = position(a, date);
    if (!p) continue;
    if (p.value === null) throw Error("Nedostaje vrednost portfolija");
    add(a.name, a.currency, p.value, "valuation");
  }
  return {
    date,
    currency,
    fx,
    lines,
    assets: sum(lines.map((x) => Math.max(0, x.base))),
    debt: sum(lines.map((x) => Math.max(0, -x.base))),
  };
}
export function freeze(d: Data, date: string, confirmed = false) {
  if (d.positions?.some((p) => p.date === date))
    throw Error("Snimak već postoji");
  (d.positions ??= []).push(measure(d, date, confirmed));
}
