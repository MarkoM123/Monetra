import { parseMoney, today } from "./finance";
import {
  currencies,
  fxSchema,
  validDate,
  type Fx,
  type Settings,
  type Data,
} from "./model";
export interface RateProvider {
  rates(date: string): Promise<Fx>;
}
export class FrankfurterProvider implements RateProvider {
  async rates(date: string) {
    const url = new URL("https://api.frankfurter.dev/v2/rates");
    url.searchParams.set("date", date);
    url.searchParams.set("base", "EUR");
    url.searchParams.set("quotes", currencies.slice(1).join(","));
    const res = await fetch(url, {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error("Rate provider unavailable");
    const result: unknown = await res.json();
    if (!Array.isArray(result)) throw Error("Invalid rates");
    const rates: Settings["rates"] = {
      EUR: 1000000,
      RSD: 0,
      USD: 0,
      CHF: 0,
      GBP: 0,
    };
    for (const row of result) {
      if (
        row &&
        row.base === "EUR" &&
        row.date === date &&
        currencies.slice(1).includes(row.quote) &&
        typeof row.rate === "number" &&
        Number.isFinite(row.rate) &&
        row.rate > 0
      )
        rates[row.quote as Settings["currency"]] = Math.round(row.rate * 1e6);
    }
    if (!currencies.slice(1).some((c) => rates[c]))
      throw Error("No rates published for that date");
    return fxSchema.parse({ date, rates, source: "provider" });
  }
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
  const rates: Fx["rates"] = index >= 0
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
  const fx = fxSchema.parse({ date, rates, source: "manual" });
  if (index >= 0) d.rateHistory[index] = fx;
  else recordRate(d, fx);
}
