/// <reference types="vite/client" />
import { sourceIndex } from "./overview";
import { inverseEntry } from "./entry";
import { runBackground } from "./background";
import { HouseholdAgent } from "./HouseholdRemote";
import { RateSync } from "./RateSync";
import { FolderMonitor } from "./FolderSync";
import { Center } from "./Center";
import { readIncidents, problems, recordIncidents, serviceNotices } from "./serviceHistory";
import { health, notices } from "./experience";
import { Inbox, Monitor, status } from "./Inbox";
import { Gate } from "./lock";
import { createRoot } from "react-dom/client";
import { Fragment, useEffect, useState, useMemo, useRef } from "react";
import {
  House,
  ArrowLeftRight,
  ChartColumn,
  Bell,
  Eye,
  EyeOff,
  UserRound,
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowLeft,
  CalendarDays,
} from "lucide-react";
import { withHistory } from "./journal";
import { db, commit } from "./db";
import { Context, format, type Save, type Editor, type Filter } from "./ui";
import { Entry, OtherEditor } from "./editors";
import { Core } from "./Core";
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
  const [quick, add] = useState(false),
    [masked, mask] = useState(
      () =>
        localStorage.mask === "1" ||
        (sessionStorage.autoHidden !== "1" && localStorage.maskStart === "1"),
    ),
    [history, log] = useState(() => {
      const saved = readIncidents(localStorage.serviceHistory);
      return window.BankInbox ? recordIncidents(saved, problems(status()),
        Number(localStorage.noticeDays) || 30, Date.now()) : saved;
    }),
    [system, change] = useState(() => health(status())),
    [retention, retain] = useState(Number(localStorage.noticeDays) || 30),
    [flags, update] = useState<Record<string, number>>(() => {
      try {
        const saved = JSON.parse(localStorage.noticeFlags || "{}");
        if (saved && typeof saved === "object" && !Array.isArray(saved))
          return Object.fromEntries(Object.entries(saved).filter(([,v]) => v === 1 || v === 2)) as Record<string, number>;
      } catch { /* Damaged display preferences must not block the ledger. */ }
      return {};
    });
  useEffect(() => {
    if (!window.BankInbox) return;
    function refresh() {
      const current = status();
      change(health(current));
      const active = problems(current);
      log((old) => recordIncidents(old, active, retention, Date.now()));
    }
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [retention]);
  useEffect(() => {
    try { localStorage.serviceHistory = JSON.stringify(history); } catch { /* memory only */ }
  }, [history]);

  const [undo, rememberUndo] = useState<{
    revision: string;
    restore: (data: Parameters<typeof inverseEntry>[0]) => void;
  }>();
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => rememberUndo(undefined), 15000);
    return () => clearTimeout(timer);
  }, [undo]);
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
  const activeRevision = useRef("");
  useEffect(() => {
    let disposed = false;
    let day = today();
    async function load(force = false) {
      try {
        if (!force) {
          const current = await db.table("meta").get("state");
          if (disposed || activeRevision.current === current?.revision) return;
        }
        const next = await commit("");
        if (disposed || activeRevision.current === next.revision) return;
        activeRevision.current = next.revision;
        rememberUndo(undefined);
        set(next);
      } catch {
        if (!disposed) fail("Greška otvaranja baze / Could not open database");
      }
    }
    void load(true);
    function tick() {
      if (document.hidden) return;
      const changed = today() !== day;
      day = today();
      void load(changed);
    }
    function storage(e: StorageEvent) {
      if (e.key === "posting-revision") tick();
    }
    const timer = setInterval(tick, 30000);
    window.addEventListener("monetra-posted", tick);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    function navigate() {
      add(false);
      route(read());
      open(null);
      scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("monetra-posted", tick);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", tick);
      window.removeEventListener("hashchange", navigate);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const entrySource = useMemo(
    () => state ? sourceIndex(state.data) : () => "manual",
    [state],
  );
  const all = useMemo(() => {
    if (!state) return [];
    const now = Date.now();
    const list = withHistory(notices(state.data, history.some((x) => !x.end) ? "" : system, retention, now), state.journal, state.data.settings.lang === "sr", retention, now);
    list.push(...serviceNotices(history, state.data.settings.lang));
    return list.sort((a, b) => (b.time || now) - (a.time || now));
  }, [state, system, retention, history]);
  useEffect(() => {
    if (!filter.focus || !state) return;
    const el = document.getElementById("notice-" + filter.focus);
    if (el) {
      el.scrollIntoView({ block: "center" });
      el.focus({ preventScroll: true });
    }
  }, [filter, page, state]);
  useEffect(() => {
    const bridge = window.BankInbox;
    if (!bridge?.localNotice || page === "setup") return;
    for (const x of all) {
      if (x.status === "resolved") continue;
      const channel = x.id.startsWith("b:")
        ? "budget"
        : x.id.startsWith("r:") || x.id.startsWith("card:")
          ? "reminder"
          : x.id.startsWith("s:")
            ? "service"
            : "";
      if (channel)
        bridge.localNotice(channel, x.id, state?.data.settings.lang || "sr");
    }
  }, [all, page, state]);
  const items = all.filter((x) => flags[x.id] !== 2);
  function mark(ids: string[], n: number) {
    const next = { ...flags };
    for (const id of ids) next[id] = n;
    try { localStorage.noticeFlags = JSON.stringify(next); } catch { /* memory only */ }
    update(next);
  }
  if (!state || error) return <main>{error || "…"}</main>;
  const d = state.data,
    s = d.settings,
    fmt = format(s, masked),
    { l, month, date } = fmt,
    current = period(today(), s.first),
    m = selected || current;
  localStorage.setItem("ui-lang", s.lang);
  localStorage.setItem("ui-theme", s.theme);
  document.documentElement.dataset.masked = String(masked);
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.lang = l("sr-Latn", "en");
  const go = (p: string, f: Filter = {}) => {
    if (p === "analytics" && page === "alerts" && !f.account)
      select(shift(current, -1));
    if (p === "budgets" && page === "alerts") select("");
    if (f.account) sessionStorage.setItem("detail", f.account);
    filterBy(f);
    location.hash = p;
  };
  const save: Save = async (edit, onError, manual) => {
    try {
      const next = await commit(state.revision, edit);
      activeRevision.current = next.revision;
      const restore = manual
        ? inverseEntry(d, next.data, editor?.tx)
        : undefined;
      rememberUndo(restore ? { revision: next.revision, restore } : undefined);
      set(next);
      if (next.data.settings.first !== s.first) select("");
      return true;
    } catch (err) {
      const report = onError || ((message: string) => alert(message));
      report(
        err instanceof Error && err.name !== "ZodError"
          ? err.message
          : l(
              "Podaci nisu sačuvani. Proveri da li se vrsta, kategorija i datum slažu sa izabranim računom.",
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
    <Context.Provider value={{ ...fmt, d, s, m, save, open, go, entrySource }}>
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
            {window.BankInbox && (
              <button
                data-health={system}
                aria-label={l("Automatsko praćenje", "Automatic monitoring")}
                onClick={() => go("inbox")}
              >
                <span />
              </button>
            )}
            <button
              aria-label={
                masked
                  ? l("Prikaži iznose", "Show amounts")
                  : l("Sakrij iznose", "Hide amounts")
              }
              onClick={() => {
                localStorage.mask = masked ? "0" : "1";
                sessionStorage.autoHidden = "1";
                mask(!masked);
              }}
            >
              {masked ? <EyeOff /> : <Eye />}
            </button>
            <button
              aria-label={l("Obaveštenja", "Notifications")}
              onClick={() => go("alerts")}
            >
              <Bell />
              {items.filter((x) => !flags[x.id]).length || ""}
            </button>
          </header>
        )}
        {page !== "setup" && (
          <>
            <Monitor />
            <FolderMonitor />
            <HouseholdAgent />
            <RateSync />
          </>
        )}
        {undo && undo.revision === state.revision && !editor && (
          <aside className="undoEntry" role="status">
            {l("Sačuvano", "Saved")}{" "}
            <button onClick={() => save(undo.restore)}>
              {l("Poništi izmenu", "Undo change")}
            </button>
          </aside>
        )}
        {nav.indexOf(page) < 4 && page !== "analytics" && (
          <>
            <div className="month">
              <button
                aria-label={l("Prethodni mesec", "Previous")}
                onClick={() => select(shift(m, -1))}
              >
                <ChevronLeft />
              </button>
              <label>
                {month(m)}
                <input
                  type="month"
                  aria-label={l("Mesec", "Month")}
                  value={m}
                  min="1001-01"
                  max="9998-12"
                  onChange={(e) => {
                    if (e.target.validity.valid) select(e.target.value);
                  }}
                />
              </label>
              <button aria-label={l("Sledeći mesec", "Next")} onClick={() => select(shift(m, 1))}>
                <ChevronRight />
              </button>
              <button aria-label={l("Danas", "Today")} onClick={() => select("")}>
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
        {page === "alerts" && masked ? (
          <section>
            <h2>{l("Obaveštenja su skrivena", "Notifications hidden")}</h2>
            <p>{l("Dodirni oko u zaglavlju za prikaz obaveštenja i iznosa.", "Tap the eye in the header to show notifications and amounts.")}</p>
          </section>
        ) : page === "alerts" ? (
          <Center
            items={items}
            focus={filter.focus}
            flags={flags}
            mark={mark}
            retain={(n) => {
              localStorage.noticeDays = String(n);
              retain(n);
            }}
          />
        ) : page === "inbox" ? (
          <Inbox receipt={filter.receipt} />
        ) : [
            "home",
            "analytics",
            "setup",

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
      {quick && (
        <dialog
          className="quick"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => add(false)}
        >
          <header>
            <h2>{l("Dodaj", "Add")}</h2>
            <button onClick={() => add(false)}>×</button>
          </header>
          {(["out", "in", "move"] as const).map((initial, i) => (
            <button
              key={initial}
              className={i === 0 ? "primary" : ""}
              data-add={initial}
              onClick={() => {
                add(false);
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
          ))}
        </dialog>
      )}
      {page !== "setup" && (
        <nav>
          {icons.map((Icon, i) => (
            <Fragment key={i}>
              {i === 2 && (
                <button
                  className="fab"
                  aria-label={l("Dodaj", "Add")}
                  onClick={() => add(true)}
                >
                  <Plus size={28} />
                </button>
              )}
              <button
                key={i}
                style={{ order: i < 2 ? i : 1 + i }}
                className={page === tabs[i] ? "active" : ""}
                aria-label={labels[i]}
                onClick={() => go(tabs[i])}
              >
                <Icon size={22} />
                {labels[i]}
              </button>
            </Fragment>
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
if (window.MonetraPosting) void runBackground();
else createRoot(document.getElementById("root")!).render(
  <Gate>
    <App />
  </Gate>,
);
if (
  !window.MonetraPosting && !window.MonetraNative &&
  !window.Capacitor?.isNativePlatform?.() &&
  "serviceWorker" in navigator &&
  import.meta.env.PROD
)
  navigator.serviceWorker.register("./sw.js");
