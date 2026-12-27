import { removeCheckpoint } from "./db";
import { useState } from "react";
import { FrankfurterProvider, recordRate, enterRates } from "./rates";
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
  const [rateDate, setRateDate] = useState(today()),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState(""),
    [rateMessage, describe] = useState("");
  const exact = d.rateHistory.find((x) => x.date === rateDate);
  const selectDate = (date: string) => {
    setRateDate(date);
    describe("");
  };
  return (
    <>
      <section>
        <h2>{l("Upravljanje", "Manage")}</h2>
        {import.meta.env.VITE_MONETRA_PLAY !== "1" && window.MonetraUpdates && (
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
      <section id="notice-settings" tabIndex={-1}>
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
      <section id="notice-rates" tabIndex={-1}>
        <h2>{l("Istorijski kursevi", "Historical rates")}</h2>
        <p>
          {l(
            "Unesi vrednost 1 EUR na izabrani datum. Prazna polja zadržavaju ranije vrednosti za taj dan. Knjižene transakcije zadržavaju originalni kurs.",
            "Enter the value of 1 EUR on this date. Blank fields keep any rates already saved for the day. Posted transactions keep their original rates.",
          )}
        </p>
        <form
          key={JSON.stringify(exact) || "new"}
          onChange={() => describe("")}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !rateDate) return;
            const f = new FormData(e.currentTarget);
            const values = Object.fromEntries(currencies.slice(1).map((c) =>
              [c, String(f.get("fx" + c) || "")]));
            if (exact && !confirm(l(
              "Ažurirati kurseve za izabrani datum?",
              "Update rates for the selected date?",
            ))) return;
            setBusy(true);
            try {
              const ok = await save((data) => enterRates(data, rateDate, values, !!exact),
                () => describe(l(
                  "Proveri datum i unesi bar jedan pozitivan kurs sa najviše šest decimala.",
                  "Check the date and enter at least one positive rate with up to six decimal places.",
                )));
              if (ok) describe(l("Kurs je sačuvan.", "Rate saved."));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            {l("Datum kursa", "Rate date")}
            <input name="rateDate" type="date" required value={rateDate}
              disabled={busy} max={today()} onChange={(e) => selectDate(e.target.value)} />
          </label>
          <div className="pair" key={rateDate}>
            {currencies.slice(1).map((c) => (
              <label key={c}>
                {c}
                <input name={"fx" + c} inputMode="decimal" disabled={busy}
                  defaultValue={exact?.rates[c] ? exact.rates[c] / 1e6 : ""} />
              </label>
            ))}
          </div>
          <button disabled={busy || !rateDate}>
            {exact ? l("Ažuriraj kurs", "Update rate") : l("Sačuvaj kurs", "Save rate")}
          </button>
        </form>
        {s.provider === "frankfurter" && !window.MonetraNative && (
          <button
            disabled={busy || !rateDate || !!exact}
            onClick={async () => {
              if (window.MonetraNative) return;
              setBusy(true);
              try {
                const fx = await new FrankfurterProvider().rates(rateDate);
                if (await save((d) => recordRate(d, fx)))
                  describe(l("Kurs je preuzet.", "Rate downloaded."));
              } catch {
                describe(l("Kurs nije dostupan za ovaj datum.", "No rate available for this date."));
              } finally {
                setBusy(false);
              }
            }}
          >
            {l("Preuzmi kurs (bez slanja podataka)", "Fetch rate (no financial data sent)")}
          </button>
        )}
        <small role="status">{rateMessage}</small>
        {[...d.rateHistory].sort((a,b) => b.date.localeCompare(a.date)).slice(0,12).map((x) => (
          <button className="route" key={x.date} disabled={busy}
            onClick={() => selectDate(x.date)}>
            {x.date} · {x.source === "provider" ? "Frankfurter" :
              x.source === "manual" ? l("Ručni unos", "Manual") : l("Sačuvan kurs", "Saved rate")}
          </button>
        ))}
      </section>
      <section id="notice-backup" tabIndex={-1}>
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
              else alert(l("Proveri lozinku i dostupnost kopije", "Check your password and backup availability"));
            }}
          >
            {l("Šifrovani izvoz pre migracije baze", "Encrypted export before database migration")}
          </button>
        )}
        <button
          onClick={async () => {
            if (confirm(l("Obrisati lokalne kontrolne kopije?", "Delete local recovery copies?")))
              for (const id of ["v1", "before-restore", "before-vault"])
                await removeCheckpoint(id);
          }}
        >
          {l("Obriši kontrolne kopije", "Delete recovery copies")}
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
