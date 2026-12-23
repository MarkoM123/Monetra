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
  unusedDefault,
  openingForBalance,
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
  const accounts = d.accounts.filter((a) => !unusedDefault(d, a));
  const summary = cashSummary(d);
  const launchAccount = (a: Account | null) => {
    setEdit(a);
    add(true);
  };
  return (
    <>
      <section className="invest-summary">
        <header>
          <h2>{l("Trenutno stanje", "Current balances")}</h2>
          <button onClick={() => go("settings")}>
            {l("Profil", "Profile")}
          </button>
        </header>
        <small>
          {l("Tekući računi, štednja i gotovina", "Checking, savings and cash")}
        </small>
        <strong>{money(summary.cash)}</strong>
        {!Number.isFinite(summary.cash) && (
          <small>
            {l(
              "Za zbir u glavnoj valuti dopuni kurseve u profilu.",
              "Add exchange rates in your profile to see the total.",
            )}
          </small>
        )}
        <button className="primary" onClick={() => launchAccount(null)}>
          + {l("Dodaj račun", "Add account")}
        </button>
        <p>
          {l(
            "Dodaj svaki račun posebno, na primer Kartica 1 i Kartica 2. Za novac u novčaniku izaberi Gotovina. Kartice istog računa dele stanje.",
            "Add each account separately. Choose Cash for your wallet. Cards on the same account share a balance.",
          )}
        </p>
      </section>
      {adding && (
        <section key={edit?.id || "new"} ref={scrollToForm}>
          <h3>
            {edit
              ? l("Izmeni račun", "Edit account")
              : l("Dodaj račun", "Add account")}
          </h3>
          <form
            key={edit?.id || "new"}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const currency =
                  edit?.currency || (val(f, "currency") as Account["currency"]);
                const blank = !edit
                  ? d.accounts.find(
                      (x) => x.currency === currency && unusedDefault(d, x),
                    )
                  : undefined;
                const name = val(f, "name").trim();
                if (
                  !name ||
                  accounts.some(
                    (x) =>
                      x.id !== edit?.id &&
                      !x.archived &&
                      x.currency === currency &&
                      x.name.toLowerCase() === name.toLowerCase() &&
                      x.name !== edit?.name,
                  )
                )
                  throw Error(
                    l(
                      "Unesi jedinstven naziv računa.",
                      "Enter a unique account name.",
                    ),
                  );
                const a: Account = {
                  id: edit?.id || blank?.id || uid(),
                  ...(val(f, "institution")
                    ? { institution: val(f, "institution") }
                    : {}),
                  name,
                  type: val(f, "type") as Account["type"],
                  currency,
                  opening: edit
                    ? openingForBalance(d, edit, signed(f, "opening"))
                    : signed(f, "opening"),
                  opened: val(f, "opened") || today(),
                  created: edit?.created || today(),
                  archived: edit?.archived || false,
                  default: edit?.default || !!blank,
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
            <label>
              {l("Naziv računa", "Account name")}
              <input
                name="name"
                maxLength={80}
                required
                placeholder={l(
                  "Kartica 1, Kartica 2, Gotovina…",
                  "Card 1, Card 2, Cash…",
                )}
                defaultValue={edit?.name}
              />
            </label>
            <input
              name="institution"
              maxLength={80}
              placeholder={l("Banka (opciono)", "Bank (optional)")}
              defaultValue={edit?.institution}
            />
            <label>
              {l("Vrsta računa", "Account type")}
              <select
                name="type"
                defaultValue={edit?.type || "checking"}
                onChange={(e) => {
                  const input = e.target.form!.elements.namedItem(
                    "name",
                  ) as HTMLInputElement;
                  if (e.target.value === "cash" && !input.value)
                    input.value = l("Gotovina", "Cash");
                }}
              >
                {accountTypes.map((x, i) => (
                  <option key={x} value={x}>
                    {l(localeTypes[i], x)}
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
              {l("Trenutno stanje", "Current balance")}
              <input
                name="opening"
                required
                inputMode="text"
                defaultValue={edit ? accountBalance(d, edit) / 100 : 0}
              />
            </label>
            <small>
              {l(
                "Dug upiši sa znakom minus. Promena stanja koriguje početno stanje bez dodavanja transakcije.",
                "Enter debt as a negative amount. Editing adjusts the opening balance without adding a transaction.",
              )}
            </small>
            <details>
              <summary>{l("Datum početnog stanja", "Opening date")}</summary>
              <input
                type="date"
                name="opened"
                required
                max={today()}
                defaultValue={edit?.opened || today()}
              />
            </details>
            <button className="primary">{l("Sačuvaj", "Save")}</button>
            <button type="button" onClick={() => add(false)}>
              {l("Otkaži", "Cancel")}
            </button>
          </form>
        </section>
      )}
      {accounts.map((a) => (
        <section key={a.id}>
          <h3>
            {a.name} · {a.currency}
            {a.archived ? " (×)" : ""}
          </h3>
          <Line
            a={l(localeTypes[accountTypes.indexOf(a.type)], a.type)}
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
      <Cards />
      <details>
        <summary>
          {l("Pregled imovine i ciljeva", "Net worth and goals")}
        </summary>
        <Line
          a={l("Rezervisano za ciljeve", "Allocated goals")}
          b={money(summary.allocated)}
        />
        <Line
          a={l("Slobodno", "Unallocated cash")}
          b={money(summary.available)}
        />
        <Line a={l("Neto imovina", "Net worth")} b={money(summary.netWorth)} />
        <button onClick={() => go("portfolio")}>Portfolio</button>
        <Positions />
      </details>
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
