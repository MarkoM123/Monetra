import { useState, useEffect } from "react";
import { useApp, Context, Line, Currency, Transactions } from "./ui";
import {
  type Settings,
  type Data,
  uid,
  currencies,
  accountTypes,
} from "./model";
import { balanceHistory, cashSummary, availableAt, included } from "./ledger";
import {
  totals,
  today,
  rows,
  parseMoney,
  at,
  spent,
  days,
  sum,
  shift,
} from "./finance";
import { overview, source } from "./overview";
import { Cards } from "./Cards";
import { Accounts } from "./wealth";
import { Inbox, status } from "./Inbox";
import { Statements } from "./Statements";
import { Dashboard } from "./dashboard";
const typeName = (t: string, l: (sr: string, en: string) => string) =>
  l(
    [
      "Tekući",
      "Štednja",
      "Gotovina",
      "Kredit",
      "Investicije",
      "Ostalo",
      "Devizni",
      "E-novčanik",
    ][accountTypes.findIndex((k) => k === t)] || t,
    t,
  );
const full = !!window.BankInbox;
const pending = (d: Data) =>
  d.inbox?.events.filter((e) => ["review", "unknown"].includes(e.state))
    .length || 0;
const over = (d: Data, m: string) =>
  d.budgets.filter(
    (b) =>
      b.month === m && spent(d, rows(d, m), b.category, b.currency) > b.amount,
  );
const due = (d: Data) =>
  d.rules.filter(
    (r) =>
      r.active &&
      r.type === "out" &&
      days(today(), r.next) >= 0 &&
      days(today(), r.next) <= 7,
  );
export function count(d: Data, m: string) {
  return (
    overview(d).filter((x) => x.alert).length +
    pending(d) +
    over(d, m).length +
    due(d).length
  );
}
function Channel() {
  const { l } = useApp(),
    [v, set] = useState(status);
  useEffect(() => {
    const timer = setInterval(() => set(status()), 1600);
    return () => clearInterval(timer);
  }, []);
  const state = (grant?: boolean, on?: boolean) =>
    !grant
      ? l("Nema dozvole", "No permission")
      : on
        ? l("Aktivno", "On")
        : l("Isključeno", "Off");
  return full ? (
    <>
      <Line a="SMS" b={state(v.smsGranted, v.smsOn)} />
      <Line a={l("Banka", "Bank alerts")} b={state(v.pushGranted, v.pushOn)} />
      <Line
        a={l("Veza sa Androidom", "Android listener")}
        b={
          v.connected
            ? l("Povezano", "Connected")
            : l("Prekinuta", "Disconnected")
        }
      />
      {!v.apps.length && (
        <small>{l("Nema odabranih izvora", "No sources selected")}</small>
      )}
      <Line
        a={l("Sistemske notifikacije", "System alerts")}
        b={
          v.notifications === undefined ? "—" : state(v.notifications, v.alerts)
        }
      />
    </>
  ) : (
    <p>
      {l(
        "Ručno praćenje i uvoz izvoda. SMS i bankarska obaveštenja dostupni su u Android Full verziji.",
        "Manual tracking and statement import. Android Full adds SMS and bank alerts.",
      )}
    </p>
  );
}
function Setup() {
  const { s, d, l, save, money, go } = useApp(),
    [step, set] = useState(0);
  const titles = l(
    "Dobro došli|Lična podešavanja|Moji računi|Kartice|Automatika|Pregled",
    "Welcome|Preferences|Accounts|Cards|Automation|Summary",
  ).split("|");
  function next(i: number) {
    set(i);
    scrollTo(0, 0);
  }
  return (
    <>
      <section className="hero">
        <small>Monetra · {step + 1} / 6</small>
        <progress value={step + 1} max="6" />
        <h1>{titles[step]}</h1>
        {step === 0 && (
          <p>
            {l(
              "Pratite račune, kartice i gotovinu na jednom mestu. Proverite stanje prema banci i po želji uključite automatsko knjiženje u Full verziji. Obrada je lokalna. Postojeći podaci ostaju sačuvani.",
              "Track accounts, cards and cash together. Compare balances and optionally enable automatic entries in Full. Processing is local. Your existing records are preserved.",
            )}
          </p>
        )}
      </section>
      {step === 1 && (
        <section>
          <form
            id="personal"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                v = (k: string) => String(f.get(k) || "");
              if (
                await save((data) => {
                  const old = data.settings.currency;
                  Object.assign(data.settings, {
                    currency: v("currency") as Settings["currency"],
                    lang: v("lang"),
                    theme: v("theme"),
                    first: +v("first"),
                    pay: +v("pay") || 1,
                    noPay: !v("pay"),
                  });
                  if (s.lang !== v("lang"))
                    data.settings.locale =
                      v("lang") === "sr" ? "sr-RS" : "en-US";
                  const a = data.accounts[0];
                  if (
                    old !== data.settings.currency &&
                    data.accounts.length === 1 &&
                    a.default &&
                    a.name === "Glavni / " + old &&
                    a.opened === "1000-01-01" &&
                    !a.opening &&
                    !a.checks &&
                    !data.transactions.length &&
                    !data.cards?.length &&
                    !data.rules.length &&
                    !data.assets.length &&
                    !data.inbox &&
                    !data.positions?.length &&
                    !data.goals.length &&
                    !data.budgets.length
                  ) {
                    a.currency = data.settings.currency;
                    a.name = "Glavni / " + a.currency;
                  }
                })
              )
                next(2);
            }}
          >
            <label>
              Jezik / Language
              <select name="lang" defaultValue={s.lang}>
                <option value="sr">Srpski</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              {l("Glavna valuta", "Base currency")}
              <Currency />
            </label>
            <label>
              {l("Tema", "Theme")}
              <select name="theme" defaultValue={s.theme}>
                <option value="system">{l("Sistemska", "System")}</option>
                <option value="light">{l("Svetla", "Light")}</option>
                <option value="dark">{l("Tamna", "Dark")}</option>
              </select>
            </label>
            <label>
              {l("Prvi dan perioda", "Period starts on")}
              <input
                type="number"
                name="first"
                min="1"
                max="31"
                required
                defaultValue={s.first}
              />
            </label>
            <label>
              {l("Dan plate (opciono)", "Payday (optional)")}
              <input
                type="number"
                name="pay"
                min="1"
                max="31"
                defaultValue={s.noPay ? "" : s.pay}
              />
            </label>
          </form>
        </section>
      )}
      {step === 2 && <Accounts setup create />}
      {step === 3 && <Cards />}
      {step === 4 && (
        <>
          <section>
            <Channel />
            <p>
              {full &&
                l(
                  "SMS i obaveštenja su odvojeni izvori. Android daje širok pristup, zato izaberite samo banke koje koristite. Iznos, trgovac i stanje služe za kategorije i proveru propuštenih transakcija. Isključite izvor ovde i opozovite pristup u Android podešavanjima.",
                  "SMS and notifications are separate. Android grants broad access. Select only your banks. Amount, merchant and balance help categorize purchases and flag missing entries. Disable each source here and revoke access in Android Settings.",
                )}
            </p>
          </section>
          {full && <Inbox />}
        </>
      )}
      {step === 5 && (
        <section>
          <Line a={titles[2]} b={overview(d).length} />
          <Line a={titles[3]} b={d.cards?.length || 0} />
          <Line
            a={l("Početno po valuti", "Opening by currency")}
            b={currencies
              .filter((c) =>
                d.accounts.some((a) => included(a) && a.currency === c),
              )
              .map((c) => (
                <div key={c}>
                  {money(
                    sum(
                      d.accounts
                        .filter((a) => included(a) && a.currency === c)
                        .map((a) => a.opening),
                    ),
                    c,
                  )}
                </div>
              ))}
          />
          <Channel />
        </section>
      )}
      <section className="actions">
        {step > 0 && (
          <button onClick={() => next(step - 1)}>{l("Nazad", "Back")}</button>
        )}
        <button
          data-next
          className="primary"
          onClick={() => {
            if (step === 1)
              return (
                document.getElementById("personal") as HTMLFormElement
              ).requestSubmit();
            if (step === 5) {
              localStorage.setItem("guided2", "1");
              go("home");
            } else next(step + 1);
          }}
        >
          {step === 5
            ? l("Završi", "Finish")
            : step === 4
              ? l("Nastavi ili preskoči", "Continue or skip")
              : l("Dalje", "Next")}
        </button>
      </section>
    </>
  );
}
function Actions({
  account,
  event,
}: {
  account?: string;
  event?: { time: number; date: string };
}) {
  const { open, l, go } = useApp();
  return (
    <div className="actions">
      {(["out", "in", "move"] as const).map((initial, i) => (
        <button
          key={initial}
          onClick={() =>
            open({ kind: "tx", initial, account, observed: event })
          }
        >
          {l(
            ["+ Trošak", "+ Prihod", "⇄ Prenos"][i],
            ["+ Expense", "+ Income", "⇄ Transfer"][i],
          )}
        </button>
      ))}
      {!account && (
        <>
          <button onClick={() => go("newAccount")}>
            {l("+ Račun", "+ Account")}
          </button>
          <button onClick={() => go("details")}>
            {l("Proveri stanje", "Check balance")}
          </button>
          <button onClick={() => go("inbox")}>
            {l("Za potvrdu", "Review")}
          </button>
        </>
      )}
    </div>
  );
}
function Alerts() {
  const { d, m, money, go, l } = useApp(),
    [hide, set] = useState(!!localStorage.getItem("quiet"));
  return (
    <>
      {overview(d)
        .filter((x) => x.alert)
        .map((x) => (
          <button
            className="notice"
            key={x.a.id}
            onClick={() => go("details", { account: x.a.id })}
          >
            {x.a.name} · {l("Razlika", "Difference")}{" "}
            {money(x.difference!, x.a.currency)} →
          </button>
        ))}
      {pending(d) > 0 && (
        <button className="notice" onClick={() => go("inbox")}>
          {l("Za potvrdu", "Review")} · {pending(d)} →
        </button>
      )}
      {over(d, m).map((b) => (
        <button className="notice" key={b.id} onClick={() => go("budgets")}>
          {l("Prekoračen budžet", "Over budget")} ·{" "}
          {d.cats.find((c) => c.id === b.category)?.name ||
            money(b.amount, b.currency)}
        </button>
      ))}
      {due(d).map((r) => (
        <button key={r.id} className="notice" onClick={() => go("rules")}>
          {r.next} · {r.description} · {money(r.amount, r.currency)}
        </button>
      ))}
      {full && !hide && !status().smsOn && (
        <section>
          <button onClick={() => go("inbox")}>
            {l(
              "SMS praćenje nije aktivno · Podesi",
              "SMS tracking inactive · Set up",
            )}
          </button>
          <button
            onClick={() => {
              localStorage.setItem("quiet", "1");
              set(true);
            }}
          >
            {l("Sakrij", "Hide")}
          </button>
        </section>
      )}
    </>
  );
}
function Profile() {
  const { go, l } = useApp();
  const entries = [
    ["setup", "Vođeno podešavanje", "Guided setup"],
    ["accounts", "Računi i gotovina", "Accounts and cash"],
    ["cards", "Kartice", "Cards"],
    [
      "inbox",
      full ? "Banke, SMS, dozvole i pravila" : "Potvrda transakcija",
      full ? "Banks, SMS, permissions and rules" : "Review transactions",
    ],
    ["statements", "Uvoz izvoda", "Import statements"],
    [
      "settings",
      "Podešavanja · PIN, kopije, jezik, tema i valuta",
      "Settings · PIN, backups, language, theme and currency",
    ],
    ["budgets", "Budžeti", "Budgets"],
    ["goals", "Ciljevi", "Goals"],
    ["rules", "Ponavljanja", "Schedules"],
    ["categories", "Kategorije", "Categories"],
    ["portfolio", "Portfolio", "Portfolio"],
  ];
  return (
    <>
      <section>
        <h2>{l("Moj profil", "My profile")}</h2>
        {entries.map(([k, s, e]) => (
          <button className="route" data-page={k} key={k} onClick={() => go(k)}>
            {l(s, e)} <span>›</span>
          </button>
        ))}
      </section>
      <section>
        <Channel />
        <small>{window.MonetraNative?.buildInfo?.() || "Monetra · Web"}</small>
      </section>
    </>
  );
}
function Home() {
  const { d, m, money, go, l, save, s } = useApp();
  const flow = totals(
    s,
    rows(d, m).filter((t) => t.date <= today()),
  );
  const cash = availableAt(d);
  const prev = at(m, s.first),
    y = new Date(prev + "T00:00:00Z");
  y.setUTCDate(y.getUTCDate() - 1);
  const list = overview(d);
  return (
    <>
      <section className="hero">
        <small>
          {l("Zdravo · Raspoloživo danas", "Hello · Available today")}
        </small>
        <h1>{money(cash)}</h1>
        {!Number.isFinite(cash) && (
          <button onClick={() => go("settings")}>
            {l("Nedostaje kurs", "Missing exchange rate")}
          </button>
        )}
        <div className="pair">
          {(["in", "out"] as const).map((t) => (
            <button
              key={t}
              data-flow={t}
              onClick={() => go("history", { type: t })}
            >
              {t === "in" ? l("Prihodi", "Income") : l("Rashodi", "Expenses")}
              <strong className={t}>
                {money(t === "in" ? flow.income : flow.expense)}
              </strong>
            </button>
          ))}
        </div>
        <Line a={l("Neto tok", "Net flow")} b={money(flow.net)} />
        <Line
          a={l("Promena od ", "Change since ") + prev}
          b={
            prev <= today()
              ? money(cash - availableAt(d, y.toISOString().slice(0, 10)))
              : "—"
          }
        />
        <Line
          a={l("Neto imovina", "Net worth")}
          b={money(cashSummary(d).netWorth)}
        />
      </section>
      <section>
        <h2>{l("Moji računi", "My accounts")}</h2>
        {list.map(({ a, balance, alert, stamp, difference }, i) => (
          <div key={a.id} className="acct">
            <button
              style={{
                borderInlineStart: "4px solid " + (a.color || "var(--accent)"),
              }}
              onClick={() => go("details", { account: a.id })}
            >
              <Line
                a={(a.icon || "") + " " + a.name}
                b={money(balance, a.currency)}
              />
              <small>
                {[
                  a.institution,
                  typeName(a.type, l),
                  ...(d.cards || [])
                    .filter((c) => c.account === a.id)
                    .map((c) => c.name + " ••" + (c.last || "")),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              <small>
                {stamp
                  ? new Date(stamp).toLocaleString(s.locale) +
                    " · " +
                    (alert
                      ? l("Proveri", "Review")
                      : difference
                        ? l("Pregledano", "Reviewed")
                        : "✓")
                  : l("Bez provere", "Unchecked")}
                {!included(a) && l(" · van zbira", " · excluded")}
              </small>
            </button>
            {i > 0 && (
              <button
                aria-label={l("Pomeri gore", "Move up")}
                onClick={() =>
                  save((data) => {
                    const ids = list.map((x) => x.a.id);
                    ids.splice(i - 1, 0, ...ids.splice(i, 1));
                    for (const x of data.accounts) x.rank = ids.indexOf(x.id);
                  })
                }
              >
                ↑
              </button>
            )}
          </div>
        ))}
        <Actions />
        <details>
          <summary>
            {l("Po vrstama i valutama", "By group and currency")}
          </summary>
          {accountTypes.flatMap((t) =>
            currencies.map((c) => {
              const group = list.filter(
                (x) => x.a.type === t && x.a.currency === c,
              );
              return group.length ? (
                <Line
                  key={t + c}
                  a={typeName(t, l)}
                  b={money(sum(group.map((x) => x.balance)), c)}
                />
              ) : null;
            }),
          )}
        </details>
      </section>
      <Alerts />
      <section>
        <h2>{l("Poslednje transakcije", "Latest activity")}</h2>
        <Transactions
          list={d.transactions
            .filter((t) => t.date <= today())
            .sort(
              (a, b) => b.date.localeCompare(a.date) || b.created - a.created,
            )
            .slice(0, 5)}
        />
      </section>
    </>
  );
}
function Detail({ id }: { id: string }) {
  const { d, s, m, save, money, l, go } = useApp();
  const list = overview(d),
    x = list.find((x) => x.a.id === id) || list[0];
  if (!x) return <Accounts create />;
  const { a, balance, bank, difference, event, stamp, ledger } = x,
    show = (n?: number) => (n === undefined ? "—" : money(n, a.currency));
  const ts = d.transactions
    .filter((t) => t.account === a.id || t.transfer?.to === a.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const monthly = rows({ ...d, transactions: ts }, m).filter(
    (t) => t.date <= today(),
  );
  const points = balanceHistory(d, a),
    values = points.map((p) => p.balance),
    min = Math.min(...values),
    range = Math.max(...values) - min || 1;
  function record(
    action: "check" | "adjust" | "dismiss" | "later" | "link",
    f: FormData,
  ) {
    return save((data) => {
      const target = data.accounts.find((b) => b.id === a.id)!;
      const v = (k: string) =>
        String(f.get(k) || "")
          .trim()
          .replace(",", ".");
      const amount = (str: string) =>
        /^0([.]0{1,2})?$/.test(str) ? 0 : parseMoney(str);
      const check = action === "check";
      if (check) target.tolerance = amount(v("tolerance"));
      const actual = check
        ? v("bank").startsWith("-")
          ? -amount(v("bank").slice(1))
          : amount(v("bank"))
        : bank!;
      if (!check && (!x.alert || ledger === undefined || actual === undefined))
        throw Error(l("Ponovite proveru", "Check again"));
      const reason = v("reason");
      if (!check && !reason) throw Error(l("Unesite razlog", "Enter a reason"));
      if (action === "adjust" && !event && ledger !== balance)
        throw Error(
          l(
            "Ponovite proveru sa novim stanjem",
            "Check the updated balance first",
          ),
        );
      if (action === "link" && !v("tx"))
        throw Error(l("Izaberite transakciju", "Select transaction"));
      if (action === "dismiss" && event) {
        const e = data.inbox?.events.find((t) => t.id === event.id);
        if (e?.available) e.available.reviewedDifference = difference;
      }
      (target.checks ??= []).push({
        id: uid(),
        date: check ? today() : event?.date || today(),
        at: Date.now(),
        bank: actual,
        ledger: check ? balance : ledger!,
        reason,
        action,
        event: check ? undefined : event?.id,
        transaction: action === "link" ? v("tx") : undefined,
      });
    });
  }
  return (
    <>
      <section className="hero">
        <select
          aria-label={l("Račun", "Account")}
          value={a.id}
          onChange={(e) => go("details", { account: e.target.value })}
        >
          {list.map(({ a }) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <h1>{show(balance)}</h1>
        <small>
          {d.cards
            ?.filter((c) => c.account === a.id)
            .map((c) => c.name + " ••" + c.last)
            .join(" · ")}
        </small>
        <Line a={l("Početno", "Opening")} b={show(a.opening)} />
        {(["in", "out", "move"] as const).map((t, i) => (
          <Line
            key={t}
            a={
              l(
                ["Prihodi", "Rashodi", "Neto prenosi"][i],
                ["Income", "Expenses", "Net transfers"][i],
              ) +
              " · " +
              m
            }
            b={show(
              sum(
                monthly
                  .filter((r) => r.type === t)
                  .map((r) =>
                    r.transfer?.to === a.id
                      ? r.transfer.received
                      : r.type === "move"
                        ? -r.amount
                        : r.amount,
                  ),
              ),
            )}
          />
        ))}
        <button onClick={() => go("accounts")}>
          {l("Uredi račune", "Edit accounts")}
        </button>
      </section>
      <section>
        <h2>{l("Provera stanja", "Balance check")}</h2>
        <small>{stamp ? new Date(stamp).toLocaleString(s.locale) : "—"}</small>
        <Line a={l("Prijavljeno stanje", "Reported")} b={show(bank)} />
        <Line a="Monetra" b={show(ledger)} />
        <Line a={l("Razlika", "Difference")} b={show(difference)} />
        <Actions account={a.id} event={event} />
        <form
          key={a.id}
          onSubmit={(e) => {
            e.preventDefault();
            void record("check", new FormData(e.currentTarget));
          }}
        >
          <label>
            {l("Stvarno stanje sada", "Actual balance now")} ({a.currency})
            <input name="bank" required inputMode="decimal" />
          </label>
          <label>
            {l("Tolerancija", "Tolerance")}
            <input
              name="tolerance"
              required
              defaultValue={(a.tolerance || 0) / 100}
              inputMode="decimal"
            />
          </label>
          <button className="primary">{l("Uporedi", "Compare")}</button>
        </form>
        {x.alert && (
          <form onSubmit={(e) => e.preventDefault()}>
            <p>
              {l(
                "Proverite rezervacije i propuštene transakcije. Korekcija menja samo stanje. Posle ručnog unosa ponovite proveru.",
                "Check holds and missing entries. Adjustment only changes balance. Repeat a manual check after entering a transaction.",
              )}
            </p>
            <input name="reason" placeholder={l("Razlog", "Reason")} />
            <select name="tx">
              <option value="">—</option>
              {ts.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.date} · {t.description} · {money(t.amount, t.currency)}
                </option>
              ))}
            </select>
            {(["link", "later", "dismiss", "adjust"] as const).map((k, i) => (
              <button
                type="button"
                key={k}
                onClick={(e) => {
                  if (
                    k !== "adjust" ||
                    confirm(
                      l("Korigovati stanje za ", "Adjust balance by ") +
                        show(difference) +
                        "?",
                    )
                  )
                    void record(k, new FormData(e.currentTarget.form!));
                }}
              >
                {l(
                  [
                    "Poveži zapis",
                    "Privremena razlika",
                    "Odbaci",
                    "Koriguj stanje",
                  ][i],
                  ["Link entry", "Temporary", "Dismiss", "Adjust balance"][i],
                )}
              </button>
            ))}
          </form>
        )}
        <details>
          <summary>{l("Istorija provera", "Check history")}</summary>
          {a.checks?.map((c) => (
            <p key={c.id}>
              {c.date} · {c.action} · {show(c.ledger)} → {show(c.bank)} ·{" "}
              {c.reason} {ts.find((t) => t.id === c.transaction)?.description}
            </p>
          ))}
          {d.inbox?.events
            .filter((e) => e.account === a.id && e.available)
            .map((e) => (
              <p key={e.id}>
                {e.date} · {money(e.available!.amount, e.available!.currency)}
              </p>
            ))}
        </details>
        {full && (
          <button onClick={() => go("inbox")}>
            {l("Automatika", "Automation")} ·{" "}
            {d.inbox?.mappings.filter((r) => r.account === a.id).length || 0}
          </button>
        )}
      </section>
      <section>
        <h2>{l("Kretanje stanja", "Balance history")}</h2>
        <svg viewBox="0 0 300 88" width="100%" aria-hidden>
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            points={values
              .map((v, i) =>
                [
                  4 + (i * 292) / Math.max(1, values.length - 1),
                  84 - ((v - min) * 80) / range,
                ].join(","),
              )
              .join(" ")}
          />
        </svg>
        <details>
          <summary>{l("Po datumima", "By date")}</summary>
          {points.map((p) => (
            <Line key={p.date} a={p.date} b={show(p.balance)} />
          ))}
        </details>
        <Transactions list={ts} />
      </section>
    </>
  );
}
function Analysis() {
  const ctx = useApp(),
    { d, l, m, s, money, types } = ctx,
    [f, set] = useState<Record<string, string>>({});
  const filter = (k: string, name: string, items: string[][]) => (
    <label>
      {name}
      <select
        value={f[k] || ""}
        onChange={(e) => set({ ...f, [k]: e.target.value })}
      >
        <option value="">{l("Sve", "All")}</option>
        {items.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  const transactions = d.transactions.filter(
    (t) =>
      (!f.account || t.account === f.account || t.transfer?.to === f.account) &&
      (!f.group ||
        d.accounts.some(
          (a) =>
            a.type === f.group &&
            (a.id === t.account || a.id === t.transfer?.to),
        )) &&
      (!f.card || t.cardId === f.card) &&
      (!f.type || t.type === f.type) &&
      (!f.currency || t.currency === f.currency) &&
      (!f.category || t.category === f.category) &&
      (!f.source || source(d, t) === f.source),
  );
  const data = { ...d, transactions };
  return (
    <>
      <section>
        <details>
          <summary>
            {l("Filteri analize", "Activity filters")} ·{" "}
            {Object.values(f).filter(Boolean).length}
          </summary>
          <div className="pair">
            {filter(
              "account",
              l("Račun", "Account"),
              d.accounts.map((a) => [a.id, a.name]),
            )}
            {filter(
              "group",
              l("Grupa", "Group"),
              accountTypes.map((t) => [t, typeName(t, l)]),
            )}
            {filter(
              "card",
              l("Kartica", "Card"),
              (d.cards || []).map((c) => [c.id, c.name]),
            )}
            {filter(
              "category",
              l("Kategorija", "Category"),
              d.cats.map((c) => [c.id, c.name]),
            )}
            {filter("type", l("Vrsta", "Type"), Object.entries(types))}
            {filter(
              "currency",
              l("Valuta", "Currency"),
              currencies.map((c) => [c, c]),
            )}
            {filter(
              "source",
              l("Izvor", "Source"),
              ["manual", "SMS", "push", "statement", "recurring"].map((k) => [
                k,
                k,
              ]),
            )}
          </div>
          <button onClick={() => set({})}>
            {l("Obriši filtere", "Reset filters")}
          </button>
        </details>
        <h3>{l("Poređenje rashoda", "Compare spending")}</h3>
        {[shift(m, -1), m].map((p) => (
          <Line key={p} a={p} b={money(totals(s, rows(data, p)).expense)} />
        ))}
      </section>
      {d.positions?.length ? (
        <section>
          <details>
            <summary>
              {l("Neto imovina · svi računi", "Net worth · all accounts")}
            </summary>
            {d.positions.map((p) => (
              <Line
                key={p.date}
                a={p.date}
                b={money(p.assets - p.debt, p.currency)}
              />
            ))}
          </details>
        </section>
      ) : null}
      <Context.Provider value={{ ...ctx, d: data }}>
        <Dashboard analytics />
      </Context.Provider>
    </>
  );
}
export function Core({ page, account }: { page: string; account: string }) {
  const { l, d, go, m } = useApp();
  switch (page) {
    case "setup":
      return <Setup />;
    case "home":
      return <Home />;
    case "profile":
      return <Profile />;
    case "alerts":
      return (
        <>
          <section>
            <h2>
              {l("Upozorenja", "Alerts")} · {count(d, m)}
            </h2>
            <Channel />
            <button onClick={() => go("inbox")}>
              {l("Proveri izvore", "Review sources")}
            </button>
          </section>
          <Alerts />
        </>
      );
    case "cards":
      return <Cards />;
    case "statements":
      return (
        <section>
          <Statements dedicated />
        </section>
      );
    case "newAccount":
      return <Accounts create setup />;
    case "details":
      return <Detail key={account} id={account} />;
    default:
      return <Analysis />;
  }
}
