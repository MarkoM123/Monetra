import { db, commit } from "./db";
import { ingest } from "./inbox";
import type { Raw } from "./detect";
import type { Data } from "./model";

// This is also used by the foreground inbox. Dexie serializes overlapping
// read/write transactions on the same origin across both WebViews. No network
// or timers may run between taking the revision and committing the batch.
export async function postBatch(
  rows: Raw[],
  allowed: () => boolean = () => true,
) {
  if (
    !rows.length ||
    rows.length > 100 ||
    rows.some(
      (row) =>
        typeof row.id !== "string" ||
        !row.id ||
        row.id.length > 1000 ||
        typeof row.source !== "string" ||
        typeof row.key !== "string" ||
        typeof row.text !== "string" ||
        !Number.isSafeInteger(row.time),
    )
  )
    throw Error("Invalid queue data");
  const result = await db.transaction("rw", db.tables, async () => {
    const receipts = db.table("processed");
    const batch = new Map(rows.map((r) => [r.id, r]));
    const keys = Array.from(batch.keys());
    const previous = await receipts.bulkGet(keys);
    previous.forEach((entry, i) => {
      if (entry) batch.delete(keys[i]);
    });
    const current = await db.table("meta").get("state");
    if (!batch.size) return commit("");
    const saved = await commit(current?.revision, (d) => {
      if (!allowed()) throw Error("Capture permission changed");
      const known = new Set(d.inbox?.events.map((e) => e.id));
      for (const row of batch.values()) {
        if (!known.has(row.id)) ingest(d, row);
      }
    });
    // Full supplies opaque receipt hashes. Keep only the identifier, separately
    // from event history, even when a reviewed message is no longer displayed.
    await receipts.bulkAdd(Array.from(batch.keys(), (id) => ({ id })));
    if (!allowed()) throw Error("Capture permission changed");
    return saved;
  });
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("posting-revision", result.revision);
    } catch {
      /* Poll on resume too. */
    }
    window.dispatchEvent(new Event("monetra-posted"));
  }
  return result;
}

export function delivery(data: Data, row: Raw) {
  const e = data.inbox?.events.find((x) => x.id === row.id);
  const tx = e?.posted || (e?.state === "duplicate" ? e.related : undefined);
  return {
    state: e?.state || "ignored",
    noticeId: tx ? "t:" + tx : "e:" + row.id,
  };
}
