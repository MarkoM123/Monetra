import { useMemo, useState } from "react";
import { monthly } from "./monthly";
import { days, at, rows } from "./finance";
import { Line, useApp, pct, Transactions } from "./ui";
export function MonthlyReview({ filtered }: { filtered: boolean }) {
  const { d, l, m, money, month, date } = useApp();
  const [through, pick] = useState(-1);
  const [limit, more] = useState(20);
  const r = useMemo(() => monthly(d, m), [d, m]);
  if (!r.count) return null;
  const max = Math.max(1, ...r.cumulative.filter(Number.isFinite));
  const start = at(m, d.settings.first);
  const entries =
    through < 0
      ? []
      : rows(d, m).filter(
          (t) => t.type === "out" && days(start, t.date) <= through,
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
          {r.previous && Number.isFinite(r.previous.net) && (
            <Line
              a={l(
                "Razlika rashoda u odnosu na prethodni mesec",
                "Expense change from prior month",
              )}
              b={money(r.expense - r.previous.expense)}
            />
          )}
          {r.largest && r.count > 1 && (
            <Line
              a={
                l("Najveći trošak · ", "Largest expense · ") +
                (r.largest.t.description || date(r.largest.t.date))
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
            <Line
              a={
                l(
                  "Najveći zbir po opisu · ",
                  "Highest named expense total · ",
                ) + r.topLabel.name
              }
              b={money(r.topLabel.value)}
            />
          )}
          {r.weekendShare !== null && (
            <Line
              a={l("Udeo rashoda vikendom", "Weekend share of expenses")}
              b={pct(r.weekendShare)}
            />
          )}
          {r.changes.slice(0, 2).map((x) => (
            <p key={x.name}>
              {x.name} · +{money(x.delta)} ({pct(x.percent)}){" "}
              {l("u odnosu na prethodni mesec", "vs previous month")}
            </p>
          ))}
          {r.cumulative.length > 0 && (
            <>
              <h3>
                {l(
                  "Kumulativni rashodi po danima perioda",
                  "Cumulative expenses by day of period",
                )}
              </h3>
              {r.cumulative.map((n, i) => (
                <button
                  key={i}
                  className="cumulative"
                  aria-pressed={through === i}
                  onClick={() => {
                    pick(i === through ? -1 : i);
                    more(20);
                  }}
                >
                  <span>
                    {l("Do dana ", "Through day ")}
                    {i + 1} · {money(n)}
                  </span>
                  <span className="track">
                    <span style={{ width: (100 * n) / max + "%" }} />
                  </span>
                </button>
              ))}
              {through >= 0 && (
                <>
                  <Transactions list={entries.slice(0, limit)} />
                  {entries.length > limit && (
                    <button onClick={() => more(limit + 20)}>
                      {l("Još", "More")}
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
