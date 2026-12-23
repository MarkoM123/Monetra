import { useState } from "react";
import { useApp, pct } from "./ui";
import { aggregate, convert, sum, today, at, shift, period } from "./finance";
import { currencies, type Tx } from "./model";

export function Spending({
  list,
  monthly = false,
  initial = "",
}: {
  list: Tx[];
  initial?: string;
  monthly?: boolean;
}) {
  const { d, m, s, date, l, money, go } = useApp();
  const [selected, pick] = useState(initial);
  const end = at(shift(m, 1), s.first);
  const day =
    selected && period(selected, s.first) === m
      ? selected
      : period(today(), s.first) === m
        ? today()
        : list
            .map((t) => t.date)
            .sort()
            .at(-1) || at(m, s.first);
  const expenses = list.filter(
    (t) => t.type === "out" && (monthly || t.date === day),
  );
  const split = expenses.some((t) => !Number.isFinite(convert(s, t)));
  const units = split
    ? currencies.filter((c) => expenses.some((t) => t.currency === c))
    : [s.currency];
  return (
    <section className="spending">
      <header>
        <h2>
          {monthly
            ? l("Rashodi po valuti", "Expenses by currency")
            : l("Dnevna potrošnja", "Daily spending")}
        </h2>
        {!monthly && (
          <input
            aria-label={l("Dan potrošnje", "Spending date")}
            type="date"
            min={at(m, s.first)}
            max={new Date(Date.parse(end) - 86400000)
              .toISOString()
              .slice(0, 10)}
            value={day}
            onChange={(e) => pick(e.target.value)}
          />
        )}
      </header>
      {!monthly && (
        <div className="dayrow">
          {[
            ...new Set([
              ...list.filter((t) => t.type === "out").map((t) => t.date),
              ...(period(today(), s.first) === m ? [today()] : []),
              day,
            ]),
          ]
            .sort()
            .reverse()
            .map((x) => (
              <button key={x} aria-pressed={day === x} onClick={() => pick(x)}>
                {x === today() ? l("Danas", "Today") : date(x)}
              </button>
            ))}
        </div>
      )}
      {!expenses.length ? (
        <p>
          {l("Nema rashoda za izabrani period.", "No expenses in this period.")}
        </p>
      ) : (
        units.map((c) => {
          const items = split
            ? expenses.filter((t) => t.currency === c)
            : expenses;
          const groups = aggregate(
            { ...d, settings: { ...s, currency: c } },
            items,
          );
          const total = sum(groups.map((g) => g.value));
          let offset = 0;
          return (
            <div key={c}>
              <div className="daychart">
                <svg
                  viewBox="0 0 230 230"
                  role="img"
                  aria-label={money(total, c)}
                >
                  {groups.map((g) => {
                    const share = total ? g.value / total : 0;
                    const start = offset;
                    offset += share;
                    const angle =
                      2 * Math.PI * (start + share / 2) - Math.PI / 2;
                    return (
                      <g key={g.cat.id}>
                        <circle
                          cx="115"
                          cy="115"
                          r="87"
                          fill="none"
                          strokeWidth="42"
                          stroke={g.cat.color}
                          pathLength="100"
                          strokeDasharray={share * 100 + " 100"}
                          strokeDashoffset={-start * 100}
                          transform="rotate(-90 115 115)"
                        />
                        {share >= 0.1 && (
                          <text
                            x={115 + 87 * Math.cos(angle)}
                            y={115 + 87 * Math.sin(angle) + 4}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="700"
                            fill="white"
                            stroke="#142033"
                            strokeWidth="3"
                            paintOrder="stroke"
                          >
                            {Math.round(share * 100)}%
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
                <strong>{money(total, c)}</strong>
              </div>
              {groups.map((g) => (
                <button
                  key={g.cat.id}
                  className="item"
                  onClick={() =>
                    go("history", {
                      category: g.cat.id,
                      ...(monthly ? {} : { from: day, to: day }),
                    })
                  }
                >
                  <b style={{ background: g.cat.color }} />
                  {g.cat.name}
                  <span />
                  <strong>
                    {money(g.value, c)}
                    <small>{pct(total ? (100 * g.value) / total : 0)}</small>
                  </strong>
                </button>
              ))}
            </div>
          );
        })
      )}
    </section>
  );
}
