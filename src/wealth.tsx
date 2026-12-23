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
import { useApp, Line, pct } from "./ui";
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
const localeTypes = [
  "Tekući",
  "Štedni",
  "Gotovina",
  "Kreditna kartica",
  "Investicioni (gotovina)",
  "Ostalo",
];
export function Accounts() {
  const { d, l, money, date, save, go } = useApp(),
    [edit, setEdit] = useState<Account | null>(null),
    [adding, add] = useState(false);
  const summary = cashSummary(d);
  return (
    <>
      <section>
        <h2>{l("Računi", "Accounts")}</h2>
        <Line
          a={l("Likvidna sredstva", "Liquid balances")}
          b={money(summary.cash)}
        />
        <Line
          a={l("Rezervisano za ciljeve", "Allocated goals")}
          b={money(summary.allocated)}
        />
        <Line
          a={l("Nerezervisano", "Unallocated cash")}
          b={money(summary.available)}
        />
        <Line
          a={l("Neto imovina (evidentirana)", "Recorded net worth")}
          b={money(summary.netWorth)}
        />
        <small>
          {l(
            "Stanja uključuju evidentirane račune i procenjeni portfolio. Nepoznati kursevi ili vrednosti prikazuju —. Kreditne obaveze unosite kao negativno stanje. Istorijski početni saldo je 0 dok ga ne unesete.",
            "Recorded accounts plus valued portfolio. Unknown rates or valuations show —. Enter credit debt as a negative balance. Migrated opening balance is zero until reconciled.",
          )}
        </small>
        <button
          onClick={() => {
            setEdit(null);
            add(true);
          }}
        >
          + {l("Novi račun", "New account")}
        </button>
        <button onClick={() => go("portfolio")}>
          {l("Portfolio", "Portfolio")}
        </button>
      </section>
      <Cards />
      <Positions />
      {adding && (
        <section>
          <form
            key={edit?.id || "new"}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const a: Account = {
                  id: edit?.id || uid(),
                  ...(val(f, "institution")
                    ? { institution: val(f, "institution") }
                    : {}),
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
                    data.accounts = data.accounts.filter((x) => x.id !== a.id);
                    data.accounts.push(a);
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
              placeholder={l("Naziv", "Name")}
              defaultValue={edit?.name}
            />
            <input
              name="institution"
              maxLength={80}
              placeholder="Banka"
              defaultValue={edit?.institution}
            />
            <select name="type" defaultValue={edit?.type || "checking"}>
              {accountTypes.map((x, i) => (
                <option key={x} value={x}>
                  {l(localeTypes[i], x)}
                </option>
              ))}
            </select>
            <select
              disabled={!!edit}
              name="currency"
              defaultValue={edit?.currency || d.settings.currency}
            >
              {currencies.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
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
      {d.accounts.map((a) => (
        <section key={a.id}>
          <h3>
            {a.name} · {a.currency}
            {a.archived ? " (×)" : ""}
          </h3>
          <Line a={a.type} b={money(accountBalance(d, a), a.currency)} />
          <button
            onClick={() => {
              setEdit(a);
              add(true);
            }}
          >
            {l("Izmeni", "Edit")}
          </button>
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
        </section>
      ))}
    </>
  );
}
function scrollToForm(node: HTMLElement | null) {
  node?.scrollIntoView({ block: "start" });
}
export function Portfolio() {
  const { d, l, money, save, date } = useApp(),
    [lot, setLot] = useState<Asset | null>(null),
    [mode, setMode] = useState<"buy" | "value" | "sell" | null>(null),
    [cur, setCur] = useState<Settings["currency"]>(d.settings.currency);
  const [closed, showClosed] = useState(false);
  const assetLabel = (type: Asset["type"]) =>
    l(
      {
        ETF: "ETF",
        stock: "Akcije",
        bond: "Obveznice",
        gold: "Zlato",
        silver: "Srebro",
        crypto: "Kripto",
        other: "Ostalo",
      }[type],
      type,
    );
  const tone = (n: number) => (n > 0 ? "in" : n < 0 ? "out" : "");
  const p = portfolio(d);
  const launch = (m: typeof mode, a: Asset | null = null) => {
    setLot(a);
    if (m === "buy") showClosed(false);
    setMode(m);
    setCur(a?.currency || d.settings.currency);
  };
  return (
    <>
      <section className="invest-summary">
        <header>
          <h2>Portfolio</h2>
          <button className="primary" onClick={() => launch("buy")}>
            + {l("Kupovina", "Buy")}
          </button>
        </header>
        {p.holdings.length ? (
          <>
            <small>{l("Trenutna vrednost", "Current value")}</small>
            <strong>{money(p.value)}</strong>
            <div className="pair">
              <div>
                <small>{l("Uloženo", "Cost basis")}</small>
                <b>{money(p.invested)}</b>
              </div>
              <div>
                <small>{l("Dobit / gubitak", "Unrealized gain")}</small>
                <b className={tone(p.value - p.invested)}>
                  {money(p.value - p.invested)}
                </b>
              </div>
            </div>
            {p.holdings.some((h) => h.realized.length > 0) && (
              <Line
                a={l("Rezultat prodaja", "Realized gains")}
                b={money(p.realized)}
              />
            )}
            {!!p.missing && (
              <p>
                {l(
                  "Za ukupan iznos dopuni cene ili kurseve koji nedostaju.",
                  "Add missing prices or exchange rates to see the total.",
                )}
              </p>
            )}
          </>
        ) : (
          <p>
            {l(
              "Dodaj prvu kupovinu da pratiš vrednost ulaganja i zaradu.",
              "Add your first purchase to track value and returns.",
            )}
          </p>
        )}
      </section>
      {mode && (
        <section ref={scrollToForm} className="investment-form">
          <h3>
            {mode === "buy"
              ? l("Nova kupovina", "New purchase")
              : (mode === "sell"
                  ? l("Prodaja", "Sale")
                  : l("Nova cena", "Update price")) +
                " · " +
                lot?.name}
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
                    <option key={x} value={x}>
                      {assetLabel(x)}
                    </option>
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
                {l("Količina", "Quantity")}
                <input required name="qty" inputMode="decimal" />
              </label>
            )}
            <label>
              {l("Cena po jedinici", "Price per unit")} ({cur})
              <input
                name="price"
                required
                inputMode="decimal"
                placeholder="0,00"
              />
            </label>
            {mode !== "value" && (
              <>
                <label>
                  {l("Ukupne naknade", "Total fees")}
                  <input name="fees" defaultValue="0" inputMode="decimal" />
                </label>
                <label>
                  {l("Račun za knjiženje (opciono)", "Cash account (optional)")}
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
      {!mode && p.holdings.length > 0 && (
        <>
          {p.holdings.some((h) => !h.remaining) && (
            <div className="seg">
              <button
                className={!closed ? "selected" : ""}
                onClick={() => showClosed(false)}
              >
                {l("Aktivna", "Open")}
              </button>
              <button
                className={closed ? "selected" : ""}
                onClick={() => showClosed(true)}
              >
                {l("Prodata", "Sold")}
              </button>
            </div>
          )}
          {!closed && !p.holdings.some((h) => h.remaining) && (
            <p>{l("Nema aktivnih ulaganja.", "No open holdings.")}</p>
          )}
          {p.holdings
            .filter((h) => (closed ? !h.remaining : h.remaining))
            .sort((a, b) => (b.val || 0) - (a.val || 0))
            .map((h) => (
              <section key={h.asset.id} className="investment">
                <header>
                  <div>
                    <small>{assetLabel(h.asset.type)}</small>
                    <h3>{h.asset.name}</h3>
                  </div>
                  <div>
                    {closed ? (
                      <b>{l("Prodato", "Sold")}</b>
                    ) : h.value === null ? (
                      <small>{l("Nedostaje cena", "Price required")}</small>
                    ) : (
                      <>
                        <b>{money(h.value, h.asset.currency)}</b>
                        <small className={tone(h.value - h.basis)}>
                          {h.value > h.basis ? "+" : ""}
                          {money(h.value - h.basis, h.asset.currency)}
                        </small>
                      </>
                    )}
                  </div>
                </header>
                {!closed && (
                  <>
                    <Line
                      a={l("Količina", "Quantity")}
                      b={h.remaining / qtyScale}
                    />
                    {p.value > 0 && (
                      <div className="allocation">
                        <span
                          style={{ width: (100 * h.val) / p.value + "%" }}
                        />
                        <small>{pct((100 * h.val) / p.value)}</small>
                      </div>
                    )}
                    <div className="pair">
                      <button onClick={() => launch("value", h.asset)}>
                        {h.latest
                          ? l("Ažuriraj cenu", "Update price")
                          : l("Unesi cenu", "Set price")}
                      </button>
                      <button onClick={() => launch("sell", h.asset)}>
                        {l("Prodaj", "Sell")}
                      </button>
                    </div>
                  </>
                )}
                <details>
                  <summary>
                    {l("Detalji i istorija", "Details and history")}
                  </summary>
                  <Line
                    a={l("Kupovina", "Purchase") + " · " + date(h.asset.date)}
                    b={h.asset.price / priceScale + " " + h.asset.currency}
                  />
                  <Line
                    a={l("Nabavna vrednost", "Cost basis")}
                    b={money(closed ? h.initial : h.basis, h.asset.currency)}
                  />
                  {h.latest && (
                    <Line
                      a={
                        l("Poslednja cena", "Latest price") +
                        " · " +
                        date(h.latest.date)
                      }
                      b={h.latest.price / priceScale + " " + h.asset.currency}
                    />
                  )}
                  {h.asset.vals
                    .slice()
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((v) => (
                      <Line
                        key={v.date}
                        a={l("Vrednost", "Value") + " · " + date(v.date)}
                        b={money(
                          product(
                            position(h.asset, v.date)?.remaining || 0,
                            v.price,
                          ),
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
      )}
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
      <Line a={l("Fiksni troškovi", "Fixed expenses")} b={money(r.fixed)} />
      <Line
        a={l("Promenljivi troškovi", "Variable expenses")}
        b={money(r.variable)}
      />
      <Line a={l("Neophodni", "Essential")} b={money(r.essential)} />
      <Line a={l("Diskrecioni", "Discretionary")} b={money(r.discretionary)} />
      <Line a={l("Nerazvrstani", "Unclassified")} b={money(r.unclassified)} />
      <Line
        a={l("Dnevni limit do kraja perioda", "Daily allowance left")}
        b={r.allowance === null ? "—" : money(r.allowance, r.budget!.currency)}
      />
      <Line
        a={l("Procena rashoda", "Estimated expenses")}
        b={money(r.forecastExpense)}
      />
      <Line
        a={l("Procena neto štednje", "Estimated net savings")}
        b={money(r.forecastSavings)}
      />
      <Line
        a={l("Prethodni mesec (isti broj dana)", "Previous month (same days)")}
        b={r.prev ? money(r.prev.expense) : "—"}
      />
      <Line
        a={l("Prošla godina (isti broj dana)", "Prior year (same days)")}
        b={r.year ? money(r.year.expense) : "—"}
      />
      <Line
        a={l("Slobodna sredstva posle ciljeva", "Unallocated cash")}
        b={money(c.available)}
      />
      <button onClick={() => go("accounts")}>{l("Računi", "Accounts")}</button>
      <button onClick={() => go("portfolio")}>Portfolio</button>
      <details>
        <summary>{l("Predstojeća ponavljanja", "Upcoming payments")}</summary>
        {r.upcoming.map((x) => (
          <Line
            key={x.rule.id + x.date}
            a={date(x.date) + " " + x.rule.description}
            b={money(x.value)}
          />
        ))}
      </details>
      <small>
        {l(
          "Procena koristi evidentirane transakcije i aktivna pravila, nije garancija. Stariji kursevi mogu biti procene; klasifikacija može biti ručna.",
          "Estimates use recorded transactions and active schedules, not guarantees. Legacy rates may be estimates; classifications can be overridden.",
        )}
      </small>
    </section>
  );
}
