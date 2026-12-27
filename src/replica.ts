import { type Data, familyPacket } from "./model";
import { exchange } from "./family";
import { encryptBackup, decryptBackup } from "./security";
type Packet = ReturnType<typeof familyPacket.parse>;
const compact = (id: string) => id.replaceAll("-", "");
export const prefixFor = (group: string, m: string) =>
  "monetra-" + compact(group) + "-" + m + "-";
function suffixFor(p: Packet) {
  const x = p.people[0];
  return compact(x.id) + "-" + String(x.revision).padStart(16, "0");
}
// Each device publishes only its own contribution. Imports cannot overwrite local ledger rows.
export async function replicate(
  d: Data,
  m: string,
  pwd: string,
  files: string[][],
) {
  const current = d.settings.family!;
  const prefix = prefixFor(current.group, m);
  const old = current.reports.find((x) => x.month === m);
  const copy = {
    ...d,
    settings: { ...d.settings, family: structuredClone(current) },
  };
  const seen = new Set<string>();
  let mine: Packet["people"][number] | undefined;
  for (const [name, body] of files) {
    const packet = familyPacket.parse(
      JSON.parse(await decryptBackup(atob(body), pwd)),
    );
    const person = packet.people[0];
    if (
      packet.group !== current.group ||
      packet.month !== m ||
      packet.people.length !== 1 ||
      name !== prefix + suffixFor(packet) + ".mtr" ||
      seen.has(person.id) ||
      packet.first !== d.settings.first ||
      packet.currency !== d.settings.currency
    )
      throw Error("scope");
    seen.add(person.id);
    if (person.id === current.self) {
      if (person.revision > current.revision) throw Error("newer device");
      mine = person;
    } else exchange(copy, m, current.self, packet);
  }
  const next = exchange(copy, m, current.self);
  const self = next.people.find((x) => x.id === current.self)!;
  const same = (x: typeof mine) =>
    x &&
    x.name === self.name &&
    x.income === self.income &&
    x.expense === self.expense &&
    JSON.stringify(x.items || []) === JSON.stringify(self.items || []);
  const needsUpload = !same(mine);
  const before = old?.people.find((x) => x.id === current.self);
  if (!needsUpload && same(before)) {
    self.revision = before!.revision;
    copy.settings.family.revision = current.revision;
  }
  const own = { ...next, people: [self] };
  return {
    family: copy.settings.family,
    changed: JSON.stringify(old) !== JSON.stringify(next),
    suffix: suffixFor(own),
    body: needsUpload
      ? btoa(await encryptBackup(JSON.stringify(own), pwd))
      : null,
  };
}
