import { projectedRules } from "./subscriptions";
import { Support, diagnosticText, buildLabel } from "./Support";
import { latestCheck, undoCorrection } from "./reconcile";
import { analysisRange, monthEnd, type RangeKind } from "./analysisRange";
import { PeriodPicker } from "./PeriodPicker";
import { CashTrend } from "./CashTrend";
import { MonthlyReview } from "./MonthlyReview";
import { Household } from "./Household";
import { owner, hiddenBlocks } from "./planning";
import { Arrange, Blocks, Insights } from "./Planning";
import {
  Landmark,
  Wallet,
  CreditCard,
  PiggyBank,
  ShieldCheck,
  Settings as Gear,
  ChartPie,
  RefreshCw,
  Tags,
  CircleHelp,
  ArrowLeftRight,
  PlusCircle,
  ChevronRight,
  FileText,
} from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { useApp, Context, Bar, pct, Line, Currency, Transactions, typeName, shortTime } from "./ui";
import {
  type Settings,
  type Data,
  uid,
  currencies,
  accountTypes,
} from "./model";
import {
  balanceHistory,
  cashSummary,
  availableAt,
  included,
  portfolio,
} from "./ledger";
import {
  totals,
  matches,
  today,
  rows,
  parseMoney,
  at,
  shift,
  period,
  spent,
  days,
  sum,
} from "./finance";
import { overview, sourceIndex } from "./overview";
import { Cards } from "./Cards";
import { Accounts } from "./wealth";
import { Inbox, status, AdjustReceipt, NoticePrivacy } from "./Inbox";
import { Statements } from "./Statements";
import { Dashboard } from "./dashboard";
const full = !!window.BankInbox;
const pending = (d: Data) =>
  d.inbox?.events.filter((e) =>
    ["review", "unknown", "duplicate"].includes(e.state),
  ).length || 0;
const over = (d: Data, m: string) =>
  d.budgets.filter(
    (b) =>
      b.month === m && spent(d, rows(d, m), b.category, b.currency) > b.amount,
  );
const due = (d: Data) =>
  projectedRules(d).filter(
    (r) =>
      r.active &&
      r.type === "out" &&
      (r.previous !== undefined || (days(today(), r.next) >= 0 &&
      days(today(), r.next) <= 7)),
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
  const { l, d } = useApp(),
    [v, set] = useState(status);
  useEffect(() => {
    const timer = setInterval(() => set(status()), 1600);
    return () => clearInterval(timer);
  }, []);
  const events = (d.inbox?.events || []).filter((e) => e.source !== "statement");
  const stamp = (n: number) => n
    ? shortTime(n, l)
    : l("Još nema", "None yet");
  const state = (grant?: boolean, on?: boolean) =>
    !grant
      ? l("Nema dozvole", "No permission")
      : on
        ? l("Aktivno", "On")
        : l("Isključeno", "Off");
  return full ? (
    <>
      <Line a="SMS" b={state(v.smsGranted, v.smsOn)} />
      <Line
        a={l("Banka", "Bank alerts")}
        b={
          v.pushOn && !v.connected
            ? l("Prekinuto", "Disconnected")
            : state(v.pushGranted, v.pushOn)
        }
      />
      <Line
        a={l("Pristup obaveštenjima", "Android listener")}
        b={
          !v.pushGranted ? l("Nema dozvole", "No permission") :
          !v.pushOn ? l("Isključeno", "Off") :
          v.connected ? l("Povezano", "Connected") : l("Prekinuta", "Disconnected")
        }
      />
      <Line a={l("Obrađena poruka", "Last processed message")}
        b={stamp(events.reduce((n, e) => Math.max(n, e.time), 0))} />
      <Line a={l("Poslednje knjiženje iz banke", "Last bank entry")}
        b={stamp(events.reduce((n, e) => e.posted ? Math.max(n, e.time) : n, 0))} />
      {events.some((e) => e.state === "unknown") && (
        <small>{l("Ima neprepoznatih poruka za pregled.", "Unrecognized messages need review.")}</small>
      )}
      {v.smsLost && (
        <button onClick={() => window.BankInbox?.settingsChannel?.("sms", l("sr", "en"))}>
          {l("Ponovo poveži SMS", "Reconnect SMS")}
        </button>
      )}
      {(v.pushLost || (v.pushOn && !v.connected)) && (
        <button
          onClick={() =>
            window.BankInbox?.settingsChannel?.("push", l("sr", "en"))
          }
        >
          {l("Poveži ponovo", "Reconnect")}
        </button>
      )}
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
      <section className={step === 0 ? "hero welcome" : "hero setupTitle"}>
        {step === 0 && (
          <img width="74" height="74" src="./192.png" alt="Monetra" />
        )}
        <small>Monetra · {step + 1} / 6</small>
        <progress value={step + 1} max="6" />
        <h1>{titles[step]}</h1>
        {step === 0 && (
          <p>
            {l(
              "Na jednom mestu vidiš novac na računima i u novčaniku. Dodaj trošak ručno ili poveži bankarska obaveštenja u Full izdanju. Podaci ostaju na uređaju.",
              "See your accounts and cash in one place. Record spending manually or connect bank alerts in Full. Your data stays on this device.",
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
      {step === 3 && (
        <>
          <section>
            <h2>{l("Kartice su opcione", "Cards are optional")}</h2>
            <p>
              {l(
                "Račun je mesto gde držiš novac. Kartica je način da ga potrošiš. Ako Visa i Mastercard koriste isti račun, njegovo stanje se računa samo jednom.",
                "An account holds money. A card spends it. Two cards linked to one account share the same balance.",
              )}
            </p>
            <p>
              {l(
                "Poslednje četiri cifre pomažu Monetri da poveže poruku banke sa računom. Karticu možeš dodati i kasnije u Profilu.",
                "The last four digits help match bank alerts to an account. You can add a card later in Profile.",
              )}
            </p>
          </section>
          <Cards setup />
        </>
      )}
      {step === 4 &&
        (full ? (
          <Inbox setup />
        ) : (
          <section>
            <Channel />
          </section>
        ))}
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
      <section className="stepButtons">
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
            : step === 3 && !d.cards?.length
              ? l("Preskoči", "Skip")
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
  const { open, l } = useApp();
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
    </div>
  );
}
function Alerts() {
  const { d, m, money, go, l, date } = useApp(),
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
          {r.previous !== undefined && l("Promena iznosa · ", "Price change · ")}{date(r.next)} · {r.description} · {money(r.amount, r.currency)}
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
function UserGuide() {
  const { l } = useApp();
  const fields = [
    [
      "Računi",
      "Accounts",
      "Naziv je tvoj izbor. Banka je institucija, tip određuje da li je novac na računu, gotovina ili dug. Valuta je valuta računa. Početno stanje je stvarno stanje na datum početka, ne iznos plate. Kreditni dug je negativan. Uključi u zbir samo račune koje želiš da pratiš.",
      "Choose a name. Bank is the institution; type identifies bank funds, cash or debt. Currency is the account currency. Opening balance is the actual balance on the start date, not salary. Credit debt is negative. Include only accounts you want in the total.",
    ],
    [
      "Kartice",
      "Cards",
      "Upiši naziv, banku, tip, poslednje četiri cifre i račun sa kog se skida novac. Debitna kartica ne dodaje novac. Limit i datumi obračuna služe za kreditne kartice.",
      "Enter name, bank, type, last four digits and the account charged. A debit card adds no money. Limit and billing dates apply to credit cards.",
    ],
    [
      "Transakcije",
      "Transactions",
      "Iznos je stvarni iznos u valuti računa, kategorija služi analizi, opis označava trgovca, datum dan transakcije. Prenos između tvojih računa nije potrošnja. Izaberi račun sa kog šalješ i na koji primaš.",
      "Amount is the actual amount in account currency; category drives analysis, description identifies the merchant and date is the transaction day. Own-account transfers are not expenses. Select the sending and receiving accounts.",
    ],
    [
      "Automatika i dozvole",
      "Automation and permissions",
      "U Full verziji izaberi svoje SMS pošiljaoce ili instalirane bankarske aplikacije i uključi svaki kanal. U Obaveštenja i razlike stanja uključi obaveštenja za proveru i upozorenja o saldu, pa dozvoli Android obaveštenja. Kod prve transakcije potvrdi račun i zapamti vezu. Nepoznate uplate i prenose potvrdi ručno. Za kupovinu u drugoj valuti unesi stvarno zaduženje sa izvoda.",
      "In Full, select your SMS senders or installed bank apps and enable each channel. Under Review and balance alerts, enable review notifications and balance alerts, then grant Android permission. Confirm the account on the first purchase and remember the link. Confirm unknown deposits and transfers manually. For another currency enter the actual debit from the bank statement.",
    ],
    [
      "Saldo i razlike",
      "Balances and discrepancies",
      "Evidentirano stanje računa se računa iz početnog stanja i prometa. Bankarsko stanje je poslednji pouzdan prijavljeni saldo. Prag je najveća prihvatljiva razlika u valuti računa. Ako postoji razlika, proveri nedostajući promet ili rezervacije; ne knjiži razliku automatski.",
      "Recorded balance is opening balance plus ledger movements. Bank balance is the last reliable reported balance. Tolerance is the acceptable difference in account currency. Check missing entries or holds; differences never become expenses automatically.",
    ],
    [
      "Analiza, budžeti i kopije",
      "Analysis, budgets and backups",
      "Period i filteri određuju promet u analizi. Budžet je plan potrošnje za kategoriju i period. Cilj je plan štednje. Glavna valuta služi zbirnom prikazu. Izvezi šifrovanu rezervnu kopiju i čuvaj lozinku odvojeno.",
      "Period and filters define activity in analysis. A budget is planned spending for a category and period. A goal is a savings plan. Base currency is used for totals. Export an encrypted backup and keep its password separately.",
    ],
  ];
  return (
    <details>
      <summary>{l("Uputstvo za korisnike", "User guide")}</summary>
      {fields.map(([sr, en, desc, english]) => (
        <div key={en}>
          <h3>{l(sr, en)}</h3>
          <p>{l(desc, english)}</p>
        </div>
      ))}
      <h3>
        {l(
          "Primer popunjenog profila (izmišljeni podaci)",
          "Example profile (synthetic data)",
        )}
      </h3>
      <p>
        {l(
          "Glavna valuta RSD · obračun od 1. u mesecu · plata 5. u mesecu.",
          "Base currency RSD · period starts on day 1 · payday 5.",
        )}
      </p>
      <Line
        a={l("Tekući · banka A · RSD", "Checking · Bank A · RSD")}
        b="60.000 RSD"
      />
      <Line
        a={l("Tekući · banka B · RSD", "Checking · Bank B · RSD")}
        b="20.000 RSD"
      />
      <Line a={l("Gotovina · RSD", "Cash · RSD")} b="5.000 RSD" />
      <Line
        a={l("Debitna ••1234 · banka A", "Debit ••1234 · Bank A")}
        b={l("Tekući A", "Checking A")}
      />
      <p>
        {l(
          "Datum početnog stanja: dan početka praćenja. Ukupan saldo 85.000 RSD. Kupovina hrane 500 RSD sa kartice A ostavlja 84.500 RSD ukupno. Prenos 2.000 RSD sa A na B ne menja zbir. Ako banka A prijavi 56.000 RSD umesto očekivanih 57.500, proveri razliku 1.500 RSD.",
          "Opening date: the day tracking begins. Total 85,000 RSD. A 500 RSD grocery purchase on card A leaves 84,500 RSD total. Transfer 2,000 RSD from A to B does not change total. If Bank A reports 56,000 RSD instead of 57,500, check the 1,500 RSD difference.",
        )}
      </p>
    </details>
  );
}
function Profile() {
  const [pendingWidget, setPendingWidget] = useState<boolean | null>(null);
  const { go, l, save, s, d } = useApp();
  const entries = [
    ["setup", "Vođeno podešavanje", "Guided setup"],
    ["accounts", "Računi i gotovina", "Accounts and cash"],
    ["newAccount", "Dodaj račun", "Add account"],
    ["details", "Trenutno stanje", "Current balance"],
    ["cards", "Kartice", "Cards"],
    [
      "inbox",
      full ? "Banke, SMS, dozvole i pravila" : "Potvrda transakcija",
      full ? "Banks, SMS, permissions and rules" : "Review transactions",
    ],
    ["statements", "Uvoz izvoda", "Import statements"],
    [
      "settings",
      "Jezik, tema i valuta",
      "Language, theme and currency",
    ],
    ["rates", "Istorijski kursevi", "Historical rates"],
    ["protection", "PIN, biometrija i zaključavanje", "PIN, biometrics and lock"],
    ["backup", "Kopije, vraćanje i izvoz", "Backup, restore and export"],
    ["budgets", "Budžeti", "Budgets"],
    ["goals", "Ciljevi", "Goals"],
    ["rules", "Pretplate i ponavljajuće transakcije", "Subscriptions and schedules"],
    ["categories", "Kategorije", "Categories"],
  ];
  return (
    <div className="profileMenu">
      <h2>{l("Moj profil", "My profile")}</h2>
      <Household />
      {[
        [
          l("Moje finansije", "My finances"),
          ["accounts", "newAccount", "details", "cards", "categories", "rates"],
        ],
        [l("Planiranje", "Planning"), ["budgets", "goals", "rules"]],
        [l("Automatizacija", "Automation"), ["inbox", "statements"]],
        [l("Zaštita i podaci", "Security and data"), ["protection", "backup"]],
        [l("Izgled i personalizacija", "Appearance and preferences"), ["settings"]],
        [l("Pomoć", "Help"), ["setup"]],
      ].map(([title, keys]) => (
        <section key={String(title)}>
          <h3>{title}</h3>
          {entries
            .filter(([k]) => keys.includes(k))
            .map(([k, s, e]) => {
              const Icon =
                (
                  {
                    accounts: Landmark,
                    setup: CircleHelp,
                    newAccount: PlusCircle,
                    budgets: ChartPie,
                    inbox: Landmark,
                    categories: Tags,
                    details: Wallet,
                    cards: CreditCard,
                    protection: ShieldCheck,
                    backup: FileText,
                    rates: ArrowLeftRight,
                    goals: PiggyBank,
                    rules: RefreshCw,
                    statements: FileText,
                  } as Record<string, typeof Landmark>
                )[k] || Gear;
              return (
                <button
                  className="route"
                  data-page={k}
                  key={k}
                  onClick={() => ["rates", "protection", "backup", "settings"].includes(k)
                    ? go("settings", { focus: k }) : go(k)}
                >
                  <Icon size={19} />
                  {l(s, e)} <span><ChevronRight size={17} aria-hidden /></span>
                </button>
              );
            })}
          {keys.includes("inbox") && (
            <details>
              <summary>{l("Provera rada", "Service health")}</summary>
              <Channel />
            </details>
          )}
          {keys.includes("protection") && (
            <>
              {window.MonetraNative?.isPlay?.() && window.MonetraNative?.requestLocalReset && (
                <button type="button" className="route" data-reset-local=""
                  aria-label={l("Počni od nule", "Start over")}
                  onClick={() => window.MonetraNative?.requestLocalReset?.(s.lang)}>
                  <Wallet size={19} />
                  {l("Počni od nule", "Start over")} <span aria-hidden="true">›</span>
                </button>
              )}
              <details>
                <summary>
                  {l("Bezbednost i privatnost", "Security and privacy")}
                </summary>
                <NoticePrivacy />
                {window.BankInbox?.notificationSettings && (
                  <button className="route" onClick={() => window.BankInbox?.notificationSettings?.(s.lang)}>
                    {l("Android · grupe obaveštenja", "Android notification channels")}
                  </button>
                )}
                {window.MonetraNative?.screenshotMode && (
                  <button
                    type="button"
                    className="route"
                    onClick={() =>
                      window.MonetraNative?.screenshotMode?.(s.lang)
                    }
                  >
                    {l(
                      "Snimci ekrana · uključi na 5 min ili isključi",
                      "Screenshots · allow for 5 min or turn off",
                    )}
                  </button>
                )}
                {window.MonetraNative?.sessionCapture && (
                  <>
                    <button type="button" className="route" onClick={() => window.MonetraNative?.sessionCapture?.(s.lang)}>
                      {l("Dozvoli snimke do zaključavanja", "Allow screenshots until lock")}
                    </button>
                    <button type="button" className="route" onClick={() => window.MonetraNative?.protect?.()}>
                      {l("Blokiraj snimke odmah", "Block screenshots now")}
                    </button>
                  </>
                )}
                <label className="widgetChoice">
                  <input
                    type="checkbox"
                    defaultChecked={localStorage.maskStart === "1"}
                    onChange={(e) => {
                      localStorage.maskStart = e.target.checked ? "1" : "0";
                    }}
                  />
                  {l("Sakrij iznose pri pokretanju", "Hide amounts on startup")}
                </label>
              </details>
            </>
          )}
          {keys.includes("settings") && (
            <>
              <label className="widgetChoice">
                <input
                  type="checkbox"
                  defaultChecked={localStorage.cashFirst === "1"}
                  onChange={(e) => {
                    localStorage.cashFirst = e.target.checked ? "1" : "0";
                  }}
                />
                {l(
                  "Prvo ponudi gotovinu za troškove",
                  "Use cash first for expenses",
                )}
              </label>
              <label className="widgetChoice">
                <input
                  type="checkbox"
                  name="portfolioWidget"
                  checked={pendingWidget ?? !hiddenBlocks(d).includes("portfolio")}
                  disabled={pendingWidget !== null}
                  onChange={(e) => {
                    const value = e.target.checked;
                    setPendingWidget(value);
                    void save((data) => {
                      data.settings.portfolioWidget = value;
                      if (data.settings.homeOrder?.includes("quick")) {
                        const hidden = hiddenBlocks(data).filter(k => k !== "portfolio");
                        data.settings.homeHidden = value ? hidden : [...hidden, "portfolio"];
                      }
                    }).finally(() => setPendingWidget(null));
                  }}
                />
                {l("Prikaži portfolio na početnoj", "Show portfolio on Home")}
              </label>
              <Arrange />
              {s.portfolioWidget && (
                <button className="route" onClick={() => go("portfolio")}>
                  Portfolio ›
                </button>
              )}
            </>
          )}
          {keys.includes("setup") && (
            <>
              <UserGuide />
              <Support />
              <details>
                <summary>{l("O aplikaciji", "About")}</summary>
                <small>
                  {buildLabel()}
                </small>
                <details>
                  <summary>{l("Dijagnostika", "Diagnostics")}</summary>
                  <small>{window.MonetraNative?.buildInfo?.()}</small>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(diagnosticText());
                        alert(l("Kopirano", "Copied"));
                      } catch {
                        alert(
                          l("Kopiranje nije dostupno", "Clipboard unavailable"),
                        );
                      }
                    }}
                  >
                    {l("Kopiraj status", "Copy status")}
                  </button>
                </details>
              </details>
            </>
          )}
        </section>
      ))}
    </div>
  );
}
export function QuickActions({ close }: { close?: () => void }) {
  const { l, open, d } = useApp();
  return (["out", "in", "move"] as const).map((initial, i) => (
    <button
      key={initial}
      className={i === 0 ? "primary" : ""}
      data-add={close ? initial : undefined}
      onClick={() => {
        close?.();
        open({
          kind: "tx",
          initial,
          account:
            initial === "out" && localStorage.cashFirst === "1"
              ? d.accounts.find((a) => !a.archived && a.type === "cash")
                  ?.id
              : undefined,
        });
      }}
    >
      {l(
        ["Dodaj trošak", "Dodaj prihod", "Prenos novca"][i],
        ["Add expense", "Add income", "Transfer"][i],
      )}
    </button>
  ));
}
function Home() {
  const { d, m, money, go, l, save, s } = useApp();
  const flow = totals(
    s,
    rows(d, m).filter((t) => t.date <= today()),
  );
  const [allDays, expand] = useState(false);
  const cash = availableAt(d);
  const list = overview(d);
  const [edit, reorder] = useState(false),
    [offer, dismiss] = useState(
      () => !!window.MonetraNative?.available?.() && !localStorage.offered &&
        !localStorage.getItem("finance:screen:" + location.pathname + ":bio"),
    );
  const b = d.budgets.find((x) => !x.category && x.month === m);
  const used = b
    ? spent(
        d,
        rows(d, m).filter((t) => t.date <= today()),
        null,
        b.currency,
      )
    : 0;
  const left =
    m === period(today(), s.first)
      ? days(today(), at(shift(m, 1), s.first))
      : 0;
  const worth = cashSummary(d).netWorth;
  function move(i: number, j: number) {
    if (i < 0 || i === j || j < 0 || i >= list.length || j >= list.length)
      return;
    void save((data) => {
      const ids = list.map((x) => x.a.id);
      ids.splice(j, 0, ...ids.splice(i, 1));
      for (const a of data.accounts)
        if (ids.includes(a.id)) a.rank = ids.indexOf(a.id);
    });
  }
  const byDay = new Map<string, Data["transactions"]>();
  for (const t of rows(d, m))
    if (t.type === "out" && t.date <= today()) {
      if (!byDay.has(t.date)) byDay.set(t.date, []);
      byDay.get(t.date)!.push(t);
    }
  const investments = hiddenBlocks(d).includes("portfolio") ? null : portfolio(d);
  return (
    <>
      <Arrange home />
      {offer && (
        <section>
          <h2>{l("Zaštiti svoje finansije", "Protect your finances")}</h2>
          <p>
            {l(
              "Uključi biometriju samostalno ili uz Monetra PIN.",
              "Use biometrics on their own or with a Monetra PIN.",
            )}
          </p>
          <button
            onClick={() => {
              localStorage.offered = "1";
              go("settings", { focus: "protection" });
            }}
          >
            {l("PIN i biometrija", "PIN and biometrics")}
          </button>
          <button
            onClick={() => {
              localStorage.offered = "1";
              dismiss(false);
            }}
          >
            {l("Kasnije", "Later")}
          </button>
        </section>
      )}
      <Blocks>
        {{
          alerts: <Alerts />,
          quick: (
            <section>
              <h2>{l("Brze akcije", "Quick actions")}</h2>
              <QuickActions />
            </section>
          ),
          upcoming: null,
          payday: null,
          subscriptions: null,
          balance: (
            <>
              <details>
                <summary>
                  <small>
                    {l("Ukupno raspoloživo danas", "Available today")}
                  </small>
                  <h1>{money(cash)}</h1>
                </summary>
                {list
                  .filter((x) => included(x.a))
                  .map((x) => (
                    <Line
                      key={x.a.id}
                      a={x.a.name}
                      b={money(x.balance, x.a.currency)}
                    />
                  ))}
                {worth !== cash && (
                  <Line a={l("Neto imovina", "Net worth")} b={money(worth)} />
                )}
              </details>
              {!Number.isFinite(cash) && (
                <button onClick={() => go("settings", {focus: "rates"})}>
                  {l("Nedostaje kurs", "Missing exchange rate")}
                </button>
              )}
            </>
          ),
          flow: (
            <>
              <small>
                {l("Rezultat za", "Result for")}{" "}
                {new Intl.DateTimeFormat(l("sr-Latn-RS", "en"), {
                  month: "long",
                  year: "numeric",
                }).format(new Date(m + "-01T12:00"))}
              </small>
              <div className="pair">
                {(["in", "out"] as const).map((t) => (
                  <button
                    key={t}
                    data-flow={t}
                    onClick={() => go("history", { type: t })}
                  >
                    {t === "in"
                      ? l("Prihodi", "Income")
                      : l("Rashodi", "Expenses")}
                    <strong className={t}>
                      {money(t === "in" ? flow.income : flow.expense)}
                    </strong>
                  </button>
                ))}
              </div>
              <Line
                a={l("Mesečni rezultat", "Monthly result")}
                b={money(flow.net)}
              />
            </>
          ),
          budget: b ? (
            <section>
              <header>
                <h2>{l("Mesečni budžet", "Monthly budget")}</h2>
                <button onClick={() => go("budgets")}>
                  {l("Detalji", "Details")} ›
                </button>
              </header>
              <Line
                a={l("Preostalo", "Remaining")}
                b={money(b.amount - used, b.currency)}
              />
              {Number.isFinite(used) ? <Bar value={(100 * used) / b.amount} /> :
                <small>{l("Nedostaje istorijski kurs", "Missing historical rate")}</small>}
              <small>
                {money(used, b.currency)} / {money(b.amount, b.currency)} ·{" "}
                {pct((100 * used) / b.amount)}{" "}
                {left > 0 && " · " + left + l(" dana", " days")}
              </small>
            </section>
          ) : (
            <button className="route" onClick={() => go("budgets")}>
              {l("Postavi budžet", "Set a budget")} ›
            </button>
          ),
          accounts: (
            <section>
              <header>
                <h2>{l("Moji računi", "My accounts")}</h2>
                <button onClick={() => reorder(!edit)}>
                  {edit ? l("Gotovo", "Done") : l("Uredi", "Edit")}
                </button>
              </header>
              {edit && (
                <button onClick={() => go("newAccount")}>
                  {l("Dodaj račun", "Add account")}
                </button>
              )}
              {list.map(
                (
                  { a, balance, alert, stamp, difference, bank, pending },
                  i,
                ) => (
                  <div
                    key={a.id}
                    className="acct"
                    draggable={edit}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", String(i))
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (edit)
                        move(parseInt(e.dataTransfer.getData("text/plain")), i);
                    }}
                  >
                    <button
                      style={{
                        borderInlineStart:
                          "4px solid " + (a.color || "var(--accent)"),
                      }}
                      onClick={() => go("details", { account: a.id })}
                    >
                      <Line
                        a={
                          <>
                            {a.type === "cash" ? (
                              <Wallet size={17} />
                            ) : (
                              <Landmark size={17} />
                            )}{" "}
                            {a.name}
                          </>
                        }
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
                      {bank !== undefined && (alert || pending) && (
                        <Line
                          a={l("Saldo prema banci", "Bank-reported balance")}
                          b={money(bank, a.currency)}
                        />
                      )}
                      {(alert || pending) && difference !== undefined && (
                        <strong className={pending ? "reviewBalance" : "out"}>
                          {pending
                            ? l(
                                "Razlika pre potvrde",
                                "Difference before confirmation",
                              )
                            : l("Razlika", "Difference")}
                          : {money(difference, a.currency)}
                        </strong>
                      )}
                      <small className={pending ? "reviewBalance" : undefined}>
                        {stamp
                          ? shortTime(stamp, l) +
                            " · " +
                            (pending
                              ? l("Čeka potvrdu", "Awaiting confirmation")
                              : alert
                                ? l("Proveri", "Review")
                                : difference
                                  ? l("Pregledano", "Reviewed")
                                  : l("Usklađeno ✓", "Matched ✓"))
                          : l("Ručno evidentiranje", "Manual")}
                        {!included(a) && l(" · van zbira", " · excluded")}
                      </small>
                    </button>
                    {edit && i > 0 && (
                      <button
                        aria-label={l("Pomeri gore", "Move up")}
                        onClick={() => move(i, i - 1)}
                      >
                        ↑
                      </button>
                    )}
                  </div>
                ),
              )}
              {!list.length && (
                <button className="primary" onClick={() => go("newAccount")}>
                  {l("Dodaj prvi račun", "Add your first account")}
                </button>
              )}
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
          ),
          recent: (
            <section>
              <header>
                <h2>{l("Poslednje transakcije", "Latest activity")}</h2>
                <button onClick={() => go("history")}>
                  {l("Sve", "All")} ›
                </button>
              </header>
              <Transactions
                list={d.transactions
                  .filter((t) => t.date <= today())
                  .sort(
                    (a, b) =>
                      b.date.localeCompare(a.date) || b.created - a.created,
                  )
                  .slice(0, 5)}
              />
            </section>
          ),
          daily: (
            <section className="dailySpend">
              <h2>{l("Potrošnja po danima", "Daily spending")}</h2>
              {!byDay.size && (
                <small>
                  {l(
                    "Još nema troškova za ovaj period.",
                    "No expenses in this period yet.",
                  )}
                </small>
              )}
              {[...byDay]
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([day, items], i) => (
                  <details key={day} hidden={i >= 3 && !allDays}>
                    <summary>
                      {day === today() ? l("Danas · ", "Today · ") : ""}
                      {new Intl.DateTimeFormat(l("sr-Latn-RS", "en"), {
                        day: "numeric",
                        month: "long",
                        timeZone: "UTC",
                      }).format(new Date(day))}
                      <strong>{money(totals(s, items).expense)}</strong>
                    </summary>
                    <Transactions list={items} />
                  </details>
                ))}
              {byDay.size > 3 && (
                <button onClick={() => expand(!allDays)}>
                  {allDays
                    ? l("Prikaži manje", "Show fewer")
                    : l("Svi dani", "All days")}
                </button>
              )}
            </section>
          ),
          portfolio: investments && (
            <section className="portfolioWidget">
              <button className="route" onClick={() => go("portfolio")}>
                Portfolio{" "}
                <strong>
                  {investments.holdings.length
                    ? money(investments.value)
                    : l("Dodaj ulaganje", "Add investment")}{" "}
                  ›
                </strong>
              </button>
            </section>
          ),
        }}
      </Blocks>
    </>
  );
}
function Detail({ id }: { id: string }) {
  const { d, m, save, money, l, go, date, month } = useApp();
  const [limit, more] = useState(30);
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
  const newest = latestCheck(a);
  const checkLabel = {
    check: l("Provera", "Check"),
    adjust: l("Korekcija", "Adjustment"),
    reverted: l("Poništena korekcija", "Reversed adjustment"),
    later: l("Privremena razlika", "Temporary difference"),
    dismiss: l("Odbačeno", "Dismissed"),
    link: l("Povezano", "Linked"),
  };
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
              month(m)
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
        <small>
          {stamp
            ? shortTime(stamp, l)
            : "—"}
        </small>
        <Line a={l("Prijavljeno stanje", "Reported")} b={show(bank)} />
        <Line a="Monetra" b={show(ledger)} />
        <Line a={l("Razlika", "Difference")} b={show(difference)} />
        {event?.available &&
          bank !== undefined &&
          ledger !== undefined &&
          (x.pending || x.alert) && (
            <AdjustReceipt
              event={event}
              bank={bank}
              ledger={ledger}
              account={a.id}
            />
          )}
        {x.pending ? (
          <button className="primary" onClick={() => go("inbox")}>
            {l("Potvrdi bankarsku transakciju", "Review bank transaction")}
          </button>
        ) : (
          <Actions account={a.id} event={event} />
        )}
        <details>
          <summary>
            {l(
              "Ručno uporedi drugo stanje",
              "Manually compare another balance",
            )}
          </summary>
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
        </details>
        {x.alert && (
          <form onSubmit={(e) => e.preventDefault()}>
            <p>
              {l(
                "Proverite rezervacije i propuštene transakcije. Korekcija menja samo stanje. Posle ručnog unosa ponovite proveru.",
                "Check holds and missing entries. Adjustment only changes balance. Repeat a manual check after entering a transaction.",
              )}
            </p>
            <input name="reason" aria-label={l("Razlog", "Reason")} placeholder={l("Razlog", "Reason")} />
            <select name="tx" aria-label={l("Postojeća transakcija", "Existing transaction")}>
              <option value="">—</option>
              {ts.map((t) => (
                <option key={t.id} value={t.id}>
                  {date(t.date)} · {t.description} · {money(t.amount, t.currency)}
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
          {a.checks?.slice().reverse().map((c) => (
            <div key={c.id}>
              <p>
                {shortTime(c.at, l)} · {checkLabel[c.action]} · {show(c.ledger)} → {show(c.bank)}
                {c.reason && " · " + c.reason} {ts.find((t) => t.id === c.transaction)?.description}
                {c.revertedAt && <small>{l("Poništeno", "Reversed")} · {shortTime(c.revertedAt, l)}</small>}
              </p>
              {c.action === "adjust" && c.id === newest?.id && (
                <button type="button" onClick={() => {
                  const after = show(balance - (c.bank - c.ledger));
                  if (confirm(l(
                    "Poništiti poslednju korekciju? Stanje će biti " + after + ". Transakcije ostaju sačuvane.",
                    "Undo the last adjustment? Balance will be " + after + ". Transactions are kept.",
                  ))) void save((data) => undoCorrection(data, a.id, c.id));
                }}>{l("Poništi korekciju", "Undo adjustment")}</button>
              )}
            </div>
          ))}
          {d.inbox?.events
            .filter((e) => e.account === a.id && e.available)
            .map((e) => (
              <p key={e.id}>
                {date(e.date)} · {money(e.available!.amount, e.available!.currency)}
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
            <Line key={p.date} a={date(p.date)} b={show(p.balance)} />
          ))}
        </details>
        <Transactions list={ts.slice(0, limit)} />
        {ts.length > limit && <button onClick={() => more(limit + 30)}>{l("Još", "More")}</button>}
      </section>
    </>
  );
}
function Analysis() {
  const ctx = useApp(),
    { d, l, money, types, s, date } = ctx,
    [kind, choose] = useState<RangeKind>("1"),
    [anchor, setAnchor] = useState(() => monthEnd(ctx.m, s.first)),
    [custom, edit] = useState({from: anchor, to: anchor}),
    [f, set] = useState<Record<string, string>>({});
  const range = analysisRange(s, kind, anchor, custom);
  const positions = d.positions?.filter((p) => range && p.date >= range.from && p.date <= range.to);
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
  const data = useMemo(() => {
    if (!Object.values(f).some(Boolean)) return d;
    const source = f.source ? sourceIndex(d) : null;
    const transactions = d.transactions.filter(
    (t) =>
      (!f.member || owner(d, t) === f.member) &&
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
      (!f.category || matches(d, t, f.category)) &&
      (!source || source(t) === f.source),
    );
    return { ...d, transactions };
  }, [d, f]);
  return (
    <>
      <section>
        <PeriodPicker {...{ kind, choose, anchor, setAnchor, custom, edit, range }} />
        <details>
          <summary>
            {l("Filteri analize", "Activity filters")} ·{" "}
            {Object.values(f).filter(Boolean).length}
          </summary>
          <div className="pair">
            {d.settings.members?.length
              ? filter("member", l("Član", "Member"), [
                  ["shared", l("Zajedničko", "Shared")],
                  ...d.settings.members.map((m) => [m.id, m.name]),
                ])
              : null}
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
              ["manual", "SMS", "push", "statement", "recurring"].map(
                (k, i) => [
                  k,
                  l(
                    ["Ručno", "SMS", "Obaveštenje", "Izvod", "Ponavljanje"][i],
                    k,
                  ),
                ],
              ),
            )}
          </div>
          <button onClick={() => set({})}>
            {l("Obriši filtere", "Reset filters")}
          </button>
        </details>
      </section>
      {data === d && positions?.length ? (
        <section>
          <details>
            <summary>
              {l("Neto imovina · svi računi", "Net worth · all accounts")}
            </summary>
            {positions.map((p) => (
              <Line
                key={p.date}
                a={date(p.date)}
                b={money(p.assets - p.debt, p.currency)}
              />
            ))}
          </details>
        </section>
      ) : null}
      {range && <Context.Provider key={range.kind + range.from + range.to + JSON.stringify(f)}
        value={{ ...ctx, m: range.month, d: data }}>
        <Dashboard range={range} filtered={data !== d} />
        {data === d && <CashTrend range={range} />}
        <Insights range={range} />
        {range.kind === "1" && range.to < today() && <MonthlyReview filtered={data !== d} />}
      </Context.Provider>}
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
