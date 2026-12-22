import { LockSettings } from "./lock";
import { currencies, type Settings } from "./model";
import { parseMoney } from "./finance";
import { restore } from "./db";
import { csv, download } from "./export";
import { useApp } from "./ui";
export function Preferences() {
  const { d, s, l, save, go, methods } = useApp();
  return (
    <>
      <section>
        <h2>{l("Upravljanje", "Manage")}</h2>
        <div className="actions">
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
              "Kursevi za 1 EUR. Prazno polje isključuje valutu. Promene kurseva i početka meseca utiču i na istorijske preglede.",
              "Rates per EUR. Blank disables a currency. Rates and month start also affect past reports.",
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
          <button className="primary">
            {l("Sačuvaj podešavanja", "Save settings")}
          </button>
        </form>
      </section>
      <section>
        <h2>{l("Podaci i kopije", "Data & backup")}</h2>
        <p>
          {l(
            "Podaci su lokalni i nisu šifrovani u aplikaciji. Brisanje podataka pregledača može ukloniti sve zapise. Čuvajte JSON kopiju na sigurnom.",
            "Local data is not encrypted by this app. Clearing browser data can erase all entries. Keep JSON backups safe.",
          )}
        </p>
        <div className="actions">
          <button onClick={() => download(JSON.stringify(d), "json")}>
            ↓ JSON
          </button>
          <button onClick={() => download(csv(d, methods), "csv")}>
            ↓ CSV
          </button>
        </div>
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
                  if (file.size > 50000000) throw Error();
                  const data = restore(await file.text());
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
