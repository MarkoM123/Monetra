import { unusedDefault } from "./ledger";
import { useState } from "react";
import { ArrowUp, ArrowDown, Plus, PenLine } from "lucide-react";
import {
  Bar,
  Line,
  Transactions,
  useApp,
  pct,
  categories,
  ordered,
  type Filter,
} from "./ui";
import {
  rows,
  shift,
  spent,
  forecast,
  totals,
  convert,
  matches,
} from "./finance";
import { uid, type Tx } from "./model";
export function History({ filter }: { filter: Filter }) {
  const { d, s, l, m, methods, types, money, date } = useApp();
  const [f, set] = useState<Record<string, string>>({
      group: "date",
      ...filter,
    }),
    [page, paginate] = useState(0);
  function field(k: string) {
    return {
      value: f[k] || "",
      onChange: (e: { target: { value: string } }) => {
        set({ ...f, [k]: e.target.value });
        paginate(0);
      },
    };
  }
  const name = (t: Tx) =>
    d.cats.find((a) => a.id === t.category)?.name || types.move;
  const group = (t: Tx) =>
    f.group === "date" ? date(t.date) : f.group === "cat" ? name(t) : "";
  const list = (f.all ? d.transactions.slice() : rows(d, m))
    .filter(
      (t) =>
        (!f.type || t.type === f.type) &&
        (!f.category || matches(d, t, f.category)) &&
        (!f.method || t.method === +f.method) &&
        (!f.account ||
          t.account === f.account ||
          t.transfer?.to === f.account) &&
        (!f.from || t.date >= f.from) &&
        (!f.to || t.date <= f.to) &&
        (!f.min ||
          convert(s, t) >= Math.round(+f.min.replace(",", ".") * 100)) &&
        (!f.max ||
          convert(s, t) <= Math.round(+f.max.replace(",", ".") * 100)) &&
        [name(t), t.description, t.notes, t.tags]
          .join(" ")
          .toLowerCase()
          .includes((f.q || "").toLowerCase()),
    )
    .sort(
      (a, b) =>
        (f.group === "cat"
          ? name(a).localeCompare(name(b))
          : f.group === "date"
            ? (f.sort === "old" ? 1 : -1) * a.date.localeCompare(b.date)
            : 0) ||
        (f.sort === "high"
          ? convert(s, b) - convert(s, a)
          : f.sort === "low"
            ? convert(s, a) - convert(s, b)
            : f.sort === "old"
              ? a.date.localeCompare(b.date)
              : b.date.localeCompare(a.date)) ||
        b.created - a.created,
    );
  const days = new Map<string, Tx[]>();
  if (f.group === "date")
    for (const t of list) {
      const items = days.get(t.date) || [];
      items.push(t);
      days.set(t.date, items);
    }
  const v = totals(s, list),
    last = Math.max(0, Math.ceil((days.size || list.length) / 30) - 1),
    p = Math.min(page, last);
  return (
    <section>
      <h2>
        {f.group === "date"
          ? l("Promet po danima", "Daily activity")
          : l("Transakcije", "Transactions")}
      </h2>
      <input
        placeholder={l(
          "Pretraži opis, kategoriju ili oznaku",
          "Search description, category or tag",
        )}
        {...field("q")}
      />
      <select {...field("all")}>
        <option value="">{l("Izabrani mesec", "Selected month")}</option>
        <option value="1">{l("Svi meseci", "All months")}</option>
      </select>
      <details open={!!filter.category || !!filter.type}>
        <summary>{l("Filteri i sortiranje", "Filters and sorting")}</summary>
        <select {...field("category")}>
          <option value="">{l("Sve kategorije", "All categories")}</option>
          {categories(d, "in", true)}
          {categories(d, "out", true)}
        </select>
        <div className="pair">
          <select {...field("type")}>
            <option value="">{l("Svi tipovi", "All types")}</option>
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select {...field("account")} aria-label={l("Račun", "Account")}>
            <option value="">{l("Svi računi", "All accounts")}</option>
            {d.accounts
              .filter((a) => !unusedDefault(d, a))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.currency}
                </option>
              ))}
          </select>
          <select {...field("method")}>
            <option value="">{l("Plaćanje", "Payment")}</option>
            {methods.map((v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ))}
          </select>
          <label>
            {l("Od", "From")}
            <input type="date" {...field("from")} />
          </label>
          <label>
            {l("Do", "To")}
            <input type="date" {...field("to")} />
          </label>
          {["min", "max"].map((k) => (
            <input
              key={k}
              placeholder={k + " " + s.currency}
              inputMode="decimal"
              {...field(k)}
            />
          ))}
          <select {...field("sort")}>
            <option value="">{l("Najnovije", "Latest")}</option>
            <option value="old">{l("Najstarije", "Oldest")}</option>
            <option value="high">↓ {s.currency}</option>
            <option value="low">↑ {s.currency}</option>
          </select>
          <select {...field("group")}>
            <option value="">{l("Grupiši", "Group")}</option>
            <option value="date">{l("Datum", "Date")}</option>
            <option value="cat">{l("Kategorija", "Category")}</option>
          </select>
        </div>
        <button
          onClick={() => {
            set({ group: "date" });
            paginate(0);
          }}
        >
          {l("Obriši filtere", "Clear filters")}
        </button>
      </details>
      <Line
        a={<span className="in">+ {money(v.income)}</span>}
        b={<span className="out">− {money(v.expense)}</span>}
      />
      {!list.length && <Transactions list={[]} />}
      {days.size
        ? [...days].slice(p * 30, p * 30 + 30).map(([day, items]) => (
            <details
              className="daygroup"
              key={day}
              open={(f.from === day && f.to === day) || !!f.category}
            >
              <summary>
                {date(day)} · {items.length} {l("stavki", "entries")}
                {[...new Set(items.map((t) => t.currency))].map((currency) => {
                  const x = totals(
                    { ...s, currency },
                    items.filter((t) => t.currency === currency),
                  );
                  return (
                    <small key={currency}>
                      <span className="in">+ {money(x.income, currency)}</span>{" "}
                      ·{" "}
                      <span className="out">
                        − {money(x.expense, currency)}
                      </span>
                    </small>
                  );
                })}
              </summary>
              <Transactions list={items} />
            </details>
          ))
        : list.slice(p * 30, p * 30 + 30).map((t, i, a) => (
            <div key={t.id}>
              {f.group && (!i || group(t) !== group(a[i - 1])) && (
                <h3>{group(t)}</h3>
              )}
              <Transactions list={[t]} />
            </div>
          ))}
      {last > 0 && (
        <header>
          <button disabled={!p} onClick={() => paginate(p - 1)}>
            ←
          </button>
          {p + 1}/{last + 1}
          <button disabled={p === last} onClick={() => paginate(p + 1)}>
            →
          </button>
        </header>
      )}
    </section>
  );
}
export function Budgets() {
  const { l, d, m, save, open, money } = useApp(),
    ts = rows(d, m);
  const previous = d.budgets.filter((b) => b.month === shift(m, -1));
  return (
    <>
      <header>
        <h2>{l("Budžeti", "Budgets")}</h2>
        <button className="primary" onClick={() => open({ kind: "budget" })}>
          + {l("Limit", "Limit")}
        </button>
      </header>
      {!d.budgets.some((b) => b.month === m) && (
        <section>
          <p>
            {l(
              "Postavi mesečni limit ili izaberi kategoriju za koju želiš da pratiš potrošnju.",
              "Set a monthly limit or choose a category to track.",
            )}
          </p>
          {[
            ...new Set(
              ts.filter((t) => t.type === "out").map((t) => t.currency),
            ),
          ].map((currency) => (
            <Line
              key={currency}
              a={l("Potrošeno", "Spent")}
              b={money(
                totals(
                  { ...d.settings, currency },
                  ts.filter((t) => t.currency === currency),
                ).expense,
                currency,
              )}
            />
          ))}
        </section>
      )}
      <button
        disabled={!previous.length}
        onClick={() =>
          save((d) => {
            for (const b of previous)
              if (
                !d.budgets.some(
                  (x) => x.month === m && x.category === b.category,
                )
              )
                d.budgets.push({ ...b, month: m, id: uid() });
            return d;
          })
        }
      >
        {l(
          "Kopiraj nedostajuće limite iz prošlog meseca",
          "Copy missing limits from previous month",
        )}
      </button>
      <p>
        {l(
          "Ukupni limit i kategorije se prate odvojeno.",
          "Overall and category limits are independent.",
        )}
      </p>
      {d.budgets
        .filter((b) => b.month === m)
        .map((b) => {
          const n = spent(d, ts, b.category, b.currency),
            v = (n / b.amount) * 100,
            a = d.cats.find((x) => x.id === b.category);
          return (
            <section key={b.id}>
              <header>
                <h2>
                  {a
                    ? (a.parent
                        ? d.cats.find((x) => x.id === a.parent)?.name + " / "
                        : "") + a.name
                    : l("Ukupno", "Overall")}
                </h2>
                <button onClick={() => open({ kind: "budget", budget: b })}>
                  <PenLine />
                </button>
              </header>
              <Line
                a={money(n, b.currency) + " / " + money(b.amount, b.currency)}
                b={pct(v)}
              />
              {!Number.isFinite(v) &&
                [
                  ...new Set(
                    ts
                      .filter(
                        (t) => t.type === "out" && matches(d, t, b.category),
                      )
                      .map((t) => t.currency),
                  ),
                ].map((c) => (
                  <Line
                    key={c}
                    a={l("Potrošeno", "Spent")}
                    b={money(
                      spent(
                        d,
                        ts.filter((t) => t.currency === c),
                        b.category,
                        c,
                      ),
                      c,
                    )}
                  />
                ))}
              {Number.isFinite(v) ? (
                <Bar value={v} />
              ) : (
                <p>
                  {l(
                    "Za zbir u valuti budžeta uvezite kurs u Opcijama.",
                    "Import rates in Settings to see this budget total.",
                  )}
                </p>
              )}
              <Line
                a={
                  v > 100
                    ? l("Prekoračenje", "Exceeded")
                    : v > 90
                      ? l("Kritično · ostalo", "Critical · left")
                      : v >= 70
                        ? l("Oprez · ostalo", "Warning · left")
                        : l("Preostalo", "Remaining")
                }
                b={money(Math.abs(n - b.amount), b.currency)}
              />
            </section>
          );
        })}
    </>
  );
}
export function Goals() {
  const { l, d, open, money, date, month } = useApp();
  return (
    <>
      <header>
        <h2>{l("Ciljevi štednje", "Goals")}</h2>
        <button className="primary" onClick={() => open({ kind: "goal" })}>
          + {l("Cilj", "Goal")}
        </button>
      </header>
      <p>
        {l(
          "Izdvajanja su evidencija štednje. Ne menjaju mesečni saldo niti označavaju raspoloživ novac. Procena koristi prosečan iznos izdvojen od otvaranja cilja.",
          "Allocations track savings separately from monthly balance and available cash. Estimates use average allocations since goal creation.",
        )}
      </p>
      {d.goals.map((g) => {
        const { left, monthly, eta } = forecast(
            g.current,
            g.target,
            g.opened,
            g.deadline,
          ),
          v = (g.current / g.target) * 100;
        const show = (n: number) => money(n, g.currency);
        return (
          <section key={g.id}>
            <header>
              <h2>
                {g.icon} {g.name}
              </h2>
              <button onClick={() => open({ kind: "goal", goal: g })}>
                <PenLine />
              </button>
            </header>
            <p>{g.description}</p>
            <Line a={show(g.current) + " / " + show(g.target)} b={pct(v)} />
            <Bar value={v} good />
            <Line a={l("Preostalo", "Remaining")} b={show(left)} />
            <Line
              a={l("Mesečno do ", "Monthly until ") + date(g.deadline)}
              b={
                !left
                  ? "✓"
                  : monthly === null
                    ? l("Rok prošao", "Overdue")
                    : show(monthly)
              }
            />
            <Line a={l("Procena", "Estimate")} b={eta ? month(eta) : "—"} />
            <button
              className="primary"
              onClick={() => open({ kind: "fund", goal: g })}
            >
              {l("Dodaj ili povuci", "Add or withdraw")}
            </button>
          </section>
        );
      })}
    </>
  );
}
export function Rules() {
  const { l, d, open, save, money, date } = useApp();
  return (
    <>
      <header>
        <h2>{l("Ponavljanja", "Schedules")}</h2>
        <button className="primary" onClick={() => open({ kind: "rule" })}>
          + {l("Pravilo", "Rule")}
        </button>
      </header>
      <p>
        {l(
          "Dospele stavke se beleže pri otvaranju aplikacije. Nastavak uključuje i propuštene datume.",
          "Due entries post when opened. Resuming includes missed dates.",
        )}
      </p>
      {d.rules.map((r) => {
        const expired = r.end && r.next > r.end;
        return (
          <section key={r.id}>
            <header>
              <h2>
                {r.description ||
                  d.cats.find((a) => a.id === r.category)?.name ||
                  "⇄"}
              </h2>
              <button onClick={() => open({ kind: "rule", rule: r })}>
                <PenLine />
              </button>
            </header>
            <Line
              a={
                r.step +
                " × " +
                l(
                  {
                    day: "dan",
                    week: "nedelja",
                    month: "mesec",
                    year: "godina",
                  }[r.unit],
                  r.unit,
                )
              }
              b={money(r.amount, r.currency)}
            />
            <Line
              a={l("Sledeći datum", "Next date")}
              b={expired || !r.next ? "—" : date(r.next)}
            />
            <button
              disabled={!!expired}
              onClick={() =>
                save((d) => {
                  const a = d.rules.find((a) => a.id === r.id)!;
                  a.active = !a.active;
                  return d;
                })
              }
            >
              {expired
                ? l("Završeno", "Finished")
                : r.active
                  ? l("Pauziraj", "Pause")
                  : l("Nastavi", "Resume")}
            </button>
          </section>
        );
      })}
    </>
  );
}
export function Categories() {
  const { d, l, open, save, types } = useApp(),
    [dir, set] = useState<"in" | "out">("out");
  const all = ordered(d, dir, true);
  function row(a: (typeof all)[number]) {
    const peers = all.filter((b) => b.parent === a.parent),
      i = peers.indexOf(a);
    return (
      <div className="cat" key={a.id}>
        <button onClick={() => open({ kind: "cat", cat: a })}>
          <b style={{ background: a.color }} />
          {a.icon} {a.name}
          {a.archived ? " (×)" : ""}
        </button>
        {!a.parent && (
          <button onClick={() => open({ kind: "cat", dir, parent: a.id })}>
            <Plus />
          </button>
        )}
        {[-1, 1].map((n) => (
          <button
            key={n}
            disabled={!peers[i + n]}
            onClick={() =>
              save((d) => {
                const x = d.cats.find((x) => x.id === a.id)!,
                  y = d.cats.find((x) => x.id === peers[i + n].id)!;
                [x.order, y.order] = [y.order, x.order];
                return d;
              })
            }
          >
            {n < 0 ? <ArrowUp /> : <ArrowDown />}
          </button>
        ))}
      </div>
    );
  }
  return (
    <section>
      <header>
        <h2>{l("Kategorije", "Categories")}</h2>
        <button className="primary" onClick={() => open({ kind: "cat", dir })}>
          <Plus />
        </button>
      </header>
      <div className="seg">
        <button
          className={dir === "out" ? "selected" : ""}
          onClick={() => set("out")}
        >
          {types.out}
        </button>
        <button
          className={dir === "in" ? "selected" : ""}
          onClick={() => set("in")}
        >
          {types.in}
        </button>
      </div>
      {all
        .filter((a) => !a.parent)
        .map((a) => {
          const children = all.filter((b) => b.parent === a.id);
          return (
            <div key={a.id}>
              {row(a)}
              {!!children.length && (
                <details>
                  <summary>
                    {l("Potkategorije", "Subcategories")} ({children.length})
                  </summary>
                  {children.map(row)}
                </details>
              )}
            </div>
          );
        })}
    </section>
  );
}
