import { Statements } from "./Statements";
import { useEffect, useState } from "react";
import { useApp } from "./ui";
import { ingest, options, book } from "./inbox";
import { type Evidence, type Tx, uid } from "./model";
import { type Raw } from "./detect";
import { parseMoney } from "./finance";
import { snapshot } from "./ledger";
const bridge = window.BankInbox;
type Status = {
  apps: string[];
  on: boolean;
  granted: boolean;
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
              ? l("🟢 Praćenje", "🟢 Monitoring")
              : l("⚠ Praćenje prekinuto", "⚠ Monitoring interrupted")
            : "") +
            (s.error ? l(" ⚠ Greška reda", " ⚠ Queue error") : "") +
            (s.expired ? l(" ⚠ Istekli događaji", " ⚠ Expired events") : ""),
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
        set(l("⚠ Sinhronizacija", "⚠ Sync failed"));
      } finally {
        busy = false;
      }
    }
    void tick();
    const timer = setInterval(tick, 5000);
    return () => clearInterval(timer);
  }, [save, l]);
  return (
    <button onClick={() => go("inbox")}>
      {label && label + " · "}{" "}
      {bridge ? l("Automatika i izvodi", "Automation & statements") : l("Izvodi i pregled", "Statements & review")} (
      {d.inbox?.events.filter((e) =>
        ["review", "duplicate", "unknown"].includes(e.state),
      ).length || 0}
      )
    </button>
  );
}
function Review({ e }: { e: Evidence }) {
  const { l, d, save, money } = useApp();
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
        {e.date} · {e.merchant || e.type} ·{" "}
        {e.amount && e.currency ? money(e.amount, e.currency) : "—"} · {e.state}
      </summary>
      <p>
        {e.source} · {e.original} · {e.type} · {e.score}/100{" "}
        {e.last && "••" + e.last} {e.risk && "⚠"}
      </p>
      {["refund", "reversal"].includes(e.type) && (
        <p>
          {l(
            "Proverite vezu sa kupovinom. Ručno knjiženje kao priliv povećava prijavljene prihode.",
            "Check the original purchase. Recording this as an inflow increases reported income.",
          )}
        </p>
      )}
      {target && (
        <p>
          {l("Veza ·", "Link ·")} {target.date} {target.description}{" "}
          {money(target.amount, target.currency)}
        </p>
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
                !confirm(
                  l(
                    "Moguće dupliranje. Knjižiti zasebno?",
                    "Possible duplicate. Post separately?",
                  ),
                )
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
                  method: 1,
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
                    throw Error(
                      l(
                        "Proverite postojeće pravilo ili naziv",
                        "Check the existing rule or name",
                      ),
                    );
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
              placeholder={l("Opis", "Description")}
              defaultValue={e.merchant}
            />
            <input
              name="amount"
              required
              inputMode="decimal"
              placeholder={l("Iznos", "Amount")}
              defaultValue={e.amount ? e.amount / 100 : ""}
            />
            <select name="account" required defaultValue={e.account || ""}>
              <option value="">{l("Račun", "Account")}</option>
              {accounts}
            </select>
            <select
              value={kind}
              disabled={move}
              onChange={(ev) => set(ev.target.value as Tx["type"])}
            >
              <option value="out">{l("Trošak", "Expense")}</option>
              <option value="in">{l("Priliv", "Inflow")}</option>
              <option value="move">{l("Prenos", "Transfer")}</option>
            </select>
            {kind === "move" ? (
              <select required name="to">
                <option value="">
                  {l(
                    "Na račun iste valute",
                    "To an account in the same currency",
                  )}
                </option>
                {accounts}
              </select>
            ) : (
              <select
                key={kind}
                name="category"
                required
                defaultValue={e.category || ""}
              >
                <option value="">{l("Kategorija", "Category")}</option>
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
                {l(
                  "Zapamti trgovca i kategoriju",
                  "Remember merchant and category",
                )}
              </label>
            )}
            <button>{l("Potvrdi knjiženje", "Confirm entry")}</button>
          </form>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const id = String(new FormData(ev.currentTarget).get("link"));
              void save((data) => {
                const x = options(data).events.find((x) => x.id === e.id)!;
                x.posted = id;
                x.state = "matched";
              });
            }}
          >
            <select required name="link" defaultValue={target?.id || ""}>
              <option value="">
                {l("Postojeća stavka", "Existing entry")}
              </option>
              {d.transactions
                .filter((t) => !e.currency || e.currency === t.currency)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.date} {t.description} {money(t.amount, t.currency)}
                  </option>
                ))}
            </select>
            <button>{l("Poveži bez knjiženja", "Link without posting")}</button>
          </form>
        </>
      )}
    </details>
  );
}
export function Inbox() {
  const { l, d, save } = useApp(),
    b = d.inbox,
    [s, set] = useState(status),
    [filter, select] = useState("");
  const apps: Record<string, string> = JSON.parse(bridge?.apps() || "{}");
  const config = (v: Partial<Status>) => {
    const n = { ...s, ...v };
    if (!bridge?.configure(n.on, JSON.stringify(n.apps), n.days))
      alert(l("Greška", "Error"));
    set(status());
  };
  return (
    <>
      <section>
        <h2>{l("Automatske transakcije", "Automatic transactions")}</h2>
        {bridge ? (
          <>
            <p>
              {l(
                "Android dozvoljava čitanje obaveštenja svih aplikacija. Monetra obrađuje samo odabrane izvore. Šifrovani red se briše nakon prenosa. Izdvojeni podaci ostaju u lokalnoj bazi i kopijama.",
                "Android grants access to notifications from all apps. Monetra processes only selected sources. The encrypted queue is cleared after transfer. Extracted data remains in the local database and backups. Access is optional. You can enter transactions manually.",
              )}
            </p>
            <button onClick={() => bridge.settings()}>
              {l("Android dozvola ·", "Android permission ·")}{" "}
              {status().granted ? "✓" : "—"}
            </button>
            <select
              value=""
              onChange={(ev) => config({ apps: [...s.apps, ev.target.value] })}
            >
              <option value="" disabled>
                {l("Dodaj izvor", "Add source")}
              </option>
              {Object.keys(apps)
                .filter((k) => !s.apps.includes(k))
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
                {k} ×
              </button>
            ))}
            <label>
              {l("Čuvaj red do (dana)", "Keep queued items for up to (days)")}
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
              disabled={!s.apps.length}
              onClick={() => config({ on: !s.on })}
            >
              {s.on
                ? l("Zaustavi praćenje", "Stop monitoring")
                : l("Uključi praćenje", "Start monitoring")}
            </button>
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                const f = new FormData(ev.currentTarget);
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
                {l(
                  "Automatski knjiži pouzdane kupovine",
                  "Automatically post high-confidence purchases",
                )}
              </label>
              <label>
                {l("Minimalni rezultat", "Minimum score")}
                <select name="score" defaultValue={b?.threshold || 100}>
                  <option>100</option>
                  <option>80</option>
                </select>
              </label>
              <select name="source">
                <option value="">
                  {l("Izvor za povezivanje", "Source to link")}
                </option>
                {s.apps.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <input
                name="last"
                maxLength={4}
                pattern="[0-9]{4}"
                placeholder={l(
                  "Poslednje 4 ili prazno za poruke bez broja",
                  "Last four digits or blank for messages without a number",
                )}
              />
              <select name="account">
                <option value="">{l("Ukloni vezu", "Remove link")}</option>
                {d.accounts
                  .filter((a) => !a.archived)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
              <button>{l("Sačuvaj podešavanja", "Save settings")}</button>
            </form>
            {b?.mappings.map((m) => (
              <p key={m.source + m.last}>
                {m.source} · {m.last} →{" "}
                {d.accounts.find((a) => a.id === m.account)?.name}
              </p>
            ))}
          </>
        ) : (
          <small>
            {l(
              "Ova verzija nema automatski pristup SMS porukama ili obaveštenjima. Uvezite bankarske izvode ili ručno evidentirajte transakcije.",
              "This version cannot automatically access SMS or notifications. Import bank statements or enter transactions manually.",
            )}
          </small>
        )}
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
        <h2>{l("Pregled događaja", "Event review")}</h2>
        <select value={filter} onChange={(ev) => select(ev.target.value)}>
          <option value="">{l("Sve", "All")}</option>
          {[
            "review",
            "unknown",
            "ignored",
            "duplicate",
            "automatic",
            "confirmed",
            "matched",
          ].map((k) => (
            <option key={k}>{k}</option>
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
                l(
                  "Obrisati red i sve događaje, uključujući veze sa izvodima? Knjiženja ostaju.",
                  "Delete queued items and all events including statement links? Posted entries will remain.",
                ),
              ) &&
              (await save((data) => {
                options(data).events = [];
              }))
            )
              bridge?.ack("*");
          }}
        >
          {l("Obriši događaje", "Delete events")}
        </button>
      </section>
    </>
  );
}
