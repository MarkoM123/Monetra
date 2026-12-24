import { Statements } from "./Statements";
import { useEffect, useState } from "react";
import { Line, Transactions, useApp } from "./ui";
import { balanceChecks } from "./reconcile";
import { ingest, options, book, previewMessage } from "./inbox";
import { type Evidence, type Tx, uid } from "./model";
import { type Raw } from "./detect";
import { parseMoney } from "./finance";
import { snapshot } from "./ledger";
const bridge = window.BankInbox;
type Status = {
  apps: string[];
  sms?: string;
  on: boolean;
  granted: boolean;
  consented?: boolean;
  connected: boolean;
  days: number;
  error: boolean;
  expired: boolean;
};
const status = (): Status => JSON.parse(bridge?.status() || '{"apps":[]}');
export function Monitor() {
  const { d, save, go, l } = useApp(),
    [label, set] = useState("");
  useEffect(() => {
    if (!bridge) return;
    let busy = false;
    async function tick() {
      if (busy || !bridge || document.hidden) return;
      busy = true;
      try {
        const s = status();
        set(
          (s.on
            ? s.granted && s.connected
              ? "🟢 Praćenje"
              : "⚠ Praćenje prekinuto"
            : "") +
            (s.error ? " ⚠ Greška reda" : "") +
            (s.expired ? " ⚠ Istekli događaji" : ""),
        );
        if (!s.on || !s.granted) return;
        const rows: Raw[] = JSON.parse(bridge.batch());
        if (
          rows.length &&
          (await save((data) => {
            for (const r of rows) ingest(data, r);
          }))
        )
          for (const r of rows) bridge.ack(r.id);
      } catch {
        set("⚠ Sinhronizacija");
      } finally {
        busy = false;
      }
    }
    void tick();
    const timer = setInterval(tick, 5000);
    return () => clearInterval(timer);
  }, [save]);
  const alerts = balanceChecks(d).filter((c) => c.alert).length;
  return (
    <button onClick={() => go("inbox")}>
      {alerts > 0 && (
        <strong className="out">
          {l("Proveri stanje", "Check balances")} ({alerts}) ·{" "}
        </strong>
      )}
      {label && label + " · "}{" "}
      {l("Automatika i izvodi", "Automation & statements")} (
      {d.inbox?.events.filter((e) =>
        ["review", "duplicate", "unknown"].includes(e.state),
      ).length || 0}
      )
    </button>
  );
}
function Review({ e }: { e: Evidence }) {
  const { d, save, money } = useApp();
  const move = ["withdrawal", "repayment", "transfer", "cardTransfer"].includes(
    e.type,
  );
  const [kind, set] = useState<Tx["type"]>(
    move
      ? "move"
      : ["deposit", "refund", "reversal"].includes(e.type)
        ? "in"
        : "out",
  );
  const target = d.transactions.find((t) => t.id === e.related);
  const accounts = d.accounts
    .filter((a) => !a.archived && (!e.currency || a.currency === e.currency))
    .map((a) => (
      <option key={a.id} value={a.id}>
        {a.name} · {a.currency}
      </option>
    ));
  return (
    <details>
      <summary>
        {e.date} · {e.merchant || (e.type === "debit" ? "Odliv" : e.type)} ·{" "}
        {e.amount
          ? e.currency
            ? money(e.amount, e.currency)
            : e.amount / 100 + " (proveri valutu)"
          : "—"}{" "}
        · {e.state}
      </summary>
      <p>
        {e.source.startsWith("sms:")
          ? "SMS · " + e.source.split(":").slice(2).join(":")
          : e.source}{" "}
        · {e.original} · {e.type} · {e.score}/100 {e.last && "••" + e.last}{" "}
        {e.risk && "⚠"}
      </p>
      {["refund", "reversal"].includes(e.type) && (
        <p>
          Proverite vezu sa kupovinom. Ručno knjiženje kao priliv povećava
          prijavljene prihode.
        </p>
      )}
      {target && (
        <p>
          Veza · {target.date} {target.description}{" "}
          {money(target.amount, target.currency)}
        </p>
      )}
      {e.type === "debit" && !e.posted && (
        <small>
          Odliv sa računa. Proveri da li je trošak ili prenos između svojih
          računa.
        </small>
      )}
      {!e.posted && e.state !== "ignored" && (
        <>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget),
                v = (k: string) => String(f.get(k) || "");
              if (
                (e.related ||
                  d.transactions.some(
                    (t) =>
                      t.account === v("account") &&
                      t.amount ===
                        Number(v("amount").replace(",", ".")) * 100 &&
                      t.date === v("date"),
                  )) &&
                !confirm("Moguće dupliranje. Knjižiti zasebno?")
              )
                return;
              void save((data) => {
                const b = options(data),
                  item = b.events.find((x) => x.id === e.id)!,
                  a = data.accounts.find((a) => a.id === v("account"))!,
                  date = v("date"),
                  amount = parseMoney(v("amount")),
                  category = v("category"),
                  merchant = v("merchant").trim();
                book(data, item, {
                  id: uid(),
                  type: kind,
                  category: category || null,
                  date,
                  description: merchant,
                  notes: "",
                  tags: "",
                  method:
                    kind === "move"
                      ? 3
                      : a.type === "credit"
                        ? 2
                        : a.type === "cash"
                          ? 0
                          : 1,
                  auto: null,
                  amount,
                  created: Date.now(),
                  account: a.id,
                  currency: a.currency,
                  fx: snapshot(data, date),
                  ...(kind === "move"
                    ? { transfer: { to: v("to"), received: amount } }
                    : {}),
                });
                if (v("remember") && category && kind === "out") {
                  const alias = e.original || e.merchant;
                  if (
                    !alias ||
                    b.rules.some(
                      (r) => r.alias.toLowerCase() === alias.toLowerCase(),
                    )
                  )
                    throw Error("Proverite postojeće pravilo ili naziv");
                  b.rules.push({ alias, merchant, category });
                }
              });
            }}
          >
            <input name="date" type="date" defaultValue={e.date} required />
            <input
              name="merchant"
              required
              maxLength={80}
              placeholder="Opis"
              defaultValue={e.merchant}
            />
            <input
              name="amount"
              required
              inputMode="decimal"
              placeholder="Iznos"
              defaultValue={e.amount ? e.amount / 100 : ""}
            />
            <select name="account" required defaultValue={e.account || ""}>
              <option value="">Račun</option>
              {accounts}
            </select>
            <select
              value={kind}
              disabled={move}
              onChange={(ev) => set(ev.target.value as Tx["type"])}
            >
              <option value="out">Trošak</option>
              <option value="in">Priliv</option>
              <option value="move">Prenos</option>
            </select>
            {kind === "move" ? (
              <select required name="to">
                <option value="">Na račun iste valute</option>
                {accounts}
              </select>
            ) : (
              <select
                key={kind}
                name="category"
                required
                defaultValue={e.category || ""}
              >
                <option value="">Kategorija</option>
                {d.cats
                  .filter((c) => !c.archived && c.type === kind)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            )}
            {kind === "out" && (
              <label>
                <input type="checkbox" name="remember" />
                Zapamti trgovca i kategoriju
              </label>
            )}
            <button>Potvrdi knjiženje</button>
          </form>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const id = String(new FormData(ev.currentTarget).get("link"));
              void save((data) => {
                const x = options(data).events.find((x) => x.id === e.id)!;
                const linked = data.transactions.find((t) => t.id === id);
                if (
                  x.account &&
                  x.account !== linked?.account &&
                  x.account !== linked?.transfer?.to
                )
                  delete x.available;
                x.posted = id;
                x.state = "matched";
              });
            }}
          >
            <select required name="link" defaultValue={target?.id || ""}>
              <option value="">Postojeća stavka</option>
              {d.transactions
                .filter((t) => !e.currency || e.currency === t.currency)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.date} {t.description} {money(t.amount, t.currency)}
                  </option>
                ))}
            </select>
            <button>Poveži bez knjiženja</button>
          </form>
        </>
      )}
    </details>
  );
}
function BalanceReview() {
  const { d, money, save, l, date } = useApp();
  const checks = balanceChecks(d);
  if (!checks.length) return null;
  return (
    <section>
      <h2>{l("Provera stanja", "Balance check")}</h2>
      {checks.map(
        ({ account, event, bank, ledger, difference, alert, recent }) => {
          const show = (n: number) => money(n, account.currency);
          const time = new Date(event.time).toLocaleTimeString(
            d.settings.locale,
            { hour: "2-digit", minute: "2-digit" },
          );
          return (
            <div key={event.id}>
              <h3>
                {account.name} · {date(event.date)} {time}
              </h3>
              <Line
                a={l("Raspoloživo po SMS-u", "Available via SMS")}
                b={show(bank)}
              />
              <Line
                a={l("Monetra u tom trenutku", "Monetra at that time")}
                b={show(ledger)}
              />
              {difference === 0 ? (
                <strong className="in">
                  {l("Stanja se poklapaju", "Balances match")}
                </strong>
              ) : (
                <>
                  <strong className={alert ? "out" : ""}>
                    {difference < 0
                      ? l("Banka prikazuje manje za ", "Bank shows less by ")
                      : l("Banka prikazuje više za ", "Bank shows more by ")}
                    {show(Math.abs(difference))}
                  </strong>
                  <small>
                    {l(
                      "Proveri propuštene uplate, troškove i prenose. Rezervacije ili dozvoljeni minus mogu uticati na raspoloživi iznos.",
                      "Check for missing deposits, purchases and transfers. Holds or overdrafts can affect the available amount.",
                    )}
                  </small>
                  <details>
                    <summary>
                      {l(
                        "Proveri promet do poruke",
                        "Review activity up to the message",
                      )}
                    </summary>
                    <Transactions list={recent} />
                    {d.inbox?.events
                      .filter(
                        (x) =>
                          x.account === account.id &&
                          !x.posted &&
                          x.time <= event.time &&
                          ["review", "unknown", "duplicate"].includes(x.state),
                      )
                      .slice(0, 10)
                      .map((x) => (
                        <Review key={x.id} e={x} />
                      ))}
                  </details>
                  {alert ? (
                    <button
                      onClick={() =>
                        save((data) => {
                          const entry = data.inbox?.events.find(
                            (x) => x.id === event.id,
                          );
                          if (entry?.available)
                            entry.available.reviewedDifference = difference;
                        })
                      }
                    >
                      {l(
                        "Pregledano · bez izmene stanja",
                        "Reviewed · keep balance",
                      )}
                    </button>
                  ) : (
                    <small>{l("Pregledano", "Reviewed")}</small>
                  )}
                </>
              )}
            </div>
          );
        },
      )}
    </section>
  );
}
export function Inbox() {
  const { d, save, s: preferences, l } = useApp(),
    b = d.inbox,
    [s, set] = useState(status),
    [filter, select] = useState(""),
    [preview, setPreview] = useState<Evidence | null | undefined>(null);
  useEffect(() => {
    if (!bridge) return;
    const refresh = () => set(status());
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 1500);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, []);
  function sourceName(key: string) {
    return key.startsWith("sms:")
      ? "SMS · " + key.split(":").slice(2).join(":")
      : apps[key] || key;
  }
  const apps: Record<string, string> = JSON.parse(bridge?.apps() || "{}");
  const config = (v: Partial<Status>) => {
    const n = { ...status(), ...v };
    if (!bridge?.configure(n.on, JSON.stringify(n.apps), n.days))
      alert(
        l(
          "Prvo odobri pristup obaveštenjima i saglasnost.",
          "First approve notification access and consent.",
        ),
      );
    set(status());
  };
  return (
    <>
      <BalanceReview />
      <section>
        <h2>{l("Automatske transakcije", "Automatic transactions")}</h2>
        {bridge ? (
          <>
            <p>
              {l(
                "Android dozvoljava pristup svim obaveštenjima. Monetra obrađuje samo odabrane izvore uz tvoju saglasnost. Izdvojeni podaci ostaju u lokalnoj bazi i kopijama.",
                "Android allows access to all notifications. Monetra processes selected sources only with your consent. Extracted data remains in the local ledger and backups.",
              )}
            </p>
            <button onClick={() => bridge.settings(preferences.lang)}>
              {l("Android dozvola", "Android permission")} ·{" "}
              {s.granted ? "✓" : "—"}
            </button>
            {window.MonetraNative?.isPlay?.() && (
              <button
                onClick={() =>
                  window.MonetraNative?.privacy?.(preferences.lang)
                }
              >
                {l("Politika privatnosti", "Privacy policy")}
              </button>
            )}
            {s.sms && (
              <form
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const form = ev.currentTarget;
                  const sender = String(
                    new FormData(form).get("sender") || "",
                  ).trim();
                  if (!sender) return;
                  config({
                    apps: [
                      ...new Set([
                        ...s.apps.filter((k) => k !== s.sms),
                        "sms:" + s.sms + ":" + sender,
                      ]),
                    ],
                  });
                  form.reset();
                }}
              >
                <h3>SMS banke</h3>
                <small>
                  Izaberi samo svoju banku. Unesi tačan naziv pošiljaoca iz
                  obaveštenja aplikacije {apps[s.sms] || s.sms}. Naziv ne
                  potvrđuje identitet banke. Skriveni tekst se ne može obraditi.
                </small>
                <label>
                  Pošiljalac
                  <input
                    name="sender"
                    maxLength={80}
                    required
                    placeholder="Naziv banke ili kratak broj"
                  />
                </label>
                <button>Dodaj SMS pošiljaoca</button>
              </form>
            )}
            <select
              value=""
              onChange={(ev) => config({ apps: [...s.apps, ev.target.value] })}
            >
              <option value="" disabled>
                Dodaj aplikaciju banke
              </option>
              {Object.keys(apps)
                .filter((k) => k !== s.sms && !s.apps.includes(k))
                .sort()
                .map((k) => (
                  <option key={k} value={k}>
                    {apps[k]} · {k}
                  </option>
                ))}
            </select>
            {s.apps.map((k) => (
              <button
                key={k}
                onClick={() => config({ apps: s.apps.filter((x) => x !== k) })}
              >
                {sourceName(k)} ×
              </button>
            ))}
            <label>
              Čuvaj red do (dana)
              <select
                value={s.days}
                onChange={(ev) => config({ days: +ev.target.value })}
              >
                {[1, 7, 30].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <button
              disabled={
                !s.on && (!s.apps.length || !s.granted || s.consented === false)
              }
              onClick={() => {
                if (s.on && bridge.withdraw) {
                  bridge.withdraw();
                  set(status());
                } else config({ on: !s.on });
              }}
            >
              {s.on
                ? l("Zaustavi praćenje", "Stop tracking")
                : l("Uključi praćenje", "Start tracking")}
            </button>
            <h3>Poveži karticu sa računom</h3>
            <p>
              Izaberi izvor, poslednje četiri cifre kartice i račun. Ponovi za
              svaku karticu. SMS bez prepoznate kartice ide na proveru.
              Knjiženje se obavlja kada otvoriš Monetru.
            </p>
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                const f = new FormData(ev.currentTarget);
                if (
                  String(f.get("source")).startsWith("sms:") &&
                  !f.get("last")
                ) {
                  alert("Unesi poslednje četiri cifre kartice.");
                  return;
                }
                void save((data) => {
                  const box = options(data);
                  box.auto = f.has("auto");
                  box.threshold = Number(f.get("score"));
                  if (f.get("source")) {
                    const source = String(f.get("source")),
                      last = String(f.get("last")),
                      account = String(f.get("account"));
                    box.mappings = box.mappings.filter(
                      (m) => m.source !== source || m.last !== last,
                    );
                    if (account) box.mappings.push({ source, last, account });
                  }
                });
              }}
            >
              <label>
                <input type="checkbox" name="auto" defaultChecked={b?.auto} />
                Automatski knjiži pouzdane kupovine
              </label>
              <label>
                Minimalni rezultat
                <select name="score" defaultValue={b?.threshold || 100}>
                  <option>100</option>
                  <option>80</option>
                </select>
              </label>
              <select name="source">
                <option value="">Izvor za povezivanje</option>
                {s.apps.map((k) => (
                  <option key={k} value={k}>
                    {sourceName(k)}
                  </option>
                ))}
              </select>
              <input
                name="last"
                maxLength={4}
                pattern="[0-9]{4}"
                placeholder="Poslednje 4 ili prazno za poruke bez broja"
              />
              <select name="account">
                <option value="">Ukloni vezu</option>
                {d.accounts
                  .filter((a) => !a.archived && a.type !== "cash")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
              <button>Sačuvaj podešavanja</button>
            </form>
            {b?.mappings.map((m) => (
              <p key={m.source + m.last}>
                {sourceName(m.source)} · {m.last} →{" "}
                {d.accounts.find((a) => a.id === m.account)?.name}
              </p>
            ))}
          </>
        ) : (
          <small>Praćenje obaveštenja zahteva Android APK.</small>
        )}
        <details>
          <summary>Testiraj poruku bez knjiženja</summary>
          <small>
            Koristi primer sa maskiranom karticom. Bez PIN-a, kodova i punih
            brojeva. Test ne menja stanje i ne čuva poruku.
          </small>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const form = ev.currentTarget,
                f = new FormData(form);
              setPreview(
                previewMessage(
                  d,
                  String(f.get("testSource")),
                  String(f.get("sample")),
                ),
              );
              form.reset();
            }}
          >
            <select
              name="testSource"
              defaultValue={
                s.apps.find((k) => k.startsWith("sms:")) || "sms:demo:demo"
              }
              aria-label="Izvor probne poruke"
            >
              {s.apps.map((k) => (
                <option key={k} value={k}>
                  {sourceName(k)}
                </option>
              ))}
              <option value="sms:demo:demo">Primer bez povezanog računa</option>
            </select>
            <input
              type="text"
              required
              name="sample"
              autoComplete="off"
              maxLength={4096}
              placeholder="Karticom ****1234 iznos 338 RSD Maxi"
            />
            <button>Proveri poruku</button>
          </form>
          {preview === undefined && (
            <p>Poruka je preskočena zbog osetljivog sadržaja.</p>
          )}
          {preview && (
            <div role="status">
              <strong>
                {preview.state === "automatic"
                  ? "Automatsko knjiženje"
                  : preview.state === "duplicate"
                    ? "Mogući duplikat"
                    : preview.state === "ignored"
                      ? "Preskočeno"
                      : "Potrebna potvrda"}
              </strong>
              {preview.available && (
                <p>
                  Raspoloživo po SMS-u · {preview.available.amount / 100}{" "}
                  {preview.available.currency}
                </p>
              )}
              <p>
                {preview.amount ? preview.amount / 100 : "—"}{" "}
                {preview.currency || "· proveri valutu"} ·{" "}
                {preview.merchant || "Nepoznat trgovac"}
              </p>
              <p>
                {d.accounts.find((a) => a.id === preview.account)?.name ||
                  "Račun nije povezan"}{" "}
                ·{" "}
                {d.cats.find((c) => c.id === preview.category)?.name ||
                  "Bez kategorije"}
              </p>
            </div>
          )}
        </details>
        {b?.rules.map((r, i) => (
          <button
            key={i}
            onClick={() =>
              save((data) => {
                options(data).rules.splice(i, 1);
              })
            }
          >
            {r.alias} → {r.merchant} ×
          </button>
        ))}
      </section>
      <section>
        <Statements />
        <h2>Pregled događaja</h2>
        <select value={filter} onChange={(ev) => select(ev.target.value)}>
          <option value="">Sve</option>
          {[
            "review",
            "unknown",
            "ignored",
            "duplicate",
            "automatic",
            "confirmed",
            "matched",
          ].map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        {b?.events
          .filter((e) => !filter || e.state === filter)
          .map((e) => (
            <Review key={e.id} e={e} />
          ))}
        <button
          onClick={async () => {
            if (
              confirm(
                "Obrisati red i sve događaje, uključujući veze sa izvodima? Knjiženja ostaju.",
              ) &&
              (await save((data) => {
                options(data).events = [];
              }))
            )
              bridge?.ack("*");
          }}
        >
          Obriši događaje
        </button>
      </section>
    </>
  );
}
