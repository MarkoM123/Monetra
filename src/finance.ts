import {
  uid,
  type Data,
  type Tx,
  type Fx,
  type Settings,
  type Rule,
} from "./model";
export function parseMoney(raw: string, n = 2) {
  const s = raw.trim().replace(",", ".");
  if (!/^\d+([.]\d+)?$/.test(s) || s.length > 20)
    throw Error("Neispravan iznos / Invalid amount");
  const [a, b = ""] = s.split("."),
    v = Number(a + b.padEnd(n, "0"));
  if (b.length > n || !Number.isSafeInteger(v) || v <= 0)
    throw Error("Proverite iznos / Check amount");
  return v;
}
export function convert(
  s: Settings,
  t: Pick<Tx, "currency" | "amount"> & { fx?: Fx },
  to = s.currency,
) {
  if (t.currency === to || t.amount === 0) return safe(t.amount);
  const rates = t.fx?.rates || s.rates;
  const a = BigInt(rates[to]),
    b = BigInt(rates[t.currency]);
  if (!a || !b) {
    if (t.fx) return NaN;
    throw Error("Unesite kurs / Set rate");
  }
  return (
    Math.sign(t.amount) *
    safe(Number((BigInt(Math.abs(t.amount)) * a + b / 2n) / b))
  );
}
function safe(n: number) {
  if (Number.isNaN(n)) return n;
  if (!Number.isSafeInteger(n)) throw Error("Prevelik zbir / Total too large");
  return n;
}
export const sum = (ns: number[]) => ns.reduce((a, b) => safe(a + b), 0);
export const today = () => {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
export function shift(m: string, n: number) {
  const d = new Date(m + "-01");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export function at(m: string, n: number) {
  const d = new Date(m + "-01");
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return m + "-" + String(Math.min(n, d.getUTCDate())).padStart(2, "0");
}
export function period(date: string, first: number) {
  const m = date.slice(0, 7);
  return date < at(m, first) ? shift(m, -1) : m;
}
export const days = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const rows = (d: Data, m: string) =>
  d.transactions.filter((t) => period(t.date, d.settings.first) === m);
export function totals(s: Settings, ts: Tx[]) {
  const subtotal = (type: string) =>
    sum(ts.filter((t) => t.type === type).map((t) => convert(s, t)));
  const income = subtotal("in"),
    expense = subtotal("out"),
    net = income - expense;
  return {
    income,
    expense,
    net,
    rate: Number.isFinite(net) && income ? (net / income) * 100 : null,
  };
}
export function aggregate(d: Data, ts: Tx[]) {
  const groups = new Map<string, Tx[]>(),
    parents = new Map(d.cats.map((a) => [a.id, a.parent || a.id]));
  for (const t of ts)
    if (t.type === "out" && t.category) {
      const id = parents.get(t.category)!;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id)!.push(t);
    }
  return [...groups]
    .map(([id, list]) => ({
      cat: d.cats.find((a) => a.id === id)!,
      count: list.length,
      value: totals(d.settings, list).expense,
    }))
    .sort((a, b) => b.value - a.value);
}
export function matches(d: Data, t: Tx, id: string | null) {
  return (
    !id ||
    t.category === id ||
    d.cats.find((a) => a.id === t.category)?.parent === id
  );
}
export function spent(
  d: Data,
  ts: Tx[],
  id: string | null,
  currency = d.settings.currency,
) {
  return sum(
    ts
      .filter((t) => t.type === "out" && matches(d, t, id))
      .map((t) => convert(d.settings, t, currency)),
  );
}
export function advance(r: Rule, date: string) {
  const m = date.slice(0, 7);
  if (r.unit === "month" || r.unit === "year")
    return at(
      shift(m, r.step * (r.unit === "year" ? 12 : 1)),
      +r.start.slice(-2),
    );
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + r.step * (r.unit === "week" ? 7 : 1));
  return d.toISOString().slice(0, 10);
}
export function generate(d: Data, now = today()) {
  let count = 0;
  const ratesByDate = new Map(d.rateHistory.map(x => [x.date, x]));
  for (const r of d.rules) {
    if (r.subscription) continue; // Tracking never writes a transaction.
    while (r.active && r.next && r.next <= now && (!r.end || r.next <= r.end)) {
      if (++count > 50000)
        throw Error("Previše ponavljanja / Too many occurrences");
      const {
        amount,
        category,
        currency,
        description,
        method,
        notes,
        tags,
        type,
      } = r;
      if (!d.transactions.some((t) => t.auto === r.id && t.date === r.next))
        d.transactions.push({
          id: uid(),
          date: r.next,
          auto: r.id,
          created: Date.now(),
          amount,
          category,
          currency,
          description,
          method,
          notes,
          tags,
          type,
          account: r.account,
          member: r.member,
          cardId: r.cardId,
          transfer: r.transfer,
          classification: r.classification,
          fx: structuredClone(ratesByDate.get(r.next) ?? {
            date: r.next,
            rates: d.settings.autoRates ? { EUR:1000000, RSD:0, USD:0, CHF:0, GBP:0 } : d.settings.rates,
            source: d.settings.autoRates ? "missing" as const : "configured" as const,
          }),
        });
      r.last = r.next;
      r.next = advance(r, r.last);
    }
    if (r.end && r.next > r.end) r.active = false;
  }
  return count;
}
export function forecast(
  current: number,
  target: number,
  opened: string,
  end: string,
  now = today(),
) {
  const left = Math.max(0, target - current);
  const months = (date: string) =>
    +date.slice(0, 4) * 12 + Number(date.slice(5, 7));
  const elapsed = months(now) - months(opened) + 1,
    eta = current ? Math.ceil((left * elapsed) / current) : Infinity;
  return {
    left,
    monthly:
      end < now ? null : Math.ceil(left / (months(end) - months(now) + 1)),
    eta: !left
      ? now.slice(0, 7)
      : eta < 1200 && elapsed > 0
        ? shift(now.slice(0, 7), eta)
        : null,
  };
}
