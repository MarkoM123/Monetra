import Dexie from "dexie";
import { initial, schema, uid, type Data } from "./model";
import { convert, generate, totals } from "./finance";
export const db = new Dexie("personal-finance");
const tables = {
  cats: "id,type,parent,order",
  transactions: "id,date,category,type,auto",
  budgets: "id,month,category",
  rules: "id,next",
  goals: "id,deadline",
  meta: "id",
};
db.version(1).stores({ ...tables, transactions: "id,date,category" });
db.version(2).stores(tables);
const keys = ["cats", "transactions", "budgets", "rules", "goals"] as const;
export function validate(raw: unknown) {
  const d = schema.parse(raw);
  for (const t of [...d.transactions, ...d.rules]) convert(d.settings, t);
  totals(d.settings, d.transactions);
  for (const currency of new Set(d.budgets.map((b) => b.currency)))
    totals({ ...d.settings, currency }, d.transactions);
  return d;
}
export const restore = (text: string) => validate(JSON.parse(text));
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
    const old = meta
      ? validate({
          version: 1,
          settings: meta.settings,
          ...Object.fromEntries(
            await Promise.all(
              keys.map(async (k) => [k, await db.table(k).toArray()]),
            ),
          ),
        })
      : initial();
    const draft = edit ? structuredClone(old) : old;
    const data = edit?.(draft) || draft;
    if (edit) validate(data);
    const count = generate(data);
    if (!edit && meta && !count)
      return { data, revision: meta.revision as string };
    validate(data);
    const rev = uid();
    for (const k of keys) {
      const table = db.table(k);
      const before = new Map<string, string>(
        old[k].map((x) => [x.id, JSON.stringify(x)]),
      );
      const ids = new Set(data[k].map((x) => x.id));
      await table.bulkDelete([...before.keys()].filter((id) => !ids.has(id)));
      await table.bulkPut(
        data[k].filter(
          (x) => !meta || !edit || before.get(x.id) !== JSON.stringify(x),
        ),
      );
    }
    await db
      .table("meta")
      .put({ id: "state", settings: data.settings, revision: rev });
    return { data, revision: rev };
  });
}
