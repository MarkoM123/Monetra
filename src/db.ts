import { openLedger } from "./ledgerStore";
import { recordNotices, type RecordState } from "./journal";
import { vault, seal, unseal } from "./vault";
import Dexie from "dexie";
import { schema, uid, type Data } from "./model";
import {
  emptyData,
  migrate,
  normalize,
  accountBalance,
  portfolio,
} from "./ledger";
import { convert, generate, totals, today } from "./finance";
export const db = new Dexie("personal-finance");
const oldTables = {
  cats: "id,type,parent,order",
  transactions: "id,date,category,type,auto",
  budgets: "id,month,category",
  rules: "id,next",
  goals: "id,deadline",
  meta: "id",
};
const tables = {
  ...oldTables,
  accounts: "id,currency,type",
  assets: "id,type,currency",
  rateHistory: "date",
  migrationBackup: "id",
};
db.version(1).stores({ ...oldTables, transactions: "id,date,category" });
db.version(2).stores(oldTables);
db.version(3).stores(tables);
db.version(4).stores({ ...tables, extensions: "id" });
db.version(5).stores({ ...tables, extensions: "id", sealed: "id" });
db.version(6).stores({ ...tables, extensions: "id", sealed: "id", processed: "id" });
const oldKeys = ["cats", "transactions", "budgets", "rules", "goals"] as const;
const keys = [...oldKeys, "accounts", "assets"] as const;
export function validate(raw: unknown) {
  return verifyTotals(migrate(raw));
}
function verifyTotals(d: Data) {
  // Missing historical conversion is represented as NaN, never zero.
  totals(d.settings, d.transactions);
  for (const a of d.accounts) accountBalance(d, a, "9999-12-31");
  portfolio(d, "9999-12-31");
  for (const currency of new Set(d.budgets.map((b) => b.currency)))
    totals({ ...d.settings, currency }, d.transactions);
  return d;
}
export const restore = (text: string) => {
  const d = validate(JSON.parse(text));
  if (d.inbox) d.inbox.auto = false;
  return d;
};
async function load(meta: Record<string, unknown>) {
  const version = meta.version === 2 ? 2 : 1;
  return {
    version,
    settings: meta.settings,
    ...((await db.table("extensions").get("state"))?.value || {}),
    ...Object.fromEntries(
      await Promise.all(
        (version === 2 ? keys : oldKeys).map(async (k) => [
          k,
          await db.table(k).toArray(),
        ]),
      ),
    ),
    ...(version === 2
      ? { rateHistory: await db.table("rateHistory").toArray() }
      : {}),
  };
}
export async function migrationBackup(id = "v1") {
  const entry = await db.table("migrationBackup").get(id);
  return entry?.cipher ? JSON.parse(unseal(id, entry.cipher)) : entry?.data;
}
async function checkpoint(id: string, data: unknown) {
  await db
    .table("migrationBackup")
    .put(
      vault() ? { id, cipher: seal(id, JSON.stringify(data)) } : { id, data },
    );
}
export async function removeCheckpoint(id: string) {
  if (!["v1", "before-restore", "before-vault"].includes(id))
    throw Error("Unknown checkpoint");
  await db.table("migrationBackup").delete(id);
}
export async function commit(
  revision: string,
  edit?: (d: Data) => Data | void,
) {
  return db.transaction("rw", db.tables, async () => {
    const meta = await db.table("meta").get("state");
    if (edit && revision !== meta?.revision)
      throw Error(
        "Podaci su promenjeni. Osvežite stranicu. / Reload before editing.",
      );
    const stored = await db.table("sealed").get("ledger");
    if (!!stored !== !!meta?.encrypted) throw Error("Incomplete vault");
    const encrypted = await openLedger(db.table("sealed"), stored, meta?.revision);
    const raw = stored ? encrypted.data : meta ? await load(meta) : null;
    const records: RecordState[] = stored ? encrypted.journal :
      (await db.table("extensions").get("journal"))?.value || [];
    const encrypting = !!vault() && !stored;
    if (encrypting) {
      if (raw) await checkpoint("before-vault", raw);
      for (const row of await db.table("migrationBackup").toArray())
        if (!row.cipher) await checkpoint(row.id, row.data);
    }
    const legacy = raw?.version === 1;
    if (legacy) await checkpoint("v1", raw);
    // migrate() returns a fresh schema-validated object. The original remains
    // untouched for rollback checkpoints, without another full structuredClone.
    const draft = raw ? validate(raw) : emptyData();
    const result = edit?.(draft);
    if (result && result !== draft && raw)
      await checkpoint("before-restore", raw);
    let data = normalize(result || draft);
    const startTracking = !data.settings.trackingFrom;
    data.settings.trackingFrom ??= today();
    if (edit) data = schema.parse(data);
    const count = generate(data);
    normalize(data);
    if (!startTracking && !edit && meta && !count && !legacy && !encrypting)
      return { data, journal: records, revision: meta.revision as string };
    data = count ? validate(data) : verifyTotals(data);
    const journal = recordNotices(data, result && result !== draft ? [] : records);
    if (vault()) {
      const revision = uid();
      await encrypted.write(data, journal, revision);
      if (encrypting)
        for (const table of [...keys, "extensions", "rateHistory"])
          await db.table(table).clear();
      await db.table("meta").put({ id: "state", encrypted: true, revision });
      return { data, journal, revision };
    }
    // All rows, rate snapshots, and revision are written atomically. Primary keys remain unchanged.
    for (const k of keys) {
      const table = db.table(k),
        ids = new Set(data[k].map((x) => x.id));
      await table.bulkDelete(
        (await table.toCollection().primaryKeys()).filter(
          (id) => !ids.has(String(id)),
        ),
      );
      await table.bulkPut(data[k]);
    }
    const history = db.table("rateHistory");
    await history.clear();
    await history.bulkPut(data.rateHistory);
    await db.table("extensions").put({
      id: "state",
      value: {
        ...(data.positions ? { positions: data.positions } : {}),
        ...(data.cards ? { cards: data.cards } : {}),
        ...(data.inbox ? { inbox: data.inbox } : {}),
      },
    });
    await db.table("extensions").put({id:"journal", value: journal});
    const rev = uid();
    await db
      .table("meta")
      .put({ id: "state", version: 2, settings: data.settings, revision: rev });
    return { data, journal, revision: rev };
  });
}
export function missingRate(d: Data, t: Data["transactions"][number]) {
  return !Number.isFinite(convert(d.settings, t));
}
