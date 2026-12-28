import { completeConversion, missingRates } from "./rates";
import { printReport } from "./platform";
import { Intelligence } from "./wealth";
import { useState, useMemo, useRef, useEffect } from "react";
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
function MissingConversions({ entries }: { entries: Tx[] }) {
  const { d, s, l, save, go } = useApp();
  const [limit, more] = useState(10);
  const [working, wait] = useState(false);
  const byDate = new Map(d.rateHistory.map((x) => [x.date, x.rates]));
  return (
    <section className="missingConversions">
      <h2>{l("Nedostaju istorijski kursevi", "Missing historical rates")} · {entries.length}</h2>
      <p>{l(
        "Za potpune zbirove dopuni kurs za dan transakcije. Prikazan je sačuvan kurs za taj datum ako postoji. Potvrda menja samo prazna polja izabrane stavke.",
        "Fill in the rate for the transaction date to complete totals. A saved rate for that day is suggested if available. Only missing fields on the selected entry will change.",
      )}</p>
      {entries.slice(0, limit).map((t) => {
        const missing = missingRates(t, s.currency);
        return (
          <details key={t.id}>
            <summary>{t.date} · {t.currency} → {s.currency} · {t.description ||
              d.cats.find((c) => c.id === t.category)?.name}</summary>
            <Transactions list={[t]} />
            <form onSubmit={async (event) => {
              event.preventDefault();
              const f = new FormData(event.currentTarget);
              const values = Object.fromEntries(missing.map((c) => [c, String(f.get(c) || "")]));
              if (working || !confirm(l(
                "Dopuniti kurs samo za ovu transakciju?",
                "Fill in the exchange rate for this transaction only?",
              ))) return;
              wait(true);
              try {
                await save((data) => completeConversion(data, t.id, values));
              } finally {
                wait(false);
              }
            }}>
              {missing.map((c) => (
                <label key={c}>1 EUR · {c}
                  <input required name={c} inputMode="decimal"
                    defaultValue={(byDate.get(t.date)?.[c] || 0) / 1e6 || ""} />
                </label>
              ))}
              <button disabled={working}>{l("Dopuni kurs", "Fill missing rate")}</button>
            </form>
          </details>
        );
      })}
      {entries.length > limit && <button onClick={() => more(limit + 10)}>{l("Još", "More")}</button>}
      <button onClick={() => go("settings", { focus: "rates" })}>
        {l("Istorijski kursevi", "Historical rates")}
      </button>
    </section>
  );
}

export function Dashboard({ analytics }: { analytics: boolean }) {
  const { l, d, m, s, go, money, month, date } = useApp();
  const ts = useMemo(() => rows(d, m).filter((t) => t.date <= today()), [d, m]);
  const gaps = useMemo(() => ts.filter((t) =>
    t.type !== "move" && t.currency !== s.currency && !Number.isFinite(convert(s, t))),
    [s, ts]);
  if (gaps.length) return <MissingConversions entries={gaps} />;
  const { income, expense, rate, net } = totals(s, ts),
    groups = aggregate(d, ts);
  const b = d.budgets.find((x) => x.month === m && !x.category),
    used = b ? (spent(d, ts, null, b.currency) / b.amount) * 100 : null;
  const start = at(m, s.first);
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
          <span>{l("Mesečni neto tok", "Monthly net flow")}</span>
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
          {income > 0 && (
            <Line a={l("Stopa štednje", "Savings rate")} b={pct(rate)} />
          )}{" "}
        </section>
        <section>
          <header>
            <h2>{l("Mesečni budžet", "Monthly budget")}</h2>
            <button onClick={() => go("budgets")}>
              {b ? l("Detalji", "Details") : l("Postavi limit", "Set limit")}
              <ChevronRight />
            </button>
          </header>
          {b && used !== null ? (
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
          {!analytics && (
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
          )}
        </section>
        <section>
          <h2>{l("Struktura rashoda", "Expense breakdown")}</h2>
          {groups.length > 1 && (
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
          )}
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
                <small>{pct(expense ? (100 * g.value) / expense : null)}</small>
              </strong>
            </button>
          ))}
        </section>
        <Daily key={m} ts={ts} />
        <Trend analytics={analytics} />
        {out.length > 1 && (
          <section>
            <h2>{l("Uvidi", "Insights")}</h2>
            {groups.length ? (
              <>
                <Line
                  a={l("Najveća kategorija", "Top category")}
                  b={groups[0].cat.name}
                />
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
        )}
        {!analytics && (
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
        )}
      </div>
      <Intelligence />
    </>
  );
}
function Trend({ analytics }: { analytics: boolean }) {
  const { d, m, l, money, month, s } = useApp(),
    [range, set] = useState(6),
    [id, choose] = useState("");
  const first = period(s.trackingFrom || today(), s.first);
  const tracked = Array.from({ length: 24 }, (_, i) => shift(m, i - 23)).filter(
    (k) => k >= first || k === m,
  );
  const months = tracked.slice(-range);
  const buckets = new Map<string, Tx[]>();
  const cutoff = today();
  for (const t of d.transactions) {
    if (t.date > cutoff) continue;
    const key = period(t.date, s.first);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(t);
  }
  const data = months.map((k) => {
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
      {tracked.length > 6 && (
        <>
          {" "}
          <div className="seg">
            {[6, 12, 24].map((n) => (
              <button
                key={n}
                className={n === range ? "selected" : ""}
                onClick={() => set(n)}
              >
                {n} {l("mes.", "mo.")}
              </button>
            ))}
          </div>
        </>
      )}{" "}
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
        {months.length > 1 && <small>{month(months[0])}</small>}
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
        <details open>
          <summary>{l("Po mesecima", "By month")}</summary>
          {data.map((v) => (
            <div key={v.k}>
              <Line
                a={month(v.k)}
                b={
                  v.has
                    ? id
                      ? money(v.expense)
                      : money(v.net) +
                        (v.rate === null ? "" : " · " + pct(v.rate))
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

function Daily({ ts }: { ts: Tx[] }) {
  const { s, m, l, money, date } = useApp(),
    [key, pick] = useState("");
  const start = at(m, s.first);
  const bars = Array.from(
    { length: days(start, at(shift(m, 1), s.first)) },
    (_, i) => {
      const day = new Date(Date.parse(start) + 86400000 * i)
        .toISOString()
        .slice(0, 10);
      return { day, list: [] as Tx[] };
    },
  );
  for (const t of ts) bars[days(start, t.date)]?.list.push(t);
  const values = bars.map((x) => ({ ...x, ...totals(s, x.list) }));
  const peak = Math.max(1, ...values.flatMap((x) => [x.income, x.expense]));
  const selected = values.find((x) => x.day === key);
  const [moves, showMoves] = useState(false);
  const transfers = values.map((x) => sum(x.list.filter((t) => t.type === "move").map((t) => convert(s, t))));
  const scale = moves ? Math.max(peak, ...transfers.filter(Number.isFinite)) : peak;
  const [limit, more] = useState(20);
  const expenses = selected?.list.filter((t) => t.type === "out") || [];
  const largest = expenses.reduce<Tx | undefined>((best, t) =>
    !best || convert(s, t) > convert(s, best) ? t : best, undefined);
  const chart = useRef<HTMLDivElement>(null);
  const latest = values.reduce((i, x, j) =>
    x.income || x.expense || (moves && transfers[j]) ? j : i, -1);
  useEffect(() => {
    const node = chart.current;
    const bar = node?.children[latest];
    if (!node || !bar) return;
    const box = node.getBoundingClientRect();
    const point = bar.getBoundingClientRect();
    node.scrollLeft += point.left - box.left - (box.width - point.width) / 2;
  }, [latest, m]);
  if (!ts.length) return null;
  return (
    <section>
      <h2>{l("Po danima", "Daily activity")}</h2>
      <div className="chartKey">
        <span className="in">{l("Prihodi", "Income")}</span>
        <span className="out">{l("Rashodi", "Expenses")}</span>
        {ts.some((t) => t.type === "move") && (
          <label className="check">
            <input type="checkbox" name="plotMoves" checked={moves} onChange={(e) => showMoves(e.target.checked)} />
            {l("Prenosi", "Transfers")}
          </label>
        )}
      </div>
      <small>{money(scale)}</small>
      <div className="dayplot" ref={chart}>
        {values.map((x, i) => (
          <button
            key={x.day}
            aria-label={
              date(x.day) + " · " + l("Prihodi ", "Income ") + money(x.income) +
              " · " + l("Rashodi ", "Expenses ") + money(x.expense) +
              (moves ? " · " + l("Prenosi ", "Transfers ") + money(transfers[i]) : "")
            }
            aria-pressed={key === x.day}
            onClick={() => { pick(x.day); more(20); }}
          >
            {[x.income, x.expense, ...(moves ? [transfers[i]] : [])].map((n, j) => (
              <b
                key={j}
                style={{ height: n && Number.isFinite(n) ? Math.max(2, (100 * n) / scale) + "%" : 0 }}
              />
            ))}
            <small>{i % 5 === 0 || x.day === key || i === latest ? x.day.slice(-2) : ""}</small>
          </button>
        ))}
      </div>
      {selected && (
        <>
          <h3>
            {date(key)} · {selected.list.length}
          </h3>
          <Line a={l("Prihodi", "Income")} b={money(selected.income)} />
          <Line a={l("Rashodi", "Expenses")} b={money(selected.expense)} />
          {moves && <Line a={l("Prenosi", "Transfers")} b={money(transfers[values.indexOf(selected)])} />}
          {expenses.length > 1 && largest && <Line a={l("Najveći trošak", "Largest expense")} b={money(convert(s, largest))} />}
          <Transactions list={selected.list.slice(0, limit)} />
          {selected.list.length > limit && (
            <button onClick={() => more(limit + 20)}>{l("Još", "More")}</button>
          )}
        </>
      )}
    </section>
  );
}
