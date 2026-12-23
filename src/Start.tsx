import { useState, useEffect, useRef } from "react";
import { currencies, uid, type Settings } from "./model";
import { parseMoney, today, period } from "./finance";
import { FrankfurterProvider, importRates } from "./rates";
import { useApp } from "./ui";
const marker = "monetra.setup.1";
export function Start() {
  const { d, l, save, go } = useApp();
  const [visible, show] = useState(() => !localStorage.getItem(marker));
  const [count, more] = useState(1);
  const [unit, choose] = useState<Settings["currency"]>("RSD");
  if (
    !visible ||
    d.transactions.length ||
    d.budgets.length ||
    d.assets.length ||
    d.cards?.length ||
    d.goals.length ||
    d.rules.length ||
    d.accounts.length !== 1 ||
    d.accounts[0].opening ||
    d.accounts[0].name !== "Glavni / EUR" ||
    d.settings.currency !== "EUR"
  )
    return null;
  function done() {
    localStorage.setItem(marker, "1");
    show(false);
  }
  return (
    <section className="setup">
      <h2>{l("Podesi svoju Monetru", "Set up Monetra")}</h2>
      <p>
        {l(
          "Unesi saldo svakog računa jednom. Kartice istog računa dele stanje.",
          "Enter each account balance once. Cards on the same account share a balance.",
        )}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const v = (key: string) => String(f.get(key) || "").trim();
          if (
            await save((data) => {
              const base = data.accounts[0];
              data.settings.currency = unit;
              data.settings.pay = Number(v("pay"));
              data.settings.provider = f.has("automatic")
                ? "frankfurter"
                : "manual";
              for (let i = 0; i < count; i++) {
                const credit = v("kind" + i) === "credit";
                const amount = v("balance" + i);
                const a = {
                  ...base,
                  id: i ? uid() : base.id,
                  name: v("title" + i),
                  currency: unit,
                  opening:
                    !amount || /^0+([.,]0{1,2})?$/.test(amount)
                      ? 0
                      : (credit ? -1 : 1) * parseMoney(amount),
                  default: i === 0,
                  type: credit ? ("credit" as const) : ("checking" as const),
                };
                if (i) data.accounts.push(a);
                else data.accounts[0] = a;
                if (v("bank" + i))
                  (data.cards ??= []).push({
                    id: uid(),
                    name: a.name,
                    bank: v("bank" + i),
                    account: a.id,
                    kind: credit ? "credit" : "debit",
                  });
              }
              if (v("limit"))
                data.budgets.push({
                  id: uid(),
                  month: period(today(), data.settings.first),
                  category: null,
                  amount: parseMoney(v("limit")),
                  currency: unit,
                });
            })
          )
            done();
        }}
      >
        <label>
          {l("Glavna valuta", "Main currency")}
          <select
            value={unit}
            onChange={(e) => choose(e.target.value as Settings["currency"])}
          >
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {Array.from({ length: count }, (_, i) => (
          <div key={i}>
            <label>
              {l("Naziv računa", "Account name")}
              <input
                required
                name={"title" + i}
                defaultValue={i ? "" : l("Tekući račun", "Current account")}
                maxLength={80}
              />
            </label>
            <div className="pair">
              <select
                aria-label={l("Vrsta računa", "Account type")}
                name={"kind" + i}
              >
                <option value="checking">
                  {l("Tekući račun", "Checking")}
                </option>
                <option value="credit">
                  {l("Kreditna kartica", "Credit card")}
                </option>
              </select>
              <input
                name={"bank" + i}
                placeholder={l(
                  "Banka kartice (opciono)",
                  "Card issuer (optional)",
                )}
                maxLength={80}
              />
            </div>
            <label>
              {l("Stanje ili iznos duga", "Balance or debt owed")} · {unit}
              <input name={"balance" + i} inputMode="decimal" placeholder="0" />
            </label>
          </div>
        ))}
        <button type="button" onClick={() => more(count + 1)}>
          {l("+ Dodaj račun ili karticu", "+ Add account or card")}
        </button>
        {count > 1 && (
          <button type="button" onClick={() => more(count - 1)}>
            {l("Ukloni poslednji", "Remove last")}
          </button>
        )}
        <div className="pair">
          <label>
            {l("Dan plate", "Payday")}
            <input
              name="pay"
              required
              type="number"
              min="1"
              max="31"
              defaultValue="1"
            />
          </label>
          <label>
            {l("Mesečni budžet", "Monthly budget")}
            <input name="limit" inputMode="decimal" placeholder={unit} />
          </label>
        </div>
        <label>
          <input type="checkbox" name="automatic" defaultChecked />
          {l(
            "Automatski preuzmi kurseve sa Frankfurtera. Šalju se samo datumi i oznake valuta.",
            "Automatically fetch Frankfurter rates. Only dates and currency codes are requested.",
          )}
        </label>
        <button className="primary">
          {l("Sačuvaj i počni", "Save and start")}
        </button>
        <button type="button" onClick={done}>
          {l("Preskoči", "Skip")}
        </button>
        <button type="button" onClick={() => go("settings")}>
          {l("Vrati kopiju", "Restore backup")}
        </button>
      </form>
    </section>
  );
}
export function AutoRates() {
  const { s, d, l, save, go } = useApp();
  const day = today();
  const [failed, fail] = useState(false);
  const enabled =
    s.provider === "frankfurter" && !d.rateHistory.some((x) => x.date === day);
  const latest = useRef({ save, d, s });
  useEffect(() => {
    latest.current = { save, d, s };
  });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fail(false);
    new FrankfurterProvider()
      .rates(day)
      .then(async (fx) => {
        if (cancelled) return;
        const { save, d, s } = latest.current;
        if (
          s.provider !== "frankfurter" ||
          (d.rateHistory.some((x) => x.date === fx.date) &&
            currencies.every((c) => s.rates[c] === fx.rates[c]))
        )
          return;
        await save((data) => {
          importRates(data, fx, day);
        });
      })
      .catch(() => {
        if (!cancelled) fail(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, day]);
  return failed && enabled ? (
    <button onClick={() => go("settings")}>
      {l(
        "Kursna lista nije osvežena · Pokušaj ponovo u Opcijama",
        "Rates unavailable · Retry in Settings",
      )}
    </button>
  ) : null;
}
