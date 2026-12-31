import { sufficient } from "./experience";
import { rows as currentRows } from "./finance";
import { Positions } from "./Positions";
import { Cards } from "./Cards";
import { useState } from "react";
import {
  type Account,
  type Asset,
  accountTypes,
  assetTypes,
  currencies,
  uid,
  type Settings,
} from "./model";
import {
  accountBalance,
  balanceHistory,
  portfolio,
  position,
  product,
  qtyScale,
  priceScale,
  cashSummary,
  snapshot,
  report,
} from "./ledger";
import { parseMoney, today } from "./finance";
import { useApp, Line, pct, typeName, assetName } from "./ui";
const val = (f: FormData, k: string) => String(f.get(k) || "");
const positive = (f: FormData, k: string, n = 2) => parseMoney(val(f, k), n);
const signed = (f: FormData, k: string) => {
  const v = val(f, k).trim();
  return !v || Number(v.replace(",", ".")) === 0
    ? 0
    : v.startsWith("-")
      ? -parseMoney(v.slice(1))
      : parseMoney(v);
};
export function Accounts({
  setup = false,
  create = false,
}: {
  setup?: boolean;
  create?: boolean;
}) {
  const { d, l, money, date, save, go } = useApp(),
    [edit, setEdit] = useState<Account | null>(null),
    [adding, add] = useState(create);
  const summary = cashSummary(d);
  return (
    <>
      <section>
        {setup ? (
          <p>
            {l(
              "Dodaj odvojeno svaki račun i gotovinu. Upiši koliko novca imaš na svakom i na koji datum. Za dug koristi znak minus. Sačuvaj svaki račun pre nastavka.",
              "Add each account and cash separately. Enter each balance and its date. Use a negative amount for debt. Save each account before continuing.",
            )}
          </p>
        ) : (
          <>
            <h2>{l("Računi", "Accounts")}</h2>
            <Line
              a={l(
                "Ukupno na izabranim računima",
                "Total in selected accounts",
              )}
              b={money(summary.cash)}
            />
            <small>
              {l(
                "Za svaki račun ili gotovinu unesi stanje samo jednom. Novac koji preneseš između računa nije trošak.",
                "Enter each balance once. Moving money between your accounts is a transfer.",
              )}
            </small>
          </>
        )}
        {!adding && (
          <button
            onClick={() => {
              setEdit(null);
              add(true);
            }}
          >
            + {l("Novi račun", "New account")}
          </button>
        )}
        {!setup && d.settings.portfolioWidget && (
          <button onClick={() => go("portfolio")}>Portfolio</button>
        )}
      </section>
      {!setup && (
        <>
          <Cards />
          <Positions />
        </>
      )}
      {adding && (
        <section>
          <form
            key={edit?.id || "new"}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const a: Account = {
                  ...edit,
                  id: edit?.id || uid(),
                  icon: val(f, "icon"),
                  color: val(f, "color"),
                  included: val(f, "type") !== "credit" && f.has("included"),
                  institution: val(f, "institution").trim() || undefined,
                  name: val(f, "name"),
                  type: val(f, "type") as Account["type"],
                  currency: (edit?.currency ||
                    val(f, "currency")) as Account["currency"],
                  opening: signed(f, "opening"),
                  opened: val(f, "opened"),
                  created: edit?.created || today(),
                  archived: edit?.archived || false,
                  default: edit?.default || false,
                };
                if (
                  await save((data) => {
                    // Browser storage reloads accounts by UUID. Preserve the displayed
                    // order across edits and append new accounts after the current ones.
                    const ordered = [...data.accounts].sort((x, y) =>
                      (x.rank ?? 0) - (y.rank ?? 0));
                    const i = ordered.findIndex((x) => x.id === a.id);
                    if (i >= 0) ordered[i] = a;
                    else ordered.push(a);
                    ordered.forEach((x, rank) => { x.rank = rank; });
                    data.accounts = ordered;
                  })
                )
                  add(false);
              } catch (err) {
                alert(String(err));
              }
            }}
          >
            <input
              name="name"
              required
              placeholder={l(
                "Naziv, npr. Plata ili Gotovina",
                "Name, e.g. Salary or Cash",
              )}
              defaultValue={edit?.name}
            />
            <input
              name="institution"
              maxLength={80}
              placeholder={l("Banka (opciono)", "Bank (optional)")}
              defaultValue={edit?.institution}
            />
            <details>
              <summary>
                {l(
                  "Boja, ikonica i prikaz u zbiru",
                  "Color, icon and inclusion in total",
                )}
              </summary>
              <div className="pair">
                <label>
                  {l("Ikonica", "Icon")}
                  <select name="icon" defaultValue={edit?.icon || "🏦"}>
                    {["🏦", "💳", "👛", "💵", "💰", "📈"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {l("Boja", "Color")}
                  <input
                    type="color"
                    name="color"
                    defaultValue={edit?.color || "#48d7b0"}
                  />
                </label>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  name="included"
                  defaultChecked={
                    edit?.included ??
                    (!edit ||
                      !["credit", "investment", "other"].includes(edit.type))
                  }
                />
                {l(
                  "Uključi u raspoloživo (bez kredita)",
                  "Include in available funds (except credit)",
                )}
              </label>
            </details>
            <label>
              {l("Vrsta računa", "Account type")}
              <select name="type" defaultValue={edit?.type || "checking"}>
                {accountTypes.map((x) => (
                  <option key={x} value={x}>
                    {typeName(x, l)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l("Valuta", "Currency")}
              <select
                disabled={!!edit}
                name="currency"
                defaultValue={edit?.currency || d.settings.currency}
              >
                {currencies.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              {l(
                "Početno stanje (može biti negativno)",
                "Opening balance (may be negative)",
              )}
              <input
                name="opening"
                inputMode="decimal"
                defaultValue={(edit?.opening || 0) / 100}
              />
            </label>
            <label>
              {l("Datum početnog stanja", "Opening date")}
              <input
                type="date"
                name="opened"
                required
                defaultValue={edit?.opened || today()}
              />
            </label>
            <button className="primary">{l("Sačuvaj", "Save")}</button>
            <button type="button" onClick={() => add(false)}>
              {l("Otkaži", "Cancel")}
            </button>
          </form>
        </section>
      )}
      {d.accounts
        .filter((a) => !setup || !a.archived)
        .sort((x, y) => (x.rank ?? 0) - (y.rank ?? 0))
        .map((a) => (
          <section key={a.id}>
            <h3>
              {a.name} · {a.currency}
              {a.archived ? " (×)" : ""}
            </h3>
            <Line
              a={typeName(a.type, l)}
              b={money(accountBalance(d, a), a.currency)}
            />
            <button
              onClick={() => {
                setEdit(a);
                add(true);
              }}
            >
              {l("Izmeni", "Edit")}
            </button>
            {!setup && (
              <>
                <button
                  onClick={() =>
                    save((data) => {
                      const acc = data.accounts.find((x) => x.id === a.id)!;
                      acc.archived = !a.archived;
                      if (acc.archived) acc.default = false;
                    })
                  }
                >
                  {a.archived
                    ? l("Aktiviraj", "Unarchive")
                    : l("Arhiviraj", "Archive")}
                </button>
                <details>
                  <summary>{l("Istorija stanja", "Balance history")}</summary>
                  {balanceHistory(d, a)
                    .slice(-100)
                    .reverse()
                    .map((x) => (
                      <Line
                        key={x.date}
                        a={date(x.date)}
                        b={money(x.balance, a.currency)}
                      />
                    ))}
                </details>
              </>
            )}
          </section>
        ))}
    </>
  );
}
export function Portfolio() {
  const { d, l, money, save, date } = useApp(),
    [lot, setLot] = useState<Asset | null>(null),
    [mode, setMode] = useState<"buy" | "value" | "sell" | null>(null),
    [cur, setCur] = useState<Settings["currency"]>(d.settings.currency);
  const p = portfolio(d);
  const launch = (m: typeof mode, a: Asset | null = null) => {
    setLot(a);
    setMode(m);
    setCur(a?.currency || d.settings.currency);
  };
  return (
    <>
      <section>
        <h2>Portfolio</h2>
        <Line
          a={l("Preostala uložena sredstva", "Remaining cost basis")}
          b={money(p.invested)}
        />
        <Line a={l("Trenutna vrednost", "Current value")} b={money(p.value)} />
        <Line
          a={l("Nerealizovana dobit/gubitak", "Unrealized P/L")}
          b={money(p.value - p.invested)}
        />
        <Line
          a={l("Realizovana dobit/gubitak", "Realized P/L")}
          b={money(p.realized)}
        />
        <small>
          {l(
            "Ručne cene; ukupno je nepoznato ako nedostaje cena ili kurs. Portfolio kupovine nisu potrošnja. Povežite račun samo ako novčani tok već nije knjižen.",
            "Manual prices; totals unknown if prices or rates are missing. Purchases are not consumption. Link cash only if the cash flow has not already been recorded.",
          )}
        </small>
        <button onClick={() => launch("buy")}>
          + {l("Kupovina", "Purchase")}
        </button>
      </section>
      {mode && (
        <section>
          <h3>
            {mode === "buy"
              ? l("Nova kupovina", "New purchase")
              : mode === "sell"
                ? l("Prodaja", "Sale")
                : l("Vrednovanje", "Valuation")}
          </h3>
          <form
            key={mode + lot?.id}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const entryDate = val(f, "date"),
                  price =
                    mode === "value"
                      ? Number(val(f, "price").replace(",", ".")) === 0
                        ? 0
                        : positive(f, "price", 6)
                      : positive(f, "price", 6),
                  fees = mode === "value" ? 0 : signed(f, "fees");
                if (price < 0 || fees < 0 || entryDate > today())
                  throw Error(
                    l(
                      "Neispravna cena, naknada ili datum",
                      "Invalid price, fee or date",
                    ),
                  );
                if (
                  await save((data) => {
                    const fx = snapshot(data, entryDate),
                      account = val(f, "account") || null;
                    if (mode === "buy") {
                      data.assets.push({
                        id: uid(),
                        name: val(f, "name"),
                        type: val(f, "type") as Asset["type"],
                        quantity: positive(f, "qty", 8),
                        price,
                        fees,
                        date: entryDate,
                        currency: cur,
                        fx,
                        account,
                        vals: [],
                        sales: [],
                      });
                    } else if (lot) {
                      const a = data.assets.find((x) => x.id === lot.id)!;
                      if (mode === "value") {
                        a.vals = a.vals.filter((x) => x.date !== entryDate);
                        a.vals.push({ date: entryDate, price, fx });
                      } else {
                        a.sales.push({
                          id: uid(),
                          date: entryDate,
                          quantity: positive(f, "qty", 8),
                          price,
                          fees,
                          fx,
                          account,
                        });
                      }
                    }
                  })
                )
                  setMode(null);
              } catch (err) {
                alert(String(err));
              }
            }}
          >
            {mode === "buy" && (
              <>
                <input
                  name="name"
                  required
                  placeholder={l("Naziv imovine", "Asset name")}
                />
                <select name="type">
                  {assetTypes.map((x) => (
                    <option key={x} value={x}>{assetName(x, l)}</option>
                  ))}
                </select>
                <select
                  value={cur}
                  onChange={(e) =>
                    setCur(e.target.value as Settings["currency"])
                  }
                >
                  {currencies.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </>
            )}
            {mode !== "value" && (
              <label>
                {l("Količina (8 decimala)", "Quantity (8 decimals)")}
                <input required name="qty" inputMode="decimal" />
              </label>
            )}
            <label>
              {l("Cena po jedinici", "Price per unit")} ({cur})
              <input
                name="price"
                required
                inputMode="decimal"
                placeholder="0.000000"
              />
            </label>
            {mode !== "value" && (
              <>
                <label>
                  {l("Ukupne naknade", "Total fees")}
                  <input name="fees" defaultValue="0" inputMode="decimal" />
                </label>
                <label>
                  {l(
                    "Povezani novčani račun (opciono)",
                    "Cash account (optional)",
                  )}
                  <select name="account">
                    <option value="">
                      {l(
                        "Već evidentirano / bez knjiženja",
                        "Already tracked / no posting",
                      )}
                    </option>
                    {d.accounts
                      .filter((a) => a.currency === cur && !a.archived)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
            <input
              name="date"
              type="date"
              required
              defaultValue={today()}
              max={today()}
            />
            <button className="primary">{l("Sačuvaj", "Save")}</button>
            <button type="button" onClick={() => setMode(null)}>
              {l("Otkaži", "Cancel")}
            </button>
          </form>
        </section>
      )}
      {p.holdings.map((h) => (
        <section key={h.asset.id}>
          <h3>
            {h.asset.name} · {assetName(h.asset.type, l)}
          </h3>
          <Line a={l("Količina", "Quantity")} b={h.remaining / qtyScale} />
          <Line
            a={l("Kupovina", "Purchase")}
            b={
              date(h.asset.date) +
              " · " +
              h.asset.price / priceScale +
              " " +
              h.asset.currency
            }
          />
          <Line
            a={l("Vrednost", "Value")}
            b={h.value === null ? "—" : money(h.value, h.asset.currency)}
          />
          <Line
            a={l("Udeo", "Allocation")}
            b={pct(p.value > 0 ? (h.val / p.value) * 100 : null)}
          />
          <Line
            a={l("Nabavna vrednost", "Basis")}
            b={money(h.basis, h.asset.currency)}
          />
          <small>
            {h.latest
              ? date(h.latest.date)
              : l("Nema vrednovanja", "No valuation")}
          </small>
          <button onClick={() => launch("value", h.asset)}>
            {l("Unesi cenu", "Set price")}
          </button>
          <button
            disabled={!h.remaining}
            onClick={() => launch("sell", h.asset)}
          >
            {l("Prodaj", "Sell")}
          </button>
          <details>
            <summary>
              {l("Istorija cena i prodaja", "Price and sale history")}
            </summary>
            {h.asset.vals
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((v) => (
                <Line
                  key={v.date}
                  a={date(v.date)}
                  b={money(
                    product(position(h.asset, v.date)?.remaining || 0, v.price),
                    h.asset.currency,
                  )}
                />
              ))}
            {h.realized.map((s) => (
              <Line
                key={s.id}
                a={date(s.date) + " · " + l("Prodaja", "Sale")}
                b={money(s.net - s.basis, h.asset.currency)}
              />
            ))}
          </details>
        </section>
      ))}
    </>
  );
}
export function Intelligence() {
  const { d, m, money, l, date, go } = useApp(),
    r = report(d, m),
    c = cashSummary(d);
  return (
    <section>
      <h2>{l("Finansijski pregled", "Financial intelligence")}</h2>
      {sufficient(currentRows(d, m)) && Number.isFinite(r.forecastExpense) && Number.isFinite(r.forecastSavings) ? (
        <>
          <Line
            a={l("Projekcija rashoda do kraja meseca", "Projected month-end expenses")}
            b={money(r.forecastExpense)}
          />
          <Line
            a={l("Procena neto štednje", "Estimated net savings")}
            b={money(r.forecastSavings)}
          />
          <small>
            {l(
              "Dani praćenja · " +
                r.covered +
                " · prethodni meseci · " +
                r.historyMonths +
                ". Uključene su zakazane obaveze. Veliki izdaci imaju ograničen uticaj na procenu preostalih dana.",
              "Days tracked · " +
                r.covered +
                " · prior months · " +
                r.historyMonths +
                ". Includes scheduled bills. Large expenses have limited impact on remaining days.",
            )}
          </small>
        </>
      ) : (
        <p>
          {l(
            "Još nema dovoljno podataka za pouzdanu procenu.",
            "Not enough data for a reliable estimate yet.",
          )}
        </p>
      )}
      <details>
        <summary>
          {l(
            "Detalji troškova i planirane obaveze",
            "Expense details and planned payments",
          )}
        </summary>
        <Line a={l("Fiksni troškovi", "Fixed expenses")} b={money(r.fixed)} />
        <Line
          a={l("Promenljivi troškovi", "Variable expenses")}
          b={money(r.variable)}
        />
        <Line a={l("Neophodni", "Essential")} b={money(r.essential)} />
        <Line
          a={l("Diskrecioni", "Discretionary")}
          b={money(r.discretionary)}
        />
        <Line a={l("Nerazvrstani", "Unclassified")} b={money(r.unclassified)} />
        <Line
          a={l("Dnevni limit do kraja perioda", "Daily allowance left")}
          b={
            r.allowance === null ? "—" : money(r.allowance, r.budget!.currency)
          }
        />
        <Line
          a={l("Slobodna sredstva posle ciljeva", "Unallocated cash")}
          b={money(c.available)}
        />
        <button onClick={() => go("accounts")}>
          {l("Računi", "Accounts")}
        </button>
        {d.settings.portfolioWidget && (
          <button onClick={() => go("portfolio")}>Portfolio</button>
        )}
        {r.upcoming.length > 0 && (
          <details>
            <summary>
              {l("Predstojeća ponavljanja", "Upcoming payments")}
            </summary>
            {r.upcoming.map((x) => (
              <Line
                key={x.rule.id + x.date}
                a={date(x.date) + " " + x.rule.description}
                b={money(x.value)}
              />
            ))}
          </details>
        )}
        <small>
          {l(
            "Procena koristi evidentirane transakcije i aktivna pravila, nije garancija. Stariji kursevi mogu biti procene; klasifikacija može biti ručna.",
            "Estimates use recorded transactions and active schedules, not guarantees. Legacy rates may be estimates; classifications can be overridden.",
          )}
        </small>
      </details>
    </section>
  );
}
