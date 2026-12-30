import { postBatch, delivery } from "./posting";
import { notices } from "./experience";
import { merchantKey } from "./serbian";
import { MemberField } from "./Household";
import { Statements } from "./Statements";
import { useEffect, useState } from "react";
import { Line, Transactions, useApp, shortTime, categories } from "./ui";
import {
  confirmDifference,
  latestCheck,
  balanceChecks,
  pendingBalanceChecks,
  balanceAccount,
  namedBankAccount,
} from "./reconcile";
import {
  compatibleFlow,
  transferPair,
  confirmPair,
  suggestedAccount,
  incompatibleCard,
  options,
  book,
  checkPosting,
  attachBalance,
} from "./inbox";
import { type Evidence, type Tx, uid } from "./model";
import { sameBankSource, type Raw } from "./detect";
import { parseMoney, today } from "./finance";
import { accountBalance, snapshot } from "./ledger";
const smsGroups = [
  ["Yettel Bank", "YettelBank", "Yettel Bank", "YETTELBANK"],
  ["Raiffeisen banka", "Raiffeisen"],
  ["NLB Komercijalna", "NLB"],
  ["Poštanska štedionica", "POSTED", "PostEd", "Postanska", "POSTANSKA"],
];
const bridge = window.BankInbox;
type Status = {
  queued?: number;
  postingError?: boolean;
  overdue?: boolean;
  postingFailures?: number;
  lastProcessed?: number;
  lastFailure?: number;
  interval?: number;
  lastEvent?: number;
  lastSms?: number;
  smsAccepted?: number;
  smsFiltered?: number;
  smsErrors?: number;
  debitAllowed?: boolean;
  notifyDebit?: boolean;
  lastNotice?: number;
  noticeState?: string;
  lastBalanceSignal?: number;
  notifications?: boolean;
  alerts?: boolean;
  apps: string[];
  sms?: string;
  play?: boolean;
  smsLost?: boolean;
  pushLost?: boolean;
  smsOn?: boolean;
  pushOn?: boolean;
  smsGranted?: boolean;
  pushGranted?: boolean;
  smsConsented?: boolean;
  pushConsented?: boolean;
  on: boolean;
  granted: boolean;
  consented?: boolean;
  connected: boolean;
  days: number;
  error: boolean;
  expired: boolean;
};
export function status(): Status {
  try {
    const v = JSON.parse(bridge?.status() || '{"apps":[]}');
    if (Array.isArray(v?.apps)) return v;
  } catch { /* keep the ledger usable if the service cannot answer */ }
  return { apps: [], days: 7, on: false, connected: false, granted: false, error: true, expired: false };
}
export function Monitor() {
  const { d, save, go, l } = useApp(),
    [error, set] = useState(false);
  useEffect(() => {
    if (!bridge) return;
    let projected = false;
    let busy = false;
    async function tick() {
      // A mounted foreground may be hidden behind the PIN screen. Leave
      // capture to the restricted worker and preserve tap destinations.
      const unlocked = () => !document.hidden && !document.querySelector("[data-ledger][inert]");
      if (busy || !bridge || !unlocked()) return;
      busy = true;
      try {
        // Accept navigation only while the unlocked application is visible.
        const target = bridge.review?.();
        if (target === ":alerts") go("alerts");
        else if (target?.startsWith(":notice:")) {
          const key=target.slice(8);
          const item=notices(d,"",365).find(n=>n.id===key);
          if (item?.target) go(item.target, {focus:item.focus,account:item.account,receipt:item.receipt});
          else go("alerts", {focus:key});
        }
        else if (target?.startsWith(":receipt:")) go("inbox", { receipt: target.slice(9) });
        else if (target === ":sms-review") go("inbox");
        else if (target && d.accounts.some((a) => a.id === target))
          go("details", { account: target });
        const s = status();
        if (!s.alerts) projected = false;
        set(false);
        if (!s.on || !s.granted) return;
        const rows: Raw[] = JSON.parse(bridge.batch());
        if (!rows.length && s.alerts && !projected) {
          const projection = (d.inbox?.mappings || []).flatMap((r) => {
            const a = d.accounts.find((a) => a.id === r.account);
            if (
              !a ||
              !s.apps.some((a) => sameBankSource(a, r.source)) ||
              incompatibleCard(d, r.last, r.account) ||
              a.archived ||
              a.currency !== "RSD" ||
              !["checking", "foreign", "savings"].includes(a.type)
            )
              return [];
            return [
              {
                ...r,
                source:
                  s.apps.find((x) => sameBankSource(x, r.source)) || r.source,
                balance: accountBalance(d, a),
                tolerance: a.tolerance || 0,
              },
            ];
          });
          for (const source of s.apps) {
            if (
              (d.inbox?.mappings || []).some((r) =>
                sameBankSource(r.source, source),
              )
            )
              continue;
            const account = namedBankAccount(d, source, "RSD", today());
            if (account)
              projection.push({
                source,
                last: "",
                account: account.id,
                balance: accountBalance(d, account),
                tolerance: account.tolerance || 0,
              });
          }
          bridge.project?.(JSON.stringify(projection));
          for (const c of balanceChecks(d))
            if (
              c.alert &&
              Date.now() - c.event.time < 86400000 &&
              c.event.time > (latestCheck(c.account)?.at || 0)
            )
              bridge.mismatch?.(c.account.id, c.event.id);
          projected = true;
        }
        if (rows.length) {
          const ids=JSON.stringify(rows.map(r=>r.id));
          const {data}=await postBatch(rows,()=>bridge?.validBatch?.(ids) ?? true);
          projected=false;
          for (const row of rows) {
            const {state,noticeId}=delivery(data,row);
            if (bridge.ackEvent) bridge.ackEvent(row.id,state,noticeId,unlocked() && document.documentElement.dataset.masked !== "true");
            else bridge.ack(row.id);
          }
        }
      } catch {
        set(true);
      } finally {
        busy = false;
      }
    }
    void tick();
    const timer = setInterval(tick, 5000);
    return () => clearInterval(timer);
  }, [save]);
  return error ? (
    <button className="notice" onClick={() => go("inbox")}>
      {l("Proveri sinhronizaciju", "Check synchronization")}
    </button>
  ) : null;
}

const eventStates = {
  review: ["Za proveru", "Review"],
  unknown: ["Neprepoznato", "Unrecognized"],
  ignored: ["Bez knjiženja", "Not posted"],
  duplicate: ["Mogući duplikat", "Possible duplicate"],
  automatic: ["Automatski knjiženo", "Auto-posted"],
  confirmed: ["Potvrđeno", "Confirmed"],
  matched: ["Povezano", "Matched"],
} as const;
const types: Record<string, [string, string]> = {
  balance: ["Stanje računa", "Account balance"],
  fee: ["Bankarska naknada", "Bank fee"],
  debit: ["Odliv", "Debit"],
  deposit: ["Uplata", "Deposit"],
  card: ["Kupovina karticom", "Card purchase"],
  failed: ["Odbijeno", "Declined"],
  pending: ["Rezervacija", "Hold"],
  refund: ["Povraćaj", "Refund"],
  withdrawal: ["Podizanje gotovine", "Withdrawal"],
  transfer: ["Prenos", "Transfer"],
  repayment: ["Otplata", "Repayment"],
  reversal: ["Storno", "Reversal"],
  cardTransfer: ["Prenos", "Transfer"],
};
export function AdjustReceipt({
  event,
  bank,
  ledger,
  account,
}: {
  event: Evidence;
  bank: number;
  ledger: number;
  account: string;
}) {
  const { d, l, save, money } = useApp();
  if (
    bank === ledger ||
    (!event.posted && (event.related || event.state === "duplicate")) ||
    d.accounts
      .find((a) => a.id === account)
      ?.checks?.some((c) => c.action !== "reverted" && c.at >= event.time)
  )
    return null;
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const reason = String(
          new FormData(ev.currentTarget).get("reason") || "",
        );
        void save((data) =>
          confirmDifference(data, event.id, account, bank, ledger, reason),
        );
      }}
    >
      <small>
        {l(
          "Korekcija menja samo saldo i zatvara ovu poruku. Za prenos ili trošak koristi knjiženje.",
          "Adjustment changes only the balance and closes this message. Post a transfer or expense separately instead.",
        )}
      </small>
      <label>
        {l("Razlog korekcije", "Reason for adjustment")}
        <input
          name="reason"
          required
          pattern=".*\S.*"
          maxLength={200}
          placeholder={l(
            "Npr. pogrešno početno stanje",
            "E.g. incorrect opening balance",
          )}
        />
      </label>
      <button className="primary">
        {l("Potvrdi korekciju", "Confirm adjustment")}{" "}
        {bank > ledger ? "+" : ""}
        {money(bank - ledger, event.available!.currency)}
      </button>
    </form>
  );
}
export function Review({ e }: { e: Evidence }) {
  const { d, save, money, l } = useApp();
  const move = ["withdrawal", "repayment", "transfer", "cardTransfer"].includes(
    e.type,
  );
  const [error, showError] = useState("");
  const [posting, busy] = useState(false);
  const [kind, set] = useState<Tx["type"]>(
    move
      ? "move"
      : ["deposit", "refund", "reversal"].includes(e.type)
        ? "in"
        : "out",
  );
  const pair = transferPair(d, e);
  const target = d.transactions.find((t) => t.id === e.related);
  const [accountId, selectAccount] = useState(suggestedAccount(d, e) || "");
  const account = d.accounts.find((a) => a.id === accountId);
  const cash = d.accounts.filter(
    (a) => a.type === "cash" && !a.archived && a.opened <= e.date &&
      a.currency === (account?.currency || e.currency) && a.id !== accountId,
  );
  const crossCurrency =
    !!e.currency && !!account && e.currency !== account.currency;
  const accounts = d.accounts
    .filter(
      (a) =>
        !a.archived &&
        (!e.currency ||
          a.currency === e.currency ||
          a.currency === e.available?.currency),
    )
    .map((a) => (
      <option key={a.id} value={a.id}>
        {a.name} · {a.currency}
      </option>
    ));
  return (
    <details id={"receipt-" + e.id}>
      <summary>
        <strong>
          {e.type === "balance"
            ? l("Stanje računa", "Account balance")
            : e.merchant ||
              l(...(types[e.type] ?? ["Bankarska poruka", "Bank message"]))}
        </strong>{" "}
        {e.type === "balance" && e.available
          ? money(e.available.amount, e.available.currency)
          : e.amount && e.currency
            ? money(e.amount, e.currency)
            : null}
        <small>
          {shortTime(e.time, l)}{" "}
          ·{" "}
          {e.source.startsWith("sms:")
            ? e.source.split(":").slice(2).join(":")
            : e.source === "statement"
              ? l("Izvod", "Statement")
              : l("Banka", "Bank")}{" "}
          · {l(eventStates[e.state][0], eventStates[e.state][1])}
        </small>
      </summary>
      <p>
        {e.last && "•• " + e.last}{" "}
        {e.risk && l("Proveri podatke pre knjiženja", "Verify before posting")}
      </p>
      <button
        type="button"
        onClick={() => {
          if (
            confirm(
              l(
                "Obrisati događaj i njegov prikaz salda? Knjiženja i korekcije ostaju.",
                "Delete this event and its balance view? Entries and adjustments remain.",
              ),
            )
          )
            void save((data) => {
              const box = options(data);
              box.events = box.events.filter((x) => x.id !== e.id);
            });
        }}
      >
        {l("Obriši događaj", "Delete event")}
      </button>
      {["refund", "reversal"].includes(e.type) && (
        <p>
          {l(
            "Proveri vezu sa kupovinom. Ručno knjiženje kao priliv povećava prikazane prihode.",
            "Check the original purchase. Recording a credit increases reported income.",
          )}
        </p>
      )}
      {pair && (
        <section>
          <h3>
            {l(
              "Mogući prenos između tvojih računa",
              "Possible transfer between your accounts",
            )}
          </h3>
          <p>
            {d.accounts.find((a) => a.id === pair.source)?.name} →{" "}
            {d.accounts.find((a) => a.id === pair.destination)?.name} ·{" "}
            {money(pair.from.amount!, pair.from.currency)}
          </p>
          <button
            disabled={posting}
            onClick={() => {
              if (posting) return;
              busy(true);
              void save(
                (data) =>
                  confirmPair(
                    data,
                    e.id,
                    e.id === pair.from.id ? pair.to.id : pair.from.id,
                  ),
                showError,
              ).finally(() => busy(false));
            }}
          >
            {l(
              "Potvrdi jedan prenos bez rashoda",
              "Confirm one transfer without spending",
            )}
          </button>
        </section>
      )}
      {target && (
        <p>
          {l("Veza", "Linked")} · {target.date} {target.description}{" "}
          {money(target.amount, target.currency)}
        </p>
      )}
      {e.type === "deposit" && !e.posted && (
        <small>
          {l(
            "Uplata na račun. Potvrdi da li je prihod ili prenos sa drugog sopstvenog računa.",
            "Account deposit. Confirm whether it is income or a transfer from another own account.",
          )}
        </small>
      )}
      {e.type === "debit" && !e.posted && (
        <small>
          {l(
            "Odliv sa računa. Proveri da li je trošak ili prenos između svojih računa.",
            "Check whether this debit is an expense or a transfer between your accounts.",
          )}
        </small>
      )}
      {!e.posted &&
        e.state !== "ignored" &&
        e.state !== "confirmed" &&
        e.type !== "balance" && (
          <>
            <form
              onChange={() => showError("")}
              onSubmit={(ev) => {
                ev.preventDefault();
                if (posting) return;
                const f = new FormData(ev.currentTarget),
                  v = (k: string) => String(f.get(k) || "");
                if (
                  (e.state === "duplicate" || e.related ||
                    d.transactions.some(
                      (t) =>
                        compatibleFlow(e, t) &&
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
                showError("");
                busy(true);
                void save((data) => {
                  const b = options(data),
                    item = b.events.find((x) => x.id === e.id)!,
                    a = data.accounts.find((a) => a.id === v("account"))!,
                    date = v("date"),
                    amount = parseMoney(v("amount")),
                    category = v("category"),
                    merchant = v("merchant").trim();
                  if (!item || item.posted)
                    throw Error(
                      l(
                        "Događaj je već obrađen ili uklonjen.",
                        "Event already processed or removed.",
                      ),
                    );
                  if (!a || a.archived)
                    throw Error(
                      l("Izaberi aktivan račun.", "Choose an active account."),
                    );
                  if (!merchant)
                    throw Error(
                      l("Unesi opis transakcije.", "Provide a description."),
                    );
                  checkPosting(data, kind, date, a.id, v("to"), category);
                  if (v("rememberAccount") && item.source !== "statement") {
                    const linkAccount =
                      kind === "move" && item.type === "deposit"
                        ? v("to")
                        : a.id;
                    const last = item.last || "";
                    if (incompatibleCard(data, last, linkAccount))
                      throw Error(
                        "Proverite vezu kartice i računa / Check card ownership",
                      );
                    const matches = b.mappings.filter(
                      (r) =>
                        sameBankSource(r.source, item.source) &&
                        r.last === last,
                    );
                    if (matches.some((r) => r.account !== linkAccount))
                      throw Error(
                        "Veza postoji · promenite je u podešavanjima / Mapping already exists",
                      );
                    if (!matches.length)
                      b.mappings.push({
                        source: item.source,
                        last,
                        account: linkAccount,
                      });
                  }
                  if (
                    item.available &&
                    item.last &&
                    !item.account &&
                    item.available.currency === a.currency
                  )
                    item.account = a.id;
                  if (
                    kind === "move" &&
                    !data.accounts.some(
                      (x) =>
                        x.id === v("to") &&
                        x.id !== a.id &&
                        x.currency === a.currency &&
                        !x.archived,
                    )
                  )
                    throw Error(
                      "Izaberi drugi račun iste valute / Select a different account in the same currency",
                    );
                  const cards = data.cards?.filter(
                    (c) =>
                      item.last && c.account === a.id && c.last === item.last,
                  );
                  book(data, item, {
                    member: v("member") || undefined,
                    cardId: cards?.length === 1 ? cards[0].id : undefined,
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
                    created: item.time,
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
                        (r) => merchantKey(r.alias) === merchantKey(alias),
                      )
                    )
                      throw Error(l("Proveri postojeće pravilo ili naziv", "Check the existing rule or name"));
                    b.rules.push({ alias, merchant, category });
                  }
                }, showError).finally(() => busy(false));
              }}
            >
              <input name="date" type="date" defaultValue={e.date} required />
              <input
                name="merchant"
                required
                maxLength={80}
                placeholder={l("Opis", "Description")}
                defaultValue={
                  e.merchant ||
                  (e.type === "deposit"
                    ? l("Uplata na račun", "Account credit")
                    : e.type === "fee"
                      ? l("Bankarska naknada", "Bank fee")
                      : e.type === "debit"
                        ? l("Odliv sa računa", "Account debit")
                        : "")
                }
              />
              {e.available && (
                <small>
                  {l("Saldo prema banci", "Reported bank balance")}:{" "}
                  {money(e.available.amount, e.available.currency)}
                </small>
              )}
              {crossCurrency && (
                <p className="out">
                  {l(
                    "Unesi stvarno zaduženje u valuti izabranog računa sa izvoda banke. Monetra ne pretvara automatski ovaj iznos.",
                    "Enter the actual debit in the selected account currency from the bank statement. Monetra does not infer the conversion.",
                  )}
                </p>
              )}
              <input
                key={accountId}
                name="amount"
                required
                inputMode="decimal"
                placeholder={l("Iznos", "Amount")}
                defaultValue={!crossCurrency && e.amount ? e.amount / 100 : ""}
              />
              <MemberField />
              <select
                name="account"
                required
                value={accountId}
                onChange={(ev) => selectAccount(ev.target.value)}
              >
                <option value="">
                  {kind === "move"
                    ? l("Sa računa", "From account")
                    : l("Račun", "Account")}
                </option>
                {accounts}
              </select>
              <select
                value={kind}
                disabled={move}
                onChange={(ev) => set(ev.target.value as Tx["type"])}
              >
                <option value="out">{l("Trošak", "Expense")}</option>
                <option value="in">{l("Priliv", "Income")}</option>
                <option value="move">{l("Prenos", "Transfer")}</option>
              </select>
              {kind === "move" ? (
                <select
                  required
                  name="to"
                  key={accountId}
                  defaultValue={
                    e.type === "deposit"
                      ? suggestedAccount(d, e) || ""
                      : e.type === "withdrawal" && cash.length === 1
                        ? cash[0].id
                        : ""
                  }
                >
                  <option value="">
                    {l("Na račun iste valute", "To account in same currency")}
                  </option>
                  {accounts}
                </select>
              ) : (
                <select
                  key={kind}
                  name="category"
                  required
                  defaultValue={
                    d.cats.some(
                      (c) =>
                        c.id === e.category && c.type === kind && !c.archived,
                    )
                      ? e.category
                      : ""
                  }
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
              {kind === "out" && e.type !== "debit" && (
                <label>
                  <input type="checkbox" name="remember" />
                  {l(
                    "Zapamti trgovca i kategoriju",
                    "Remember merchant and category",
                  )}
                </label>
              )}
              {e.source !== "statement" && (
                <label>
                  <input type="checkbox" name="rememberAccount" />
                  {e.last
                    ? l(
                        "Zapamti izvor i ••" + e.last + " za račun",
                        "Remember source and ••" + e.last + " for this account",
                      )
                    : l(
                        "Zapamti račun za poruke bez broja kartice",
                        "Remember account for messages without card number",
                      )}
                </label>
              )}
              {error && (
                <p className="out" role="alert">
                  {error}
                </p>
              )}
              <button disabled={posting}>
                {l("Potvrdi knjiženje", "Confirm posting")}
              </button>
            </form>
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                const id = String(new FormData(ev.currentTarget).get("link"));
                void save((data) => {
                  const x = options(data).events.find((x) => x.id === e.id)!;
                  const linked = data.transactions.find((t) => t.id === id);
                  if (!linked || !compatibleFlow(x, linked))
                    throw Error(
                      l(
                        "Proveri smer transakcije.",
                        "Check transaction direction.",
                      ),
                    );
                  attachBalance(data, x, linked);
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
                  .filter(
                    (t) =>
                      compatibleFlow(e, t) &&
                      (!e.currency ||
                        e.currency === t.currency ||
                        e.available?.currency === t.currency),
                  )
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.date} {t.description} {money(t.amount, t.currency)}
                    </option>
                  ))}
              </select>
              <button>
                {l("Poveži bez knjiženja", "Link without posting")}
              </button>
            </form>
          </>
        )}
    </details>
  );
}
function BalanceReview({ reset }: { reset: () => void }) {
  const { d, money, save, l, date } = useApp();
  const postedReviews = (d.inbox?.events || []).filter(
    (e) =>
      /^sms:direct:posted$/i.test(e.source) &&
      !e.posted &&
      e.state === "review" &&
      ["debit", "card"].includes(e.type) &&
      e.amount &&
      e.currency &&
      !e.risk,
  );
  const checks = balanceChecks(d);
  const pending = pendingBalanceChecks(d, checks).filter(
    (p) =>
      p.event.time >
      (checks.find((c) => c.account.id === p.account.id)?.event.time ?? 0),
  );
  const unresolved = (d.inbox?.events || []).filter(
    (e) =>
      e.available &&
      !e.posted &&
      !e.risk &&
      (e.type === "balance" ||
        ["review", "unknown", "duplicate"].includes(e.state)) &&
      !balanceAccount(d, e),
  );
  if (
    !postedReviews.length &&
    !checks.length &&
    !pending.length &&
    !unresolved.length
  )
    return null;
  return (
    <section>
      {postedReviews.length > 0 && (
        <>
          <h2>{l("Poštanska štedionica · za potvrdu", "BPŠ · for review")}</h2>
          {postedReviews.slice(0, 5).map((e) => (
            <div key={e.id}>
              <strong>
                {e.merchant || l("Odliv sa računa", "Account debit")} ·{" "}
                {money(e.amount!, e.currency!)}
              </strong>
              <small>
                {date(e.date)} ·{" "}
                {d.accounts.find((a) => a.id === suggestedAccount(d, e))
                  ?.name || l("Izaberi račun", "Select account")}
              </small>
              {e.type === "debit" && (
                <small>
                  {l(
                    "Banka nije navela trgovca. Izaberi trošak ili prenos pre korekcije salda.",
                    "No merchant reported. Choose expense or transfer before adjusting the balance.",
                  )}
                </small>
              )}
              <button
                type="button"
                className="primary"
                onClick={() => {
                  reset();
                  requestAnimationFrame(() => {
                    const el = document.getElementById(
                      "receipt-" + e.id,
                    ) as HTMLDetailsElement | null;
                    if (el) {
                      el.open = true;
                      el.scrollIntoView({ block: "start" });
                    }
                  });
                }}
              >
                {l("Trošak ili prenos", "Expense or transfer")}
              </button>
            </div>
          ))}
        </>
      )}
      <h2>{l("Provera stanja", "Balance check")}</h2>
      {pending.map((p) => (
        <div key={p.event.id}>
          <h3>
            {p.account.name} ·{" "}
            {l("Čeka potvrdu transakcije", "Awaiting transaction confirmation")}
          </h3>
          <Line
            a={l("Saldo iz poruke banke", "Bank message balance")}
            b={money(p.bank, p.account.currency)}
          />
          <Line
            a={l("Evidentirano u Monetri", "Recorded in Monetra")}
            b={money(p.ledger, p.account.currency)}
          />
          <Line
            a={l("Razlika pre potvrde", "Difference before confirmation")}
            b={money(p.difference, p.account.currency)}
          />
          <AdjustReceipt
            event={p.event}
            account={p.account.id}
            bank={p.bank}
            ledger={p.ledger}
          />
          {p.event.type !== "balance" &&
            !postedReviews.some((e) => e.id === p.event.id) && (
              <button
                onClick={() => {
                  reset();
                  const el = document.getElementById(
                    "receipt-" + p.event.id,
                  ) as HTMLDetailsElement | null;
                  if (el) {
                    el.open = true;
                    requestAnimationFrame(() =>
                      el.scrollIntoView({ block: "start" }),
                    );
                  }
                }}
              >
                {l(
                  "Knjiži ili poveži transakciju",
                  "Post or match transaction",
                )}
              </button>
            )}
        </div>
      ))}
      {unresolved.slice(0, 10).map((e) => (
        <div key={e.id}>
          <p>
            {l(
              "Saldo banke za povezivanje sa računom",
              "Bank balance needs an account",
            )}
            : {money(e.available!.amount, e.available!.currency)}
          </p>
          <label>
            {e.source.startsWith("sms:")
              ? e.source.split(":").slice(2).join(":")
              : e.source}{" "}
            {e.last && "••" + e.last}
            <select
              value=""
              onChange={(ev) => {
                const id = ev.target.value;
                if (id)
                  void save((data) => {
                    const item = options(data).events.find(
                      (x) => x.id === e.id,
                    );
                    if (item && !item.posted) item.account = id;
                  });
              }}
            >
              <option value="">
                {l("Izaberi račun za poređenje", "Select account to compare")}
              </option>
              {d.accounts
                .filter(
                  (a) =>
                    !a.archived &&
                    a.currency === e.available!.currency &&
                    a.opened <= e.date &&
                    ["checking", "foreign", "wallet", "savings"].includes(
                      a.type,
                    ) &&
                    !incompatibleCard(d, e.last || "", a.id),
                )
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.currency}
                  </option>
                ))}
            </select>
          </label>
        </div>
      ))}
      {checks
        .filter((c) => !pending.some((p) => p.account.id === c.account.id))
        .map(({ account, event, bank, ledger, difference, alert, recent }) => {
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
                a={l("Stanje prema banci", "Bank balance")}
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
                  {alert && (
                    <AdjustReceipt
                      event={event}
                      account={account.id}
                      bank={bank}
                      ledger={ledger}
                    />
                  )}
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
        })}
    </section>
  );
}
export function Inbox({
  setup = false,
  receipt,
}: { setup?: boolean; receipt?: string } = {}) {
  const [saved, setSaved] = useState(false);
  const { d, save, s: preferences, l } = useApp(),
    b = d.inbox,
    [s, set] = useState(status),
    [filter, select] = useState("");
  useEffect(() => {
    if (!receipt || setup) return;
    select("");
    const entry = document.getElementById("receipt-" + receipt);
    if (entry instanceof HTMLDetailsElement) {
      entry.open = true;
      entry.scrollIntoView({ block: "start" });
      entry.querySelector("summary")?.focus({ preventScroll: true });
    }
  }, [receipt, setup, d.inbox?.events.length]);
  const [panel, choosePanel] = useState("");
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
  const confirmDiscard = (current:Status) =>
    !current.play || !current.queued || confirm(l(
      "U redu ima neobrađenih poruka. Isključivanje ili uklanjanje izvora trajno briše njegove poruke na čekanju. Nastaviti?",
      "Messages are still pending. Turning off or removing a source permanently removes its queued messages. Continue?",
    ));
  const config = (v: Partial<Status>) => {
    const previous=status();
    const n = { ...previous, ...v };
    if (previous.apps.some(x=>!n.apps.includes(x)) && !confirmDiscard(previous)) return;
    const configured = n.play
      ? bridge?.configurePlay?.(
          !!n.smsOn,
          !!n.pushOn,
          JSON.stringify(n.apps),
          n.days,
        )
      : bridge?.configure(n.on, JSON.stringify(n.apps), n.days);
    if (!configured)
      alert(
        l(
          "Proveri saglasnost, odgovarajuću Android dozvolu i izabrane izvore.",
          "Check consent, the relevant Android permission and selected sources.",
        ),
      );
    set(status());
  };

  const quick = !!s.play;
  const visible = (name: string) => !quick || panel === name;
  const choices = [
    ["sms", l("SMS banke", "Bank SMS"), s.smsOn && s.smsGranted],
    [
      "push",
      l("Obaveštenja banke", "Bank notifications"),
      s.pushOn && s.pushGranted && s.connected,
    ],
    [
      "alerts",
      l("Obaveštenja i razlike stanja", "Review and balance alerts"),
      s.alerts && s.notifications,
    ],
    [
      "links",
      l("Pravila knjiženja", "Posting rules"),
      !!b?.mappings.length || !!b?.auto,
    ],
  ] as const;
  return (
    <>
      {s.play && (!!s.queued || s.postingError || s.overdue) && (
        <section role={s.postingError || s.overdue ? "alert" : "status"}>
          <strong>{l("Poruke na čekanju", "Queued messages")} · {s.queued ?? "—"}</strong>
          {s.postingError && <p>{l("Obrada je prekinuta. Monetra će pokušati ponovo.", "Processing stopped. Monetra will retry.")}</p>}
          {s.overdue && <p>{l("Red je velik ili obrada kasni. Poruke su i dalje sačuvane. Proveri dozvole i skladište.", "Backlog or delay. Messages are retained. Check permissions and storage.")}</p>}
          {!!s.lastProcessed && <small>{l("Poslednja obrada", "Last processed")} · {shortTime(s.lastProcessed,l)}</small>}
        </section>
      )}
      {quick && (
        <section className="quickSetup">
          <p>
            {l(
              "Izaberi šta želiš da uključiš. Svaka dozvola je posebna. Možeš nastaviti bez njih i vratiti se kroz Profil.",
              "Choose what to enable. Permissions are separate. You can skip this and return through Profile.",
            )}
          </p>
          {choices.map(([id, label, on]) => (
            <button
              type="button"
              className="route"
              key={id}
              data-panel={id}
              aria-expanded={panel === id}
              onClick={() => {
                setSaved(false);
                choosePanel(panel === id ? "" : id);
              }}
            >
              {label}
              <span>
                {on ? l("Aktivno", "Active") : l("Podesi", "Set up")}{" "}
                {panel === id ? "−" : "+"}
              </span>
            </button>
          ))}
        </section>
      )}

      {visible("alerts") && bridge?.alerts && (
        <section>
          <h2>{l("Lokalna upozorenja", "Local alerts")}</h2>
          {bridge.enableReviewAlerts && (
            <button
              className="primary"
              onClick={() => bridge.enableReviewAlerts?.(preferences.lang)}
            >
              {l(
                "Uključi oba upozorenja i proveri Android dozvolu",
                "Enable both alerts and check Android permission",
              )}
            </button>
          )}
          <NoticePrivacy />
          {bridge.notificationSettings && (
            <button
              onClick={() => bridge.notificationSettings?.(preferences.lang)}
            >
              {l(
                "Android · grupe obaveštenja",
                "Android notification channels",
              )}
            </button>
          )}
          {bridge.testNotification && (
            <button onClick={() => bridge.testNotification?.(preferences.lang)}>
              {l("Pošalji probno obaveštenje", "Send test notification")}
            </button>
          )}
          {s.noticeState && (
            <small>
              {l("Poslednja isporuka", "Last delivery")}:{" "}
              {s.noticeState === "sent"
                ? l("Poslato Androidu", "Sent to Android")
                : s.noticeState === "blocked"
                  ? l(
                      "Blokirano Android dozvolom ili kanalom",
                      "Blocked by Android permission or channel",
                    )
                  : s.noticeState === "disabled"
                    ? l("Isključeno", "Disabled")
                    : l("Greška isporuke", "Delivery error")}{" "}
              {s.lastNotice ? shortTime(s.lastNotice, l) : ""}
            </small>
          )}
          {!!s.lastBalanceSignal && (
            <small>
              {l(
                "Poslednji prepoznat saldo u poruci",
                "Last recognized message balance",
              )}
              : {shortTime(s.lastBalanceSignal, l)}
            </small>
          )}
          <p>
            {l(
              "Upozorenje bez iznosa za moguću razliku stanja. Za pozadinsku proveru čuvamo zaštićeni sažetak povezanih RSD računa. Android može ograničiti pristup. Dozvole menjate u Podešavanjima aplikacije.",
              "Private prompts for possible discrepancies. Background checks keep a protected summary of linked RSD accounts. Android may restrict access. Review permissions in app settings.",
            )}
          </p>
          <small>
            {s.notifications
              ? l("Dozvoljeno", "Allowed")
              : l(
                  "Bez dozvole · proverite Android podešavanja",
                  "No permission · check Android Settings",
                )}{" "}
            ·{" "}
            {s.lastEvent
              ? shortTime(s.lastEvent, l)
              : l("Bez događaja", "No events")}
          </small>
          {(s.smsOn || s.pushOn) && bridge.debitAlerts && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={!!s.notifyDebit}
                  onChange={(ev) => {
                    const enabled = ev.target.checked;
                    bridge.debitAlerts?.(enabled, preferences.lang);
                    set({ ...s, notifyDebit: enabled });
                  }}
                />
                {l(
                  "Obavesti me o transakcijama za proveru",
                  "Notify me about transactions to review",
                )}
              </label>
              <small>
                {l(
                  "Za knjiženje proveri podatke u Monetri.",
                  "Check the details in Monetra before posting.",
                )}
              </small>
              {s.notifyDebit && !s.debitAllowed && (
                <button
                  onClick={() => bridge.debitAlerts?.(true, preferences.lang)}
                >
                  {l(
                    "Android blokira obaveštenja · proveri dozvolu",
                    "Notifications blocked · check Android permission",
                  )}
                </button>
              )}
            </>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              bridge.alerts?.(
                true,
                Number(new FormData(e.currentTarget).get("interval")),
                d.settings.lang,
              );
            }}
          >
            <label>
              {l("Razmak u minutima", "Minimum interval in minutes")}
              <input
                type="number"
                name="interval"
                defaultValue={s.interval || 60}
                min="5"
                max="1440"
                required
              />
            </label>
            <button>
              {l("Uključi ili ažuriraj upozorenja", "Enable or update alerts")}
            </button>
            {s.alerts && (
              <button
                type="button"
                onClick={() => bridge.alerts?.(false, 60, d.settings.lang)}
              >
                {l("Isključi upozorenja o stanju", "Disable balance alerts")}
              </button>
            )}
          </form>
        </section>
      )}
      {(!quick || (!!panel && panel !== "alerts")) && (
        <section>
          {!quick && (
            <h2>{l("Automatske transakcije", "Automatic transactions")}</h2>
          )}
          {bridge ? (
            <>
              {!quick && (
                <>
                  {" "}
                  <p>
                    {s.play
                      ? l(
                          "SMS i bankarski push se uključuju odvojeno. Obrađuju se samo buduće poruke izabranih pošiljalaca i odabrane bankarske aplikacije. Podaci ostaju na uređaju.",
                          "Enable SMS and bank push separately. Only future messages from selected senders and selected bank apps are processed. Data stays on-device.",
                        )
                      : l(
                          "Android dozvoljava pristup svim obaveštenjima. Monetra obrađuje samo odabrane izvore uz tvoju saglasnost. Izdvojeni podaci ostaju u lokalnoj bazi i kopijama.",
                          "Android allows access to all notifications. Monetra processes selected sources only with your consent. Extracted data remains in the local ledger and backups.",
                        )}
                  </p>
                </>
              )}
              {visible("sms") && (
                <>
                  {" "}
                  {s.play ? (
                    <>
                      <h3>{l("SMS transakcije", "SMS transactions")}</h3>
                      <p>
                        {!s.smsGranted
                          ? l("Nedostaje SMS dozvola", "SMS permission missing")
                          : !s.smsConsented
                            ? l("Potrebna je saglasnost", "Consent required")
                            : !s.apps.some((k) => k.startsWith("sms:direct:"))
                              ? l("Izaberi pošiljaoca", "Select a sender")
                              : s.smsOn
                                ? l(
                                    "SMS praćenje je uključeno",
                                    "SMS monitoring is on",
                                  )
                                : l(
                                    "Uključi SMS praćenje ispod",
                                    "Start SMS monitoring below",
                                  )}
                      </p>
                      {s.smsOn && (
                        <small>
                          {s.lastSms
                            ? l(
                                "Poslednji prihvaćen SMS · ",
                                "Last accepted SMS · ",
                              ) +
                              shortTime(s.lastSms, l)
                            : l(
                                "Još nema prihvaćenih poruka. Proveri naziv pošiljaoca.",
                                "No messages accepted yet. Check the sender name.",
                              )}
                        </small>
                      )}
                      {s.smsOn && typeof s.smsAccepted === "number" && (
                        <small>
                          {l(
                            "Lokalna dijagnostika od nadogradnje",
                            "On-device diagnostics since update",
                          )}
                          : {l("Prihvaćeno", "Accepted")} {s.smsAccepted} ·{" "}
                          {l("Filtrirano", "Filtered")} {s.smsFiltered || 0} ·{" "}
                          {l("Greške reda", "Capture errors")}{" "}
                          {s.smsErrors || 0}
                        </small>
                      )}
                      <button
                        onClick={() =>
                          bridge.settingsChannel?.("sms", preferences.lang)
                        }
                      >
                        {l(
                          "Saglasnost i SMS dozvola",
                          "Consent and SMS permission",
                        )}{" "}
                        · {s.smsGranted && s.smsConsented ? "✓" : "—"}
                      </button>
                      <small>
                        {l(
                          "Ne čita istoriju SMS-a. Ako Android ne ponudi dozvolu, proveri je u podešavanjima aplikacije; ne zaobilazi sistemsku zaštitu.",
                          "No SMS history access. If Android does not offer permission, check app settings; do not bypass system protection.",
                        )}
                      </small>
                    </>
                  ) : (
                    <button onClick={() => bridge.settings(preferences.lang)}>
                      {l("Android dozvola", "Android permission")} ·{" "}
                      {s.granted ? "✓" : "—"}
                    </button>
                  )}
                  {window.MonetraNative?.isPlay?.() && (
                    <button
                      onClick={() =>
                        window.MonetraNative?.privacy?.(preferences.lang)
                      }
                    >
                      {l("Politika privatnosti", "Privacy policy")}
                    </button>
                  )}
                  {s.play && (
                    <>
                      <p>
                        {l(
                          "Izaberi samo oznaku koju vidiš u porukama banke. Naziv ne potvrđuje identitet. Za Raiffeisen i NLB proveri prepoznate iznose ručno.",
                          "Choose only the sender shown in your bank messages. Names do not prove identity. Check Raiffeisen and NLB amounts manually.",
                        )}
                      </p>
                      {smsGroups.map(([bank, ...senders]) => {
                        const keys = senders.map((x) => "sms:direct:" + x);
                        const selected = keys.every((x) => s.apps.includes(x));
                        return (
                          <button
                            key={bank}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              config({
                                apps: selected
                                  ? s.apps.filter((x) => !keys.includes(x))
                                  : [...new Set([...s.apps, ...keys])],
                              })
                            }
                          >
                            {selected ? "✓ " : ""}
                            {bank}
                            <small>
                              {senders.join(" · ")}
                              {senders.includes("POSTED") ? " · posted" : ""}
                              {bank === "Yettel Bank" ? " · Yettel.Bank" : ""}
                            </small>
                          </button>
                        );
                      })}
                    </>
                  )}
                  {s.sms && (
                    <details open={!s.play}>
                      <summary>{l("Drugi pošiljalac", "Other sender")}</summary>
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
                        <h3>{l("SMS banke", "Bank SMS")}</h3>
                        <small>
                          {s.play
                            ? l(
                                "Unesi tačan naziv ili broj pošiljaoca novih SMS poruka svoje banke. Naziv nije dokaz identiteta banke.",
                                "Enter the exact name or number of your bank's new SMS sender. A sender label is not proof of identity.",
                              )
                            : l(
                              "Izaberi samo svoju banku. Unesi tačan naziv pošiljaoca iz obaveštenja aplikacije " +
                                (apps[s.sms] || s.sms) + ". Naziv ne potvrđuje identitet banke. Skriveni tekst se ne može obraditi.",
                              "Select your bank only. Enter the exact sender shown in " +
                                (apps[s.sms] || s.sms) + ". The name does not verify the bank. Hidden text cannot be read.",
                            )}
                        </small>
                        <label>
                          {l("Pošiljalac", "Sender")}
                          <input
                            name="sender"
                            maxLength={80}
                            required
                            placeholder={l("Naziv banke ili kratak broj", "Bank name or short code")}
                          />
                        </label>
                        <button>{l("Dodaj SMS pošiljaoca", "Add SMS sender")}</button>
                      </form>
                    </details>
                  )}
                  {s.play && (
                    <>
                      {" "}
                      <button
                        disabled={
                          !s.smsOn &&
                          (!s.smsGranted ||
                            !s.smsConsented ||
                            !s.apps.some((k) => k.startsWith("sms:direct:")))
                        }
                        onClick={() => {
                          if (s.smsOn) {
                            if (!confirmDiscard(status())) return;
                          bridge.withdrawChannel?.("sms");
                            set(status());
                          } else config({ smsOn: true });
                        }}
                      >
                        {s.smsOn
                          ? l("Zaustavi SMS", "Stop SMS")
                          : l("Uključi SMS", "Start SMS")}
                      </button>
                    </>
                  )}
                </>
              )}
              {visible("push") && (
                <>
                  {s.play && (
                    <>
                      {" "}
                      <h3>
                        {l(
                          "Bankarske push notifikacije",
                          "Bank push notifications",
                        )}
                      </h3>
                      <button
                        onClick={() =>
                          bridge.settingsChannel?.("push", preferences.lang)
                        }
                      >
                        {l(
                          "Saglasnost i pristup obaveštenjima",
                          "Consent and notification access",
                        )}{" "}
                        · {s.pushGranted && s.pushConsented ? "✓" : "—"}
                      </button>
                      <small>
                        {l(
                          "Izaberi pronađenu aplikaciju. Monetra sama čita iznos, trgovca i karticu iz podržanih obaveštenja.",
                          "Select a detected app. Monetra extracts the amount, merchant and card from supported notifications.",
                        )}
                      </small>
                    </>
                  )}
                  {s.play && (
                    <p>
                      {[
                        s.pushGranted
                          ? l(
                              "Android pristup odobren",
                              "Android access granted",
                            )
                          : l(
                              "Odobri pristup obaveštenjima",
                              "Grant notification access",
                            ),
                        !s.pushConsented
                          ? l(
                              "Potvrdi saglasnost u Monetri",
                              "Consent in Monetra",
                            )
                          : null,
                        !s.apps.some((k) => !!apps[k])
                          ? l("Izaberi aplikaciju banke", "Select a bank app")
                          : s.pushOn && !s.connected
                            ? l(
                                "Čeka se veza sa Androidom",
                                "Waiting for Android connection",
                              )
                            : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {s.play ? (
                    Object.keys(apps).length ? (
                      Object.entries(apps).map(([pkg, label]) => (
                        <button
                          key={pkg}
                          aria-pressed={s.apps.includes(pkg)}
                          onClick={() =>
                            config({
                              apps: s.apps.includes(pkg)
                                ? s.apps.filter((x) => x !== pkg)
                                : [...s.apps, pkg],
                            })
                          }
                        >
                          {s.apps.includes(pkg) ? "✓ " : ""}
                          {label}
                        </button>
                      ))
                    ) : (
                      <p>
                        {l(
                          "Nije pronađena podržana bankarska aplikacija.",
                          "No supported banking app found.",
                        )}
                      </p>
                    )
                  ) : (
                    <select
                      value=""
                      onChange={(ev) =>
                        config({ apps: [...s.apps, ev.target.value] })
                      }
                    >
                      <option value="" disabled>
                        {l("Dodaj aplikaciju banke", "Add bank app")}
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
                  )}
                  {s.play && (
                    <button
                      disabled={
                        !s.pushOn &&
                        (!s.pushGranted ||
                          !s.pushConsented ||
                          !s.apps.some((k) => !k.startsWith("sms:")))
                      }
                      onClick={() => {
                        if (s.pushOn) {
                          if (!confirmDiscard(status())) return;
                          bridge.withdrawChannel?.("push");
                          set(status());
                        } else config({ pushOn: true });
                      }}
                    >
                      {s.pushOn
                        ? l("Zaustavi push", "Stop push")
                        : l("Uključi push", "Start push")}
                    </button>
                  )}
                </>
              )}
              {s.apps
                .filter(
                  (k) =>
                    !quick ||
                    (panel === "sms" &&
                      k.startsWith("sms:") &&
                      !smsGroups.some(
                        ([, ...names]) =>
                          names.every((name) =>
                            s.apps.includes("sms:direct:" + name),
                          ) && names.some((name) => k === "sms:direct:" + name),
                      )) ||
                    (panel === "push" && !k.startsWith("sms:") && !apps[k]),
                )
                .map((k) => (
                  <button
                    key={k}
                    onClick={() =>
                      config({ apps: s.apps.filter((x) => x !== k) })
                    }
                  >
                    {sourceName(k)} ×
                  </button>
                ))}
              {(!quick || panel === "links") && (
                <>
                  <label>
                    {s.play ? l("Upozori ako obrada kasni (dana)", "Warn about pending messages after (days)") : l(
                      "Čuvaj poruke na čekanju (dana)",
                      "Keep pending messages (days)",
                    )}
                    <select
                      value={s.days}
                      onChange={(ev) => config({ days: +ev.target.value })}
                    >
                      {[1, 7, 30].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  {!s.play && (
                    <button
                      disabled={
                        !s.on &&
                        (!s.apps.length || !s.granted || s.consented === false)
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
                  )}
                </>
              )}
              {visible("links") && (
                <>
                  {" "}
                  <h3>{l("Pravila knjiženja", "Posting rules")}</h3>
                  <small>
                    {l(
                      "Veza sa računom ne uključuje praćenje. Za uplate bez broja kartice ostavi četiri cifre prazne.",
                      "Linking does not enable monitoring. Leave the card field blank for account deposits.",
                    )}
                  </small>
                  <p>
                    {l(
                      "Kod prve kupovine proveri predloženi račun i izaberi da zapamtiš vezu. Sledeće pouzdane kupovine mogu se knjižiti i u pozadini, kada Android dozvoli obradu.",
                      "Review the suggested account on your first purchase and save the link. Future reliable purchases can also be posted in the background when Android permits processing.",
                    )}
                  </p>
                  <form
                    onChange={() => setSaved(false)}
                    onSubmit={(ev) => {
                      ev.preventDefault();
                      const f = new FormData(ev.currentTarget);
                      void save((data) => {
                        const box = options(data);
                        box.auto = f.has("auto");
                        box.autoAccount = f.has("autoAccount");
                        box.threshold = Number(f.get("score"));
                        if (f.get("source")) {
                          const source = String(f.get("source")),
                            last = String(f.get("last")),
                            account = String(f.get("account"));
                          if (account && incompatibleCard(data, last, account))
                            throw Error(
                              l(
                                "Četiri cifre pripadaju drugom računu. Proverite kartice ili potvrdite ručno.",
                                "Card ending already belongs to a different account. Check cards or review manually.",
                              ),
                            );
                          box.mappings = box.mappings.filter(
                            (m) =>
                              !sameBankSource(m.source, source) ||
                              m.last !== last,
                          );
                          if (account)
                            box.mappings.push({ source, last, account });
                        }
                      }).then((ok) => setSaved(!!ok));
                    }}
                  >
                    <label>
                      <input
                        type="checkbox"
                        name="auto"
                        defaultChecked={b?.auto}
                      />
                      {l(
                        "Automatski knjiži pouzdane kupovine",
                        "Automatically post reliable purchases",
                      )}
                    </label>
                    <label>
                      <input type="checkbox" name="autoAccount" defaultChecked={b?.autoAccount ?? false} />
                      {l("Automatski knjiži potvrđene prilive i odlive", "Automatically post verified account credits and debits")}
                    </label>
                    <small>{l(
                      "Samo za jedan bankovni račun povezan bez broja kartice. Iznos mora da objasni promenu stanja. Moguće prenose proveravaš ručno.",
                      "Requires a single bank account linked without a card number. The amount must match the balance change. Review possible transfers manually.",
                    )}</small>
                    <details open>
                      <summary>
                        {l(
                          "Ručno povezivanje i prag pouzdanosti",
                          "Manual links and confidence threshold",
                        )}
                      </summary>
                      <label>
                        {l("Prag pouzdanosti", "Confidence threshold")}
                        <select name="score" defaultValue={b?.threshold || 100}>
                          <option>100</option>
                          <option>80</option>
                        </select>
                      </label>
                      <select name="source">
                        <option value="">{l("Izvor za povezivanje", "Source to link")}</option>
                        {[
                          ...new Set([
                            ...s.apps,
                            ...smsGroups.map((g) => "sms:direct:" + g[1]),
                            ...(b?.mappings || []).map((m) => m.source),
                            ...(b?.events || [])
                              .map((e) => e.source)
                              .filter((x) => x !== "statement"),
                            ...Object.keys(apps),
                          ]),
                        ].map((k) => (
                          <option key={k} value={k}>
                            {sourceName(k)}
                          </option>
                        ))}
                      </select>
                      <input
                        name="last"
                        maxLength={4}
                        pattern="[0-9]{4}"
                        placeholder={l("Poslednje 4 ili prazno za poruke bez broja", "Last 4 or leave blank if not provided")}
                      />
                      <select name="account">
                        <option value="">{l("Ukloni vezu", "Remove link")}</option>
                        {d.accounts
                          .filter((a) => !a.archived && a.type !== "cash")
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </select>
                    </details>
                    <button>{l("Sačuvaj podešavanja", "Save settings")}</button>
                  </form>
                  {saved && (
                    <p role="status">
                      {l("Pravila su sačuvana", "Rules saved")}
                    </p>
                  )}
                  {b?.mappings.map((m) => (
                    <p key={m.source + m.last}>
                      {sourceName(m.source)} · {m.last} →{" "}
                      {d.accounts.find((a) => a.id === m.account)?.name}
                    </p>
                  ))}
                </>
              )}
            </>
          ) : (
            <small>{l("Praćenje obaveštenja zahteva Android aplikaciju.", "Notification monitoring requires Android.")}</small>
          )}
          {!setup && visible("links") && <MerchantRules />}
        </section>
      )}
      {!setup && (
        <>
          {" "}
          <BalanceReview reset={() => select("")} />{" "}
          <section>
            {!s.play && <Statements />}
            <h2>{l("Pregled događaja", "Event history")}</h2>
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
                <option key={k} value={k}>
                  {l(
                    eventStates[k as Evidence["state"]][0],
                    eventStates[k as Evidence["state"]][1],
                  )}
                </option>
              ))}
            </select>
            {b?.events.map((e) => (
              <div hidden={!!filter && filter !== e.state} key={e.id}>
                <Review key={e.id + "-" + (e.account || "")} e={e} />
              </div>
            ))}
            <button
              onClick={async () => {
                if (
                  confirm(
                    l("Obrisati red i sve događaje, uključujući veze sa izvodima? Knjiženja ostaju.",
                      "Clear the queue and all events, including statement links? Posted entries are kept."),
                  ) &&
                  (await save((data) => {
                    options(data).events = [];
                  }))
                )
                  bridge?.ack("*");
              }}
            >
              {l("Obriši događaje", "Clear events")}
            </button>
          </section>
        </>
      )}
    </>
  );
}

export function NoticePrivacy() {
  const { l, s } = useApp();
  if (!bridge?.setPreviewMode || !bridge.previewMode) return null;
  return (
    <label>
      {l("Privatnost Android obaveštenja", "Android notification privacy")}
      <select name="noticePrivacy" defaultValue={bridge.previewMode()}
        onChange={(e) => bridge.setPreviewMode?.(e.target.value, s.lang)}>
        <option value="private">{l("Sakrij sve detalje", "Hide all details")}</option>
        <option value="kind">{l("Prikaži vrstu bez iznosa", "Show type only")}</option>
        <option value="amount">{l("Prikaži vrstu i iznos", "Show type and amount")}</option>
      </select>
      <small>
        {l(
          "Samo za prepoznate RSD poruke. Pregled može biti vidljiv drugim aplikacijama sa pristupom obaveštenjima. Grupe podešavaš nezavisno u Androidu.",
          "Recognized RSD receipts only. Other apps with notification access may see previews. Manage each group separately in Android.",
        )}
      </small>
    </label>
  );
}

function MerchantRules() {
  const { d, l, save } = useApp();
  const rules = d.inbox?.rules || [];
  const [editing, edit] = useState<number | null>(null);
  const [message, notify] = useState("");
  return (
    <details className="merchantRules">
      <summary>{l("Pravila za trgovce", "Merchant rules")} · {rules.length}</summary>
      <p>{l(
        "Pravila važe za sledeće poruke. Ćirilični i latinični zapis istog naziva dele pravilo. Ranije transakcije ostaju sačuvane.",
        "Rules apply to future messages. Serbian Cyrillic and Latin spellings share a rule. Previous entries are kept.",
      )}</p>
      {Array.from({ length: rules.length + 1 }, (_, i) => {
        const rule = rules[i];
        return <details key={JSON.stringify([i, rule])} open={editing === i}
          onToggle={(ev) => {
            if (ev.currentTarget.open) edit(i);
            else edit((active) => active === i ? null : active);
          }}>
          <summary>{rule ? rule.alias + " → " + rule.merchant : l("Dodaj pravilo", "Add rule")}</summary>
          {editing === i && <form onChange={() => notify("")} onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const f = new FormData(form);
            const alias = String(f.get("alias") || "").trim();
            const merchant = String(f.get("merchant") || "").trim();
            const category = String(f.get("category") || "");
            const ok = await save((data) => {
              const list = options(data).rules;
              if (!alias || !merchant || list.some((r, n) =>
                i !== n && merchantKey(r.alias) === merchantKey(alias)))
                throw Error(l("Proveri naziv i postojeća pravila.", "Check the name and existing rules."));
              if (!data.cats.some((c) => c.id === category && !c.archived && c.type === "out"))
                throw Error(l("Izaberi kategoriju rashoda.", "Select an expense category."));
              list[i] = {alias, merchant, category};
            }, notify);
            if (ok) {
              form.reset();
              edit(null);
              notify(l("Pravilo je sačuvano.", "Rule saved."));
            }
          }}>
            <label>{l("Naziv u poruci", "Name in message")}
              <input required maxLength={120} name="alias" defaultValue={rule?.alias} />
            </label>
            <label>{l("Prikaži kao", "Display as")}
              <input required maxLength={80} name="merchant" defaultValue={rule?.merchant} />
            </label>
            <label>{l("Kategorija", "Category")}
              <select required name="category" defaultValue={rule?.category || ""}>
                <option value="">{l("Izaberi kategoriju", "Choose a category")}</option>
                {categories(d,"out",false,rule?.category)}
              </select>
            </label>
            <button type="submit">{l("Sačuvaj pravilo", "Save rule")}</button>
            {rule && <button type="button" onClick={async () => {
              if (!confirm(l("Obrisati pravilo za ", "Delete rule for ") + rule.alias + "?")) return;
              if (await save((data) => { options(data).rules.splice(i,1); }, notify)) {
                edit(null);
                notify(l("Pravilo je obrisano.", "Rule deleted."));
              }
            }}>{l("Obriši pravilo", "Delete rule")}</button>}
          </form>}
        </details>;
      })}
      <p role="status">{message}</p>
    </details>
  );
}
