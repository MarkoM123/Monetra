import { useMemo, useState } from "react";
import { cashHistory, included } from "./ledger";
import { days } from "./finance";
import type { AnalysisRange } from "./analysisRange";
import { useApp, Line, Transactions } from "./ui";

export function CashTrend({ range }: { range: AnalysisRange }) {
  const { d, m, l, date, money } = useApp();
  const [visible, toggle] = useState(false);
  const [index, select] = useState(0);
  const [limit, more] = useState(20);
  const { from, to } = range;
  const sampled = days(from, to) >= 732;
  const points = useMemo(
    () => (visible ? cashHistory(d, m, { from, to }) : []),
    [visible, d, m, from, to],
  );
  const values = points.map((p) => p.balance).filter(Number.isFinite);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(1, high - low);
  const x = (i: number) => 6 + (i * 288) / Math.max(1, points.length - 1);
  const y = (n: number) => (high === low ? 46 : 86 - ((n - low) * 80) / span);
  const picked = points[Math.min(index, points.length - 1)];
  const list = useMemo(() => {
    if (!picked) return [];
    const accounts = new Set(d.accounts.filter(included).map((a) => a.id));
    return d.transactions.filter(
      (t) =>
        t.date === picked.date &&
        (accounts.has(t.account || "") || accounts.has(t.transfer?.to || "")),
    );
  }, [picked, d]);
  function pick(i: number) {
    select(Math.min(points.length - 1, Math.max(0, i)));
    more(20);
  }
  return (
    <details className="explore" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{l("Kretanje ukupnog stanja", "Total balance trend")}</summary>
      <small>
        {l(
          "Stanje na kraju dana za račune uključene u raspoloživa sredstva, pre izdvajanja za ciljeve.",
          "End-of-day balance for accounts included in available funds, before savings allocations.",
        )}
      </small>
      {sampled && (
        <small>
          {l(
            "Dug period · prikazani su odabrani dani.",
            "Long period · selected closing dates shown.",
          )}
        </small>
      )}
      {values.length === 1 && (
        <p>
          {l(
            "Kretanje stanja će se videti od drugog dana sa podacima.",
            "A trend will appear once two days have balances.",
          )}
        </p>
      )}
      {values.length > 1 && (
        <>
          <div className="cashTrendKey">
            <small>{date(points[0].date)}</small>
            <small>{date(points[points.length - 1].date)}</small>
          </div>
          <svg
            className="cashTrend"
            viewBox="0 0 300 92"
            aria-hidden="true"
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              pick(
                Math.round(
                  ((((e.clientX - box.left) / box.width) * 300 - 6) / 288) *
                    (points.length - 1),
                ),
              );
            }}
          >
            {points.map(
              (p, i) =>
                Number.isFinite(p.balance) && (
                  <g key={p.date} stroke="var(--accent)" fill="var(--accent)">
                    {i > 0 && Number.isFinite(points[i - 1].balance) && (
                      <line
                        x1={x(i - 1)}
                        y1={y(points[i - 1].balance)}
                        x2={x(i)}
                        y2={y(p.balance)}
                        strokeWidth="2"
                      />
                    )}
                    <circle
                      cx={x(i)}
                      cy={y(p.balance)}
                      r={p === picked ? 4 : 1.5}
                    />
                  </g>
                ),
            )}
          </svg>
          <Line
            a={l("Najniže prikazano stanje", "Lowest shown")}
            b={money(low)}
          />
          <Line
            a={l("Najviše prikazano stanje", "Highest shown")}
            b={money(high)}
          />
        </>
      )}
      {!points.length && (
        <p>{l("Nema podataka za ovaj period.", "No data for this period.")}</p>
      )}
      {values.length < points.length && (
        <p>
          {l(
            "Za dane bez kursa nema procene.",
            "Days without exchange rates are left blank.",
          )}
        </p>
      )}
      {points.length > 1 && (
        <label>
          {l("Izaberi dan", "Select a day")}
          <input
            type="range"
            min="0"
            max={points.length - 1}
            value={Math.min(index, points.length - 1)}
            aria-valuetext={date(picked.date)}
            onChange={(e) => pick(+e.target.value)}
          />
        </label>
      )}
      {picked && (
        <>
          <Line a={date(picked.date)} b={money(picked.balance)} />
          <Transactions list={list.slice(0, limit)} />
          {list.length > limit && (
            <button onClick={() => more(limit + 20)}>{l("Još", "More")}</button>
          )}
        </>
      )}
    </details>
  );
}
