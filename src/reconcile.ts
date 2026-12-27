import { bankText, textKey } from "./serbian";
import { amount, sameBankSource, yettelSource } from "./detect";
import { uid, currencies, type Data, type Evidence } from "./model";
import { accountBalance } from "./ledger";
import { today } from "./finance";

// Require one explicitly labelled amount and its own currency, never the purchase currency.
export function readAvailable(text: string) {
  const s = bankText(text);
  const labels = [
    ...s.matchAll(
      /\b(?:(?:trenutno|novo|preostalo)\s+)?(?:raspolo[žz]ivo(?:\s+stanje)?|raspolo[žz]iva\s+sredstva|stanje(?:\s+na\s+ra[čc]unu)?|(?:available\s+)?balance)\b/gi,
    ),
  ];
  if (labels.length !== 1) return;
  const part = s.slice(labels[0].index! + labels[0][0].length);
  const match = part.match(
    /^\s*(?:je\s*)?[:=]?\s*(?:(RSD|DINARA|DIN|EUR|USD|CHF|GBP|€|£)\s*)?([+-]?)\s*(\d+(?:[.,]\d+)*)\s*(RSD|DINARA|DIN|EUR|USD|CHF|GBP|€|£)?[.!]?\s*$/i,
  );
  if (!match || !!match[1] === !!match[4]) return;
  const code = (match[1] || match[4]).toUpperCase();
  const currency = currencies.find(
    (c) =>
      c ===
      (["DIN", "DINARA"].includes(code)
        ? "RSD"
        : code === "€"
          ? "EUR"
          : code === "£"
            ? "GBP"
            : code),
  );
  const n = /^0(?:[.,]0{1,2})?$/.test(match[3]) ? 0 : amount(match[3]);
  if (!currency || n === undefined) return;
  return { currency, amount: match[2] === "-" && n ? -n : n };
}

export function balanceChecks(d: Data) {
  const accounts = new Map(d.accounts.map((a) => [a.id, a]));
  const latest = new Map<string, Evidence>();
  const postedAt = new Map<string, number>();
  for (const e of d.inbox?.events || []) {
    if (e.source === "statement") continue;
    if (e.posted)
      postedAt.set(
        e.posted,
        Math.min(e.time, postedAt.get(e.posted) ?? Infinity),
      );
    if (
      !e.available ||
      !e.account ||
      (!e.last &&
        e.type !== "balance" &&
        !["confirmed", "matched"].includes(e.state)) ||
      accounts.get(e.account)?.currency !== e.available.currency ||
      e.risk ||
      e.date > today() ||
      (!e.posted &&
        e.type !== "balance" &&
        !accounts
          .get(e.account)
          ?.checks?.some((c) => c.action === "adjust" && c.event === e.id)) ||
      ["failed", "pending", "duplicate"].includes(e.type)
    )
      continue;
    const previous = latest.get(e.account);
    if (!previous || previous.time < e.time) latest.set(e.account, e);
  }
  return d.accounts.flatMap((account) => {
    const event = latest.get(account.id);
    if (
      !event?.available ||
      account.archived ||
      !["checking", "savings", "foreign", "wallet"].includes(account.type) ||
      account.opened > event.date ||
      account.currency !== event.available.currency
    )
      return [];
    const transactions = d.transactions.filter(
      (t) =>
        (t.account === account.id || t.transfer?.to === account.id) &&
        (t.date < event.date ||
          (t.date === event.date &&
            (postedAt.get(t.id) ?? t.created) <= event.time)),
    );
    // Investment movements have no time of day. A same-day comparison would be ambiguous.
    if (
      d.assets.some(
        (x) =>
          (x.account === account.id && x.date === event.date) ||
          x.sales.some(
            (y) => y.account === account.id && y.date === event.date,
          ),
      )
    )
      return [];
    const ledger = accountBalance(
      { ...d, transactions },
      {
        ...account,
        checks: account.checks?.filter(
          (c) => c.at <= event.time || c.event === event.id,
        ),
      },
      event.date,
    );
    const difference = event.available.amount - ledger;
    if (!Number.isSafeInteger(difference)) return [];
    return [
      {
        account,
        event,
        bank: event.available.amount,
        ledger,
        difference,
        alert:
          Math.abs(difference) > (account.tolerance || 0) &&
          event.available.reviewedDifference !== difference,
        recent: transactions
          .sort((x, y) => y.date.localeCompare(x.date) || y.created - x.created)
          .slice(0, 10),
      },
    ];
  });
}

/** Resolve a reported balance for display, not for automatic posting. Explicit source/card
 * links take priority; a unique account for the verified bank and currency is a suggestion. */
export function balanceAccount(d: Data, e: Evidence) {
  if (!e.available || e.risk) return;
  const eligible = d.accounts.filter(
    (a) =>
      !a.archived &&
      ["checking", "savings", "foreign", "wallet"].includes(a.type) &&
      a.currency === e.available!.currency &&
      a.opened <= e.date,
  );
  if (e.account) return eligible.find((a) => a.id === e.account);
  const links = (d.inbox?.mappings || []).filter((m) =>
    sameBankSource(m.source, e.source),
  );
  const exact = links.filter((m) => m.last === (e.last || ""));
  const unique = (ids: string[]) => {
    const matches = eligible.filter((a) => ids.includes(a.id));
    return matches.length === 1 ? matches[0] : undefined;
  };
  if (exact.length) {
    const candidate = unique(exact.map((m) => m.account));
    if (
      e.last &&
      d.cards?.some((c) => c.last === e.last && c.account !== candidate?.id)
    )
      return;
    return candidate;
  }
  if (e.last) {
    const cards = d.cards?.filter((c) => c.last === e.last) || [];
    if (cards.length)
      return cards.length === 1 ? unique([cards[0].account]) : undefined;
    if (links.length) return;
    return namedBankAccount(d, e.source, e.available.currency, e.date);
  }
  const linked = unique(links.map((m) => m.account));
  if (linked) return linked;
  if (links.length) return;
  return namedBankAccount(d, e.source, e.available.currency, e.date);
}

export function namedBankAccount(
  d: Data,
  source: string,
  currency: Data["accounts"][number]["currency"],
  date: string,
) {
  const norm = (v: string) =>
    textKey(v)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const bank =
    yettelSource(source) || source === "rs.yettelbank.app"
      ? [
          "yettel",
          "yettelbank",
          "yettelbanka",
          "jetel",
          "jetelbank",
          "jetelbanka",
          "yetteltekuci",
          "yettelrsd",
          "yettelbankrsd",
        ]
      : /^sms:direct:(?:posted|postanska)$/i.test(source) ||
          source === "rs.asseco.android.ae.bps"
        ? [
            "postanska",
            "postanskastedionica",
            "stedionica",
            "postanskarsd",
            "postanskastedionicarsd",
            "bps",
            "bankapostanskastedionica",
          ]
        : [];
  const candidates = d.accounts.filter(
    (a) =>
      !a.archived &&
      ["checking", "savings", "foreign", "wallet"].includes(a.type) &&
      a.currency === currency &&
      a.opened <= date &&
      (bank.includes(norm(a.institution || "")) || bank.includes(norm(a.name))),
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}

/** A reported balance is provisional until the owner chooses how to resolve it. */
export function pendingBalanceChecks(d: Data, done = balanceChecks(d)) {
  const postedAt = new Map<string, number>();
  for (const e of d.inbox?.events || [])
    if (e.posted && e.source !== "statement")
      postedAt.set(e.posted, Math.min(e.time, postedAt.get(e.posted) ?? Infinity));
  const latest = new Map<
    string,
    { event: Evidence; account: Data["accounts"][number] }
  >();
  for (const e of d.inbox?.events || []) {
    if (
      e.posted ||
      !e.available ||
      e.risk ||
      e.date > today() ||
      ["failed", "pending"].includes(e.type) ||
      e.source === "statement"
    )
      continue;
    if (
      !["review", "duplicate", "unknown"].includes(e.state) &&
      e.type !== "balance"
    )
      continue;
    const account = balanceAccount(d, e);
    if (
      !account ||
      e.time <=
        Math.max(
          latestCheck(account)?.at ?? 0,
          done.find((c) => c.account.id === account.id)?.event.time ?? 0,
        )
    )
      continue;
    if ((latest.get(account.id)?.event.time ?? -1) < e.time)
      latest.set(account.id, { event: e, account });
  }
  return [...latest.values()].map(({ event, account }) => {
    const ledger = accountBalance(
      {
        ...d,
        transactions: d.transactions.filter(
          (t) =>
            t.date < event.date ||
            (t.date === event.date &&
              (postedAt.get(t.id) ?? t.created) <= event.time),
        ),
      },
      account,
      event.date,
    );
    const bank = event.available!.amount;
    return { event, account, bank, ledger, difference: bank - ledger };
  });
}

export function confirmDifference(
  d: Data,
  id: string,
  accountId: string,
  bank: number,
  ledger: number,
  reason: string,
) {
  const checked = balanceChecks(d);
  const current = [...pendingBalanceChecks(d, checked), ...checked].find(
    (x) => x.account.id === accountId && x.event.id === id,
  );
  const entry = d.inbox?.events.find((x) => x.id === id);
  if (
    !current ||
    !entry ||
    !reason.trim() ||
    current.bank !== bank ||
    current.ledger !== ledger ||
    bank === ledger ||
    ("alert" in current && !current.alert) ||
    d.inbox?.events.some(
      (other) =>
        other.time > entry.time &&
        other.available &&
        balanceAccount(d, other)?.id === accountId,
    ) ||
    current.account.checks?.some((c) => c.action !== "reverted" && c.at >= entry.time) ||
    (!entry.posted && (entry.related || entry.state === "duplicate")) ||
    d.assets.some(
      (x) =>
        (x.account === accountId && x.date === entry.date) ||
        x.sales.some((y) => y.account === accountId && y.date === entry.date),
    )
  )
    throw Error("Ponovi proveru stanja / Refresh balance check");
  (current.account.checks ??= []).push({
    id: uid(),
    event: id,
    date: entry.date,
    at: Date.now(),
    bank,
    ledger,
    reason: reason.trim(),
    action: "adjust",
  });
  if (!entry.posted) {
    entry.account = accountId;
    entry.state = "confirmed";
  }
}

type Account = Data["accounts"][number];
export function latestCheck(a: Account) {
  return a.checks?.filter((c) => c.action !== "reverted").at(-1);
}
// Undo a mistaken correction at its original date. Keep the historical entry
// and its reason, without a second payment or a fictitious bank observation.
export function undoCorrection(d: Data, account: string, check: string) {
  const a = d.accounts.find((x) => x.id === account && !x.archived);
  const c = a && latestCheck(a);
  if (!a || !c || c.action !== "adjust" || c.id !== check ||
      !Number.isSafeInteger(accountBalance(d, a) - (c.bank - c.ledger)))
    throw Error("Provera je promenjena / Balance check changed");
  c.action = "reverted";
  c.revertedAt = Date.now();
  const e = c.event && d.inbox?.events.find((x) => x.id === c.event);
  if (e && e.account === account && !e.posted && e.state === "confirmed")
    e.state = "review";
}
