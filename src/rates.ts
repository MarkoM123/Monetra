import { validDate } from "./model";
import { today } from "./finance";
import {
  currencies,
  fxSchema,
  type Fx,
  type Settings,
  type Data,
} from "./model";
export interface RateProvider {
  rates(date: string): Promise<Fx>;
}
export function readTable(result: unknown, end: string) {
  if (!Array.isArray(result) || !validDate(end)) throw Error("Invalid rates");
  const tables = new Map<string, Settings["rates"]>();
  for (const row of result) {
    if (
      !row ||
      row.base !== "EUR" ||
      typeof row.date !== "string" ||
      !validDate(row.date) ||
      row.date > end ||
      Date.parse(end) - Date.parse(row.date) > 604800000 ||
      !currencies.slice(1).includes(row.quote) ||
      typeof row.rate !== "number" ||
      !Number.isFinite(row.rate) ||
      row.rate <= 0 ||
      row.rate > 100000
    )
      continue;
    const rates: Settings["rates"] = tables.get(row.date) || {
      EUR: 1000000,
      RSD: 0,
      USD: 0,
      GBP: 0,
      CHF: 0,
    };
    rates[row.quote as Settings["currency"]] = Math.round(row.rate * 1e6);
    tables.set(row.date, rates);
  }
  const date = [...tables.keys()]
    .sort()
    .reverse()
    .find((day) => currencies.every((c) => tables.get(day)![c] > 0));
  if (!date) throw Error("No complete published table");
  return fxSchema.parse({ date, rates: tables.get(date), source: "provider" });
}
export class FrankfurterProvider implements RateProvider {
  async rates(date: string) {
    if (!validDate(date) || date > today()) throw Error("Invalid date");
    const native = typeof window !== "undefined" && window.MonetraRates;
    if (native) {
      if (!native.start(date)) throw Error("Unavailable");
      for (let i = 0; i < 135; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const text = native.read();
        if (text) return readTable(JSON.parse(text), date);
      }
      throw Error("Timeout");
    }
    const url = new URL("https://api.frankfurter.dev/v2/rates");
    url.searchParams.set("base", "EUR");
    url.searchParams.set("quotes", currencies.slice(1).join(","));
    url.searchParams.set(
      "from",
      new Date(Date.parse(date) - 604800000).toISOString().slice(0, 10),
    );
    url.searchParams.set("to", date);
    const res = await fetch(url, {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw Error("Offline");
    return readTable(await res.json(), date);
  }
}
export function importRates(d: Data, fx: Fx, requested: string) {
  if (requested === today()) d.settings.rates = { ...fx.rates };
  if (!d.rateHistory.some((r) => r.date === fx.date)) recordRate(d, fx);
}
export function displayData(d: Data): Data {
  if (!d.rateHistory.length) return d;
  const byDate = new Map(d.rateHistory.map((x) => [x.date, x]));
  return {
    ...d,
    transactions: d.transactions.map((t) => {
      const exact = byDate.get(t.date);
      if (!exact || !t.fx) return t;
      const rates = { ...t.fx.rates };
      let changed = false;
      for (const c of currencies)
        if (!rates[c] && exact.rates[c]) {
          rates[c] = exact.rates[c];
          changed = true;
        }
      return changed ? { ...t, fx: { ...t.fx, rates } } : t;
    }),
  };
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
