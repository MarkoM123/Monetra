import { Spending } from "./overview";
import { printReport } from "./platform";
import { accountBalance, unusedDefault, cashSummary } from "./ledger";
import { Intelligence } from "./wealth";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Target,
  Repeat,
  Printer,
  ChartNoAxesColumn,
} from "lucide-react";
import {
  aggregate,
  at,
  days,
  rows,
  shift,
  spent,
  sum,
  today,
  totals,
  convert,
  period,
} from "./finance";
import { Bar, Line, Transactions, pct, useApp, ordered } from "./ui";
import type { Tx } from "./model";
export function Dashboard({
  analytics,
  activityDate,
}: {
  analytics: boolean;
  activityDate: string;
}) {
  const { l, d, m, s, go, money, month, date } = useApp();
  const ts = rows(d, m);
  const missing = ts.some(
    (t) => t.type !== "move" && !Number.isFinite(convert(s, t)),
  );
  const notice = missing && (
    <section>
      <p>
        {l(
          "Iznosi su prikazani u originalnoj valuti. Za zajednički zbir uvezite kurs za datum transakcije.",
          "Amounts are in original currencies. Import rates for the transaction date for a combined total.",
        )}
      </p>
      <button onClick={() => go("settings")}>
        {l("Kursna lista", "Exchange rates")}
      </button>
    </section>
  );
  const { income, expense, rate, net } = totals(s, ts);
  const b = d.budgets.find((x) => x.month === m && !x.category),
    used = b ? (spent(d, ts, null, b.currency) / b.amount) * 100 : null;
  if (!analytics) {
    const cash = cashSummary(d);
    const due = d.rules
      .filter(
        (r) =>
          r.active &&
          r.next >= today() &&
          r.type === "out" &&
          (!r.end || r.next <= r.end),
      )
      .sort((a, b) => a.next.localeCompare(b.next))[0];
    return (
      <div className="grid">
        <Spending key={m + activityDate} initial={activityDate} list={ts} />
        {notice}
        <section className="hero">
          <svg viewBox="0 0 200 140" aria-hidden="true">
            {Array.from({ length: 17 }, (_, i) => (
              <path
                key={i}
                d={
                  "M 0 " +
                  (125 + i * 4) +
                  " C 110 " +
                  (155 - i * 5) +
                  " 88 " +
                  (-25 + i * 7) +
                  " 219 " +
                  (7 + i * 4)
                }
              />
            ))}
          </svg>
          <span>{l("Preostalo ovog meseca", "Monthly balance")}</span>
          {missing &&
            [...new Set(ts.map((t) => t.currency))].map((currency) => {
              const x = totals(
                { ...s, currency },
                ts.filter((t) => t.currency === currency),
              );
              return (
                <Line key={currency} a={currency} b={money(x.net, currency)} />
              );
            })}
          <h1 className={net < 0 ? "out" : ""}>{money(net)}</h1>
          <div className="pair">
            {[income, expense].map((n, i) => (
              <button
                key={i}
                onClick={() => go("history", { type: i ? "out" : "in" })}
              >
                <i className={i ? "out" : "in"}>
                  {i ? <ArrowUpRight /> : <ArrowDownLeft />}
                </i>
                <span>
                  {i ? l("Rashodi", "Expenses") : l("Prihodi", "Income")}
                  <strong>{money(n)}</strong>
                </span>
              </button>
            ))}
          </div>
          <Line
            a={l("Neto štednja", "Net savings")}
            b={money(net) + " · " + pct(rate)}
          />
        </section>
        <section>
          <header>
            <h2>{l("Mesečni budžet", "Monthly budget")}</h2>
            <button onClick={() => go("budgets")}>
              {b ? l("Detalji", "Details") : l("Postavi limit", "Set limit")}
              <ChevronRight />
            </button>
          </header>
          {b && used !== null && Number.isFinite(used) ? (
            <>
              <Line
                a={
                  money(spent(d, ts, null, b.currency), b.currency) +
                  " / " +
                  money(b.amount, b.currency)
                }
                b={pct(used)}
              />
              <Bar value={used} />
            </>
          ) : (
            <p>
              {l(
                "Postavite limit za praćenje potrošnje.",
                "Set a limit to track spending.",
              )}
            </p>
          )}
          {
            <div className="pair actions">
              <button onClick={() => go("goals")}>
                <Target />
                {l("Ciljevi", "Goals")}
              </button>
              <button onClick={() => go("rules")}>
                <Repeat />
                {l("Ponavljanja", "Schedules")}
              </button>
            </div>
          }
        </section>
        {
          <section>
            <header>
              <h2>{l("Poslednje transakcije", "Recent transactions")}</h2>
              <button onClick={() => go("history")}>
                {l("Sve", "All")}
                <ChevronRight />
              </button>
            </header>
            <Transactions
              list={ts
                .sort(
                  (a, b) =>
                    b.date.localeCompare(a.date) || b.created - a.created,
                )
                .slice(0, 6)}
            />
          </section>
        }

        <section>
          <header>
            <h2>{l("Trenutno stanje", "Current balances")}</h2>
            <button onClick={() => go("accounts")}>
              {l("Računi", "Accounts")} <ChevronRight />
            </button>
          </header>
          {d.accounts
            .filter((a) => !a.archived && !unusedDefault(d, a))
            .map((a) => (
              <Line
                key={a.id}
                a={a.name}
                b={money(accountBalance(d, a), a.currency)}
              />
            ))}
          <Line a={l("Neto imovina", "Net worth")} b={money(cash.netWorth)} />
          <Line
            a={l("Slobodno posle ciljeva", "Available after goals")}
            b={money(cash.available)}
          />
          <Line
            a={l("Dug po kreditnim računima", "Credit account debt")}
            b={money(cash.creditDebt)}
          />
          <button onClick={() => go("portfolio")}>
            {l("Portfolio", "Portfolio")} · {money(cash.investments)}
          </button>
          <button onClick={() => go("goals")}>
            {l("Ostvareni ciljevi", "Goals reached")} ·{" "}
            {d.goals.filter((g) => g.current >= g.target).length}/
            {d.goals.length}
          </button>
          {due && (
            <button onClick={() => go("rules")}>
              {l("Sledeći rashod", "Next expense")} · {date(due.next)} ·{" "}
              {money(due.amount, due.currency)}
            </button>
          )}
          <button onClick={() => go("analytics")}>
            {l("Analiza", "Analytics")} <ChevronRight />
          </button>
        </section>
      </div>
    );
  }
  const groups = aggregate(d, ts);
  const prev = rows(d, shift(m, -1)),
    before = totals(s, prev).expense;
  const current = period(today(), s.first),
    start = at(m, s.first),
    end = at(shift(m, 1), s.first);
  const elapsed =
    m > current
      ? 0
      : m === current
        ? days(start, today()) + 1
        : days(start, end);
  const out = ts.filter((t) => t.type === "out");
  const largest = out.sort((a, b) => convert(s, b) - convert(s, a))[0];
  function peak(week: boolean) {
    const map = new Map<string, number>();
    for (const t of out) {
      const key = week
        ? String(Math.floor(days(start, t.date) / 7) + 1)
        : date(t.date);
      map.set(key, (map.get(key) || 0) + convert(s, t));
    }
    const best = [...map].sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] + " · " + money(best[1]) : "—";
  }
  const prior = aggregate(d, prev);
  const insights = groups.flatMap((g) => {
    const p = prior.find((a) => a.cat.id === g.cat.id);
    if (!p || p.value >= g.value || !p.value) return [];
    const change = ((g.value - p.value) / p.value) * 100;
    return [
      g.cat.name +
        " +" +
        pct(change) +
        (change >= 50 ? l(" · veći rast", " · large increase") : ""),
    ];
  });
  return (
    <>
      <div className="printonly">
        <h1>Monetra</h1>
        {month(m)}
      </div>
      {analytics && (
        <header>
          <h2>{l("Analiza", "Analytics")}</h2>
          <button onClick={printReport}>
            <Printer size={18} /> PDF
          </button>
        </header>
      )}
      <div className="grid">
        {notice}
        {missing ? (
          <Spending monthly list={ts} />
        ) : (
          <section>
            <h2>{l("Struktura rashoda", "Expense breakdown")}</h2>
            <div className="ringbox">
              <svg viewBox="0 0 120 120" className="ring">
                <circle cx="60" cy="60" r="50" stroke="var(--line)" />
                {expense > 0 &&
                  groups.map((g, i) => (
                    <circle
                      key={g.cat.id}
                      cx="60"
                      cy="60"
                      r="50"
                      stroke={g.cat.color}
                      pathLength="100"
                      strokeDasharray={(g.value / expense) * 100 + " 100"}
                      strokeDashoffset={
                        (-sum(groups.slice(0, i).map((x) => x.value)) /
                          expense) *
                        100
                      }
                      onClick={() => go("history", { category: g.cat.id })}
                    />
                  ))}
              </svg>
              <div>
                <small>{l("Ukupno", "Total")}</small>
                <strong>{money(expense)}</strong>
              </div>
            </div>
            {!groups.length && (
              <p className="center">
                {l(
                  "Dodajte prvi rashod pomoću +",
                  "Add your first expense with +",
                )}
              </p>
            )}
            {groups.map((g) => (
              <button
                key={g.cat.id}
                className="item"
                onClick={() => go("history", { category: g.cat.id })}
              >
                <b style={{ background: g.cat.color }} />
                {g.cat.name} ({g.count})<span />
                <strong>
                  {money(g.value)}
                  <small>
                    {pct(expense ? (100 * g.value) / expense : null)}
                  </small>
                </strong>
              </button>
            ))}
          </section>
        )}
        <Trend analytics={analytics} />
        <section>
          <h2>{l("Uvidi", "Insights")}</h2>
          {groups.length ? (
            <>
              <Line
                a={l("Najveća kategorija", "Top category")}
                b={groups[0].cat.name}
              />
              {before > 0 && (
                <>
                  <Line
                    a={l("Promena rashoda", "Expense change")}
                    b={pct(((expense - before) / before) * 100)}
                  />
                  {insights.map((v, i) => (
                    <p key={i}>{v}</p>
                  ))}
                  <small>
                    {l(
                      "Poređenje sa prethodnim mesecom prema unetim stavkama. Periodi mogu biti nepotpuni.",
                      "Compared with prior month on recorded entries. Periods may be incomplete.",
                    )}
                  </small>
                </>
              )}
            </>
          ) : (
            <p>
              {l(
                "Uvidi će se pojaviti nakon unosa rashoda.",
                "Record expenses to see insights.",
              )}
            </p>
          )}
          {analytics && (
            <>
              <Line
                a={l("Dnevni prosek do danas", "Daily average to date")}
                b={
                  elapsed
                    ? money(
                        Math.round(
                          totals(
                            s,
                            out.filter((t) => t.date <= today()),
                          ).expense / elapsed,
                        ),
                      )
                    : "—"
                }
              />
              <Line
                a={l("Najveći rashod", "Largest expense")}
                b={
                  largest
                    ? date(largest.date) + " · " + money(convert(s, largest))
                    : "—"
                }
              />
              <Line a={l("Najskuplji dan", "Peak day")} b={peak(false)} />
              <Line
                a={l(
                  "Najskuplja nedelja od početka perioda",
                  "Peak week from period start",
                )}
                b={peak(true)}
              />
              <Line
                a={l("Automatski rashodi", "Recurring expenses")}
                b={money(
                  totals(
                    s,
                    out.filter((t) => t.auto),
                  ).expense,
                )}
              />
            </>
          )}
        </section>
      </div>
      <Intelligence />
      {!!d.positions?.length && (
        <section>
          <h2>{l("Istorija neto imovine", "Net worth history")}</h2>
          {[...d.positions]
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 12)
            .map((p) => (
              <Line
                key={p.date}
                a={date(p.date)}
                b={money(p.assets - p.debt, p.currency)}
              />
            ))}
        </section>
      )}
    </>
  );
}
function Trend({ analytics }: { analytics: boolean }) {
  const { d, m, l, money, month, s } = useApp(),
    [range, set] = useState(6),
    [id, choose] = useState("");
  const months = Array.from({ length: range }, (_, i) =>
    shift(m, i + 1 - range),
  );
  const buckets = new Map<string, Tx[]>();
  for (const t of d.transactions) {
    const key = period(t.date, s.first);
    if (key < months[0] || key > m) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(t);
  }
  const series = months.map((k) => {
    const list = buckets.get(k) || [];
    const v = totals(s, list);
    return {
      ...v,
      k,
      has: list.length,
      expense: id ? spent(d, list, id) : v.expense,
      income: id ? 0 : v.income,
    };
  });
  const first = series.findIndex((v) => (id ? v.expense !== 0 : v.has > 0));
  const data = series.slice(first < 0 ? -1 : first);
  const max = Math.max(
    1,
    ...data.flatMap((a) => [a.income, a.expense]).filter(Number.isFinite),
  );
  return (
    <section>
      <header>
        <h2>{l("Mesečni pregled", "Monthly overview")}</h2>
        <ChartNoAxesColumn />
      </header>
      <div className="seg">
        {[3, 6, 12, 24].map((n) => (
          <button
            key={n}
            className={n === range ? "selected" : ""}
            onClick={() => set(n)}
          >
            {n} {l("mes.", "mo.")}
          </button>
        ))}
      </div>
      {analytics && (
        <select value={id} onChange={(e) => choose(e.target.value)}>
          <option value="">{l("Sve kategorije", "All categories")}</option>
          {ordered(d, "out", true)
            .filter((a) => !a.parent)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      )}
      {data.some(
        (v) => !Number.isFinite(v.income) || !Number.isFinite(v.expense),
      ) && (
        <small>
          {l(
            "Nepoznati kursevi: nedostaju pojedini stubovi i zbir.",
            "Missing rates: affected bars and totals omitted.",
          )}
        </small>
      )}
      <div className="bars">
        {data.map((v) => (
          <div
            key={v.k}
            title={
              month(v.k) + " " + money(v.income) + " / " + money(v.expense)
            }
          >
            {!id && Number.isFinite(v.income) && (
              <b style={{ height: (v.income / max) * 100 + "%" }} />
            )}
            {Number.isFinite(v.expense) && (
              <b style={{ height: (v.expense / max) * 100 + "%" }} />
            )}
          </div>
        ))}
      </div>
      <div className="line">
        {data.length > 1 && <small>{month(data[0].k)}</small>}
        <small>{month(m)}</small>
      </div>
      {!id && (
        <Line
          a={<span className="in">● {l("Prihodi", "Income")}</span>}
          b={money(sum(data.map((v) => v.income)))}
        />
      )}
      <Line
        a={<span className="out">● {l("Rashodi", "Expenses")}</span>}
        b={money(sum(data.map((v) => v.expense)))}
      />
      {analytics && (
        <details>
          <summary>{l("Po mesecima", "By month")}</summary>
          {data.map((v) => (
            <div key={v.k}>
              <Line
                a={month(v.k)}
                b={
                  v.has
                    ? id
                      ? money(v.expense)
                      : money(v.net) + " · " + pct(v.rate)
                    : "—"
                }
              />
              {!!v.has && !id && (
                <small>
                  + {money(v.income)} / − {money(v.expense)}
                </small>
              )}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
