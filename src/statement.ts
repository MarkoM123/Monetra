import { currencies, validDate, type Data } from "./model";
import { amount, canonical } from "./detect";
import { ingest, classify } from "./inbox";
export interface StatementReader {
  read(file: File): Promise<string[][]>;
}
export function csvRows(text: string) {
  const rows: string[][] = [],
    sep = text.split(/\r?\n/)[0].includes(";") ? ";" : ",";
  let field = "",
    quoted = false,
    row: string[] = [];
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === "\n")) {
      row.push(field.trim());
      field = "";
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error("CSV");
  return rows;
}
export function statement(rows: string[][]) {
  if (rows.length < 2 || rows.length > 1001) throw Error("1–1000");
  const header = rows[0].map((s) => s.trim().toLowerCase());
  // Our reporting CSV carries unsigned amounts and a separate direction.
  if (header.includes("type") && header.includes("received minor units"))
    throw Error("CSV");
  // A bank may export two amount columns under different language aliases.
  for (const aliases of [
    ["date", "datum"],
    ["description", "opis"],
    ["currency", "valuta"],
    ["amount", "iznos"],
    ["debit", "duguje"],
    ["credit", "potražuje", "potrazuje"],
  ]) {
    if (header.filter((h) => aliases.includes(h)).length > 1)
      throw Error("CSV");
  }
  return rows.slice(1).map((r, i) => {
    const col = (...names: string[]) =>
      r[header.findIndex((h) => names.includes(h))]?.trim() || "";
    const date = col("datum", "date").replace(
      /^(\d\d)\.(\d\d)\.(\d{4})\.?$/,
      "$3-$2-$1",
    );
    const description = col("opis", "description").replace(
      /(?:\d[ -]?){12,19}/g,
      "[redacted]",
    );
    const currency = currencies.find(
      (c) => c === col("currency", "valuta").toUpperCase(),
    );
    const signed = col("amount", "iznos"),
      debit = col("debit", "duguje"),
      credit = col("credit", "potražuje", "potrazuje");
    const n = amount(signed ? signed.replace(/^[+-]/, "") : debit || credit);
    if (
      !validDate(date) ||
      !currency ||
      !description ||
      !n ||
      [signed, debit, credit].filter(Boolean).length !== 1 ||
      r.length !== header.length ||
      description.length > 200
    )
      throw Error("Red " + (i + 2));
    return {
      date,
      description,
      currency,
      n,
      out: !!debit || signed.startsWith("-"),
    };
  });
}
export function stage(
  d: Data,
  rows: ReturnType<typeof statement>,
  account: string,
  digest: string,
) {
  const target = d.accounts.find((a) => a.id === account && !a.archived);
  if (!target || rows.some((r) => r.currency !== target.currency))
    throw Error("Valuta računa / Account currency");
  rows.forEach((r, i) => {
    const id = "file-" + digest + "-" + i + "-" + account;
    const e = ingest(
      d,
      {
        id,
        key: id,
        time: new Date(r.date + "T12:00:00").getTime(),
        source: "statement",
        text:
          (r.out ? "Purchase approved" : "Deposit") +
          " " +
          r.currency +
          " " +
          (r.n / 100).toFixed(2),
      },
      account,
    );
    if (!e) return;
    e.date = r.date;
    e.original = r.description;
    e.merchant = canonical(r.description);
    e.type = r.out ? "debit" : "deposit";
    e.category = r.out ? classify(d, e) : undefined;
    e.score = 0;
    e.risk = true;
  });
}
