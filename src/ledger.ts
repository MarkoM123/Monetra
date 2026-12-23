import {
  initial,
  legacySchema,
  schema,
  uid,
  type Account,
  type Asset,
  type Data,
  type Fx,
  type Settings,
  type Tx,
  type Rule,
} from "./model";
import {
  today,
  convert,
  sum,
  rows,
  totals,
  at,
  shift,
  days,
  advance,
} from "./finance";
export function snapshot(
  d: Data,
  date: string,
  source: Fx["source"] = "configured",
): Fx {
  const exact = d.rateHistory.find((r) => r.date === date);
  return exact && source === "configured"
    ? structuredClone(exact)
    : { date, rates: { ...d.settings.rates }, source };
}
export function defaultAccount(
  d: Data,
  currency: Settings["currency"],
): Account {
  let acc = d.accounts.find(
    (a) => a.default && a.currency === currency && !a.archived,
  );
  if (!acc) {
    acc = {
      id: uid(),
      name: "Glavni / " + currency,
      type: "checking",
      currency,
      opening: 0,
      opened: "1000-01-01",
      created: today(),
      archived: false,
      default: true,
    };
    d.accounts.push(acc);
  }
  return acc;
}
// Legacy accounts are separated by currency. Historical moves lacked endpoints and remain neutral.
export function normalize(d: Data, legacy = false): Data {
  defaultAccount(d, d.settings.currency);
  for (const t of [...d.transactions, ...d.rules])
    if (t.type !== "move" && !t.account)
      t.account = defaultAccount(d, t.currency).id;
  for (const t of d.transactions)
    if (!t.fx)
      t.fx = snapshot(d, t.date, legacy ? "legacy-estimate" : "configured");
  return d;
}
export function migrate(raw: unknown): Data {
  if (
    typeof raw === "object" &&
    raw !== null &&
    "version" in raw &&
    raw.version === 1
  ) {
    const old = legacySchema.parse(raw);
    return schema.parse(
      normalize(
        { ...old, version: 2, accounts: [], assets: [], rateHistory: [] },
        true,
      ),
    );
  }
  const d = schema.parse(raw);
  for (const t of d.transactions)
    if (!t.fx)
      t.fx = {
        date: t.date,
        rates: { EUR: 1000000, RSD: 0, USD: 0, CHF: 0, GBP: 0 },
        source: "missing",
      };
  return schema.parse(normalize(d));
}
export const emptyData = () => normalize(initial());
export function accountBalance(d: Data, a: Account, asOf = today()) {
  let n = a.opened <= asOf ? a.opening : 0;
  const entries: number[] = [n];
  for (const t of d.transactions.filter((t) => t.date <= asOf)) {
    if (t.account === a.id) {
      if (t.type === "in") entries.push(t.amount);
      else if (t.type === "out" || t.transfer) entries.push(-t.amount);
    }
    if (t.transfer?.to === a.id) entries.push(t.transfer.received);
  }
  for (const asset of d.assets) {
    if (asset.account === a.id && asset.date <= asOf)
      entries.push(-cost(asset));
    for (const s of asset.sales)
      if (s.account === a.id && s.date <= asOf) entries.push(proceeds(s));
  }
  n = sum(entries);
  return n;
}
export function balanceHistory(d: Data, a: Account, asOf = today()) {
  if (asOf < a.opened) return [];
  const daily = new Map<string, bigint>([
    [asOf, 0n],
    [a.opened, BigInt(a.opening)],
  ]);
  function add(date: string, delta: number) {
    if (date > asOf) return;
    const key = date < a.opened ? a.opened : date;
    daily.set(key, (daily.get(key) ?? 0n) + BigInt(delta));
  }
  for (const t of d.transactions) {
    if (t.account === a.id)
      add(
        t.date,
        t.type === "in"
          ? t.amount
          : t.type === "out" || t.transfer
            ? -t.amount
            : 0,
      );
    if (t.transfer?.to === a.id) add(t.date, t.transfer.received);
  }
  for (const asset of d.assets) {
    if (asset.account === a.id && asset.date <= asOf)
      add(asset.date, -cost(asset));
    for (const sale of asset.sales)
      if (sale.account === a.id && sale.date <= asOf)
        add(sale.date, proceeds(sale));
  }
  let total = 0n;
  return [...daily.keys()].sort().map((date) => {
    total += daily.get(date)!;
    return { date, balance: sum([Number(total)]) };
  });
}
export const qtyScale = 100000000;
export const priceScale = 1000000;
export function product(qty: number, price: number) {
  const x = Number(
    (BigInt(qty) * BigInt(price) + 500000000000n) / 1000000000000n,
  );
  if (!Number.isSafeInteger(x)) throw Error("Value too large");
  return x;
}
export const cost = (a: Asset) => sum([product(a.quantity, a.price), a.fees]);
export const proceeds = (s: Asset["sales"][number]) =>
  sum([product(s.quantity, s.price), -s.fees]);
export function position(a: Asset, asOf = today()) {
  if (a.date > asOf) return null;
  const sales = a.sales
    .filter((s) => s.date <= asOf)
    .sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id));
  const totalSold = sum(sales.map((s) => s.quantity)),
    remaining = a.quantity - totalSold;
  // Allocate lot cost cumulatively so the last sale reconciles all rounding.
  let sold = 0,
    allocated = 0;
  const realized = sales.map((s) => {
    sold += s.quantity;
    const total = Number(
      (BigInt(cost(a)) * BigInt(sold) + BigInt(a.quantity) / 2n) /
        BigInt(a.quantity),
    );
    const basis = total - allocated;
    allocated = total;
    return { ...s, basis, net: proceeds(s) };
  });
  const latest = a.vals
    .filter((v) => v.date <= asOf)
    .sort((x, y) => y.date.localeCompare(x.date))[0];
  const value =
    remaining === 0 ? 0 : latest ? product(remaining, latest.price) : null;
  return {
    remaining,
    basis: cost(a) - allocated,
    initial: cost(a),
    realized,
    latest,
    value,
  };
}
export function portfolio(d: Data, asOf = today()) {
  let invested = 0,
    value = 0,
    realized = 0,
    missing = 0,
    investedMissing = 0,
    realizedMissing = 0;
  const holdings = d.assets.flatMap((a) => {
    const p = position(a, asOf);
    if (!p) return [];
    const base = convert(d.settings, {
      amount: p.basis,
      currency: a.currency,
      fx: a.fx,
    });
    const val =
      p.value === 0
        ? 0
        : p.value === null
          ? NaN
          : convert(d.settings, {
              amount: p.value,
              currency: a.currency,
              fx: p.latest.fx,
            });
    if (Number.isFinite(base)) invested += base;
    else investedMissing++;
    if (Number.isFinite(val)) value += val;
    else missing++;
    for (const s of p.realized) {
      const n =
        convert(d.settings, { currency: a.currency, amount: s.net, fx: s.fx }) -
        convert(d.settings, {
          currency: a.currency,
          amount: s.basis,
          fx: a.fx,
        });
      if (Number.isFinite(n)) realized += n;
      else realizedMissing++;
    }
    return [{ asset: a, ...p, base, val }];
  });
  return {
    holdings,
    invested: investedMissing ? NaN : invested,
    value: missing ? NaN : value,
    realized: realizedMissing ? NaN : realized,
    missing,
  };
}
export function cashSummary(d: Data) {
  const fx = snapshot(d, today());
  const values = d.accounts.map((a) => ({
    type: a.type,
    value: convert(d.settings, {
      currency: a.currency,
      amount: accountBalance(d, a),
      fx,
    }),
  }));
  const cash = sum(
    values
      .filter((a) => ["checking", "savings", "cash"].includes(a.type))
      .map((a) => a.value),
  );
  const creditDebt = sum(
    values.filter((a) => a.type === "credit").map((a) => Math.max(0, -a.value)),
  );
  const allocated = sum(
    d.goals.map((g) =>
      convert(d.settings, {
        currency: g.currency,
        amount: g.current,
        fx: snapshot(d, today()),
      }),
    ),
  );
  const accounts = sum(values.map((a) => a.value));
  const investments = sum(
    d.assets.map((a) => {
      const p = position(a, today());
      if (!p) return 0;
      return p.value === null
        ? NaN
        : convert(d.settings, {
            amount: p.value,
            currency: a.currency,
            fx: snapshot(d, today()),
          });
    }),
  );
  return {
    cash,
    investments,
    creditDebt,
    allocated,
    available: cash - allocated,
    netWorth: accounts + investments,
  };
}
export function inferClassification(d: Data, t: Tx | Rule) {
  if (t.classification) return t.classification;
  const cat = d.cats.find((c) => c.id === t.category),
    root = d.cats.find((c) => c.id === cat?.parent) || cat;
  const fixed = !!("auto" in t ? t.auto : true);
  return {
    frequency: fixed ? "fixed" : "variable",
    necessity: [
      "Stanovanje",
      "Hrana",
      "Prevoz",
      "Zdravlje",
      "Obaveze",
    ].includes(root?.name || "")
      ? "essential"
      : ["Lično", "Zabava", "Putovanja", "Pretplate"].includes(root?.name || "")
        ? "discretionary"
        : "unclassified",
  } as const;
}
export function report(d: Data, m: string, now = today()) {
  const entries = rows(d, m),
    past = entries.filter((t) => t.date <= now),
    start = at(m, d.settings.first),
    end = at(shift(m, 1), d.settings.first);
  const elapsed = Math.max(0, Math.min(days(start, end), days(start, now) + 1)),
    remaining = days(start, end) - elapsed;
  const out = past.filter((t) => t.type === "out"),
    values = out.map((t) => ({
      kind: inferClassification(d, t),
      value: convert(d.settings, t),
    }));
  const breakdown = (key: "frequency" | "necessity", v: string) =>
    sum(values.filter((a) => a.kind[key] === v).map((a) => a.value));
  const upcoming = d.rules
    .filter((r) => r.active && r.type === "out")
    .flatMap((r) => {
      const list: { rule: Rule; date: string; value: number }[] = [];
      let date = r.next,
        n = 0;
      while (date < end && (!r.end || date <= r.end) && n++ < 5000) {
        if (date > now && date >= start)
          list.push({
            rule: r,
            date,
            value: convert(d.settings, { ...r, fx: snapshot(d, date) }),
          });
        date = advance(r, date);
      }
      return list;
    });
  const actual = totals(d.settings, past);
  const expected = sum(upcoming.map((t) => t.value));
  const forecastExpense =
    elapsed && out.length
      ? actual.expense +
        Math.round(
          (sum(
            out
              .filter(
                (t) =>
                  !t.auto && inferClassification(d, t).frequency === "variable",
              )
              .map((t) => convert(d.settings, t)),
          ) /
            elapsed) *
            remaining,
        ) +
        expected
      : NaN;
  const upcomingIncome = d.rules
    .filter((r) => r.active && r.type === "in")
    .reduce((n, r) => {
      let date = r.next,
        i = 0;
      while (date < end && (!r.end || date <= r.end) && i++ < 5000) {
        if (date > now && date >= start)
          n += convert(d.settings, { ...r, fx: snapshot(d, date) });
        date = advance(r, date);
      }
      return n;
    }, 0);
  const budget = d.budgets.find((b) => b.month === m && !b.category);
  const allowance =
    budget && remaining
      ? Math.floor(
          (budget.amount -
            sum(
              past
                .filter((t) => t.type === "out")
                .map((t) => convert(d.settings, t, budget.currency)),
            )) /
            remaining,
        )
      : null;
  const compare = (target: string) => {
    const list = rows(d, target).filter(
      (t) => days(at(target, d.settings.first), t.date) < elapsed,
    );
    return list.length ? totals(d.settings, list) : null;
  };
  return {
    fixed: breakdown("frequency", "fixed"),
    variable: breakdown("frequency", "variable"),
    essential: breakdown("necessity", "essential"),
    discretionary: breakdown("necessity", "discretionary"),
    unclassified: breakdown("necessity", "unclassified"),
    upcoming,
    forecastExpense,
    forecastSavings: actual.income + upcomingIncome - forecastExpense,
    allowance,
    budget,
    prev: compare(shift(m, -1)),
    year: compare(shift(m, -12)),
    actual,
    elapsed,
  };
}

// The old app creates a blank account before the owner has entered anything.
// Reuse only untouched placeholders, never a referenced or archived account.
export function unusedDefault(d: Data, a: Account) {
  return (
    a.default &&
    !a.archived &&
    !a.institution &&
    a.type === "checking" &&
    a.opened === "1000-01-01" &&
    a.name === "Glavni / " + a.currency &&
    a.opening === 0 &&
    !d.transactions.some(
      (t) => t.account === a.id || t.transfer?.to === a.id,
    ) &&
    !d.rules.some((t) => t.account === a.id || t.transfer?.to === a.id) &&
    !d.cards?.some((c) => c.account === a.id) &&
    !d.inbox?.events.some((e) => e.account === a.id) &&
    !d.inbox?.mappings.some((e) => e.account === a.id) &&
    !d.assets.some(
      (x) => x.account === a.id || x.sales.some((y) => y.account === a.id),
    )
  );
}
export function paymentMethod(a: Account) {
  return a.type === "cash"
    ? 0
    : a.type === "credit"
      ? 2
      : a.type === "checking"
        ? 1
        : 3;
}
export function openingForBalance(d: Data, a: Account, current: number) {
  return current - accountBalance(d, { ...a, opening: 0 });
}
