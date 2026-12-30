import type { AnalysisRange } from "./analysisRange";
import { useMemo, useState } from "react";
import {
  layout,
  recurring,
  obligations,
  runway,
  breakdown,
  type Block,
} from "./planning";
import { useApp, Line, Transactions, pct, decimal } from "./ui";
import { parseMoney, today, days } from "./finance";
import {
  projectedRules,
  subscriptionKey,
  subscriptionTotals,
  type Projection,
} from "./subscriptions";
import { uid, validDate, type Rule } from "./model";
const defaultHidden: Block[] = ["upcoming", "payday", "subscriptions"];
export function Arrange() {
  const { l, d, s, save } = useApp();
  const [pending, setPending] = useState<{
    key: Block;
    checked: boolean;
  } | null>(null);
  const order = layout(d),
    hidden = s.homeHidden || defaultHidden;
  const titles: Record<Block, string> = {
    balance: l("Stanje", "Balance"),
    budget: l("Budžet", "Budget"),
    accounts: l("Računi", "Accounts"),
    recent: l("Poslednje transakcije", "Latest activity"),
    daily: l("Potrošnja po danima", "Daily spending"),
    upcoming: l("Predstojeće obaveze", "Upcoming bills"),
    payday: l("Do plate", "Until payday"),
    subscriptions: l("Pretplate", "Subscriptions"),
    portfolio: "Portfolio",
  };
  return (
    <details className="arrange">
      <summary>{l("Prilagodi početnu", "Customize home")}</summary>
      {order.map((key, i) => (
        <div key={key} data-block={key}>
          <label>
            <input
              type="checkbox"
              disabled={!!pending || key === "balance"}
              checked={
                pending?.key === key
                  ? pending.checked
                  : key === "portfolio"
                    ? !!s.portfolioWidget
                    : !hidden.includes(key)
              }
              onChange={(e) => {
                const checked = e.target.checked;
                setPending({ key, checked });
                void save((data) => {
                  if (key === "portfolio")
                    data.settings.portfolioWidget = checked;
                  else
                    data.settings.homeHidden = checked
                      ? hidden.filter((x) => x !== key)
                      : [...hidden, key];
                }).finally(() => setPending(null));
              }}
            />
            {titles[key]}
          </label>
          {[-1, 1].map((n) => (
            <button
              key={n}
              disabled={!order[i + n]}
              aria-label={
                titles[key] + (n < 0 ? l(" gore", " up") : l(" dole", " down"))
              }
              onClick={() => {
                const next = order.slice();
                next.splice(i + n, 0, ...next.splice(i, 1));
                void save((data) => {
                  data.settings.homeOrder = next;
                });
              }}
            >
              {n < 0 ? "↑" : "↓"}
            </button>
          ))}
        </div>
      ))}
      <button
        onClick={() =>
          save((data) => {
            delete data.settings.homeOrder;
            delete data.settings.homeHidden;
          })
        }
      >
        {l("Vrati početni raspored", "Reset layout")}
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const raw = String(
            new FormData(e.currentTarget).get("reserve"),
          ).trim();
          try {
            const amount = raw && raw !== "0" ? parseMoney(raw) : 0;
            void save((data) => {
              if (amount)
                data.settings.reserve = { amount, currency: s.currency };
              else delete data.settings.reserve;
            });
          } catch {
            alert(l("Proveri iznos", "Check amount"));
          }
        }}
      >
        <label>
          {l("Sigurnosna rezerva", "Safety reserve")} · {s.currency}
          <input
            inputMode="decimal"
            name="reserve"
            defaultValue={
              s.reserve?.currency === s.currency
                ? decimal(s.reserve.amount)
                : ""
            }
          />
        </label>
        {s.reserve && (
          <small>
            {l("Sačuvano", "Saved")} · <Reserve />
          </small>
        )}
        <button>{l("Sačuvaj rezervu", "Save reserve")}</button>
      </form>
    </details>
  );
}
function Reserve() {
  const { money, s } = useApp();
  return s.reserve ? money(s.reserve.amount, s.reserve.currency) : null;
}
export function Suggestions({ empty = false }: { empty?: boolean }) {
  const { d, l, money, date, save, go } = useApp();
  const found = useMemo(() => recurring(d), [d]);
  const tracked = projectedRules(d).filter(
    (r) => r.subscription && r.subscription !== "declined",
  );
  const [edit, setEdit] = useState<Projection | "new">();
  const [account, choose] = useState("");
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  const accounts = d.accounts.filter((a) => !a.archived);
  const selected = accounts.find((a) => a.id === account);
  const current = edit === "new" ? undefined : edit;
  const periods = {
    week: l("Nedeljno", "Weekly"),
    month: l("Mesečno", "Monthly"),
    quarter: l("Kvartalno", "Quarterly"),
    year: l("Godišnje", "Yearly"),
  };
  const interval = (r: Rule) =>
    r.unit === "month" && r.step === 3 ? "quarter" : r.unit;
  const label = (r: Rule) => periods[interval(r) as keyof typeof periods];
  function begin(r?: Projection) {
    report("");
    setEdit(r ?? "new");
    choose(r?.account ?? accounts[0]?.id ?? "");
  }
  async function store(rule: Rule, replace = false) {
    if (busy) return;
    wait(true);
    report("");
    try {
      if (
        await save((data) => {
          const key = subscriptionKey(data, rule);
          const other = data.rules.find(
            (r) =>
              r.type === "out" &&
              r.id !== rule.id &&
              subscriptionKey(data, r) === key,
          );
          if (other && other.subscription !== "declined")
            throw Error(
              l(
                "Za ovog trgovca već postoji pravilo na računu.",
                "This account already has a rule for that merchant.",
              ),
            );
          if (other) data.rules = data.rules.filter((x) => x.id !== other.id);
          if (replace) data.rules = data.rules.filter((x) => x.id !== rule.id);
          data.rules.push(rule);
        }, report)
      )
        setEdit(undefined);
    } finally {
      wait(false);
    }
  }
  function status(id: string, state: Rule["subscription"]) {
    const r = d.rules.find((x) => x.id === id);
    if (r)
      void store(
        { ...r, subscription: state, active: state === "tracking" },
        true,
      );
  }
  if (!empty)
    return found.length || tracked.length ? (
      <section>
        <button className="route" onClick={() => go("rules")}>
          {l("Pretplate", "Subscriptions")} ·{" "}
          {tracked.filter((r) => r.active).length} ·{" "}
          {l("Predlozi", "Suggestions")} {found.length} ›
        </button>
      </section>
    ) : null;
  return (
    <section data-subscriptions="">
      <header>
        <h2>{l("Pretplate", "Subscriptions")}</h2>
        <button
          className="primary"
          disabled={busy || !accounts.length}
          onClick={() => begin()}
        >
          + {l("Pretplata", "Subscription")}
        </button>
      </header>
      <small>
        {l(
          "Pratimo stvarne naplate bez dodatnog knjiženja. Pauza i otkazivanje važe samo u Monetri.",
          "Track actual charges without posting expenses. Pause and cancellation apply only in Monetra.",
        )}
      </small>
      {!accounts.length && (
        <p>{l("Prvo dodaj račun.", "Add an account first.")}</p>
      )}
      {subscriptionTotals(tracked).map((v) => (
        <div key={v.currency} data-totals={v.currency}>
          <Line
            a={l("Procena mesečno", "Monthly estimate")}
            b={money(v.monthly, v.currency)}
          />
          <Line
            a={l("Procena godišnje", "Annual estimate")}
            b={money(v.annual, v.currency)}
          />
        </div>
      ))}
      {edit && (
        <form
          key={current?.id ?? "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget),
              get = (k: string) => String(data.get(k) || "").trim();
            const description = get("merchant"),
              next = get("next"),
              cycle = get("cycle");
            if (
              !selected ||
              !description ||
              !validDate(next) ||
              next < selected.opened
            )
              return report(
                l(
                  "Proveri trgovca, račun i datum otvaranja računa.",
                  "Check merchant, account and opening date.",
                ),
              );
            const category =
              d.cats.find(
                (c) =>
                  c.type === "out" && !c.archived && c.name === "Pretplate",
              ) ?? d.cats.find((c) => c.type === "out" && !c.archived);
            if (!category)
              return report(
                l("Dodaj kategoriju rashoda.", "Add an expense category."),
              );
            try {
              const amount = parseMoney(get("price"));
              void store(
                {
                  id: current?.id ?? uid(),
                  type: "out",
                  account: selected.id,
                  currency: selected.currency,
                  description,
                  amount,
                  category: current?.category ?? category.id,
                  method: 3,
                  notes: "",
                  tags: "",
                  start: next,
                  next,
                  last: "",
                  end: "",
                  member:
                    current?.account === selected.id
                      ? current.member
                      : undefined,
                  active: current?.active ?? true,
                  subscription: current?.subscription ?? "tracking",
                  step: cycle === "quarter" ? 3 : 1,
                  unit: cycle === "quarter" ? "month" : (cycle as Rule["unit"]),
                },
                !!current,
              );
            } catch {
              report(
                l(
                  "Unesi pozitivan iznos sa najviše dve decimale.",
                  "Enter a positive amount with up to two decimals.",
                ),
              );
            }
          }}
        >
          <label>
            {l("Trgovac", "Merchant")}
            <input
              name="merchant"
              required
              maxLength={1000}
              defaultValue={current?.description}
            />
          </label>
          <label>
            {l("Račun", "Account")}
            <select
              name="source"
              required
              value={account}
              onChange={(e) => choose(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.currency}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l("Iznos", "Amount")} · {selected?.currency}
            <input
              name="price"
              required
              inputMode="decimal"
              defaultValue={decimal(current?.amount)}
            />
          </label>
          <label>
            {l("Period", "Frequency")}
            <select
              name="cycle"
              defaultValue={current ? interval(current) : "month"}
            >
              {Object.entries(periods).map(([v, title]) => (
                <option key={v} value={v}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l("Sledeća naplata", "Next charge")}
            <input
              name="next"
              type="date"
              required
              min={selected?.opened}
              defaultValue={current?.next ?? today()}
            />
          </label>
          <button className="primary" disabled={busy}>
            {l("Sačuvaj", "Save")}
          </button>
          <button
            type="button"
            onClick={() => {
              setEdit(undefined);
              report("");
            }}
          >
            {l("Odustani", "Discard")}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {found.length > 0 && (
        <h3>{l("Predlozi za potvrdu", "Review suggestions")}</h3>
      )}
      {found.map((r) => (
        <section key={r.id} data-suggestion="">
          <Line a={r.description} b={money(r.amount, r.currency)} />
          <small>
            {label(r)} · {d.accounts.find((a) => a.id === r.account)?.name} ·{" "}
            {date(r.last)} → {date(r.next)}
          </small>
          <div className="actions">
            <button disabled={busy} onClick={() => store({ ...r, id: uid() })}>
              {l("Potvrdi", "Confirm")}
            </button>
            <button
              disabled={busy}
              onClick={() =>
                store({
                  ...r,
                  id: uid(),
                  active: false,
                  subscription: "declined",
                })
              }
            >
              {l("Odbij", "Reject")}
            </button>
          </div>
        </section>
      ))}
      {tracked.map((r) => (
        <section
          key={r.id}
          data-subscription={r.subscription}
          id={"notice-" + r.id}
          tabIndex={-1}
        >
          <Line a={r.description} b={money(r.amount, r.currency)} />
          <small>
            {label(r)} · {d.accounts.find((a) => a.id === r.account)?.name}
          </small>
          <Line
            a={l("Poslednja naplata", "Last charge")}
            b={
              r.charge
                ? date(r.charge.date) +
                  " · " +
                  money(r.charge.amount, r.currency)
                : "—"
            }
          />
          {r.active ? (
            <Line a={l("Sledeća naplata", "Next charge")} b={date(r.next)} />
          ) : (
            <strong>
              {r.subscription === "paused"
                ? l("Pauzirana", "Paused")
                : l("Otkazana", "Cancelled")}
            </strong>
          )}
          {r.active && days(today(), r.next) <= 7 && (
            <p className="notice">
              {l("Naplata u narednih 7 dana", "Due within 7 days")}
            </p>
          )}
          {r.active && r.previous !== undefined && (
            <p className="notice">
              {l("Promena iznosa", "Price change")} ·{" "}
              {money(r.previous, r.currency)} → {money(r.amount, r.currency)}
            </p>
          )}
          <div className="actions">
            <button
              disabled={busy}
              onClick={() => {
                begin(r);
                window.requestAnimationFrame(() =>
                  document
                    .querySelector("[data-subscriptions] form")
                    ?.scrollIntoView(),
                );
              }}
            >
              {l("Uredi", "Edit")}
            </button>
            <button
              disabled={busy}
              onClick={() => status(r.id, r.active ? "paused" : "tracking")}
            >
              {r.active ? l("Pauziraj", "Pause") : l("Nastavi", "Resume")}
            </button>
            {r.subscription !== "cancelled" && (
              <button disabled={busy} onClick={() => status(r.id, "cancelled")}>
                {l("Otkaži", "Cancel")}
              </button>
            )}
          </div>
        </section>
      ))}
    </section>
  );
}
function Payday() {
  const { l, d, money, go, date } = useApp();
  const r = runway(d);
  if (!r)
    return (
      <button onClick={() => go("settings")}>
        {l("Podesi dan plate", "Set payday")}
      </button>
    );
  if (!("daily" in r) || r.daily === undefined)
    return <section>{l("Danas je dan plate", "Today is payday")}</section>;
  return (
    <section>
      <h2>
        {l("Do plate", "Until payday")} · {date(r.next)}
      </h2>
      {Number.isFinite(r.daily) ? (
        <Line
          a={l(
            "Dnevno do sledećeg obračuna ili plate",
            "Daily until budget reset or payday",
          )}
          b={money(r.daily)}
        />
      ) : (
        <p>{l("Nedostaje kurs", "Missing rate")}</p>
      )}
      <details>
        <summary>{l("Kako je izračunato?", "How is this calculated?")}</summary>
        <Line a={l("Za ciljeve", "Goals")} b={money(r.allocated)} />
        <Line a={l("Rezerva", "Reserve")} b={money(r.reserve)} />
        <Line
          a={l("Planirani rashodi", "Scheduled expenses")}
          b={money(r.payments)}
        />
        <Line
          a={l("Posle izdvajanja", "After deductions")}
          b={money(r.capacity)}
        />
        {r.rest !== undefined && (
          <Line
            a={l("Slobodno u budžetu", "Budget headroom")}
            b={money(r.rest)}
          />
        )}
        <p>
          {l(
            "Od novca na uključenim računima oduzimamo ciljeve, rezervu i zakazane rashode do plate. Koristimo manji dnevni limit između tog iznosa i preostalog budžeta posle planiranih rashoda. Rate bez iznosa nisu uključene.",
            "We subtract goals, reserve and scheduled outflows before payday from included funds. We use the lower daily limit of this and the budget after planned expenses. Obligations without an amount are excluded.",
          )}
        </p>
      </details>
    </section>
  );
}
function Upcoming() {
  const { l, d, date, money, go } = useApp();
  const bills = obligations(d).map((x) => ({
    key: x.rule.id + x.date,
    day: x.date,
    title: x.rule.description || l("Obaveza", "Payment"),
    amount: money(x.rule.amount, x.rule.currency),
    page: "rules",
  }));
  for (const c of d.cards || [])
    if (c.kind === "credit" && c.due && c.due >= today())
      bills.push({
        key: c.id,
        day: c.due,
        title: c.name,
        amount: l("Dospeće", "Due"),
        page: "cards",
      });
  return (
    <section>
      <h2>{l("Predstojeće obaveze", "Upcoming payments")}</h2>
      {!bills.length && (
        <button onClick={() => go("rules")}>
          {l("Dodaj obavezu", "Add payment")}
        </button>
      )}
      {bills
        .sort((a, b) => a.day.localeCompare(b.day))
        .slice(0, 3)
        .map((x) => (
          <button key={x.key} className="route" onClick={() => go(x.page)}>
            <span>
              {x.title}
              <small>{date(x.day)}</small>
            </span>
            {x.amount}
          </button>
        ))}
    </section>
  );
}
export function Blocks({
  children,
}: {
  children: Record<Block, React.ReactNode>;
}) {
  const { d, s } = useApp();
  return (
    <>
      {layout(d)
        .filter(
          (k) =>
            k === "balance" ||
            k === "portfolio" ||
            !(s.homeHidden || defaultHidden).includes(k),
        )
        .map((k) => (
          <div key={k} data-home={k}>
            {k === "subscriptions" ? (
              <Suggestions />
            ) : k === "upcoming" ? (
              <Upcoming />
            ) : k === "payday" ? (
              <Payday />
            ) : (
              children[k]
            )}
          </div>
        ))}
    </>
  );
}
export function Insights({ range }: { range: AnalysisRange }) {
  const { d, l, date, money, month } = useApp();
  const [by, group] = useState("merchant");
  const [limit, more] = useState(12);
  const { from, to } = range;
  const cycle = range.kind === "cycle";
  const result = useMemo(() => breakdown(d, from, to, by), [d, from, to, by]);
  const previous = useMemo(() => range.previous
    ? breakdown(d, range.previous.from, range.previous.to, by)
    : null, [d, range.previous, by]);
  if (!result.data.length || !Number.isFinite(result.net)) return null;
  const peak = result.data.reduce((v, x) => Math.max(v, x.value), 1);
  return (
    <details className="explore">
      <summary>
        {l("Poređenje perioda i potrošnja", "Compare periods and spending")}
      </summary>
        <select
          aria-label={l("Grupisanje", "Group by")}
          value={by}
          onChange={(e) => {
            group(e.target.value);
            more(12);
          }}
        >
          {[
            ["merchant", "Trgovci", "Merchants"],
            ["account", "Računi", "Accounts"],
            ["category", "Kategorije", "Categories"],
            ["day", "Dani", "Days"],
            ["week", "Nedelje", "Weeks"],
            ["month", "Meseci", "Months"],
            ["year", "Godine", "Years"],
          ].map(([id, sr, en]) => (
            <option key={id} value={id}>
              {l(sr, en)}
            </option>
          ))}
        </select>
              {previous &&
                previous.expense > 0 &&
                Number.isFinite(previous.expense) && (
                  <Line
                    a={cycle ? l("Promena prema prethodnom ciklusu plate", "Change vs prior pay cycle") :
                      l(
                        "Promena rashoda prema prethodnih ",
                        "Expense change vs prior ",
                      ) +
                      (days(from, to) + 1) +
                      l(" dana", " days")
                    }
                    b={pct(100 * (result.expense / previous.expense - 1))}
                  />
                )}
              {result.data.slice(0, limit).map((x) => (
                <details key={by + ":" + x.id}>
                  <summary>
                    <Line
                      a={
                        (by === "account"
                          ? d.accounts.find((a) => a.id === x.id)?.name
                          : by === "category"
                            ? d.cats.find((c) => c.id === x.id)?.name
                            : by === "merchant"
                              ? x.list[0].description
                              : by === "day" ? date(x.id)
                              : by === "week" ? l("Od ", "From ") + date(x.id < from ? from : x.id)
                              : by === "month" ? month(x.id)
                              : x.id) || l("Bez naziva", "Unnamed")
                      }
                      b={money(x.value)}
                    />
                    <div className="track">
                      <div
                        style={{
                          width: (100 * x.value) / peak + "%",
                          background: "var(--accent)",
                        }}
                      />
                    </div>
                  </summary>
                  <GroupItems list={x.list} />
                </details>
              ))}
              {limit < result.data.length && (
                <button onClick={() => more(limit + 12)}>
                  {l("Još", "More")}
                </button>
              )}
    </details>
  );
}

function GroupItems({ list }: { list: Parameters<typeof Transactions>[0]["list"] }) {
  const { l } = useApp();
  const [count, more] = useState(30);
  return (
    <>
      <Transactions list={list.slice(0, count)} />
      {count < list.length && (
        <button onClick={() => more(count + 30)}>{l("Još", "More")}</button>
      )}
    </>
  );
}
