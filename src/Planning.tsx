import { useMemo, useState } from "react";
import {
  layout,
  recurring,
  obligations,
  runway,
  breakdown,
  closedPayPeriod,
  type Block,
} from "./planning";
import { useApp, Line, Transactions, pct, decimal } from "./ui";
import { parseMoney, today, at, shift, days, period } from "./finance";
import { uid } from "./model";
const defaultHidden: Block[] = ["upcoming", "payday", "subscriptions"];
export function Arrange() {
  const { l, d, s, save } = useApp();
  const [pending, setPending] = useState<{
    key: Block;
    checked: boolean;
  } | null>(null);
  const order = layout(d),
    hidden = s.homeHidden || defaultHidden;
  const titles: Record<Block, string> = {
    balance: l("Stanje", "Balance"),
    budget: l("Budžet", "Budget"),
    accounts: l("Računi", "Accounts"),
    recent: l("Poslednje transakcije", "Latest activity"),
    daily: l("Potrošnja po danima", "Daily spending"),
    upcoming: l("Predstojeće obaveze", "Upcoming bills"),
    payday: l("Do plate", "Until payday"),
    subscriptions: l("Moguće pretplate", "Possible subscriptions"),
    portfolio: "Portfolio",
  };
  return (
    <details className="arrange">
      <summary>{l("Prilagodi početnu", "Customize home")}</summary>
      {order.map((key, i) => (
        <div key={key} data-block={key}>
          <label>
            <input
              type="checkbox"
              disabled={!!pending || key === "balance"}
              checked={
                pending?.key === key
                  ? pending.checked
                  : key === "portfolio"
                    ? !!s.portfolioWidget
                    : !hidden.includes(key)
              }
              onChange={(e) => {
                const checked = e.target.checked;
                setPending({ key, checked });
                void save((data) => {
                  if (key === "portfolio")
                    data.settings.portfolioWidget = checked;
                  else
                    data.settings.homeHidden = checked
                      ? hidden.filter((x) => x !== key)
                      : [...hidden, key];
                }).finally(() => setPending(null));
              }}
            />
            {titles[key]}
          </label>
          {[-1, 1].map((n) => (
            <button
              key={n}
              disabled={!order[i + n]}
              aria-label={
                titles[key] + (n < 0 ? l(" gore", " up") : l(" dole", " down"))
              }
              onClick={() => {
                const next = order.slice();
                next.splice(i + n, 0, ...next.splice(i, 1));
                void save((data) => {
                  data.settings.homeOrder = next;
                });
              }}
            >
              {n < 0 ? "↑" : "↓"}
            </button>
          ))}
        </div>
      ))}
      <button
        onClick={() =>
          save((data) => {
            delete data.settings.homeOrder;
            delete data.settings.homeHidden;
          })
        }
      >
        {l("Vrati početni raspored", "Reset layout")}
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const raw = String(
            new FormData(e.currentTarget).get("reserve"),
          ).trim();
          try {
            const amount = raw && raw !== "0" ? parseMoney(raw) : 0;
            void save((data) => {
              if (amount)
                data.settings.reserve = { amount, currency: s.currency };
              else delete data.settings.reserve;
            });
          } catch {
            alert(l("Proveri iznos", "Check amount"));
          }
        }}
      >
        <label>
          {l("Sigurnosna rezerva", "Safety reserve")} · {s.currency}
          <input
            inputMode="decimal"
            name="reserve"
            defaultValue={
              s.reserve?.currency === s.currency
                ? decimal(s.reserve.amount)
                : ""
            }
          />
        </label>
        {s.reserve && (
          <small>
            {l("Sačuvano", "Saved")} · <Reserve />
          </small>
        )}
        <button>{l("Sačuvaj rezervu", "Save reserve")}</button>
      </form>
    </details>
  );
}
function Reserve() {
  const { money, s } = useApp();
  return s.reserve ? money(s.reserve.amount, s.reserve.currency) : null;
}
export function Suggestions({ empty = false }: { empty?: boolean }) {
  const { d, l, money, date, open } = useApp();
  const found = useMemo(() => recurring(d), [d]);
  if (!found.length && !empty) return null;
  return (
    <section>
      <h2>{l("Moguće pretplate", "Possible subscriptions")}</h2>
      <small>
        {l(
          "Tri jednake mesečne naplate. Sačuvaj pravilo samo ako želiš automatsko knjiženje. Proveri da li banka već evidentira ovu naplatu.",
          "Three equal monthly charges. Save only to schedule future postings. Check whether bank tracking already records this payment.",
        )}
      </small>
      {!found.length && (
        <p>{l("Nema novih predloga.", "No new suggestions.")}</p>
      )}
      {found.map((r) => (
        <button
          key={r.id}
          className="route"
          onClick={() =>
            open({ kind: "rule", suggestion: { ...r, id: uid() } })
          }
        >
          <span>
            {r.description}
            <small>
              {d.accounts.find((a) => a.id === r.account)?.name} ·{" "}
              {date(r.next)}
            </small>
          </span>
          {money(r.amount, r.currency)} ›
        </button>
      ))}
    </section>
  );
}
function Payday() {
  const { l, d, money, go, date } = useApp();
  const r = runway(d);
  if (!r)
    return (
      <button onClick={() => go("settings")}>
        {l("Podesi dan plate", "Set payday")}
      </button>
    );
  if (!("daily" in r) || r.daily === undefined)
    return <section>{l("Danas je dan plate", "Today is payday")}</section>;
  return (
    <section>
      <h2>
        {l("Do plate", "Until payday")} · {date(r.next)}
      </h2>
      {Number.isFinite(r.daily) ? (
        <Line
          a={l(
            "Dnevno do sledećeg obračuna ili plate",
            "Daily until budget reset or payday",
          )}
          b={money(r.daily)}
        />
      ) : (
        <p>{l("Nedostaje kurs", "Missing rate")}</p>
      )}
      <details>
        <summary>{l("Kako je izračunato?", "How is this calculated?")}</summary>
        <Line a={l("Za ciljeve", "Goals")} b={money(r.allocated)} />
        <Line a={l("Rezerva", "Reserve")} b={money(r.reserve)} />
        <Line
          a={l("Planirani rashodi", "Scheduled expenses")}
          b={money(r.payments)}
        />
        <Line
          a={l("Posle izdvajanja", "After deductions")}
          b={money(r.capacity)}
        />
        {r.rest !== undefined && (
          <Line
            a={l("Slobodno u budžetu", "Budget headroom")}
            b={money(r.rest)}
          />
        )}
        <p>
          {l(
            "Od novca na uključenim računima oduzimamo ciljeve, rezervu i zakazane rashode do plate. Koristimo manji dnevni limit između tog iznosa i preostalog budžeta posle planiranih rashoda. Rate bez iznosa nisu uključene.",
            "We subtract goals, reserve and scheduled outflows before payday from included funds. We use the lower daily limit of this and the budget after planned expenses. Obligations without an amount are excluded.",
          )}
        </p>
      </details>
    </section>
  );
}
function Upcoming() {
  const { l, d, date, money, go } = useApp();
  const bills = obligations(d).map((x) => ({
    key: x.rule.id + x.date,
    day: x.date,
    title: x.rule.description || l("Obaveza", "Payment"),
    amount: money(x.rule.amount, x.rule.currency),
    page: "rules",
  }));
  for (const c of d.cards || [])
    if (c.kind === "credit" && c.due && c.due >= today())
      bills.push({
        key: c.id,
        day: c.due,
        title: c.name,
        amount: l("Dospeće", "Due"),
        page: "cards",
      });
  return (
    <section>
      <h2>{l("Predstojeće obaveze", "Upcoming payments")}</h2>
      {!bills.length && (
        <button onClick={() => go("rules")}>
          {l("Dodaj obavezu", "Add payment")}
        </button>
      )}
      {bills
        .sort((a, b) => a.day.localeCompare(b.day))
        .slice(0, 3)
        .map((x) => (
          <button key={x.key} className="route" onClick={() => go(x.page)}>
            <span>
              {x.title}
              <small>{date(x.day)}</small>
            </span>
            {x.amount}
          </button>
        ))}
    </section>
  );
}
export function Blocks({
  children,
}: {
  children: Record<Block, React.ReactNode>;
}) {
  const { d, s } = useApp();
  return (
    <>
      {layout(d)
        .filter(
          (k) =>
            k === "balance" ||
            k === "portfolio" ||
            !(s.homeHidden || defaultHidden).includes(k),
        )
        .map((k) => (
          <div key={k} data-home={k}>
            {k === "subscriptions" ? (
              <Suggestions />
            ) : k === "upcoming" ? (
              <Upcoming />
            ) : k === "payday" ? (
              <Payday />
            ) : (
              children[k]
            )}
          </div>
        ))}
    </>
  );
}
const offset = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export function Insights() {
  const { d, s, m, l, date, money } = useApp();
  const [range, choose] = useState("1"),
    [by, group] = useState("merchant"),
    [start, setStart] = useState(today()),
    [end, setEnd] = useState(today()),
    [limit, more] = useState(12);
  const current = today(),
    month = period(current, s.first) === m;
  const last = month ? current : offset(at(shift(m, 1), s.first), -1);
  const payMonth = period(last, s.pay);
  const cycle = useMemo(() => range === "cycle" && !s.noPay
    ? closedPayPeriod(last, s.pay) : null, [range, last, s.noPay, s.pay]);
  const from = cycle ? cycle.from :
    range === "custom"
      ? start
      : range === "pay"
        ? at(payMonth, s.pay)
        : range === "day"
          ? last
          : range === "week"
            ? offset(last, -6)
            : at(shift(m, 1 - Number(range)), s.first);
  const to = cycle ? cycle.to : range === "custom" ? end : last;
  const valid = !!from && !!to && from <= to && to <= current;
  const result = useMemo(() => breakdown(d, from, to, by), [d, from, to, by]);
  const previous = useMemo(
    () =>
      valid
        ? breakdown(d, cycle?.previousFrom ?? offset(from, -days(from, to) - 1),
            cycle?.previousTo ?? offset(from, -1), by)
        : null,
    [valid, d, from, to, by, cycle],
  );
  const peak = result.data.reduce((v, x) => Math.max(v, x.value), 1);
  return (
    <details className="explore">
      <summary>
        {l("Poređenje perioda i potrošnja", "Compare periods and spending")}
      </summary>
      <div className="pair">
        <select
          aria-label={l("Period", "Period")}
          value={range}
          onChange={(e) => {
            choose(e.target.value);
            more(12);
          }}
        >
          {[
            ["day", "Dan", "Day"],
            ["week", "7 dana", "7 days"],
            ["1", "Mesec", "Month"],
            ["3", "3 meseca", "3 months"],
            ["6", "6 meseci", "6 months"],
            ["12", "Godina", "Year"],
            ["pay", "Od plate", "Since payday"],
            ["cycle", "Između dve plate", "Last full pay cycle"],
            ["custom", "Izaberi datume", "Custom dates"],
          ]
            .filter(([id]) => !["pay", "cycle"].includes(id) || !s.noPay)
            .map(([id, sr, en]) => (
              <option value={id} key={id}>
                {l(sr, en)}
              </option>
            ))}
        </select>
        <select
          aria-label={l("Grupisanje", "Group by")}
          value={by}
          onChange={(e) => {
            group(e.target.value);
            more(12);
          }}
        >
          {[
            ["merchant", "Trgovci", "Merchants"],
            ["account", "Računi", "Accounts"],
            ["category", "Kategorije", "Categories"],
            ["day", "Dani", "Days"],
            ["week", "Nedelje", "Weeks"],
            ["month", "Meseci", "Months"],
            ["year", "Godine", "Years"],
          ].map(([id, sr, en]) => (
            <option key={id} value={id}>
              {l(sr, en)}
            </option>
          ))}
        </select>
      </div>
      {range === "custom" && (
        <div className="pair">
          <label>
            {l("Od", "From")}
            <input
              type="date"
              max={current}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            {l("Do", "To")}
            <input
              type="date"
              max={current}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
      )}
      {!valid ? (
        <p>
          {l(
            "Izaberi važeći period do danas.",
            "Select a valid period through today.",
          )}
        </p>
      ) : (
        <>
          <small>
            {date(from)} – {date(to)}
          </small>
          {!result.entries.length ? (
            <p>
              {l("Nema transakcija u periodu.", "No activity in this period.")}
            </p>
          ) : !Number.isFinite(result.net) ? (
            <p>{l("Nedostaje istorijski kurs.", "Missing historical rate.")}</p>
          ) : (
            <>
              <Line a={l("Prihodi", "Income")} b={money(result.income)} />
              <Line a={l("Rashodi", "Expenses")} b={money(result.expense)} />
              <Line a={l("Neto rezultat", "Net flow")} b={money(result.net)} />
              {result.rate !== null && (
                <Line
                  a={l("Stopa štednje", "Savings rate")}
                  b={pct(result.rate)}
                />
              )}
              {previous &&
                previous.expense > 0 &&
                Number.isFinite(previous.expense) && (
                  <Line
                    a={cycle ? l("Promena prema prethodnom ciklusu plate", "Change vs prior pay cycle") :
                      l(
                        "Promena rashoda prema prethodnih ",
                        "Expense change vs prior ",
                      ) +
                      (days(from, to) + 1) +
                      l(" dana", " days")
                    }
                    b={pct(100 * (result.expense / previous.expense - 1))}
                  />
                )}
              {result.data.slice(0, limit).map((x) => (
                <details key={by + ":" + x.id}>
                  <summary>
                    <Line
                      a={
                        (by === "account"
                          ? d.accounts.find((a) => a.id === x.id)?.name
                          : by === "category"
                            ? d.cats.find((c) => c.id === x.id)?.name
                            : by === "merchant"
                              ? x.list[0].description
                              : x.id) || l("Bez naziva", "Unnamed")
                      }
                      b={money(x.value)}
                    />
                    <div className="track">
                      <div
                        style={{
                          width: (100 * x.value) / peak + "%",
                          background: "var(--accent)",
                        }}
                      />
                    </div>
                  </summary>
                  <GroupItems list={x.list} />
                </details>
              ))}
              {limit < result.data.length && (
                <button onClick={() => more(limit + 12)}>
                  {l("Još", "More")}
                </button>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}

function GroupItems({ list }: { list: Parameters<typeof Transactions>[0]["list"] }) {
  const { l } = useApp();
  const [count, more] = useState(30);
  return (
    <>
      <Transactions list={list.slice(0, count)} />
      {count < list.length && (
        <button onClick={() => more(count + 30)}>{l("Još", "More")}</button>
      )}
    </>
  );
}
