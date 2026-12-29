import { accountBalance, included } from "./ledger";
import { parseMoney, today } from "./finance";
import {
  currencies,
  fxSchema,
  uid,
  validDate,
  type Fx,
  type Tx,
  type Settings,
  type Data,
} from "./model";

declare global {
  interface Window {
    RateBridge?: { request(day: string, nonce: string): boolean };
    monetraRate?: (nonce: string, response: string) => void;
  }
}

export interface RateProvider {
  rates(date: string): Promise<Fx>;
}
const quotes = currencies.slice(1);
type Currency = Settings["currency"];

function checkDay(date: string) {
  if (!validDate(date) || date < "2002-01-01" || date > today())
    throw Error("Invalid NBS date");
}

// Zero is the existing on-disk *missing* sentinel, never a conversion factor.
// Reject a mismatched observation day (including last-business-day responses).
export function parseNbs(date: string, result: unknown): Fx {
  checkDay(date);
  if (!Array.isArray(result) || !result.length || result.length > quotes.length)
    throw Error("No rates for this date");
  const rates: Fx["rates"] = { EUR: 1000000, RSD: 0, USD: 0, CHF: 0, GBP: 0 };
  const nbsQuotes: Currency[] = [];
  for (const row of result) {
    if (
      !row ||
      row.base !== "EUR" ||
      row.date !== date ||
      !quotes.includes(row.quote)
    )
      throw Error("Wrong date or currency");
    const c: Currency = row.quote;
    // Loose guard against obvious inversion, cents and unit errors.
    const [min, max] = c === "RSD" ? [10, 1000] : [0.1, 10];
    if (
      rates[c] ||
      !Number.isFinite(row.rate) ||
      row.rate < min ||
      row.rate > max
    )
      throw Error("Invalid NBS quote");
    rates[c] = Math.round(row.rate * 1e6);
    nbsQuotes.push(c);
  }
  return fxSchema.parse({ date, rates, source: "nbs", nbsQuotes });
}

function nativeRates(day: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (window.monetraRate) return reject(Error("Already requesting rates"));
    const key = uid();
    const done = (body: string) => {
      delete window.monetraRate;
      clearTimeout(timeout);
      try {
        if (!body) throw Error("No rate");
        resolve(atob(body));
      } catch (error) {
        reject(error);
      }
    };
    const timeout = setTimeout(() => done(""), 15000);
    window.monetraRate = (nonce, body) => {
      if (nonce === key) done(body);
    };
    try {
      if (!window.RateBridge?.request(day, key)) done("");
    } catch {
      done("");
    }
  });
}

export class FrankfurterProvider implements RateProvider {
  async rates(date: string) {
    checkDay(date);
    if (window.MonetraNative || window.RateBridge)
      return parseNbs(date, JSON.parse(await nativeRates(date)));
    const url = new URL("https://api.frankfurter.dev/v2/providers/nbs/rates");
    url.searchParams.set("base", "EUR");
    url.searchParams.set("quotes", quotes.join(","));
    url.searchParams.set("date", date);
    const res = await fetch(url, {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    });
    if (
      res.status !== 200 ||
      !res.headers.get("Content-Type")?.startsWith("application/json")
    )
      throw Error("Rate provider unavailable");
    const text = await res.text();
    if (text.length > 8192) throw Error("Response too large");
    return parseNbs(date, JSON.parse(text));
  }
}

export function nbsLabel(fx: Fx) {
  return fx.nbsQuotes?.length
    ? "NBS · Frankfurter (" + fx.nbsQuotes.join(", ") + ")"
    : "";
}

// Called inside the latest ledger transaction. A concurrent edit always wins.
export function cacheQuotes(d: Data, fx: Fx) {
  const day = d.rateHistory.find((x) => x.date === fx.date);
  if (!day) {
    recordRate(d, structuredClone(fx));
    return true;
  }
  const added = quotes.filter((c) => !day.rates[c] && fx.rates[c]);
  for (const c of added) day.rates[c] = fx.rates[c];
  if (added.length) day.nbsQuotes = [...(day.nbsQuotes || []), ...added];
  return !!added.length;
}

export function applyCachedRates(d: Data, date: string) {
  const fx = d.rateHistory.find((x) => x.date === date);
  if (!fx) return 0;
  let changed = 0;
  for (const t of d.transactions) {
    if (t.date !== date || !t.fx || t.fx.date !== date) continue;
    const missing = missingRates(t, d.settings.currency);
    if (!missing.length || !missing.every((c) => fx.rates[c])) continue;
    const hasRates = quotes.some((c) => !!t.fx!.rates[c]);
    if (!hasRates) t.fx = structuredClone(fx);
    else {
      // Mixing a bank's previously saved quote with a new reference quote
      // requires explicit per-entry review.
      if (
        t.fx.source !== "nbs" ||
        !missing.every((c) => fx.nbsQuotes?.includes(c))
      )
        continue;
      for (const c of missing) t.fx.rates[c] = fx.rates[c];
      t.fx.nbsQuotes = [...(t.fx.nbsQuotes || []), ...missing];
    }
    changed++;
  }
  return changed;
}

// A single date per lookup, newest gaps first. Never send account, currency
// choices, merchant, amount, memo, transaction ID or any other user field.
export function neededDates(d: Data, now = today(), includeBalances = false) {
  const byDate = new Map(d.rateHistory.map((x) => [x.date, x]));
  const needs = new Map<string, boolean>();
  for (const t of d.transactions) {
    if (!t.fx || t.fx.date !== t.date || t.date < "2002-01-01" || t.date > now)
      continue;
    const missing = missingRates(t, d.settings.currency);
    if (!missing.length) continue;
    const cached = byDate.get(t.date);
    const ready = missing.every((c) => !!cached?.rates[c]);
    if (
      ready &&
      quotes.some((c) => !!t.fx!.rates[c]) &&
      (t.fx.source !== "nbs" ||
        !missing.every((c) => cached?.nbsQuotes?.includes(c)))
    )
      continue;
    needs.set(t.date, !!needs.get(t.date) || ready);
  }
  if (includeBalances && !needs.has(now)) {
    const rates = byDate.get(now)?.rates;
    const base = d.settings.currency;
    const missing = (c: Currency) => c !== "EUR" && !rates?.[c];
    if (
      d.accounts.some(
        (a) =>
          included(a) &&
          a.currency !== base &&
          (missing(a.currency) || missing(base)) &&
          accountBalance(d, a, now) !== 0,
      )
    )
      needs.set(now, false);
  }
  return [...needs].sort(([a], [b]) => b.localeCompare(a));
}
export function recordRate(d: Data, fx: Fx) {
  const existing = d.rateHistory.find((x) => x.date === fx.date);
  if (existing)
    throw Error("Kurs za datum već postoji / Rate date already saved");
  d.rateHistory.push(fx);
}
export interface ValuationProvider {
  valuation(
    symbol: string,
    date: string,
  ): Promise<{ date: string; price: number; currency: Settings["currency"] }>;
}

// Date-specific valuations only. Never rewrite the snapshot on a posted entry.
export function enterRates(
  d: Data,
  date: string,
  values: Partial<Record<Settings["currency"], string>>,
  replace = false,
) {
  if (!validDate(date) || date > today()) throw Error("Invalid date");
  const index = d.rateHistory.findIndex((x) => x.date === date);
  if (index >= 0 && !replace) throw Error("Rate already exists");
  const rates: Fx["rates"] =
    index >= 0
      ? { ...d.rateHistory[index].rates }
      : { EUR: 1000000, RSD: 0, USD: 0, CHF: 0, GBP: 0 };
  let entered = false;
  for (const c of currencies.slice(1)) {
    const raw = values[c]?.trim();
    if (!raw) continue;
    rates[c] = parseMoney(raw, 6);
    entered = true;
  }
  if (!entered) throw Error("Enter a rate");
  const existing = d.rateHistory[index];
  const keep = existing?.nbsQuotes?.filter(
    (c) => existing.rates[c] === rates[c],
  );
  const fx = fxSchema.parse({
    date,
    rates,
    source: "manual",
    ...(keep?.length ? { nbsQuotes: keep } : {}),
  });
  if (index >= 0) d.rateHistory[index] = fx;
  else recordRate(d, fx);
}

export function missingRates(t: Tx, base: Settings["currency"]) {
  return currencies.filter(
    (c) =>
      c !== "EUR" &&
      t.type !== "move" &&
      t.currency !== base &&
      (t.currency === c || c === base) &&
      !t.fx?.rates[c],
  );
}

// Called only by the explicit per-entry repair form. Never replace a known quote.
export function completeConversion(
  d: Data,
  id: string,
  values: Partial<Record<Settings["currency"], string>>,
) {
  const t = d.transactions.find((x) => x.id === id);
  if (!t || (t.fx && t.fx.date !== t.date))
    throw Error("Invalid transaction date");
  const missing = missingRates(t, d.settings.currency);
  if (!missing.length) throw Error("Nothing to fill");
  const rates = t.fx
    ? { ...t.fx.rates }
    : { EUR: 1000000, RSD: 0, USD: 0, GBP: 0, CHF: 0 };
  for (const c of missing) rates[c] = parseMoney(values[c] || "", 6);
  const saved = d.rateHistory.find((x) => x.date === t.date);
  const nbsQuotes = [
    ...(t.fx?.nbsQuotes || []),
    ...missing.filter(
      (c) => saved?.nbsQuotes?.includes(c) && saved.rates[c] === rates[c],
    ),
  ];
  t.fx = fxSchema.parse({
    date: t.date,
    rates,
    source: "manual",
    ...(nbsQuotes.length ? { nbsQuotes } : {}),
  });
}
