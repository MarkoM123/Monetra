import { useMemo, useState } from "react";
import { cashHistory } from "./ledger";
import { useApp, Line } from "./ui";

export function CashTrend() {
  const { d, m, l, date, money } = useApp();
  const [visible, toggle] = useState(false);
  const points = useMemo(() => visible ? cashHistory(d, m) : [], [visible, d, m]);
  const values = points.map((p) => p.balance).filter(Number.isFinite);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(1, high - low);
  const x = (i: number) => 6 + i * 288 / Math.max(1, points.length - 1);
  const y = (n: number) => high === low ? 46 : 86 - (n - low) * 80 / span;
  const single = values.length === 1;
  return (
    <details className="explore" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{l("Kretanje ukupnog stanja", "Total balance trend")}</summary>
      <small>
        {l(
          "Stanje na kraju dana za račune uključene u raspoloživa sredstva, pre izdvajanja za ciljeve.",
          "End-of-day balance for accounts included in available funds, before savings allocations.",
        )}
      </small>
      {single && <p>{l(
        "Kretanje stanja će se videti od drugog dana sa podacima.",
        "A trend will appear once two days have balances.",
      )}</p>}
      {values.length > 1 && (
        <>
          <div className="cashTrendKey">
            <small>{date(points[0].date)}</small>
            <small>{date(points[points.length - 1].date)}</small>
          </div>
          <svg className="cashTrend" viewBox="0 0 300 92" aria-hidden="true">
            {points.map((p, i) => Number.isFinite(p.balance) && (
              <g key={p.date} stroke="var(--accent)" fill="var(--accent)">
                {i > 0 && Number.isFinite(points[i - 1].balance) && (
                  <line x1={x(i - 1)} y1={y(points[i - 1].balance)} x2={x(i)} y2={y(p.balance)} strokeWidth="2" />
                )}
                <circle cx={x(i)} cy={y(p.balance)} r="2" />
              </g>
            ))}
          </svg>
          <Line a={l("Najniže stanje", "Lowest balance")} b={money(low)} />
          <Line a={l("Najviše stanje", "Highest balance")} b={money(high)} />
        </>
      )}
      {!points.length && <p>{l("Nema podataka za ovaj period.", "No data for this period.")}</p>}
      {values.length < points.length &&
        <p>{l("Za dane bez kursa nema procene.", "Days without exchange rates are left blank.")}</p>}
      {points.length === 1 && <Line a={date(points[0].date)} b={money(points[0].balance)} />}
      {points.length > 1 && (
        <details>
          <summary>{l("Stanje po danima", "Daily balances")}</summary>
          {points.map((p) => <Line key={p.date} a={date(p.date)} b={money(p.balance)} />)}
        </details>
      )}
    </details>
  );
}
