import Dexie from "dexie";
import { schema, uid, type Data } from "./model";
import {
  emptyData,
  migrate,
  normalize,
  accountBalance,
  portfolio,
} from "./ledger";
import { convert, generate, totals } from "./finance";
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
const oldKeys = ["cats", "transactions", "budgets", "rules", "goals"] as const;
const keys = [...oldKeys, "accounts", "assets"] as const;
export function validate(raw: unknown) {
  const d = migrate(raw); // Missing historical conversion is represented as NaN, never zero.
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
  return (await db.table("migrationBackup").get(id))?.data as unknown;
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
    const raw = meta ? await load(meta) : null;
    const legacy = raw?.version === 1;
    if (legacy) await db.table("migrationBackup").put({ id: "v1", data: raw });
    const old = raw ? validate(raw) : emptyData();
    const draft = edit ? structuredClone(old) : old;
    const result = edit?.(draft);
    if (result && result !== draft && raw)
      await db
        .table("migrationBackup")
        .put({ id: "before-restore", data: raw });
    const data = normalize(result || draft);
    if (edit) schema.parse(data);
    const count = generate(data);
    normalize(data);
    if (!edit && meta && !count && !legacy)
      return { data, revision: meta.revision as string };
    validate(data);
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
    const rev = uid();
    await db
      .table("meta")
      .put({ id: "state", version: 2, settings: data.settings, revision: rev });
    return { data, revision: rev };
  });
}
export function missingRate(d: Data, t: Data["transactions"][number]) {
  return !Number.isFinite(convert(d.settings, t));
}
