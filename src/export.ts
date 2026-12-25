import { nativeIOS, saveIOS } from "./platform";
import type { Data } from "./model";
export function csv(d: Data, methods: string[], includeTransactionId = false) {
  const cell = (s: string) =>
    '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
  return (
    "\ufeffDate,Type,Category,Amount,Currency,Description,Payment,Tags,Notes,Account,Transfer destination,Received minor units,Rate date,Rate source,FX snapshot" +
    (includeTransactionId ? ",Transaction ID" : "") +
    "\r\n" +
    d.transactions
      .map((t) => {
        const a = d.cats.find((a) => a.id === t.category);
        return [
          t.date,
          t.type,
          (a?.parent
            ? d.cats.find((x) => x.id === a.parent)?.name + " / "
            : "") + (a?.name || ""),
          (t.amount / 100).toFixed(2),
          t.currency,
          t.description,
          methods[t.method],
          t.tags,
          t.notes,
          d.accounts.find((a) => a.id === t.account)?.name || "",
          d.accounts.find((a) => a.id === t.transfer?.to)?.name || "",
          t.transfer ? String(t.transfer.received) : "",
          t.fx?.date || "",
          t.fx?.source || "",
          t.fx ? JSON.stringify(t.fx.rates) : "",
          ...(includeTransactionId ? [String(t.id)] : []),
        ]
          .map(cell)
          .join(",");
      })
      .join("\r\n")
  );
}
export function download(body: string, ext: string) {
  if (window.MonetraNative) {
    window.MonetraNative.save(body, ext);
    return;
  }
  if (nativeIOS()) {
    void saveIOS(body, ext).catch((e) => alert(String(e)));
    return;
  }
  const a = document.createElement("a");
  a.download = "finance-" + new Date().toISOString().slice(0, 10) + "." + ext;
  a.href = URL.createObjectURL(
    new Blob([body], {
      type: ext === "json" ? "application/json" : "text/csv;charset=utf-8",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
