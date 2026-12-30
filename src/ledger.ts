import { projectedRules } from "./subscriptions";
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
  if (!exact && d.settings.autoRates && source === "configured")
    return { date, rates: { EUR:1000000, RSD:0, USD:0, CHF:0, GBP:0 }, source:"missing" };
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
  // Only untouched placeholders from older releases. Never infer ownership from name alone.
  const used = new Set<string | undefined | null>();
  for (const t of [...d.transactions, ...d.rules]) {
    used.add(t.account);
    used.add(t.transfer?.to);
  }
  for (const a of d.assets) {
    used.add(a.account);
    for (const sale of a.sales) used.add(sale.account);
  }
  for (const x of [
    ...(d.cards || []),
    ...(d.inbox?.events || []),
    ...(d.inbox?.mappings || []),
  ])
    used.add(x.account);
  d.accounts = d.accounts.filter(
    (a) =>
      !(
        a.default &&
        !a.archived &&
        a.type === "checking" &&
        a.opened === "1000-01-01" &&
        !a.opening &&
        !a.checks?.length &&
        !a.institution &&
        !a.icon &&
        !a.color &&
        a.included === undefined &&
        a.tolerance === undefined &&
        a.name === "Glavni / " + a.currency &&
        !used.has(a.id)
      ),
  );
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
  for (const c of a.checks || [])
    if (c.action === "adjust" && c.date <= asOf)
      entries.push(c.bank - c.ledger);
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
  // One ledger scan, then a running total. A check without adjustment still
  // gets a point on the chart, even on a day with no transactions.
  const delta = new Map<string, number>();
  const add = (date: string, value: number) => {
    if (date <= asOf) delta.set(date, sum([delta.get(date) ?? 0, value]));
  };
  add(a.opened, a.opening);
  add(asOf, 0);
  for (const check of a.checks || [])
    add(check.date, check.action === "adjust" ? check.bank - check.ledger : 0);
  for (const t of d.transactions) {
    if (t.account === a.id)
      add(t.date, t.type === "in" ? t.amount : t.type === "out" || t.transfer ? -t.amount : 0);
    if (t.transfer?.to === a.id) add(t.date, t.transfer.received);
  }
  for (const asset of d.assets) {
    if (asset.account === a.id) add(asset.date, -cost(asset));
    for (const sale of asset.sales)
      if (sale.account === a.id) add(sale.date, proceeds(sale));
  }
  let balance = 0;
  return Array.from(delta.keys()).sort().flatMap((date) => {
    balance = sum([balance, delta.get(date)!]);
    return date < a.opened ? [] : [{ date, balance }];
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
export const included = (a: Account) =>
  !a.archived &&
  a.type !== "credit" &&
  (a.included ?? !["investment", "other"].includes(a.type));
export function availableAt(d: Data, asOf = today()) {
  return sum(
    d.accounts.filter(included).map((a) =>
      convert(d.settings, {
        amount: accountBalance(d, a, asOf),
        currency: a.currency,
        fx:
          asOf !== today() && !d.rateHistory.some((r) => r.date === asOf)
            ? {
                date: asOf,
                source: "missing",
                rates: { EUR: 1000000, RSD: 0, USD: 0, GBP: 0, CHF: 0 },
              }
            : snapshot(d, asOf),
      }),
    ),
  );
}
export function cashSummary(d: Data) {
  const active = d.accounts.filter((a) => included(a));
  const accountValue = (a: Account) =>
    convert(d.settings, {
      currency: a.currency,
      amount: accountBalance(d, a),
      fx: snapshot(d, today()),
    });
  const cash = sum(active.map(accountValue));
  const allocated = sum(
    d.goals.map((g) =>
      convert(d.settings, {
        currency: g.currency,
        amount: g.current,
        fx: snapshot(d, today()),
      }),
    ),
  );
  const accounts = sum(d.accounts.map(accountValue));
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
  const upcoming = projectedRules(d,now)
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
  const observedDays = [...new Set(out.map((t) => t.date))].sort();
  const variable = (list: Tx[]) =>
    list
      .filter(
        (t) =>
          t.type === "out" &&
          !t.auto &&
          inferClassification(d, t).frequency === "variable",
      )
      .map((t) => convert(d.settings, t));
  const history = [-1, -2, -3].flatMap((offset) => {
    const month = shift(m, offset),
      list = rows(d, month);
    if (
      new Set(list.filter((t) => t.type === "out").map((t) => t.date)).size < 5
    )
      return [];
    const rate =
      sum(variable(list)) /
      days(at(month, d.settings.first), at(shift(month, 1), d.settings.first));
    return Number.isFinite(rate) ? [rate] : [];
  });
  const valuesNow = variable(out).sort((a, b) => a - b);
  const median = valuesNow[Math.floor(valuesNow.length / 2)];
  const clipped =
    valuesNow.length >= 5
      ? valuesNow.map((n) => Math.min(n, median * 3))
      : valuesNow;
  const covered = Math.max(
    1,
    days(
      d.settings.trackingFrom &&
        d.settings.trackingFrom > start &&
        d.settings.trackingFrom <= now
        ? d.settings.trackingFrom
        : start,
      now,
    ) + 1,
  );
  const enough =
    observedDays.length >= 5 &&
    days(observedDays[0], observedDays.at(-1)!) >= 7 &&
    covered >= 8;
  const currentRate = sum(clipped) / covered;
  const daily = history.length
    ? (currentRate * 2 + sum(history) / history.length) / 3
    : currentRate;
  const forecastExpense = !remaining
    ? actual.expense
    : elapsed && enough
      ? actual.expense + Math.round(daily * remaining) + expected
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
    historyMonths: history.length,
    covered,
    forecastSavings: actual.income + upcomingIncome - forecastExpense,
    allowance,
    budget,
    prev: compare(shift(m, -1)),
    year: compare(shift(m, -12)),
    actual,
    elapsed,
  };
}

// Historical cash balances use only actual dated rates. Do not backfill gaps
// with today's exchange rate, or subtract today's savings goals retroactively.
export function cashHistory(d: Data, month: string, range?: {from: string; to: string}) {
  const start = range?.from ?? at(month, d.settings.first);
  const end = range?.to ?? at(shift(month, 1), d.settings.first);
  const now = today();
  const accounts = d.accounts.filter(included);
  if (start > now || !accounts.length) return [];
  const rates = new Map(d.rateHistory.map((r) => [r.date, r]));
  const points = accounts.map((a) => ({
    a, series: balanceHistory(d, a, now < end ? now : end),
    balance: 0, cursor: 0,
  }));
  const result = [];
  const count = days(start, end) + (range ? 1 : 0);
  // For very long custom periods, sample at most 733 actual closing balances.
  const step = Math.max(1, Math.ceil(count / 732));
  for (let i = 0; i < count; i = i === count - 1 ? count : Math.min(count - 1, i + step)) {
    const date = new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10);
    if (date > now) break;
    const fx = date === now ? snapshot(d, date) : rates.get(date);
    const balance = sum(points.map((p) => {
      while (p.cursor < p.series.length && p.series[p.cursor].date <= date)
        p.balance = p.series[p.cursor++].balance;
      if (!p.balance || p.a.currency === d.settings.currency) return p.balance;
      return fx ? convert(d.settings, { amount: p.balance, currency: p.a.currency, fx }) : NaN;
    }));
    if (accounts.some((a) => a.opened <= date)) result.push({ date, balance });
  }
  return result;
}
