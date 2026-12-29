import type { Data } from "./model";
import { notices } from "./experience";

export type RecordState = {
  id: string;
  time: number;
  group: number;
  status: "received" | "awaiting" | "posted" | "failed" | "resolved";
  kind?: "in" | "out" | "move";
};
type Notice = ReturnType<typeof notices>[number];
function status(item: Notice): RecordState["status"] {
  if (item.status) return item.status;
  if (item.tx) return "posted";
  if (item.id.startsWith("summary:")) return "received";
  if (item.account && item.value === undefined) return "resolved";
  return "awaiting";
}

// No copied amounts, raw messages, notes or merchant names. Keep insertion
// order stable to avoid rewriting the entire journal when one entry arrives.
export function recordNotices(
  data: Data,
  previous: RecordState[],
  now = Date.now(),
) {
  const cut = now - 365 * 86400000;
  const current = new Map(notices(data, "", 365, now).map((n) => [n.id, n]));
  const records: RecordState[] = [];
  const row = (item: Notice, time: number): RecordState => ({
    id: item.id,
    time: item.time || time,
    group: item.group,
    status: status(item),
    kind: item.tx?.type,
  });
  for (const old of previous) {
    const item = current.get(old.id);
    if (item) {
      current.delete(old.id);
      records.push(row(item, old.time));
    } else if (old.time >= cut) records.push({ ...old, status: "resolved" });
  }
  for (const n of current.values()) records.push(row(n, now));
  return records;
}

export function withHistory(
  live: Notice[],
  records: RecordState[],
  sr: boolean,
  retention: number,
  now: number,
) {
  const present = new Set(live.map((x) => x.id));
  const list: Notice[] = live.map((x) => ({ ...x, status: status(x) }));
  const title = (r: RecordState) => {
    if (r.kind === "in") return sr ? "Uplata" : "Income";
    if (r.kind === "out") return sr ? "Rashod" : "Expense";
    if (r.kind === "move") return sr ? "Prenos" : "Transfer";
    if (r.id.startsWith("e:")) return sr ? "Bankarska poruka" : "Bank message";
    if (r.id.startsWith("summary:"))
      return sr ? "Mesečni pregled" : "Monthly summary";
    return sr ? "Ranije upozorenje" : "Earlier alert";
  };
  for (const r of records) {
    if (present.has(r.id) || r.time < now - retention * 86400000) continue;
    list.push({ ...r, status: "resolved", title: title(r), target: "" });
  }
  return list;
}
