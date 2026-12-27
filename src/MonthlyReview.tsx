import { useMemo, useState } from "react";
import { monthly } from "./monthly";
import { Line, useApp, pct } from "./ui";
export function MonthlyReview({ filtered }: { filtered: boolean }) {
  const { d, l, m, money, month } = useApp();
  const [chart, choose] = useState("flow");
  const r = useMemo(() => monthly(d, m), [d, m]);
  if (!r.count) return null;
  const series =
    chart === "running"
      ? r.cumulative.map((n, i) => ({ key: String(i + 1), values: [n] }))
      : r.history.map((h) => ({
          key: h.month,
          values: chart === "saving" ? [h.net] : [h.income, h.expense],
        }));
  const max = Math.max(
    1,
    ...series.flatMap((x) => x.values.map(Math.abs)).filter(Number.isFinite),
  );
  return (
    <details className="explore">
      <summary>
        {l("Završen mesec", "Closed month")} · {month(r.m)}
      </summary>
      {!Number.isFinite(r.net) ? (
        <p>{l("Nedostaje istorijski kurs.", "Missing historical rate.")}</p>
      ) : (
        <>
          <Line a={l("Prihodi", "Income")} b={money(r.income)} />
          <Line a={l("Rashodi", "Expenses")} b={money(r.expense)} />
          <Line a={l("Neto rezultat", "Net flow")} b={money(r.net)} />
          {r.rate !== null && (
            <Line a={l("Stopa štednje", "Savings rate")} b={pct(r.rate)} />
          )}
          {r.previous && Number.isFinite(r.previous.net) && (
            <Line
              a={l(
                "Razlika rashoda u odnosu na prethodni mesec",
                "Expense change from prior month",
              )}
              b={money(r.expense - r.previous.expense)}
            />
          )}
          {r.top && (
            <Line
              a={l("Najveća kategorija · ", "Top category · ") + r.top.cat.name}
              b={money(r.top.value)}
            />
          )}
          {r.largest && r.count > 1 && (
            <Line
              a={
                l("Najveći trošak · ", "Largest expense · ") +
                (r.largest.t.description || r.largest.t.date)
              }
              b={money(r.largest.value)}
            />
          )}
          {!filtered &&
            r.budgets.map((b) => (
              <Line
                key={b.id}
                a={
                  (d.cats.find((c) => c.id === b.category)?.name ||
                    l("Budžet", "Budget")) +
                  (b.left < 0
                    ? l(" · prekoračenje", " · over")
                    : l(" · ostalo", " · left"))
                }
                b={money(Math.abs(b.left), b.currency)}
              />
            ))}
          {r.topLabel && (
            <Line a={l("Najveći zbir po opisu · ", "Highest named expense total · ") + r.topLabel.name}
              b={money(r.topLabel.value)} />
          )}
          {r.weekendShare !== null && (
            <Line a={l("Udeo rashoda vikendom", "Weekend share of expenses")}
              b={pct(r.weekendShare)} />
          )}
          {r.changes.slice(0, 2).map((x) => (
            <p key={x.name}>
              {x.name} · +{money(x.delta)} ({pct(x.percent)}){" "}
              {l("u odnosu na prethodni mesec", "vs previous month")}
            </p>
          ))}
          <select
            aria-label={l("Grafikon", "Chart")}
            value={chart}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="flow">
              {l("Prihodi i rashodi", "Income and expenses")}
            </option>
            <option value="saving">{l("Neto štednja", "Net savings")}</option>
            <option value="running">
              {l(
                "Kumulativni rashodi po danima perioda",
                "Cumulative expenses by day of period",
              )}
            </option>
          </select>
          {series.map((x) => (
            <div key={x.key}>
              <small>{x.key}</small>
              {x.values.map((n, i) => (
                <div key={i}>
                  <small>
                    {chart === "flow"
                      ? i
                        ? l("Rashodi", "Expenses")
                        : l("Prihodi", "Income")
                      : ""}{" "}
                    {money(n)}
                  </small>
                  {Number.isFinite(n) && (
                    <div className="track">
                      <div
                        style={{
                          width: (100 * Math.abs(n)) / max + "%",
                          background:
                            i || n < 0 || chart === "running"
                              ? "#e16e72"
                              : "#189d83",
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </details>
  );
}
