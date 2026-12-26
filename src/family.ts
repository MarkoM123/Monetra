import { familyPacket, uid, type Data } from "./model";
import { rows, totals, today } from "./finance";
import { owner } from "./planning";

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
  peers.set(self, { id: self, name: me.name, revision, income, expense });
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
    revision,
    reports: [report, ...reports.filter((x) => x.month !== month)].slice(
      0,
      120,
    ),
  };
  return report;
}
