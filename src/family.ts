import { familyPacket, uid, purposes, type Data } from "./model";
import { rows, totals, today, convert, period } from "./finance";
import { owner } from "./planning";

type Purpose = typeof purposes[number];
export function selectExpense(d: Data, m: string, tx: string, purpose?: Purpose) {
  const s = d.settings, family = s.family;
  if (!family) throw Error("household");
  const current = family.picks?.find((x) => x.tx === tx);
  const rest = (family.picks || []).filter((x) => x.tx !== tx);
  if (purpose) {
    const t = d.transactions.find((x) => x.id === tx);
    if (!t || t.type !== "out" || t.date > today() || owner(d, t) !== family.self ||
        period(t.date, s.first) !== m || !purposes.includes(purpose) ||
        rest.filter((x) => x.month === m).length >= 32 ||
        !Number.isSafeInteger(convert(s, t)) || convert(s, t) <= 0 ||
        convert(s, t) > 99999999999999) throw Error("selection");
    rest.push({ tx, purpose, month: m, id: current?.id || uid() });
  }
  family.picks = rest;
}

export function sharedExpenses(d: Data, m: string) {
  const s = d.settings, family = s.family;
  const picks = family?.picks?.filter((x) => x.month === m);
  if (!family || !picks?.length) return [];
  const index = new Map(d.transactions.map((x) => [x.id, x]));
  return picks.flatMap(({ tx, id, purpose }) => {
    const t = index.get(tx);
    if (!t || t.type !== "out" || t.date > today() ||
        owner(d, t) !== family.self || period(t.date, s.first) !== m) return [];
    return [{ id, purpose, date: t.date, amount: convert(s, t) }];
  });
}

export function exchange(
  d: Data,
  month: string,
  self: string,
  input?: unknown,
) {
  const s = d.settings;
  const remote = input === undefined ? undefined : familyPacket.parse(input);
  const previous = s.family;
  const group = previous?.group ?? remote?.group ?? uid();
  const me = s.members?.find((p) => p.id === self);
  if (!me || (previous && previous.self !== self)) throw Error("member");
  if (
    remote &&
    (remote.group !== group ||
      remote.month !== month ||
      remote.currency !== s.currency ||
      remote.first !== s.first)
  )
    throw Error("scope");
  const reports = previous?.reports || [];
  const old = reports.find((r) => r.month === month);
  if (
    old &&
    (old.group !== group ||
      old.first !== s.first ||
      old.currency !== s.currency)
  )
    throw Error("scope");
  const peers = new Map(old?.people.map((p) => [p.id, p]));
  for (const person of remote?.people || []) {
    if (person.items?.some((x) => period(x.date, s.first) !== month)) throw Error("date");
    if (person.id === self) continue;
    const current = peers.get(person.id);
    if (!current || person.revision > current.revision)
      peers.set(person.id, person);
    else if (
      person.revision === current.revision &&
      JSON.stringify(person) !== JSON.stringify(current)
    )
      throw Error("conflict");
  }
  const { income, expense } = totals(
    s,
    rows(d, month).filter((t) => t.date <= today() && owner(d, t) === self),
  );
  const revision = (previous?.revision || 0) + 1;
  const items = sharedExpenses(d, month);
  peers.set(self, {
    id: self, name: me.name, revision, income, expense,
    ...(items.length ? { items } : {}),
  });
  const people = Array.from(peers.values());
  if (new Set(people.map((p) => p.name.toLowerCase())).size !== people.length)
    throw Error("duplicate");
  const report = familyPacket.parse({
    format: "monetra-household-1",
    group,
    month,
    first: s.first,
    currency: s.currency,
    people,
  });
  s.family = {
    self,
    group,
    ...(previous?.picks ? { picks: previous.picks } : {}),
    revision,
    reports: [report, ...reports.filter((x) => x.month !== month)].slice(
      0,
      120,
    ),
  };
  return report;
}
