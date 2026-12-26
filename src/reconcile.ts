import { amount } from "./detect";
import { currencies, type Data, type Evidence } from "./model";
import { accountBalance } from "./ledger";
import { today } from "./finance";

// Require one explicitly labelled amount and its own currency, never the purchase currency.
export function readAvailable(text: string) {
  const s = text.normalize("NFKC").replace(/−/g, "-");
  const labels = [
    ...s.matchAll(
      /\b(?:(?:trenutno|novo|preostalo)\s+)?(?:raspolo[žz]ivo(?:\s+stanje)?|raspolo[žz]iva\s+sredstva|stanje(?:\s+na\s+ra[čc]unu)?|(?:available\s+)?balance)\b/gi,
    ),
  ];
  if (labels.length !== 1) return;
  const part = s.slice(labels[0].index! + labels[0][0].length);
  const match = part.match(
    /^\s*(?:je\s*)?[:=]?\s*(?:(RSD|DIN|EUR|USD|CHF|GBP|€|£)\s*)?([+-]?)\s*(\d+(?:[.,]\d+)*)\s*(RSD|DIN|EUR|USD|CHF|GBP|€|£)?[.!]?\s*$/i,
  );
  if (!match || !!match[1] === !!match[4]) return;
  const code = (match[1] || match[4]).toUpperCase();
  const currency = currencies.find(
    (c) =>
      c ===
      (code === "DIN"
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
      (!e.last && !["confirmed", "matched"].includes(e.state)) ||
      accounts.get(e.account)?.currency !== e.available.currency ||
      e.risk ||
      e.date > today() ||
      (!e.posted && e.type !== "balance") ||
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
