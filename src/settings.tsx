import { removeCheckpoint } from "./db";
import { useState } from "react";
import { FrankfurterProvider, recordRate } from "./rates";
import { encryptBackup, decryptBackup, isEncrypted } from "./security";
import { today } from "./finance";
import { LockSettings } from "./lock";
import { currencies, type Settings } from "./model";
import { parseMoney } from "./finance";
import { migrationBackup, restore } from "./db";
import { csv, download } from "./export";
import { useApp } from "./ui";
export function Preferences() {
  const { d, s, l, save, go, methods } = useApp();
  const [preview, setPreview] = useState<string[]>([]);
  const [rateDate, setRateDate] = useState(today()),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState("");
  return (
    <>
      <section>
        <h2>{l("Upravljanje", "Manage")}</h2>
        {import.meta.env.VITE_MONETRA_PLAY !== "1" && window.MonetraUpdates && (
          <>
            <button onClick={() => window.MonetraUpdates?.check()}>
              Proveri ažuriranja
            </button>
            <button
              onClick={() =>
                download(
                  JSON.stringify({
                    update: window.MonetraUpdates?.report(),
                    database: "opened",
                    schema: 5,
                  }),
                  "json",
                )
              }
            >
              Izvezi dijagnostiku
            </button>
          </>
        )}
        {window.MonetraNative?.isPlay?.() && (
          <button onClick={() => window.MonetraNative?.privacy?.(s.lang)}>
            {l("Politika privatnosti", "Privacy policy")}
          </button>
        )}
        <div className="actions">
          <button onClick={() => go("accounts")}>
            {l("Računi", "Accounts")}
          </button>
          {s.portfolioWidget && (
            <button onClick={() => go("portfolio")}>
              {l("Portfolio", "Portfolio")}
            </button>
          )}
          <button onClick={() => go("categories")}>
            {l("Kategorije", "Categories")}
          </button>
          <button onClick={() => go("rules")}>
            {l("Ponavljanja", "Schedules")}
          </button>
          <button onClick={() => go("goals")}>{l("Ciljevi", "Goals")}</button>
        </div>
      </section>
      <section>
        <h2>{l("Podešavanja", "Settings")}</h2>
        <form
          key={JSON.stringify(s)}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k));
            try {
              const rates = { ...s.rates };
              for (const c of currencies.slice(1))
                rates[c] = v(c) ? parseMoney(v(c), 6) : 0;

              if (
                await save((d) => {
                  d.settings = {
                    ...d.settings,
                    currency: v("currency"),
                    first: +v("first"),
                    pay: +v("pay") || 1,
                    noPay: !v("pay"),
                    theme: v("theme"),
                    lang: v("lang"),
                    locale: v("locale"),
                    format: v("format"),
                    rates,
                    provider: window.MonetraNative
                      ? "manual"
                      : (v("provider") as Settings["provider"]),
                  } as Settings;
                  return d;
                })
              )
                alert(l("Sačuvano", "Saved"));
            } catch (err) {
              alert(String(err));
            }
          }}
        >
          <div className="pair">
            <label>
              {l("Jezik", "Language")}
              <select name="lang" defaultValue={s.lang}>
                <option value="sr">Srpski</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              {l("Tema", "Theme")}
              <select name="theme" defaultValue={s.theme}>
                <option value="dark">{l("Tamna", "Dark")}</option>
                <option value="light">{l("Svetla", "Light")}</option>
                <option value="system">{l("Sistem", "System")}</option>
              </select>
            </label>
            <label>
              {l("Prvi dan meseca", "First day")}
              <input
                name="first"
                type="number"
                required
                min="1"
                max="31"
                defaultValue={s.first}
              />
            </label>
            <label>
              {l("Dan plate", "Payday")}
              <input
                name="pay"
                type="number"
                min="1"
                max="31"
                defaultValue={s.noPay ? "" : s.pay}
              />
            </label>
            <label>
              {l("Brojevi", "Numbers")}
              <select name="locale" defaultValue={s.locale}>
                {["sr-RS", "en-US", "de-DE"].map((x) => (
                  <option key={x} value={x}>
                    {(1234.56).toLocaleString(x)} · {x}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l("Datum", "Date")}
              <select name="format" defaultValue={s.format}>
                <option value="sr-RS">31.12.2026.</option>
                <option value="en-GB">31/12/2026</option>
                <option value="iso">2026-12-31</option>
              </select>
            </label>
          </div>
          <label>
            {l("Glavna valuta", "Base currency")}
            <select name="currency" defaultValue={s.currency}>
              {currencies.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <p>
            {l(
              "Kursevi za 1 EUR. Prazno polje znači da kurs nije dostupan. Novi kursevi ne menjaju sačuvane istorijske kurseve.",
              "Rates per EUR. Blank means unavailable. New rates never change saved historical rates.",
            )}
          </p>
          <div className="pair">
            {currencies.slice(1).map((c) => (
              <label key={c}>
                {c}
                <input
                  name={c}
                  inputMode="decimal"
                  defaultValue={s.rates[c] / 1e6 || ""}
                />
              </label>
            ))}
          </div>
          <label>
            {l("Dobavljač kurseva (opciono)", "Rate provider (optional)")}
            <select
              name="provider"
              defaultValue={
                window.MonetraNative ? "manual" : s.provider || "manual"
              }
            >
              <option value="manual">{l("Ručno", "Manual")}</option>
              {!window.MonetraNative && (
                <option value="frankfurter">Frankfurter</option>
              )}
            </select>
          </label>
          {window.MonetraNative && (
            <small>
              {l(
                "U Android izdanju kursevi se unose ručno; mrežno preuzimanje nije dostupno.",
                "On Android, enter rates manually; network lookup is unavailable.",
              )}
            </small>
          )}
          <button className="primary">
            {l("Sačuvaj podešavanja", "Save settings")}
          </button>
        </form>
      </section>
      {s.provider === "frankfurter" && !window.MonetraNative && (
        <section>
          <h2>{l("Istorijski kursevi", "Historical rates")}</h2>
          <input
            type="date"
            value={rateDate}
            onChange={(e) => setRateDate(e.target.value)}
            max={today()}
          />
          <button
            disabled={busy || !rateDate || !!window.MonetraNative}
            onClick={async () => {
              setBusy(true);
              try {
                const fx = await new FrankfurterProvider().rates(rateDate);
                await save((d) => recordRate(d, fx));
              } catch (e) {
                alert(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {l(
              "Preuzmi kurs (bez slanja podataka)",
              "Fetch rate (no financial data sent)",
            )}
          </button>
          <small>
            {l(
              "Preuzeti kurs ne menja stare transakcije.",
              "Fetched rates never alter existing transactions.",
            )}
          </small>
          {d.rateHistory.slice(-12).map((x) => (
            <p key={x.date}>
              {x.date} · {x.source}
            </p>
          ))}
        </section>
      )}
      <section>
        <h2>{l("Podaci i kopije", "Data & backup")}</h2>
        <p>
          {l(
            "Android koristi Keystore za finansijske zapise. U pregledaču zapisi nisu šifrovani. JSON i CSV su čitljivi bez lozinke. Brisanje podataka pregledača može ukloniti sve zapise. Čuvajte JSON kopiju na sigurnom.",
            "Android encrypts ledger records via Keystore. Browser records and plain exports are unencrypted. Clearing browser data can erase all entries. Keep JSON backups safe.",
          )}
        </p>
        {window.LedgerVault && (
          <button
            onClick={async () => {
              const v = await migrationBackup("before-vault");
              if (v && password.length >= 12)
                download(
                  await encryptBackup(JSON.stringify(v), password),
                  "json",
                );
              else alert("Proverite lozinku i dostupnost kopije");
            }}
          >
            Šifrovani izvoz pre migracije baze
          </button>
        )}
        <button
          onClick={async () => {
            if (confirm("Obrisati lokalne kontrolne kopije?"))
              for (const id of ["v1", "before-restore", "before-vault"])
                await removeCheckpoint(id);
          }}
        >
          Obriši kontrolne kopije
        </button>
        <div className="actions">
          <button
            onClick={() =>
              migrationBackup().then((v) =>
                v
                  ? download(JSON.stringify(v), "json")
                  : alert(l("Nema kopije v1", "No v1 backup")),
              )
            }
          >
            {l("Kopija pre migracije", "Pre-migration backup")}
          </button>
          <button
            onClick={() =>
              migrationBackup("before-restore").then((v) =>
                v
                  ? download(JSON.stringify(v), "json")
                  : alert(l("Nema kopije", "No checkpoint")),
              )
            }
          >
            {l("Kopija pre poslednjeg uvoza", "Pre-restore checkpoint")}
          </button>
          <button onClick={() => download(JSON.stringify(d), "json")}>
            ↓ JSON
          </button>
          <button onClick={() => download(csv(d, methods), "csv")}>
            ↓ CSV
          </button>
          <button
            onClick={() => {
              if (
                confirm(
                  l(
                    "Izvesti nešifrovan CSV sa ID oznakama transakcija?",
                    "Export unencrypted CSV including transaction IDs?",
                  ),
                )
              )
                download(csv(d, methods, true), "csv");
            }}
          >
            ↓ Memora CSV
          </button>
        </div>
        <label>
          {l(
            "Pregled Memora JSON v1 bez promene stanja i imovine",
            "Preview Memora JSON v1 without changing balances or net worth",
          )}
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              setPreview([]);
              try {
                if (file.size > 5000000) throw Error();
                const data = JSON.parse(await file.text());
                const date = /^\d{4}-\d{2}-\d{2}$/;
                if (
                  data.formatVersion !== 1 ||
                  data.sourceApp !== "Memora" ||
                  !date.test(data.from) ||
                  !date.test(data.through) ||
                  !Array.isArray(data.records) ||
                  data.records.length > 10000
                )
                  throw Error();
                const seen = new Set<string>();
                const lines = [data.from + " – " + data.through];
                for (const row of data.records) {
                  if (
                    typeof row.recordId !== "string" ||
                    !/^[\w-]{24}$/.test(row.recordId) ||
                    seen.has(row.recordId) ||
                    !["AssetValuation", "PlannedExpense"].includes(row.entityType) ||
                    !["EUR", "RSD", "USD", "GBP", "CHF"].includes(row.currency) ||
                    !Number.isSafeInteger(row.amountMinor) ||
                    row.amountMinor < 0 ||
                    typeof row.name !== "string" ||
                    row.name.length > 200 ||
                    row.postTransaction !== false ||
                    row.includeInNetWorth !== false
                  )
                    throw Error();
                  seen.add(row.recordId);
                  const label =
                    row.entityType === "AssetValuation"
                      ? l("Procena", "Valuation")
                      : l("Plan", "Plan");
                  lines.push(
                    [label, row.name, (row.amountMinor / 100).toFixed(2), row.currency].join(" · "),
                  );
                }
                setPreview(lines);
              } catch {
                alert(l("Neispravan Memora dokument", "Invalid Memora document"));
              }
            }}
          />
        </label>
        {preview.length > 0 && (
          <details open>
            <summary>Memora · {preview.length - 1}</summary>
            <button onClick={() => setPreview([])}>{l("Zatvori", "Close")}</button>
            {preview.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </details>
        )}
        <label>
          {l(
            "Lozinka za šifrovanu kopiju (12+ znakova)",
            "Encrypted backup password (12+ characters)",
          )}
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button
          disabled={password.length < 12 || !crypto.subtle}
          onClick={async () => {
            try {
              download(
                await encryptBackup(JSON.stringify(d), password),
                "json",
              );
              setPassword("");
            } catch (e) {
              alert(String(e));
            }
          }}
        >
          {l("Izvezi šifrovanu kopiju", "Export encrypted backup")}
        </button>
        <label>
          {l("Vrati JSON kopiju", "Restore JSON backup")}
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                try {
                  if (!/\.json$/i.test(file.name) || file.size > 50000000)
                    throw Error();
                  const contents = await file.text();
                  const data = restore(
                    isEncrypted(contents)
                      ? await decryptBackup(contents, password)
                      : contents,
                  );
                  setPassword("");
                  if (
                    confirm(
                      l(
                        "Zameniti SVE lokalne podatke? Broj transakcija u kopiji: ",
                        "Replace ALL local data? Transactions in backup: ",
                      ) + data.transactions.length,
                    )
                  )
                    await save(() => data);
                } catch {
                  alert(
                    l(
                      "Neispravna kopija ili datoteka preko 50 MB.",
                      "Invalid backup or file above 50 MB.",
                    ),
                  );
                }
            }}
          />
        </label>
        <button onClick={() => go("analytics")}>
          {l("Mesečni izveštaj", "Monthly report")} · PDF
        </button>
      </section>
      <LockSettings />
    </>
  );
}
