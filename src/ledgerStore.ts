import type { Table } from "dexie";
import { uid, type Data } from "./model";
import { seal, unseal } from "./vault";
import type { RecordState } from "./journal";

type Kind = "transactions" | "events" | "journal";
type Index = Record<Kind, string[]>;
type Row = { id: string; cipher: string };
type Header = { format?: number; revision: string; data: Data; index: Index };
const empty = (): Index => ({ transactions: [], events: [], journal: [] });
const kinds = ["transactions", "events", "journal"] as const;

// Page identifiers are generated afresh on modification. The authenticated
// header commits to their identity, kind, order and revision. A valid page
// from an older revision cannot be substituted for its replacement.
export async function openLedger(
  table: Table<Row>,
  stored: Row | undefined,
  revision?: string,
) {
  const previous = new Map<string, string>();
  let index = empty();
  let data: Data | undefined;
  const journal: RecordState[] = [];
  if (stored) {
    const head: Header = JSON.parse(unseal("ledger", stored.cipher));
    if (!head?.data || !revision || head.revision !== revision)
      throw Error("Revision mismatch");
    data = head.data;
    if (head.format !== undefined) {
      if (
        head.format !== 2 ||
        data.transactions.length ||
        data.inbox?.events.length
      )
        throw Error("Invalid ledger header");
      index = head.index;
      const ids = kinds.flatMap((k) => {
        if (
          !Array.isArray(index[k]) ||
          index[k].some(
            (id) => typeof id !== "string" || !id.startsWith("part:"),
          )
        )
          throw Error("Invalid page index");
        return index[k];
      });
      if (new Set(ids).size !== ids.length) throw Error("Repeated ledger page");
      const pages = await table.bulkGet(ids);
      let i = 0;
      for (const kind of kinds) {
        for (const id of index[kind]) {
          const page = pages[i++];
          if (page?.id !== id) throw Error("Missing ledger page");
          const raw = unseal("ledger", page.cipher);
          const part = JSON.parse(raw);
          if (
            part.id !== id ||
            part.kind !== kind ||
            !Array.isArray(part.values) ||
            !part.values.length ||
            part.values.length > 512
          )
            throw Error("Invalid ledger page");
          previous.set(id, raw);
          const target =
            kind === "transactions"
              ? data.transactions
              : kind === "events"
                ? data.inbox?.events
                : journal;
          if (!target) throw Error("Unexpected ledger page");
          target.push(...part.values);
        }
      }
      data.inbox?.events.reverse();
    }
  }

  async function write(next: Data, records: RecordState[], revision: string) {
    const changed: Row[] = [];
    const updated = empty();
    const contents = {
      transactions: next.transactions,
      events: [...(next.inbox?.events || [])].reverse(),
      journal: records,
    };
    for (const kind of kinds) {
      const rows = contents[kind];
      for (let start = 0; start < rows.length; start += 512) {
        const values = rows.slice(start, start + 512);
        const old = index[kind][start / 512];
        if (
          old &&
          previous.get(old) === JSON.stringify({ id: old, kind, values })
        ) {
          updated[kind].push(old);
          previous.delete(old);
          continue;
        }
        const id = "part:" + uid();
        updated[kind].push(id);
        changed.push({
          id,
          cipher: seal("ledger", JSON.stringify({ id, kind, values })),
        });
      }
    }
    const header = {
      ...next,
      transactions: [],
      inbox: next.inbox && { ...next.inbox, events: [] },
    };
    const cipher = seal(
      "ledger",
      JSON.stringify({ format: 2, revision, data: header, index: updated }),
    );
    if (changed.length) await table.bulkAdd(changed);
    await table.put({ id: "ledger", cipher });
    if (previous.size) await table.bulkDelete([...previous.keys()]);
  }
  return { data, journal, write };
}
