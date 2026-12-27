import { merchantKey } from "./serbian";
import {
  aggregate,
  at,
  convert,
  days,
  period,
  shift,
  spent,
  sum,
  today,
  totals,
} from "./finance";
import type { Data } from "./model";

export function monthly(d: Data, selected: string, now = today()) {
  const s = d.settings,
    current = period(now, s.first);
  const m = selected >= current ? shift(current, -1) : selected;
  const buckets = new Map<string, Data["transactions"]>();
  const startMonth = shift(m, -5);
  for (const t of d.transactions) {
    const key = period(t.date, s.first);
    if (key < startMonth || key > m) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(t);
  }
  const entries = buckets.get(m) || [],
    prior = buckets.get(shift(m, -1)) || [],
    categories = aggregate(d, entries);
  const previous = aggregate(d, prior);
  const changes = categories
    .flatMap((c) => {
      const p = previous.find((x) => x.cat.id === c.cat.id);
      if (
        !p ||
        p.count < 3 ||
        c.count < 3 ||
        !(p.value > 0) ||
        c.value < p.value * 1.2
      )
        return [];
      return [
        {
          name: c.cat.name,
          delta: c.value - p.value,
          percent: 100 * (c.value / p.value - 1),
        },
      ];
    })
    .sort((a, b) => b.delta - a.delta);
  const costs = entries
    .filter((t) => t.type === "out")
    .map((t) => ({ t, value: convert(s, t) }))
    .sort((a, b) => b.value - a.value);
  const labels = new Map<string, {name:string; value:number; count:number}>();
  const weekends = new Set<number>();
  const activeDays = new Set<string>();
  let weekendTotal = 0;
  for (const {t, value} of costs) {
    activeDays.add(t.date);
    const weekday = new Date(t.date).getUTCDay();
    if (weekday === 0 || weekday === 6) {
      weekends.add(Date.parse(t.date) - (weekday === 0 ? 86400000 : 0));
      weekendTotal = sum([weekendTotal, value]);
    }
    const key = merchantKey(t.description);
    if (!key) continue;
    const row = labels.get(key) || {name:t.description, value:0, count:0};
    row.value = sum([row.value, value]);
    row.count++;
    labels.set(key, row);
  }
  const [first, second] = Array.from(labels.values()).sort((a,b) => b.value - a.value);
  const expense = sum(costs.map((x) => x.value));
  const regular = Number.isFinite(expense) && activeDays.size >= 6;
  const topLabel = regular && first && second && first.count >= 2 && first.value > second.value
    ? first : null;
  const weekendShare = regular && weekends.size >= 2 && weekendTotal > expense / 2
    ? 100 * weekendTotal / expense : null;
  const budgets = d.budgets
    .filter((b) => b.month === m)
    .map((b) => ({
      ...b,
      left: b.amount - spent(d, entries, b.category, b.currency),
    }));
  const history = Array.from({ length: 6 }, (_, i) => shift(m, i - 5))
    .map((month) => {
      const list = (buckets.get(month) || []).filter((t) => t.type !== "move");
      return { month, count: list.length, ...totals(s, list) };
    })
    .filter((x) => x.count);
  const start = at(m, s.first),
    end = at(shift(m, 1), s.first);
  const cumulative: number[] = [];
  if (costs.length) {
    const daily = new Map<number, number>();
    for (const { t, value } of costs) {
      const i = days(start, t.date);
      daily.set(i, sum([daily.get(i) || 0, value]));
    }
    for (let i = 0; i < days(start, end); i++)
      cumulative.push(sum([cumulative.at(-1) || 0, daily.get(i) || 0]));
  }
  return {
    m,
    history,
    cumulative,
    topLabel,
    weekendShare,
    changes,
    top: categories[0],
    largest: costs[0],
    budgets,
    previous: prior.some((t) => t.type !== "move") ? totals(s, prior) : null,
    count: entries.filter((x) => x.type !== "move").length,
    ...totals(s, entries),
  };
}
