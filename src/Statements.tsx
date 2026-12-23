import { useApp } from "./ui";
import { csvRows, statement, stage } from "./statement";
import { workbook } from "./xlsx";
export function Statements() {
  const { l, save, d } = useApp();
  return (
    <section>
      <details>
        <summary>{l("Izvod · CSV / XLSX", "Statement · CSV / XLSX")}</summary>
        <small>
          {l(
            "Do 1000 stavki, 3 MB. Prvi list, datum kao tekst YYYY-MM-DD, opis, valuta, iznos (negativan za trošak) ili duguje i potražuje. Svaki red ide na proveru pre knjiženja. Samo očišćeni opisi bez poverljivih podataka.",
            "Up to 1,000 rows and 3 MB. Use the first sheet with date as YYYY-MM-DD text, description, currency and amount (negative for expenses) or debit and credit. Every row goes to review. Remove confidential information from descriptions first.",
          )}
        </small>
        <form
          onSubmit={async (ev) => {
            ev.preventDefault();
            const form = ev.currentTarget,
              f = new FormData(form),
              file = f.get("file") as File;
            try {
              if (!/\.(csv|xlsx)$/i.test(file.name) || file.size > 3000000)
                throw Error("3 MB");
              const rows = statement(
                /\.xlsx$/i.test(file.name)
                  ? await workbook.read(file)
                  : csvRows(await file.text()),
              );
              const dates = rows.map((r) => r.date).sort();
              if (
                !rows.length ||
                !confirm(
                  dates[0] +
                    " – " +
                    dates.at(-1) +
                    " · " +
                    rows.length +
                    l(" → pregled?", " → review?"),
                )
              )
                return;
              const digest = Array.from(
                new Uint8Array(
                  await crypto.subtle.digest(
                    "SHA-256",
                    await file.arrayBuffer(),
                  ),
                ),
              ).join("-");
              if (
                await save((data) =>
                  stage(data, rows, String(f.get("account")), digest),
                )
              )
                form.reset();
            } catch (err) {
              alert(
                l("Proverite format izvoda.", "Check the statement format.") +
                  (err instanceof Error && /^Red [0-9]+$/.test(err.message)
                    ? " " + err.message.replace("Red", l("Red", "Row"))
                    : ""),
              );
            }
          }}
        >
          <select name="account" required>
            <option value="">{l("Račun izvoda", "Statement account")}</option>
            {d.accounts
              .filter((a) => !a.archived)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.currency}
                </option>
              ))}
          </select>
          <input required name="file" type="file" accept=".csv,.xlsx" />
          <button>{l("Učitaj za proveru", "Load for review")}</button>
        </form>
      </details>
    </section>
  );
}
