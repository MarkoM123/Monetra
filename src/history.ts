import { searchKey as normalized } from "./serbian";
import type { Data, Evidence, Tx } from "./model";
import { period, convert, matches, totals } from "./finance";
import { owner } from "./planning";
import { suggestedAccount } from "./inbox";
import { eventSource } from "./overview";
type Filters = Record<string, string>;
export function invalidRange(f: Filters) {
  const valid = (v: string) =>
    !v || (/^\d+([,.]\d{1,2})?$/.test(v) && Number.isSafeInteger(cents(v)));
  return !!(
    (f.from && f.to && f.from > f.to) ||
    !valid(f.min) ||
    !valid(f.max) ||
    (f.min && f.max && cents(f.min) > cents(f.max))
  );
}
function cents(v: string) {
  return Math.round(Number(v.replace(",", ".")) * 100);
}
export function historyRows(d: Data, m: string, f: Filters) {
  const s = d.settings,
    events = d.inbox?.events || [],
    linked = new Map<string, Evidence>();
  for (const e of events)
    if (e.posted && !linked.has(e.posted)) linked.set(e.posted, e);
  const query = normalized(f.q || ""),
    merchant = normalized(f.merchant || "");
  const accounts = new Map(d.accounts.map((a) => [a.id, a]));
  const cardsById = new Map((d.cards || []).map((c) => [c.id, c]));
  const names = new Map(d.cats.map((c) => [c.id, c.name]));
  const common = (
    date: string,
    src: string,
    amount: number | undefined,
    description: string,
    text: string,
  ) =>
    (f.all || period(date, s.first) === m) &&
    (!f.from || date >= f.from) &&
    (!f.to || date <= f.to) &&
    (!f.source ||
      src === f.source ||
      (f.source === "auto" && ["SMS", "push", "recurring"].includes(src))) &&
    (!f.min || (amount !== undefined && amount >= cents(f.min))) &&
    (!f.max || (amount !== undefined && amount <= cents(f.max))) &&
    (!merchant || normalized(description).includes(merchant)) &&
    (!query || normalized(text).includes(query));
  const name = (t: Tx) => names.get(t.category || "") || "";
  const list: Tx[] = [],
    pending: Evidence[] = [],
    daily = new Map<string, number>(),
    amounts = new Map<Tx, number>();
  const review = f.status === "review";
  if (review) {
    for (const e of events) {
      if (e.posted || !["review", "unknown", "duplicate"].includes(e.state))
        continue;
      const account = e.account || suggestedAccount(d, e),
        a = account ? accounts.get(account) : undefined;
      const type = [
        "transfer",
        "withdrawal",
        "repayment",
        "cardTransfer",
      ].includes(e.type)
        ? "move"
        : ["deposit", "refund", "reversal"].includes(e.type)
          ? "in"
          : ["balance", "unknown"].includes(e.type)
            ? ""
            : "out";
      const cards = d.cards?.filter(
        (c) => c.account === account && e.last && c.last === e.last,
      );
      if (
        (f.member && (!a || (a.member || "shared") !== f.member)) ||
        (f.account && account !== f.account) ||
        (f.card && (cards?.length !== 1 || cards[0].id !== f.card)) ||
        (f.type && type !== f.type) ||
        (f.category &&
          e.category !== f.category &&
          d.cats.find((c) => c.id === e.category)?.parent !== f.category)
      )
        continue;
      if (
        common(
          e.date,
          eventSource(e),
          e.currency === s.currency ? e.amount : undefined,
          e.merchant,
          [e.merchant, a?.name, a?.institution, e.source, names.get(e.category || "")].join(
            " ",
          ),
        )
      )
        pending.push(e);
    }
    pending.sort((a, b) =>
      f.sort === "old" ? a.time - b.time : b.time - a.time,
    );
  } else {
    for (const t of d.transactions) {
      if (
        (f.member && owner(d, t) !== f.member) ||
        (f.account &&
          t.account !== f.account &&
          t.transfer?.to !== f.account) ||
        (f.card && t.cardId !== f.card) ||
        (f.type && t.type !== f.type) ||
        (f.category && !matches(d, t, f.category)) ||
        (f.method && t.method !== +f.method)
      )
        continue;
      const e = linked.get(t.id),
        description = e?.merchant || t.description,
        amount = convert(s, t);
      if (
        !common(
          t.date,
          e ? eventSource(e) : t.auto ? "recurring" : "manual",
          amount,
          description,
          query
            ? [name(t), description, t.description, t.notes, t.tags,
              accounts.get(t.account || "")?.name,
              accounts.get(t.account || "")?.institution,
              accounts.get(t.transfer?.to || "")?.name,
              cardsById.get(t.cardId || "")?.name].join(" ")
            : "",
        )
      )
        continue;
      list.push(t);
      amounts.set(t, amount);
      if (t.type === "out")
        daily.set(t.date, (daily.get(t.date) ?? 0) + amount);
    }
    const byDate = (a: Tx, b: Tx) =>
      (a.date.localeCompare(b.date) || a.created - b.created) *
      (f.sort === "old" ? 1 : -1);
    list.sort(
      (a, b) =>
        (f.group === "cat"
          ? name(a).localeCompare(name(b))
          : f.group === "date" && a.date !== b.date
            ? byDate(a, b)
            : 0) ||
        (["high", "low"].includes(f.sort)
          ? (amounts.get(a)! - amounts.get(b)!) * (f.sort === "high" ? -1 : 1)
          : 0) ||
        byDate(a, b),
    );
  }
  return { list, pending, daily, v: totals(s, list) };
}
