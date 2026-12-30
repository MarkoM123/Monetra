import { at, days, shift, today } from "./finance";
import { merchantKey } from "./serbian";
import type { Data, Rule, Tx } from "./model";

export function owner(d: Data, t: Tx | Rule) {
  return (
    t.member ?? d.accounts.find((a) => a.id === t.account)?.member ?? "shared"
  );
}
function merchant(label: string) {
  const text = merchantKey(label)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(?:www |paypal |pos )/, "");
  const brand = text.match(
    /^(netflix|spotify|youtube premium|disney plus|chatgpt|adobe|deezer|hbo max)\b/,
  );
  return (
    brand?.[1] ??
    text
      .replace(
        /(?: (?:com|rs|net|ltd|doo|payment|subscription|pretplata|\d{4,}))+$/g,
        "",
      )
      .trim()
  );
}
export function subscriptionKey(d: Data, t: Tx | Rule) {
  return JSON.stringify([
    owner(d, t),
    t.account,
    t.currency,
    merchant(t.description),
  ]);
}
function history(d: Data, now: string) {
  const groups = new Map<string, Tx[]>();
  for (const t of d.transactions) {
    if (t.type !== "out" || !t.account || t.date > now || !t.description.trim())
      continue;
    const k = subscriptionKey(d, t);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(t);
  }
  for (const group of groups.values())
    group.sort((a, b) => b.date.localeCompare(a.date));
  return groups;
}
const retail =
  /\b(maxi|maksi|lidl|idea|roda|tempo|dis|univerexport|mercator|ver[o]? market|supermarket|market|grocery|prodavnica|pekara|restoran|pharmacy|apoteka|benzin|pumpa|kafić|taxi|wolt|glovo|tesco|aldi|walmart)\b/i;
const service =
  /\b(netflix|spotify|premium|subscription|pretplat\w*|membership|cloud|streaming|service|adobe|deezer|chatgpt|disney|hbo|softver|software|članarina|hosting|licenc\w*)\b/i;

export function recurring(d: Data, now = today()) {
  const known = new Set(
    d.rules.filter((r) => r.type === "out").map((r) => subscriptionKey(d, r)),
  );
  const accounts = new Set(
    d.accounts.filter((a) => !a.archived).map((a) => a.id),
  );
  const found: Rule[] = [];
  for (const [k, list] of history(d, now)) {
    if (known.has(k) || list.length < 2) continue;
    const [a, b, c] = list,
      name = merchant(a.description);
    if (
      !a.account ||
      !accounts.has(a.account) ||
      name.length < 3 ||
      retail.test(name)
    )
      continue;
    const cat = d.cats.find((x) => x.id === a.category);
    const strong = service.test(
      [
        name,
        merchantKey(a.description),
        cat?.name,
        d.cats.find((x) => x.id === cat?.parent)?.name,
      ].join(" "),
    );
    if (
      !strong &&
      (retail.test(merchantKey(cat?.name ?? "")) ||
        /namirnice/i.test(cat?.name ?? ""))
    )
      continue;
    for (const months of [0, 1, 3, 12]) {
      const sample = list.slice(0, months === 12 && strong ? 2 : 3);
      if (sample.length < 3 && !(months === 12 && strong)) continue;
      const values = sample.map((t) => t.amount);
      if (Math.min(...values) < Math.max(...values) * (strong ? 0.55 : 0.85))
        continue;
      const day = Math.max(...sample.map((t) => +t.date.slice(-2)));
      const month = a.date.slice(0, 7);
      if (
        months
          ? sample.some(
              (t, i) =>
                Math.abs(days(t.date, at(shift(month, -i * months), day))) > 3,
            )
          : !c ||
            Math.abs(days(b.date, a.date) - 7) > 1 ||
            Math.abs(days(c.date, b.date) - 7) > 1 ||
            Math.abs(days(c.date, a.date) - 14) > 1
      )
        continue;
      if (!strong) {
        // For generic merchants require an extra consistent cycle and no
        // intervening purchases. A service name/category needs less evidence.
        const fourth = list[3];
        if (
          !fourth ||
          fourth.amount < a.amount * 0.85 ||
          fourth.amount > a.amount * 1.15
        )
          continue;
        if (
          months
            ? Math.abs(days(fourth.date, at(shift(month, -3 * months), day))) >
              3
            : Math.abs(days(fourth.date, a.date) - 21) > 1
        )
          continue;
      }
      const next = months
        ? at(shift(month, months), day)
        : new Date(Date.parse(a.date) + 7 * 86400000)
            .toISOString()
            .slice(0, 10);
      if (days(next, now) > 3) continue;
      found.push({
        id: a.id,
        account: a.account,
        member: a.member,
        type: "out",
        amount: a.amount,
        currency: a.currency,
        category: a.category,
        description: a.description,
        notes: "",
        tags: "",
        method: a.method,
        start: sample.find((t) => +t.date.slice(-2) === day)!.date,
        next,
        end: "",
        active: true,
        unit: months === 0 ? "week" : months === 12 ? "year" : "month",
        step: months === 3 ? 3 : 1,
        last: a.date,
        subscription: "tracking",
      });
      break;
    }
  }
  return found.sort((a, b) => a.next.localeCompare(b.next));
}

export type Projection = Rule & { charge?: Tx; previous?: number };
// Match one actual debit per billing window. Rebuilding from the ledger also
// accounts for corrections, deletion and imported history without new posts.
export function projectedRules(d: Data, now = today()): Projection[] {
  if (!d.rules.some((r) => r.subscription)) return d.rules;
  const groups = history(d, now);
  return d.rules.map((r) => {
    if (!r.subscription || r.subscription === "declined") return r;
    const weekly = r.unit === "week",
      stride = r.unit === "year" ? 12 : r.step;
    const anchor = r.next.slice(0, 7);
    function slot(n: number) {
      if (weekly)
        return new Date(Date.parse(r.next) + n * 604800000)
          .toISOString()
          .slice(0, 10);
      return at(shift(anchor, n * stride), +r.start.slice(-2));
    }
    function index(date: string) {
      if (weekly) return Math.round(days(r.next, date) / 7);
      return Math.round(
        ((+date.slice(0, 4) - +anchor.slice(0, 4)) * 12 +
          (+date.slice(5, 7) - +anchor.slice(5, 7))) /
          stride,
      );
    }
    const charges = new Map<number, Tx>();
    for (const t of groups.get(subscriptionKey(d, r)) ?? []) {
      let i = index(t.date);
      // A delayed end-of-month debit may appear on the first of the next month.
      if (!weekly) {
        for (const candidate of [i - 1, i + 1]) {
          if (
            Math.abs(days(slot(candidate), t.date)) <
            Math.abs(days(slot(i), t.date))
          )
            i = candidate;
        }
      }
      if (Math.abs(days(slot(i), t.date)) > (weekly ? 1 : 3)) continue;
      if (charges.has(i)) continue;
      charges.set(i, t);
      if (charges.size === 2) break;
    }
    const [latest, prior] = [...charges.values()];
    const latestSlot = charges.keys().next().value ?? -1;
    const matched = latest && latestSlot >= 0;
    const price = matched ? latest.amount : r.amount;
    const previous = matched
      ? (prior?.amount ?? r.amount)
      : latest?.amount === r.amount
        ? prior?.amount
        : undefined;
    let i = Math.max(0, index(now), latestSlot + 1);
    if (slot(i) < now) i++;
    return {
      ...r,
      amount: price,
      next: slot(i),
      last: latest?.date ?? "",
      charge: latest,
      previous: previous !== price ? previous : undefined,
    };
  });
}
export function subscriptionTotals(rules: Rule[]) {
  const totals = new Map<Tx["currency"], number>();
  for (const r of rules) {
    if (r.subscription !== "tracking" || !r.active) continue;
    const count = r.unit === "week" ? 52 : r.unit === "year" ? 1 : 12 / r.step;
    totals.set(r.currency, (totals.get(r.currency) ?? 0) + r.amount * count);
  }
  return [...totals].map(([currency, annual]) => ({
    currency,
    annual,
    monthly: Math.round(annual / 12),
  }));
}
