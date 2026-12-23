import { removeCheckpoint } from "./db";
import { useState } from "react";
import { FrankfurterProvider, recordRate } from "./rates";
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
        <h2>{l("Upravljanje", "Manage")}</h2>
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
          <button onClick={() => go("accounts")}>
            {l("Računi", "Accounts")}
          </button>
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
              if (!rates[v("currency") as Settings["currency"]])
                throw Error(l("Unesite kurs", "Enter rate"));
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
            <select name="provider" defaultValue={s.provider || "manual"}>
              <option value="manual">{l("Ručno", "Manual")}</option>
              <option value="frankfurter">Frankfurter</option>
            </select>
          </label>
          <button className="primary">
            {l("Sačuvaj podešavanja", "Save settings")}
          </button>
        </form>
      </section>
      {s.provider === "frankfurter" && (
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
              "Android APK nema mrežnu dozvolu; koristite ručni unos. Preuzeti kurs ne menja stare transakcije.",
              "Android APK has no network permission; use manual entry. Fetched rates never alter existing transactions.",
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
          <button onClick={() => download(JSON.stringify(d), "json")}>
            ↓ JSON
          </button>
          <button onClick={() => download(csv(d, methods), "csv")}>
            ↓ CSV
          </button>
        </div>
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
