import { historyRows, invalidRange } from "./history";
import { Suggestions } from "./Planning";
import { Review } from "./Inbox";
import { useState, useMemo } from "react";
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
import { rows, today, days, shift, spent, forecast } from "./finance";
import { uid, type Tx } from "./model";
export function History({ filter }: { filter: Filter }) {
  const { d, s, l, m, methods, types, money } = useApp();
  const [applied, apply] = useState<Record<string, string>>({
      group: "date",
      ...filter,
    }),
    [page, paginate] = useState(0);
  const [draft, edit] = useState<Record<string, string> | null>(null);
  const f = draft || applied;
  const review = applied.status === "review";
  const pendingMode = f.status === "review";
  function field(k: string) {
    return {
      value: f[k] || "",
      onChange: (e: { target: { value: string } }) => {
        if (draft) edit({ ...draft, [k]: e.target.value });
        else {
          apply({ ...applied, [k]: e.target.value });
          paginate(0);
        }
      },
    };
  }
  const name = (t: Tx) =>
    d.cats.find((a) => a.id === t.category)?.name || types.move;
  const group = (t: Tx) =>
    applied.group === "date"
      ? (t.date === today()
          ? l("Danas, ", "Today, ")
          : days(t.date, today()) === 1
            ? l("Juče, ", "Yesterday, ")
            : "") +
        new Date(t.date + "T12:00").toLocaleDateString(l("sr-Latn-RS", "en"), {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : applied.group === "cat"
        ? name(t)
        : "";
  const { list, daily, v, pending } = useMemo(
    () => historyRows(d, m, applied),
    [d, m, applied],
  );
  const count = review ? pending.length : list.length;
  const active = Object.keys(applied).filter(
    (k) => !["sort", "group", "q"].includes(k) && applied[k],
  ).length;
  const last = Math.max(0, Math.ceil(count / 30) - 1),
    p = Math.min(page, last);
  return (
    <section>
      <h2>
        {l("Transakcije", "Transactions")} · {count}
      </h2>
      <input
        placeholder={l("Pretraži transakcije", "Search transactions")}
        aria-label={l("Pretraži transakcije", "Search transactions")} {...field("q")}
      />
      <button onClick={() => edit({ ...applied })}>
        {l("Filteri i sortiranje", "Filters and sorting")}
        {active ? " · " + active : ""}
      </button>
      {draft && (
        <dialog
          aria-label={l("Filteri", "Filters")}
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => edit(null)}
        >
          <header>
            <strong>{l("Filteri", "Filters")}</strong>
            <button onClick={() => edit(null)}>{l("Otkaži", "Cancel")}</button>
          </header>
          <select aria-label={l("Status", "Status")} {...field("status")}>
            <option value="">{l("Evidentirano", "Recorded")}</option>
            <option value="review">
              {l("Čeka potvrdu", "Awaiting confirmation")}
            </option>
          </select>
          <input
            placeholder={l("Trgovac", "Merchant")}
            aria-label={l("Trgovac", "Merchant")} {...field("merchant")}
          />

          <select aria-label={l("Period", "Period")} {...field("all")}>
            <option value="">{l("Izabrani mesec", "Selected month")}</option>
            <option value="1">{l("Svi meseci", "All months")}</option>
          </select>
          {s.members?.length ? (
            <select aria-label={l("Član", "Member")} {...field("member")}>
              <option value="">{l("Svi članovi", "All members")}</option>
              <option value="shared">{l("Zajedničko", "Shared")}</option>
              {s.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : null}
          <select aria-label={l("Račun", "Account")} {...field("account")}>
            <option value="">{l("Svi računi", "All accounts")}</option>
            {d.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select aria-label={l("Kartica", "Card")} {...field("card")}>
            <option value="">{l("Sve kartice", "All cards")}</option>
            {d.cards?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select aria-label={l("Izvor", "Source")} {...field("source")}>
            <option value="">{l("Svi izvori", "All sources")}</option>
            <option value="auto">
              {l("Automatski izvori", "Automatic sources")}
            </option>
            {["manual", "SMS", "push", "recurring", "statement"].map((v, i) => (
              <option
                disabled={pendingMode && (v === "manual" || v === "recurring")}
                key={v}
                value={v}
              >
                {l(
                  ["Ručno", "SMS", "Obaveštenje", "Ponavljanje", "Izvod"][i],
                  v,
                )}
              </option>
            ))}
          </select>
          <select aria-label={l("Kategorija", "Category")} {...field("category")}>
            <option value="">{l("Sve kategorije", "All categories")}</option>
            {categories(d, "in", true)}
            {categories(d, "out", true)}
          </select>
          <div className="pair">
            <select aria-label={l("Vrsta", "Type")} {...field("type")}>
              <option value="">{l("Svi tipovi", "All types")}</option>
              {Object.entries(types).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select disabled={pendingMode} aria-label={l("Način plaćanja", "Method")} {...field("method")}>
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
                aria-label={k === "min" ? l("Najmanji iznos", "Minimum amount") : l("Najveći iznos", "Maximum amount")}
                placeholder={k + " " + s.currency}
                inputMode="decimal"
                {...field(k)}
              />
            ))}
            <select aria-label={l("Redosled", "Sort")} {...field("sort")}>
              <option value="">{l("Najnovije", "Latest")}</option>
              <option value="old">{l("Najstarije", "Oldest")}</option>
              <option disabled={pendingMode} value="high">
                ↓ {s.currency}
              </option>
              <option disabled={pendingMode} value="low">
                ↑ {s.currency}
              </option>
            </select>
            <select disabled={pendingMode} aria-label={l("Grupiši", "Group by")} {...field("group")}>
              <option value="">{l("Grupiši", "Group")}</option>
              <option value="date">{l("Datum", "Date")}</option>
              <option value="cat">{l("Kategorija", "Category")}</option>
            </select>
          </div>
          {invalidRange(f) && (
            <p role="alert">
              {l(
                "Proveri redosled datuma i iznose sa najviše dve decimale.",
                "Check date order and amounts with up to two decimal places.",
              )}
            </p>
          )}
          {pendingMode && (
            <small>
              {l(
                "Filter iznosa uključuje samo poruke u glavnoj valuti.",
                "Amount filters only include messages in the main currency.",
              )}
            </small>
          )}
          <footer>
            <button onClick={() => edit({ group: "date", q: applied.q })}>
              {l("Obriši filtere", "Clear filters")}
            </button>
            <button
              disabled={invalidRange(f)}
              onClick={() => {
                apply(
                  pendingMode
                    ? {
                        ...f,
                        method: "",
                        group: "date",
                        source: ["manual", "recurring"].includes(f.source)
                          ? ""
                          : f.source,
                        sort: f.sort === "old" ? "old" : "",
                      }
                    : f,
                );
                edit(null);
                paginate(0);
              }}
            >
              {l("Primeni", "Apply")}
            </button>
          </footer>
        </dialog>
      )}
      {review ? (
        <>
          <p>
            {l(
              "Čeka potvrdu · nije uračunato u stanje",
              "Awaiting confirmation · excluded from balances",
            )}
          </p>
          {!count && (
            <p>{l("Nema poruka za potvrdu.", "No messages to confirm.")}</p>
          )}
          {pending.slice(p * 30, p * 30 + 30).map((e) => (
            <Review key={e.id} e={e} />
          ))}
        </>
      ) : (
        <>
          <Line
            a={<span className="in">+ {money(v.income)}</span>}
            b={<span className="out">− {money(v.expense)}</span>}
          />
          {!list.length && <Transactions list={[]} />}
          {list.slice(p * 30, p * 30 + 30).map((t, i, a) => (
            <div key={t.id}>
              {applied.group && (!i || group(t) !== group(a[i - 1])) && (
                <h3>
                  {group(t)}
                  {applied.group === "date" && daily.has(t.date) && (
                    <small className="out">{money(daily.get(t.date)!)}</small>
                  )}
                </h3>
              )}
              <Transactions list={[t]} grouped={applied.group === "date"} />
            </div>
          ))}
        </>
      )}{" "}
      {last > 0 && (
        <header>
          <button aria-label={l("Prethodna strana", "Previous page")} disabled={!p} onClick={() => paginate(p - 1)}>
            ←
          </button>
          {p + 1}/{last + 1}
          <button aria-label={l("Sledeća strana", "Next page")} disabled={p === last} onClick={() => paginate(p + 1)}>
            →
          </button>
        </header>
      )}
    </section>
  );
}
export function Budgets() {
  const { l, d, m, save, open, money } = useApp(),
    ts = rows(d, m).filter((t) => t.date <= today());
  const previous = d.budgets.filter((b) => b.month === shift(m, -1));
  return (
    <>
      <header>
        <h2>{l("Budžeti", "Budgets")}</h2>
        <button className="primary" onClick={() => open({ kind: "budget" })}>
          + {l("Limit", "Limit")}
        </button>
      </header>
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
            <section key={b.id} id={"notice-" + b.id} tabIndex={-1}>
              <header>
                <h2>
                  {a
                    ? (a.parent
                        ? d.cats.find((x) => x.id === a.parent)?.name + " / "
                        : "") + a.name
                    : l("Ukupno", "Overall")}
                </h2>
                <button aria-label={l("Uredi budžet", "Edit budget")} onClick={() => open({ kind: "budget", budget: b })}>
                  <PenLine />
                </button>
              </header>
              <Line
                a={money(n, b.currency) + " / " + money(b.amount, b.currency)}
                b={pct(v)}
              />
              {Number.isFinite(v) ? (
                <Bar value={v} />
              ) : (
                <p>
                  {l("Nedostaje istorijski kurs", "Missing historical rate")}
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
              <button aria-label={l("Uredi cilj", "Edit goal")} onClick={() => open({ kind: "goal", goal: g })}>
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
        <h2>{l("Ponavljajuće transakcije", "Schedules")}</h2>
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
      <Suggestions empty />
      {d.rules.filter(r=>!r.subscription).map((r) => {
        const expired = !r.next || (r.end && r.next > r.end);
        return (
          <section key={r.id} id={"notice-" + r.id} tabIndex={-1}>
            <header>
              <h2>
                {r.description ||
                  d.cats.find((a) => a.id === r.category)?.name ||
                  l("Prenos", "Transfer")}
              </h2>
              <button aria-label={l("Uredi pravilo", "Edit schedule")} onClick={() => open({ kind: "rule", rule: r })}>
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
          <button aria-label={l("Dodaj potkategoriju", "Add subcategory")} onClick={() => open({ kind: "cat", dir, parent: a.id })}>
            <Plus />
          </button>
        )}
        {[-1, 1].map((n) => (
          <button
            key={n}
            aria-label={n < 0 ? l("Pomeri gore", "Move up") : l("Pomeri dole", "Move down")}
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
        <button aria-label={l("Dodaj kategoriju", "Add category")} className="primary" onClick={() => open({ kind: "cat", dir })}>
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
