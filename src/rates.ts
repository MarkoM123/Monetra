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
