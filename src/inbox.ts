import { bankText, merchantKey, textKey } from "./serbian";
import { readAvailable, balanceAccount } from "./reconcile";
import {
  receiptText,
  bankChannel,
  merchantCategory,
  canonical,
  detect,
  sameBankSource,
  type Raw,
} from "./detect";
import { type Data, type Evidence, type Tx, uid } from "./model";
import { accountBalance, snapshot } from "./ledger";
import { today, days } from "./finance";
export function options(d: Data): NonNullable<Data["inbox"]> {
  return (d.inbox ??= {
    events: [],
    rules: [],
    mappings: [],
    auto: false,
    threshold: 100,
  });
}

export function classify(d: Data, e: Evidence) {
  const box = options(d);
  const original = merchantKey(e.original || e.merchant);
  const key = merchantKey(e.merchant);
  let rules = box.rules.filter((r) => merchantKey(r.alias) === original);
  if (!rules.length)
    rules = box.rules.filter((r) => merchantKey(r.alias) === key);
  // Old backups may contain two spellings with conflicting rules.
  if (
    rules.some(
      (r) =>
        r.category !== rules[0].category ||
        merchantKey(r.merchant) !== merchantKey(rules[0].merchant),
    )
  )
    return;
  const rule = rules[0];
  if (rule) {
    e.merchant = rule.merchant;
    return rule.category;
  }
  if (!e.merchant) return;
  const past = new Set(
    d.transactions
      .filter((t) => t.type === "out" && merchantKey(t.description) === key)
      .map((t) => t.category),
  );
  if (past.size === 1) return [...past][0] || undefined;
  if (past.size > 1) return;
  const name = merchantCategory(e.merchant);
  if (!name) return;
  const candidates = d.cats.filter(
    (c) =>
      !c.archived &&
      c.type === "out" &&
      textKey(c.name) === textKey(name) &&
      (!c.parent ||
        textKey(d.cats.find((p) => p.id === c.parent)?.name || "") !==
          "putovanja"),
  );
  return candidates.length === 1 ? candidates[0].id : undefined;
}
export function compatibleFlow(e: Evidence, t: Tx) {
  if (e.type === "deposit")
    return (
      t.type === "in" ||
      (t.type === "move" &&
        !!t.transfer &&
        (!e.account || t.transfer.to === e.account) &&
        t.transfer.received === e.amount)
    );
  if (["debit", "card", "completed", "withdrawal", "fee"].includes(e.type))
    return t.type !== "in" && (!e.account || e.account === t.account);
  return true;
}
export function transferPair(d: Data, e: Evidence) {
  const account = (x: Evidence) => x.account || balanceAccount(d, x)?.id;
  const valid = (x: Evidence) =>
    !!x.amount &&
    !!account(x) &&
    !x.posted &&
    !x.risk &&
    x.state === "review" &&
    x.date <= today() &&
    d.accounts.some(
      (a) =>
        a.id === account(x) &&
        !a.archived &&
        a.currency === x.currency &&
        a.opened <= x.date,
    );
  if (!["debit", "deposit"].includes(e.type) || !valid(e)) return;
  const matches = (x: Evidence) =>
    d.inbox?.events.filter(
      (y) =>
        y.type === (x.type === "debit" ? "deposit" : "debit") &&
        x.date === y.date &&
        x.currency === y.currency &&
        x.amount === y.amount &&
        account(x) !== account(y) &&
        Math.abs(x.time - y.time) <= 600000 &&
        valid(y),
    ) || [];
  const all = matches(e);
  if (all.length !== 1 || matches(all[0]).length !== 1) return;
  const [from, to] = e.type === "debit" ? [e, all[0]] : [all[0], e];
  if (
    d.transactions.some(
      (t) =>
        t.date === from.date &&
        t.currency === from.currency &&
        t.amount === from.amount &&
        (t.account === account(from) || t.account === account(to)),
    )
  )
    return;
  return { from, to, source: account(from)!, destination: account(to)! };
}
export function confirmPair(d: Data, id: string, other: string) {
  const event = d.inbox?.events.find((x) => x.id === id);
  const pair = event && transferPair(d, event);
  if (!pair || ![pair.from.id, pair.to.id].includes(other) || id === other)
    throw Error("Proveri stavke / Review entries");
  const { from, to } = pair;
  const tx: Tx = {
    id: uid(),
    date: from.date,
    created: from.time,
    account: pair.source,
    type: "move",
    currency: from.currency!,
    amount: from.amount!,
    transfer: { to: pair.destination, received: from.amount! },
    category: null,
    method: 3,
    notes: "",
    tags: "",
    description:
      d.settings.lang === "sr" ? "Prenos između računa" : "Account transfer",
    auto: null,
    fx: snapshot(d, from.date),
  };
  d.transactions.push(tx);
  for (const x of [from, to]) {
    attachBalance(d, x, tx);
    x.posted = tx.id;
    x.state = "confirmed";
  }
}
export function book(d: Data, e: Evidence, t: Tx, automatic = false) {
  if (e.posted || ["failed", "pending", "balance"].includes(e.type))
    throw Error("Status");
  if (
    ["withdrawal", "transfer", "cardTransfer", "repayment"].includes(e.type) &&
    t.type !== "move"
  )
    throw Error("Prenos / Transfer");
  d.transactions.push(t);
  for (const other of options(d).events) {
    if (
      other.id !== e.id &&
      !other.posted &&
      ["review", "unknown"].includes(other.state) &&
      compatibleFlow(other, t) &&
      other.amount === t.amount &&
      other.currency === t.currency &&
      Math.abs(days(other.date, t.date)) <= 5 &&
      (!other.account ||
        other.account === t.account ||
        other.account === t.transfer?.to)
    ) {
      other.related = t.id;
      if (!["refund", "reversal"].includes(other.type))
        other.state = "duplicate";
    }
  }
  attachBalance(d, e, t);
  e.posted = t.id;
  e.state = automatic ? "automatic" : "confirmed";
}
/** The bank reports the credited account on deposits, not the transfer source. */
export function attachBalance(d: Data, e: Evidence, t: Tx) {
  if (!e.available) return;
  const target =
    e.type === "deposit"
      ? t.type === "move"
        ? t.transfer?.to
        : t.type === "in"
          ? t.account
          : undefined
      : [
            "card",
            "completed",
            "debit",
            "withdrawal",
            "transfer",
            "cardTransfer",
            "repayment",
          ].includes(e.type) && t.type !== "in"
        ? t.account
        : undefined;
  const account = d.accounts.find(
    (a) =>
      a.id === target && !a.archived && a.currency === e.available?.currency,
  );
  if (!account || (e.account && e.account !== account.id)) {
    delete e.account;
    return;
  }
  e.account = account.id;
}
/** A sender mapping must not silently contradict a saved card.
 * Last-four collisions are insufficient evidence, even across issuers. */
export function incompatibleCard(d: Data, last: string, account: string) {
  return (
    !!last && !!d.cards?.some((c) => c.last === last && c.account !== account)
  );
}
export function ingest(d: Data, r: Raw, statementAccount?: string) {
  r = { ...r, text: bankText(r.text) };
  const sms = r.source.startsWith("sms:");
  if (
    !statementAccount &&
    /\b(?:otp|pin|kod|code|password|passcode|lozinka|token|cvv|cvc|jednokratn\w*|šifra|sifra|verifikacioni|aktivacioni|3ds|autentifikacij\w*)\b/i.test(
      r.text.normalize("NFD").replace(/\p{M}/gu, ""),
    )
  )
    return;
  const b = options(d);
  if (b.events.some((e) => e.id === r.id)) return;
  const e: Evidence = { ...detect(r), state: "review" };
  if (!statementAccount && !e.risk && !["failed", "pending"].includes(e.type))
    e.available ??= readAvailable(receiptText(r.source, r.text));
  const bank = bankChannel(r.source);
  // A confirmed card link can serve both explicitly enabled channels of the
  // same bank. Never infer the account from a name, amount or loose suffix.
  const links = b.mappings.filter(
    (m) =>
      m.last === (e.last || "") &&
      (sameBankSource(m.source, r.source) ||
        (!!bank && !!e.last && bankChannel(m.source) === bank)),
  );
  const mapping =
    links.length &&
    new Set(links.map((m) => (m.source.startsWith("sms:") ? "sms" : "push")))
      .size === links.length &&
    new Set(links.map((m) => m.account)).size === 1 &&
    !incompatibleCard(d, links[0].last, links[0].account)
      ? links[0]
      : undefined;
  e.account = statementAccount || mapping?.account;
  // Domestic shorthand is inferred only for a linked RSD card and an explicit amount.
  if (
    (sms || bank === "yettel") &&
    mapping &&
    e.last &&
    !e.currency &&
    e.amount &&
    e.type === "card" &&
    d.accounts.some(
      (x) => x.id === mapping.account && !x.archived && x.currency === "RSD",
    ) &&
    /\bkarticom\b.*\biznos(?:u)?\s*(?:od\s+)?[:=]?\s*\d/i.test(r.text) &&
    merchantCategory(e.merchant) &&
    !/[$€£]|\b(?:USD|GBP|EUR|CHF|HUF|BAM|TRY|CAD|AUD|JPY|CNY|PLN|RON|HRK)\b/i.test(
      r.text,
    )
  ) {
    e.currency = "RSD";
    e.score += 20;
  }
  e.category =
    e.type === "fee"
      ? d.cats.find(
          (c) =>
            !c.archived &&
            c.type === "out" &&
            textKey(c.name) === "bankarske naknade",
        )?.id
      : classify(d, e);
  const a = d.accounts.find(
    (x) =>
      x.id === e.account &&
      !x.archived &&
      x.currency === e.currency &&
      x.opened <= e.date,
  );
  // Prevent a generic template with an unreadable balance or promotional
  // context from being trusted merely because its merchant was recognized.
  if (
    !statementAccount &&
    ["card", "completed"].includes(e.type) &&
    ((bank &&
      /raspolo[žz]iv|\bstanje\b|\bbalance\b/i.test(r.text) &&
      !e.available) ||
      /\b(?:ponuda|akcija|popust|nagrad\w*|bonus|promo\w*|primer|testna|probna|potvrdi|sumnjiv\w*|cashback|offer|reward|discount|preporuk\w*)\b/i.test(
        r.text,
      ))
  )
    e.risk = true;
  // Require a second, distinct receipt with an exact balance step.
  const previous = b.events
    .filter((x) => x.account === e.account && x.available && x.time < e.time)
    .sort((a, b) => b.time - a.time)[0];
  const separate = !!(
    a &&
    e.type === "card" &&
    e.amount &&
    e.available &&
    previous?.posted &&
    previous.type === "card" &&
    previous.last === e.last &&
    e.last &&
    (previous.source === e.source ||
      (!!bank && bankChannel(previous.source) === bank)) &&
    merchantKey(previous.merchant) === merchantKey(e.merchant) &&
    previous.amount === e.amount &&
    previous.available &&
    previous.available.currency === e.currency &&
    e.available.currency === e.currency &&
    previous.available.amount - e.amount === e.available.amount &&
    (!e.ref || previous.ref !== e.ref) &&
    !b.events.some((x) => x.account === e.account && x.time >= e.time)
  );
  const duplicate =
    bank && e.account && e.amount && e.available
      ? b.events.find(
          (x) =>
            x.posted &&
            x.account === e.account &&
            bankChannel(x.source) === bank &&
            x.amount === e.amount &&
            x.currency === e.currency &&
            (x.type === "deposit") === (e.type === "deposit") &&
            x.available?.currency === e.available?.currency &&
            x.available?.amount === e.available?.amount &&
            (!x.last || !e.last || x.last === e.last) &&
            Math.abs(x.time - e.time) <= 86400000,
        )
      : undefined;
  const prior = b.events.find(
    (x) =>
      x.posted &&
      (x.type === "deposit") === (e.type === "deposit") &&
      !(separate && x.id === previous.id) &&
      (!e.account || !x.account || e.account === x.account) &&
      ((x.source === e.source &&
        ((e.ref && e.ref === x.ref) ||
          (x.key === e.key &&
            x.amount === e.amount &&
            x.currency === e.currency &&
            x.last === e.last &&
            Math.abs(x.time - e.time) < 86400000))) ||
        (x.amount === e.amount &&
          x.currency === e.currency &&
          Math.abs(x.time - e.time) < 600000 &&
          (!x.last || !e.last || x.last === e.last))),
  );
  const match = d.transactions.find(
    (t) =>
      compatibleFlow(e, t) &&
      !(separate && t.id === previous.posted) &&
      t.amount === e.amount &&
      t.currency === e.currency &&
      Math.abs(days(t.date, e.date)) <= 5 &&
      (!a || t.account === a.id || t.transfer?.to === a.id),
  );
  // An accepted balance correction may already include a late card receipt.
  // Ask for review rather than applying the same debit for a second time.
  const adjusted = a?.checks?.some(
    (c) =>
      c.action === "adjust" &&
      !c.revertedAt &&
      a.currency === e.currency &&
      (e.type === "deposit" ? c.bank - c.ledger : c.ledger - c.bank) ===
        e.amount &&
      Math.abs(days(c.date, e.date)) <= 1 &&
      (!e.available ||
        e.available.currency !== a.currency ||
        e.available.amount === c.bank),
  );
  e.related = duplicate?.posted || prior?.posted || match?.id;
  b.events.unshift(e);
  if (["failed", "pending", "balance"].includes(e.type)) e.state = "ignored";
  else if (["refund", "reversal"].includes(e.type)) {
    e.related ??= d.transactions.find(
      (t) =>
        t.type === "out" &&
        e.merchant &&
        merchantKey(canonical(t.description)) === merchantKey(e.merchant) &&
        t.currency === e.currency &&
        t.amount === e.amount &&
        t.date <= e.date &&
        (!a || t.account === a.id),
    )?.id;
  } else if (e.related || adjusted) e.state = "duplicate";
  else if (e.type === "unknown" || !e.amount || !e.currency)
    e.state = "unknown";
  else if (
    !statementAccount &&
    bank &&
    b.autoAccount &&
    mapping &&
    !mapping.last &&
    a &&
    ["checking", "foreign", "savings"].includes(a.type) &&
    (e.type === "deposit" || e.type === "debit") &&
    e.score === 100 &&
    !e.original &&
    !e.ref &&
    e.date === today() &&
    !e.risk &&
    e.available?.currency === a.currency &&
    // A cardless debit/credit can also be one side of an own transfer.
    // Never book it as spending/income if another bank account is present.
    !d.accounts.some(
      (x) => !x.archived && x.id !== a.id && x.type !== "cash",
    ) &&
    accountBalance(d, a) + (e.type === "deposit" ? e.amount : -e.amount) ===
      e.available.amount
  ) {
    const income = e.type === "deposit";
    const type = income ? "in" : "out";
    const categories = d.cats.filter(
      (c) =>
        c.type === type &&
        !c.archived &&
        !c.parent &&
        c.name === (income ? "Ostali prihodi" : "Ostalo"),
    );
    if (categories.length === 1) {
      e.category = categories[0].id;
      const sr = d.settings.lang === "sr";
      book(
        d,
        e,
        {
          id: uid(),
          account: a.id,
          type,
          category: e.category,
          amount: e.amount,
          currency: a.currency,
          date: e.date,
          created: e.time,
          fx: snapshot(d, e.date),
          description: income
            ? sr
              ? "Uplata na račun"
              : "Account credit"
            : sr
              ? "Odliv sa računa"
              : "Account debit",
          auto: null,
          method: 3,
          notes: "",
          tags: "",
        },
        true,
      );
    }
  } else if (
    !statementAccount &&
    b.auto &&
    (!sms || (!!e.last && !!mapping && a?.type !== "cash")) &&
    a &&
    (!e.available || e.available.currency === a.currency) &&
    ![
      "rs.Raiffeisen.mobile",
      "hr.asseco.android.jimba.mUCI.rs",
      "eu.newfrontier.iBanking.mobile.AIK.Retail",
      "hr.asseco.android.jimba.KomBank",
      "eu.newfrontier.iBanking.mobile.SOG.Retail",
    ].includes(e.source) &&
    e.date <= today() &&
    e.score >= b.threshold &&
    !e.risk &&
    e.merchant &&
    ["card", "completed"].includes(e.type) &&
    d.cats.some((c) => c.id === e.category && !c.archived && c.type === "out")
  ) {
    book(
      d,
      e,
      {
        id: uid(),
        type: "out",
        account: a.id,
        cardId:
          (d.cards || []).filter(
            (c) => e.last && c.last === e.last && c.account === a.id,
          ).length === 1
            ? d.cards?.find((c) => c.last === e.last && c.account === a.id)?.id
            : undefined,
        category: e.category!,
        amount: e.amount,
        currency: e.currency,
        description: e.merchant,
        date: e.date,
        created: e.time,
        fx: snapshot(d, e.date),
        tags: "",
        notes: "",
        method: a.type === "credit" ? 2 : 1,
        auto: null,
      },
      true,
    );
  }
  return e;
}

export function previewMessage(data: Data, source: string, text: string) {
  const copy = structuredClone(data);
  const id = uid();
  return ingest(copy, { id, key: id, source, time: Date.now(), text });
}

export function suggestedAccount(d: Data, e: Evidence) {
  if (e.account) return e.account;
  const balance = balanceAccount(d, e);
  if (balance) return balance.id;
  if (
    !e.last ||
    e.risk ||
    e.source === "statement" ||
    d.inbox?.mappings.some(
      (m) => sameBankSource(m.source, e.source) && m.last === e.last,
    )
  )
    return;
  const cards = d.cards?.filter((c) => c.last === e.last);
  if (cards?.length !== 1) return;
  return d.accounts.find(
    (a) =>
      a.id === cards[0].account &&
      !a.archived &&
      a.type !== "cash" &&
      a.opened <= e.date &&
      (!e.currency ||
        a.currency === e.currency ||
        a.currency === e.available?.currency),
  )?.id;
}

export function checkPosting(
  d: Data,
  kind: Tx["type"],
  date: string,
  account: string,
  to: string,
  category: string,
) {
  const l = (sr: string, en: string) => (d.settings.lang === "sr" ? sr : en);
  for (const id of kind === "move" ? [account, to] : [account]) {
    const a = d.accounts.find((x) => x.id === id && !x.archived);
    if (!a)
      throw Error(l("Izaberi aktivan račun.", "Choose an active account."));
    if (date < a.opened)
      throw Error(
        l(
          "Datum je pre početnog stanja računa (" +
            a.opened +
            "). Proveri datum i račun. Ako je uplata već u početnom stanju, nemoj je ponovo knjižiti.",
          "Date precedes the opening balance (" +
            a.opened +
            "). Check the date and account. Do not post again if included in the opening balance.",
        ),
      );
  }
  if (
    kind !== "move" &&
    !d.cats.some((c) => c.id === category && !c.archived && c.type === kind)
  )
    throw Error(
      kind === "in"
        ? l("Izaberi kategoriju prihoda.", "Choose an income category.")
        : l("Izaberi kategoriju troška.", "Choose an expense category."),
    );
}
