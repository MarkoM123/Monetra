import { useApp } from "./ui";
import { csvRows, statement, stage } from "./statement";
import { workbook } from "./xlsx";
export function Statements({ dedicated = false }: { dedicated?: boolean }) {
  const { save, d, go, l } = useApp();
  return (
    <section>
      <details open={dedicated}>
        <summary>Izvod · CSV / XLSX</summary>
        <small>
          Do 1000 stavki, 3 MB. Prvi list, datum kao tekst YYYY-MM-DD, opis,
          valuta, iznos (negativan za trošak) ili duguje i potražuje. Svaki red
          ide na proveru pre knjiženja. Samo očišćeni opisi bez poverljivih
          podataka.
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
                    " → pregled?",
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
              ) {
                form.reset();
                if (dedicated) go("inbox");
              }
            } catch (err) {
              alert("Proverite format izvoda. " + String(err));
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
