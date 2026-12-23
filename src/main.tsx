/// <reference types="vite/client" />
import { Start, AutoRates } from "./Start";
import { displayData } from "./rates";
import { Inbox, Monitor } from "./Inbox";
import { Gate } from "./lock";
import { createRoot } from "react-dom/client";
import { useEffect, useState, useMemo } from "react";
import {
  House,
  ArrowLeftRight,
  ChartColumn,
  Wallet,
  Settings,
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowLeft,
  CalendarDays,
} from "lucide-react";
import { commit } from "./db";
import { Context, format, type Save, type Editor, type Filter } from "./ui";
import { Entry, OtherEditor } from "./editors";
import { Dashboard } from "./dashboard";
import { Budgets, Categories, History, Rules, Goals } from "./pages";
import { Accounts, Portfolio } from "./wealth";
import { Preferences } from "./settings";
import { period, today, shift, at, days } from "./finance";
import "./style.css";
const nav = [
  "home",
  "history",
  "analytics",
  "budgets",
  "settings",
  "goals",
  "rules",
  "categories",
  "accounts",
  "portfolio",
  "inbox",
];
const read = () =>
  nav.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
function App() {
  const [state, set] = useState<Awaited<ReturnType<typeof commit>>>(),
    [page, route] = useState(read),
    [filter, filterBy] = useState<Filter>({}),
    [editor, open] = useState<Editor | null>(null),
    [activityDate, focusDay] = useState(""),
    [selected, select] = useState(""),
    [error, fail] = useState("");
  useEffect(() => {
    function load() {
      commit("")
        .then(set)
        .catch(() => fail("Greška otvaranja baze / Could not open database"));
    }
    load();
    let day = today();
    function tick() {
      if (today() !== day) {
        day = today();
        load();
      }
    }
    const timer = setInterval(tick, 30000);
    window.onfocus = tick;
    window.onhashchange = () => {
      route(read());
      open(null);
      scrollTo(0, 0);
    };
    return () => clearInterval(timer);
  }, []);
  const displayed = useMemo(
    () => (state ? displayData(state.data) : null),
    [state],
  );
  if (!state || error) return <main>{error || "…"}</main>;
  const d = state.data,
    s = d.settings,
    fmt = format(s),
    { l, month, date } = fmt,
    current = period(today(), s.first),
    m = selected || current;
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.lang = l("sr-Latn", "en");
  const go = (p: string, f: Filter = {}) => {
    filterBy(f);
    window.scrollTo(0, 0);
    location.hash = p;
  };
  const save: Save = async (edit) => {
    try {
      const next = await commit(state.revision, edit);
      set(next);
      if (editor?.kind === "tx") {
        const added = next.data.transactions.at(-1);
        if (
          added &&
          (next.data.transactions.length > d.transactions.length ||
            added.id === editor.tx?.id)
        ) {
          select(period(added.date, next.data.settings.first));
          focusDay(added.date);
        }
      }
      if (next.data.settings.first !== s.first) select("");
      return true;
    } catch (err) {
      alert(
        err instanceof Error && err.name !== "ZodError"
          ? err.message
          : l(
              "Proverite unose, datume i kurseve korišćenih valuta.",
              "Check inputs, dates and rates for currencies in use.",
            ),
      );
      return false;
    }
  };
  const icons = [House, ArrowLeftRight, ChartColumn, Wallet, Settings];
  const labels = l(
    ["Početna", "Promet", "Analiza", "Budžeti", "Opcije"].join("|"),
    "Home|Activity|Analytics|Budgets|Settings",
  ).split("|");
  const pay = at(today().slice(0, 7), s.pay);
  const until = days(
    today(),
    pay < today() ? at(shift(today().slice(0, 7), 1), s.pay) : pay,
  );
  return (
    <Context.Provider value={{ ...fmt, d, s, m, save, open, go }}>
      <main>
        <header className="brand">
          {nav.indexOf(page) > 4 ? (
            <button onClick={() => go("home")}>
              <ArrowLeft />
              {labels[0]}
            </button>
          ) : (
            <div>
              <img src="./192.png" />
              Monetra
            </div>
          )}
          <button aria-label="Settings" onClick={() => go("settings")}>
            <Settings />
          </button>
        </header>
        <AutoRates />
        {page === "home" && <Start />}
        {page !== "home" && <Monitor />}
        {nav.indexOf(page) < 4 && (
          <>
            <div className="month">
              <button
                aria-label="Previous"
                onClick={() => select(shift(m, -1))}
              >
                <ChevronLeft />
              </button>
              <label>
                {month(m)}
                <input
                  type="month"
                  aria-label="Month"
                  value={m}
                  min="1001-01"
                  max="9998-12"
                  onChange={(e) => {
                    if (e.target.validity.valid) select(e.target.value);
                  }}
                />
              </label>
              <button aria-label="Next" onClick={() => select(shift(m, 1))}>
                <ChevronRight />
              </button>
              <button
                aria-label="Today"
                onClick={() => {
                  select("");
                  focusDay(today());
                }}
              >
                <CalendarDays />
              </button>
            </div>
            {s.first !== 1 && (
              <small>
                {date(at(m, s.first))} → {date(at(shift(m, 1), s.first))} (
                {l("bez poslednjeg dana", "exclusive")})
              </small>
            )}
            {page === "home" && m === current && (
              <small>
                {l("Dana do plate", "Days to payday")} · {until}
              </small>
            )}
            {d.transactions.some((t) => t.currency !== s.currency) && (
              <small>
                ≈ {s.currency} ·{" "}
                {l(
                  "po sačuvanim kursevima (* procena iz v1)",
                  "using saved rates (* v1 estimate)",
                )}
              </small>
            )}
          </>
        )}
        <Context.Provider
          value={{
            ...fmt,
            d: ["home", "history", "analytics", "budgets"].includes(page)
              ? displayed!
              : d,
            s,
            m,
            save,
            open,
            go,
          }}
        >
          {page === "inbox" ? (
            <Inbox />
          ) : page === "home" || page === "analytics" ? (
            <Dashboard
              analytics={page === "analytics"}
              activityDate={activityDate}
            />
          ) : page === "history" ? (
            <History key={JSON.stringify(filter)} filter={filter} />
          ) : page === "budgets" ? (
            <Budgets />
          ) : page === "goals" ? (
            <Goals />
          ) : page === "rules" ? (
            <Rules />
          ) : page === "accounts" ? (
            <Accounts />
          ) : page === "portfolio" ? (
            <Portfolio />
          ) : page === "categories" ? (
            <Categories />
          ) : (
            <Preferences />
          )}
        </Context.Provider>
        {page === "home" && <Monitor />}
      </main>
      {nav.indexOf(page) < 3 && (
        <button
          className="fab"
          aria-label="Add"
          onClick={() => open({ kind: "tx" })}
        >
          <Plus size={30} />
        </button>
      )}
      <nav>
        {icons.map((Icon, i) => (
          <button
            key={i}
            className={page === nav[i] ? "active" : ""}
            onClick={() => go(nav[i])}
          >
            <Icon size={22} />
            {labels[i]}
          </button>
        ))}
      </nav>
      {editor &&
        (editor.kind === "tx" || editor.kind === "rule" ? (
          <Entry {...editor} />
        ) : (
          <OtherEditor {...editor} />
        ))}
    </Context.Provider>
  );
}
if (window.top !== window.self) throw Error("Embedded context blocked");
createRoot(document.getElementById("root")!).render(
  <Gate>
    <App />
  </Gate>,
);
if (
  !window.MonetraNative &&
  !window.Capacitor?.isNativePlatform?.() &&
  "serviceWorker" in navigator &&
  import.meta.env.PROD
)
  navigator.serviceWorker.register("./sw.js");
