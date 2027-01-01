import { merchantKey } from "./serbian";
import {
  advance,
  at,
  convert,
  days,
  period,
  rows,
  shift,
  spent,
  sum,
  today,
  totals,
} from "./finance";
import { cashSummary, snapshot } from "./ledger";
import type { Data, Tx, Rule } from "./model";
import { sections } from "./model";
export type Block = (typeof sections)[number];
export function layout(d: Data) {
  const order = d.settings.homeOrder || [];
  const result = [...new Set([...order, ...sections])];
  // Older layouts always displayed alerts first and cash flow inside balance.
  if (!order.includes("alerts")) {
    result.splice(result.indexOf("alerts"), 1);
    result.unshift("alerts");
  }
  if (!order.includes("flow")) {
    result.splice(result.indexOf("flow"), 1);
    result.splice(result.indexOf("balance") + 1, 0, "flow");
  }
  return result;
}
export function hiddenBlocks(d: Data): Block[] {
  const hidden = new Set<Block>(d.settings.homeHidden ?? ["upcoming", "payday", "subscriptions"]);
  // Before the inline shortcuts existed, only the global + menu was visible.
  if (!d.settings.homeOrder?.includes("quick")) hidden.add("quick");
  if (!d.settings.homeOrder?.includes("quick") && !d.settings.portfolioWidget)
    hidden.add("portfolio");
  return [...hidden];
}
export { owner, recurring } from "./subscriptions";
import { projectedRules } from "./subscriptions";
export function obligations(
  d: Data,
  now = today(),
  end = at(shift(now.slice(0, 7), 2), 1),
) {
  const posted = new Set(
    d.transactions.filter((t) => t.auto).map((t) => t.auto + "|" + t.date),
  );
  const entries: { date: string; rule: Rule; value: number }[] = [];
  for (const r of projectedRules(d,now)) {
    if (!r.active || r.type !== "out" || !r.next) continue;
    for (
      let day = r.next;
      day < end && (!r.end || day <= r.end);
      day = advance(r, day)
    ) {
      if (day >= now && !posted.has(r.id + "|" + day))
        entries.push({
          date: day,
          rule: r,
          value: convert(d.settings, { ...r, fx: snapshot(d, day) }),
        });
    }
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}
export function runway(d: Data, now = today()) {
  const s = d.settings;
  if (s.noPay) return;
  const month = now.slice(0, 7),
    pay = at(month, s.pay);
  const next = pay >= now ? pay : at(shift(month, 1), s.pay);
  const n = days(now, next);
  if (!n) return { next, n } as const;
  const m = period(now, s.first),
    end = at(shift(m, 1), s.first);
  const { available, allocated } = cashSummary(d);
  const reserve = s.reserve
    ? convert(s, { ...s.reserve, fx: snapshot(d, now) })
    : 0;
  const planned = obligations(d, now, next);
  const payments = sum(planned.map((x) => x.value));
  const capacity = available - reserve - payments;
  const b = d.budgets.find((x) => x.month === m && !x.category);
  const left = b
    ? convert(s, {
        amount:
          b.amount -
          spent(
            d,
            rows(d, m).filter((t) => t.date <= now),
            null,
            b.currency,
          ),
        currency: b.currency,
        fx: snapshot(d, now),
      })
    : undefined;
  const rest =
    left === undefined
      ? undefined
      : left - sum(planned.filter((x) => x.date < end).map((x) => x.value));
  const daily = Math.floor(
    Math.max(
      0,
      Math.min(
        capacity / n,
        rest === undefined ? Infinity : rest / Math.min(n, days(now, end)),
      ),
    ),
  );
  return { next, n, allocated, reserve, payments, capacity, rest, daily };
}
export function breakdown(d: Data, from: string, to: string, by: string) {
  const entries = d.transactions.filter((x) => x.date >= from && x.date <= to);
  const groups = new Map<string, Tx[]>();
  for (const t of entries) {
    if (t.type !== "out") continue;
    const k =
      by === "day" ? t.date :
      by === "merchant"
        ? merchantKey(t.description)
        : by === "account"
          ? t.account
          : by === "year"
            ? t.date.slice(0, 4)
            : by === "month"
              ? period(t.date, d.settings.first)
              : by === "week"
                ? new Date(
                    Date.parse(t.date) -
                      ((new Date(t.date).getUTCDay() + 6) % 7) * 86400000,
                  )
                    .toISOString()
                    .slice(0, 10)
                : t.category;
    const id = k || "";
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(t);
  }
  const data = Array.from(groups, ([id, list]) => ({
    id,
    list,
    value: totals(d.settings, list).expense,
  }));
  data.sort(
    ["day", "week", "month", "year"].includes(by)
      ? (a, b) => a.id.localeCompare(b.id)
      : (a, b) => b.value - a.value,
  );
  return { entries, data, ...totals(d.settings, entries) };
}

// The last completed cycle excludes the next salary date. Compute both
// boundaries independently so a February payday can move back to the 31st.
export function closedPayPeriod(asOf: string, payday: number) {
  const endMonth = period(asOf, payday);
  const before = (date: string) =>
    new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
  const from = at(shift(endMonth, -1), payday);
  return {
    from, to: before(at(endMonth, payday)),
    previousFrom: at(shift(endMonth, -2), payday),
    previousTo: before(from),
  };
}
