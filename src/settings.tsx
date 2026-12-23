import { removeCheckpoint } from "./db";
import { useState } from "react";
import { FrankfurterProvider, importRates } from "./rates";
import {
  checkBackupSize,
  encryptBackup,
  decryptBackup,
  isEncrypted,
} from "./security";
import { today } from "./finance";
import { LockSettings } from "./lock";
import { currencies, type Settings } from "./model";
import { parseMoney } from "./finance";
import { migrationBackup, restore } from "./db";
import { csv, download } from "./export";
import { useApp } from "./ui";
export function Preferences() {
  const { d, s, l, save, go, methods } = useApp();
  const [rateDate, setRateDate] = useState(today()),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState("");
  return (
    <>
      <section>
        <h2>{l("Profil", "Profile")}</h2>
        <div className="actions">
          <button className="primary" onClick={() => go("accounts")}>
            {l("Trenutno stanje", "Current balances")}
          </button>
          <button onClick={() => go("budgets")}>
            {l("Budžeti", "Budgets")}
          </button>
          <button onClick={() => go("inbox")}>
            {l("Uvezi izvod", "Import statement")}
          </button>
          <button
            onClick={() =>
              document.getElementById("personal")?.scrollIntoView()
            }
          >
            {l("Valuta i plata", "Currency and payday")}
          </button>
          <button
            onClick={() => document.getElementById("rates")?.scrollIntoView()}
          >
            {l("Kursna lista", "Exchange rates")}
          </button>
          <button
            onClick={() => document.getElementById("backup")?.scrollIntoView()}
          >
            {l("Rezervna kopija", "Backup")}
          </button>
        </div>
        {window.MonetraUpdates && (
          <>
            <button onClick={() => window.MonetraUpdates?.check()}>
              {l("Proveri ažuriranja", "Check for updates")}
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
              {l("Izvezi dijagnostiku", "Export diagnostics")}
            </button>
          </>
        )}
        <div className="actions">
          <button onClick={() => go("portfolio")}>
            {l("Portfolio", "Portfolio")}
          </button>
          <button onClick={() => go("categories")}>
            {l("Kategorije", "Categories")}
          </button>
          <button onClick={() => go("rules")}>
            {l("Ponavljanja", "Schedules")}
          </button>
          <button onClick={() => go("goals")}>{l("Ciljevi", "Goals")}</button>
        </div>
      </section>
      <section id="personal">
        <h2>{l("Lična podešavanja", "Preferences")}</h2>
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
                    currency: v("currency"),
                    first: +v("first"),
                    pay: +v("pay"),
                    theme: v("theme"),
                    lang: v("lang"),
                    locale: v("locale"),
                    format: v("format"),
                    rates,
                    provider: v("provider") as Settings["provider"],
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
                required
                min="1"
                max="31"
                defaultValue={s.pay}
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
          <details>
            <summary>
              {l("Ručno podešavanje kurseva", "Manual exchange rates")}
            </summary>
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
          </details>
          <label>
            {l("Osvežavanje kurseva", "Exchange rate updates")}
            <select name="provider" defaultValue={s.provider || "manual"}>
              <option value="manual">{l("Ručno", "Manual")}</option>
              <option value="frankfurter">
                {l("Automatski · Frankfurter", "Automatic · Frankfurter")}
              </option>
            </select>
          </label>
          <button className="primary">
            {l("Sačuvaj podešavanja", "Save settings")}
          </button>
        </form>
      </section>
      <section id="rates">
        <h2>{l("Kursna lista", "Exchange rates")}</h2>
        <p>
          {l(
            "Vrednost 1 EUR. Frankfurter dobija samo raspon datuma i valute. Ako danas nema kursa, prikazuje se poslednji objavljeni.",
            "Value of 1 EUR. Frankfurter receives only a date range and currency codes. The latest published table is used when today's is unavailable.",
          )}
        </p>
        {currencies.slice(1).map((c) => (
          <div className="line" key={c}>
            <span>{c}</span>
            <strong>
              {s.rates[c]
                ? (s.rates[c] / 1e6).toLocaleString(s.locale, {
                    maximumFractionDigits: 6,
                  })
                : "—"}
            </strong>
          </div>
        ))}
        <label>
          {l("Datum kursne liste", "Rate date")}
          <input
            type="date"
            max={today()}
            value={rateDate}
            onChange={(e) => setRateDate(e.target.value)}
          />
        </label>
        <button
          disabled={busy || !rateDate}
          onClick={async () => {
            setBusy(true);
            try {
              const fx = await new FrankfurterProvider().rates(rateDate);
              if (
                await save((data) => {
                  importRates(data, fx, rateDate);
                })
              )
                alert(
                  l("Preuzeta kursna lista za ", "Fetched table for ") +
                    fx.date,
                );
            } catch {
              alert(
                l(
                  "Kursevi trenutno nisu dostupni. Proveri vezu ili unesi kurs ručno.",
                  "Rates unavailable. Check your connection or enter rates manually.",
                ),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "…" : l("Preuzmi kurseve", "Fetch rates")}
        </button>
        {d.rateHistory.length > 0 && (
          <details>
            <summary>{l("Sačuvane kursne liste", "Saved rate tables")}</summary>
            {[...d.rateHistory]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 12)
              .map((x) => (
                <p key={x.date}>
                  {x.date} · 1 EUR = {x.rates.RSD / 1e6 || "—"} RSD
                </p>
              ))}
          </details>
        )}
      </section>
      <section id="backup">
        <h2>{l("Rezervna kopija", "Backup")}</h2>
        <p>
          {l(
            "Sačuvaj račune, promet, budžete i podešavanja u jednoj datoteci. Za vraćanje zaštićene kopije trebaće ti lozinka.",
            "Save accounts, activity, budgets and settings in one file. Keep the password to restore a protected backup.",
          )}
        </p>
        <button onClick={() => download(JSON.stringify(d), "json")}>
          {l(
            "Izvezi podatke i podešavanja · JSON",
            "Export data and settings · JSON",
          )}
        </button>
        <small>
          {l(
            "Ova datoteka je bez lozinke. Za zaštitu koristi šifrovanu kopiju ispod.",
            "This file has no password. Use encrypted backup below for protection.",
          )}
        </small>
        <button
          onClick={() =>
            download(
              JSON.stringify({
                format: "monetra-settings",
                version: 1,
                settings: s,
              }),
              "json",
            )
          }
        >
          {l("Izvezi samo podešavanja", "Export settings only")}
        </button>
        <button onClick={() => download(csv(d, methods), "csv")}>
          {l("Izvezi promet · CSV", "Export activity · CSV")}
        </button>
        <details>
          <summary>
            {l("Napredno · lokalne kopije", "Advanced · local checkpoints")}
          </summary>
          {window.LedgerVault && (
            <button
              onClick={async () => {
                try {
                  const v = await migrationBackup("before-vault");
                  if (v && password.length >= 12)
                    download(
                      await encryptBackup(JSON.stringify(v), password),
                      "json",
                    );
                  else
                    alert(
                      l(
                        "Proverite lozinku i dostupnost kopije",
                        "Check your password and backup availability",
                      ),
                    );
                } catch {
                  alert(
                    l(
                      "Proverite kopiju i ograničenje od 50 MB.",
                      "Check backup availability and the 50 MB size limit.",
                    ),
                  );
                }
              }}
            >
              {l(
                "Šifrovani izvoz pre migracije baze",
                "Encrypted pre-migration export",
              )}
            </button>
          )}
          <button
            onClick={async () => {
              if (
                confirm(
                  l(
                    "Obrisati lokalne kontrolne kopije?",
                    "Delete local checkpoints?",
                  ),
                )
              )
                for (const id of ["v1", "before-restore", "before-vault"])
                  await removeCheckpoint(id);
            }}
          >
            {l("Obriši kontrolne kopije", "Delete checkpoints")}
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
          </div>
        </details>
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
                  checkBackupSize(file.size, true);
                  if (!/\.json$/i.test(file.name)) throw Error();
                  const contents = await file.text();
                  const encrypted = isEncrypted(contents);
                  checkBackupSize(file.size, encrypted);
                  const data = restore(
                    encrypted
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
                      "Neispravna kopija ili prekoračenje limita (50 MB podataka, 70 MB šifrovano).",
                      "Invalid backup or limit exceeded (50 MB data, 70 MB encrypted).",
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
