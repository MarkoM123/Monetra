/// <reference types="vite/client" />
import { Inbox, Monitor } from "./Inbox";
import { Gate } from "./lock";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  House,
  ArrowLeftRight,
  ChartColumn,
  Bell,
  UserRound,
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowLeft,
  CalendarDays,
} from "lucide-react";
import { commit } from "./db";
import { Context, format, type Save, type Editor, type Filter } from "./ui";
import { Entry, OtherEditor } from "./editors";
import { Core, count } from "./Core";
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
  "profile",
  "setup",
  "alerts",
  "details",
  "cards",
  "newAccount",
  "statements",
];
const read = () =>
  nav.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home";
function App() {
  const [state, set] = useState<Awaited<ReturnType<typeof commit>>>(),
    [page, route] = useState(() =>
      window.MonetraNative && !location.hash && !localStorage.getItem("guided2")
        ? "setup"
        : read(),
    ),
    [filter, filterBy] = useState<Filter>({}),
    [editor, open] = useState<Editor | null>(null),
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
    if (f.account) sessionStorage.setItem("detail", f.account);
    filterBy(f);
    location.hash = p;
  };
  const save: Save = async (edit) => {
    try {
      const next = await commit(state.revision, edit);
      set(next);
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
  const tabs = ["home", "history", "analytics", "profile"];
  const icons = [House, ArrowLeftRight, ChartColumn, UserRound];
  const labels = l(
    ["Početna", "Transakcije", "Analiza", "Profil"].join("|"),
    "Home|Activity|Insights|Profile",
  ).split("|");
  const pay = at(today().slice(0, 7), s.pay);
  const until = days(
    today(),
    pay < today() ? at(shift(today().slice(0, 7), 1), s.pay) : pay,
  );
  return (
    <Context.Provider value={{ ...fmt, d, s, m, save, open, go }}>
      <main>
        {page !== "setup" && (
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
            <button
              aria-label={l("Upozorenja", "Alerts")}
              onClick={() => go("alerts")}
            >
              <Bell />
              {count(d, m) || ""}
            </button>
            <button
              aria-label={l("Profil", "Profile")}
              onClick={() => go("profile")}
            >
              <UserRound />
            </button>
          </header>
        )}
        {page !== "setup" && <Monitor />}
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
              <button aria-label="Today" onClick={() => select("")}>
                <CalendarDays />
              </button>
            </div>
            {s.first !== 1 && (
              <small>
                {date(at(m, s.first))} → {date(at(shift(m, 1), s.first))} (
                {l("bez poslednjeg dana", "exclusive")})
              </small>
            )}
            {page === "home" && !s.noPay && m === current && (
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
        {page === "inbox" ? (
          <Inbox />
        ) : [
            "home",
            "analytics",
            "setup",
            "alerts",
            "profile",
            "details",
            "cards",
            "newAccount",
            "statements",
          ].includes(page) ? (
          <Core
            key={page}
            page={page}
            account={filter.account || sessionStorage.getItem("detail") || ""}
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
      {page !== "setup" && (
        <nav>
          {icons.map((Icon, i) => (
            <button
              key={i}
              className={page === tabs[i] ? "active" : ""}
              onClick={() => go(tabs[i])}
            >
              <Icon size={22} />
              {labels[i]}
            </button>
          ))}
        </nav>
      )}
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
