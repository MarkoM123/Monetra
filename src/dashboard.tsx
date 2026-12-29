import type { AnalysisRange } from "./analysisRange";
import { completeConversion, missingRates, nbsLabel } from "./rates";
import { printReport } from "./platform";
import { Intelligence } from "./wealth";
import { useState, useMemo, useRef, useEffect } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Printer,
  ChartNoAxesColumn,
} from "lucide-react";
import {
  aggregate,
  matches,
  days,
  spent,
  sum,
  today,
  totals,
  convert,
  period,
} from "./finance";
import { Bar, Line, Transactions, pct, useApp } from "./ui";
import type { Tx } from "./model";
function MissingConversions({ entries }: { entries: Tx[] }) {
  const { d, s, l, save, go, date } = useApp();
  const [limit, more] = useState(10);
  const [working, wait] = useState(false);
  const byDate = new Map(d.rateHistory.map((x) => [x.date, x]));
  return (
    <section className="missingConversions">
      <h2>
        {l("Nedostaju istorijski kursevi", "Missing historical rates")} ·{" "}
        {entries.length}
      </h2>
      <p>
        {l(
          "Za potpune zbirove dopuni kurs za dan transakcije. Prikazan je sačuvan kurs za taj datum ako postoji. Potvrda menja samo prazna polja izabrane stavke.",
          "Fill in the rate for the transaction date to complete totals. A saved rate for that day is suggested if available. Only missing fields on the selected entry will change.",
        )}
      </p>
      {entries.slice(0, limit).map((t) => {
        const missing = missingRates(t, s.currency);
        return (
          <details key={t.id}>
            <summary>
              {date(t.date)} · {t.currency} → {s.currency} ·{" "}
              {t.description || d.cats.find((c) => c.id === t.category)?.name}
            </summary>
            <Transactions list={[t]} />
            {byDate.has(t.date) && (
              <small>{nbsLabel(byDate.get(t.date)!)}</small>
            )}
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                const f = new FormData(event.currentTarget);
                const values = Object.fromEntries(
                  missing.map((c) => [c, String(f.get(c) || "")]),
                );
                if (
                  working ||
                  !confirm(
                    l(
                      "Dopuniti kurs samo za ovu transakciju?",
                      "Fill in the exchange rate for this transaction only?",
                    ),
                  )
                )
                  return;
                wait(true);
                try {
                  await save((data) => completeConversion(data, t.id, values));
                } finally {
                  wait(false);
                }
              }}
            >
              {missing.map((c) => (
                <label key={c}>
                  1 EUR · {c}
                  <input
                    required
                    name={c}
                    inputMode="decimal"
                    defaultValue={
                      (byDate.get(t.date)?.rates[c] || 0) / 1e6 || ""
                    }
                  />
                </label>
              ))}
              <button disabled={working}>
                {l("Dopuni kurs", "Fill missing rate")}
              </button>
            </form>
          </details>
        );
      })}
      {entries.length > limit && (
        <button onClick={() => more(limit + 10)}>{l("Još", "More")}</button>
      )}
      <button onClick={() => go("settings", { focus: "rates" })}>
        {l("Istorijski kursevi", "Historical rates")}
      </button>
    </section>
  );
}

export function Dashboard({
  range,
  filtered,
}: {
  range: AnalysisRange;
  filtered: boolean;
}) {
  const { l, d, m, s, go, money, date } = useApp();
  const [flow, showFlow] = useState("");
  const [category, choose] = useState("");
  const { from, to } = range;
  const currentMonth = range.kind === "1" && m === period(today(), s.first);
  const ts = useMemo(
    () =>
      d.transactions
        .filter((t) => t.date >= from && t.date <= to)
        .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created),
    [d, from, to],
  );
  const gaps = useMemo(
    () =>
      ts.filter(
        (t) =>
          t.type !== "move" &&
          t.currency !== s.currency &&
          !Number.isFinite(convert(s, t)),
      ),
    [s, ts],
  );
  if (gaps.length) return <MissingConversions entries={gaps} />;
  const { income, expense, rate, net } = totals(s, ts),
    groups = aggregate(d, ts);
  const b = d.budgets.find((x) => x.month === m && !x.category),
    used = b ? (spent(d, ts, null, b.currency) / b.amount) * 100 : null;
  const start = from;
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
        {date(from)} – {date(to)}
      </div>
      <header>
        <h2>{l("Analiza", "Analytics")}</h2>
        <button onClick={printReport}>
          <Printer size={18} /> PDF
        </button>
      </header>
      <div className="grid">
        <section className="hero">
          <span>{l("Neto tok", "Net flow")}</span>
          <h1 className={net < 0 ? "out" : ""}>{money(net)}</h1>
          <div className="pair">
            {[income, expense].map((n, i) => (
              <button
                key={i}
                data-flow={i ? "out" : "in"}
                aria-expanded={flow === (i ? "out" : "in")}
                onClick={() => {
                  const type = i ? "out" : "in";
                  showFlow(flow === type ? "" : type);
                }}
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
          )}
          {flow && (
            <Activity key={flow} list={ts.filter((t) => t.type === flow)} />
          )}
        </section>
        {range.kind === "1" && !filtered && b && (
          <section>
            <header>
              <h2>{l("Mesečni budžet", "Monthly budget")}</h2>
              <button onClick={() => go("budgets")}>
                {l("Detalji", "Details")}
                <ChevronRight />
              </button>
            </header>
            {used !== null && Number.isFinite(used) ? (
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
                {l("Nedostaje istorijski kurs.", "Missing historical rate.")}
              </p>
            )}
          </section>
        )}
        {groups.length > 0 && (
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
                        onClick={() =>
                          choose(category === g.cat.id ? "" : g.cat.id)
                        }
                      />
                    ))}
                </svg>
              </div>
            )}
            {groups.map((g) => (
              <button
                key={g.cat.id}
                className="item"
                aria-expanded={category === g.cat.id}
                onClick={() => choose(category === g.cat.id ? "" : g.cat.id)}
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
            {category && (
              <Activity
                key={category}
                list={out.filter((t) => matches(d, t, category))}
              />
            )}
          </section>
        )}
        {!ts.length && (
          <section>
            <Transactions list={[]} />
          </section>
        )}
        <Daily ts={ts} range={range} />
        <Trend ts={ts} />
        {out.length > 1 && new Set(out.map((x) => x.date)).size > 1 && (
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
            {range.kind !== "1" && (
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
      </div>
      {currentMonth && !filtered && <Intelligence />}
    </>
  );
}

function Activity({ list }: { list: Tx[] }) {
  const { l } = useApp();
  const [limit, more] = useState(20);
  return (
    <div className="chartEntries">
      <Transactions list={list.slice(0, limit)} />
      {list.length > limit && (
        <button onClick={() => more(limit + 20)}>{l("Još", "More")}</button>
      )}
    </div>
  );
}

function Trend({ ts }: { ts: Tx[] }) {
  const { l, money, month, s } = useApp();
  const [selected, choose] = useState("");
  const buckets = new Map<string, Tx[]>();
  for (const t of ts) {
    if (t.type === "move") continue;
    const key = period(t.date, s.first);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(t);
  }
  const data = [...buckets].reverse().map(([key, list]) => ({
    key,
    list,
    ...totals(s, list),
  }));
  if (!data.length) return null;
  const max = data.reduce((n, v) => Math.max(n, v.expense, v.income), 1);
  const active = data.find((v) => v.key === selected);
  return (
    <section>
      <header>
        <h2>{l("Meseci sa prometom", "Months with activity")}</h2>
        <ChartNoAxesColumn aria-hidden="true" />
      </header>
      <div className="chartKey">
        <span className="in">{l("Prihodi", "Income")}</span>
        <span className="out">{l("Rashodi", "Expenses")}</span>
      </div>
      <div className="bars">
        {data.map((v) => (
          <div key={v.key}>
            <button
              aria-label={
                month(v.key) +
                " · " +
                l("Prihodi ", "Income ") +
                money(v.income) +
                " · " +
                l("Rashodi ", "Expenses ") +
                money(v.expense)
              }
              aria-pressed={selected === v.key}
              onClick={() => choose(v.key === selected ? "" : v.key)}
            >
              <b style={{ height: (v.income / max) * 100 + "%" }} />
              <b style={{ height: (v.expense / max) * 100 + "%" }} />
            </button>
          </div>
        ))}
      </div>
      <div className="line">
        <small>{month(data[0].key)}</small>
        {data.length > 1 && <small>{month(data[data.length - 1].key)}</small>}
      </div>
      {active && (
        <>
          <Line a={month(active.key)} b={money(active.net)} />
          <Activity key={active.key} list={active.list} />
        </>
      )}
    </section>
  );
}

function Daily({ ts, range }: { ts: Tx[]; range: AnalysisRange }) {
  const { s, m, l, money, date } = useApp(),
    [key, pick] = useState("");
  const { from: start, to } = range;
  const length = days(start, to) + 1;
  const byDay = new Map<string, Tx[]>();
  for (const t of ts) {
    if (!byDay.has(t.date)) byDay.set(t.date, []);
    byDay.get(t.date)!.push(t);
  }
  const dates =
    length > 366
      ? [...byDay.keys()].sort()
      : Array.from({ length }, (_, i) =>
          new Date(Date.parse(start) + 86400000 * i).toISOString().slice(0, 10),
        );
  const bars = dates.map((day) => ({ day, list: byDay.get(day) ?? [] }));
  const values = bars.map((x) => ({ ...x, ...totals(s, x.list) }));
  const peak = values.reduce((n, v) => Math.max(n, v.income, v.expense), 0);
  const selected = values.find((x) => x.day === key);
  const [moves, showMoves] = useState(false);
  const transfers = values.map((x) =>
    sum(x.list.filter((t) => t.type === "move").map((t) => convert(s, t))),
  );
  const scale = moves
    ? transfers.reduce(
        (n, v) => (Number.isFinite(v) ? Math.max(n, v) : n),
        peak,
      )
    : peak;
  const [limit, more] = useState(20);
  const expenses = selected?.list.filter((t) => t.type === "out") || [];
  const largest = expenses.reduce<Tx | undefined>(
    (best, t) => (!best || convert(s, t) > convert(s, best) ? t : best),
    undefined,
  );
  const chart = useRef<HTMLDivElement>(null);
  const latest = values.reduce(
    (i, x, j) => (x.income || x.expense || (moves && transfers[j]) ? j : i),
    -1,
  );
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
            <input
              type="checkbox"
              name="plotMoves"
              checked={moves}
              onChange={(e) => showMoves(e.target.checked)}
            />
            {l("Prenosi", "Transfers")}
          </label>
        )}
      </div>
      {length > 366 && (
        <small>
          {l(
            "Prikazani su samo dani sa prometom.",
            "Only days with activity are shown.",
          )}
        </small>
      )}
      {moves && transfers.some((value) => !Number.isFinite(value)) && (
        <small>
          {l("Za neke prenose nema kursa.", "Some transfers lack rates.")}
        </small>
      )}
      {scale > 0 && <small>{money(scale)}</small>}
      <div className="dayplot" ref={chart}>
        {values.map((x, i) => (
          <button
            key={x.day}
            aria-label={
              date(x.day) +
              " · " +
              l("Prihodi ", "Income ") +
              money(x.income) +
              " · " +
              l("Rashodi ", "Expenses ") +
              money(x.expense) +
              (moves
                ? " · " + l("Prenosi ", "Transfers ") + money(transfers[i])
                : "")
            }
            aria-pressed={key === x.day}
            onClick={() => {
              pick(x.day);
              more(20);
            }}
          >
            {[x.income, x.expense, ...(moves ? [transfers[i]] : [])].map(
              (n, j) => (
                <b
                  key={j}
                  style={{
                    height:
                      n && Number.isFinite(n)
                        ? Math.max(2, (100 * n) / scale) + "%"
                        : 0,
                  }}
                />
              ),
            )}
            <small>
              {i % 5 === 0 || x.day === key || i === latest
                ? length > 31
                  ? x.day.slice(5)
                  : x.day.slice(-2)
                : ""}
            </small>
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
          {moves && (
            <Line
              a={l("Prenosi", "Transfers")}
              b={money(transfers[values.indexOf(selected)])}
            />
          )}
          {expenses.length > 1 && largest && (
            <Line
              a={l("Najveći trošak", "Largest expense")}
              b={money(convert(s, largest))}
            />
          )}
          <Transactions list={selected.list.slice(0, limit)} />
          {selected.list.length > limit && (
            <button onClick={() => more(limit + 20)}>{l("Još", "More")}</button>
          )}
        </>
      )}
    </section>
  );
}
