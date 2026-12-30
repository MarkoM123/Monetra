import { uid, type Tx, type Data, type Settings } from "./model";
import { parseMoney } from "./finance";

// Accept the grouping shown by the app only for a complete local amount.
// Plain input keeps its existing comma or dot decimal support.
export function incomeAmount(raw: string, settings: Pick<Settings, "lang" | "locale">) {
  const english = settings.lang === "en" && settings.locale === "en-US";
  const text = raw.trim();
  const grouped = english
    ? /^[1-9]\d{0,2}(,\d{3})+(\.\d{1,2})?$/
    : /^[1-9]\d{0,2}(\.\d{3})+(,\d{1,2})?$/;
  try {
    const value = parseMoney(grouped.test(text) ? text.replaceAll(english ? "," : ".", "") : text);
    if (value <= 99999999999999) return value;
  } catch {
    // Explain the accepted format in the current UI language.
  }
  throw Error(settings.lang === "sr"
    ? "Unesi pozitivan iznos, na primer 5000 ili 5.000,50."
    : "Enter a positive amount, for example 5000 or " + (english ? "5,000.50." : "5.000,50."));
}

export function frequent(d: Data, type: Tx["type"]) {
  const valid = new Set(
    d.cats
      .filter(
        (c) =>
          c.type === type &&
          !c.archived &&
          !d.cats.some((p) => p.id === c.parent && p.archived),
      )
      .map((c) => c.id),
  );
  const counts = new Map<string, number>();
  for (const t of d.transactions)
    if (t.type === type && t.category && valid.has(t.category))
      counts.set(t.category, (counts.get(t.category) || 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => d.cats.find((c) => c.id === id)!);
}
export function canDivide(d: Data, t: Tx) {
  return (
    t.type === "out" &&
    !t.auto &&
    !t.transfer &&
    !d.inbox?.events.some((e) => e.posted === t.id || e.related === t.id)
  );
}
export function divide(d: Data, t: Tx, category: string, amount: number) {
  if (
    !canDivide(d, t) ||
    category === t.category ||
    !d.cats.some((c) => c.id === category && c.type === "out" && !c.archived) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount >= t.amount
  )
    throw Error(
      d.settings.lang === "sr"
        ? "Izaberi drugu kategoriju i iznos manji od ukupnog troška."
        : "Choose another category and an amount below the total expense.",
    );
  const second = { ...t, id: uid(), category, amount };
  t.amount -= amount;
  d.transactions.push(second);
}
// Only undo the manual editor's changes. Never roll back a recurring run or an import.
export function inverseEntry(before: Data, after: Data, previous?: Tx) {
  if (
    previous?.auto ||
    JSON.stringify(before.rules) !== JSON.stringify(after.rules) ||
    JSON.stringify(before.inbox) !== JSON.stringify(after.inbox)
  )
    return;
  const ids = new Set(before.transactions.map((t) => t.id));
  const added = after.transactions.filter((t) => !ids.has(t.id));
  if (
    added.some((t) => t.auto) ||
    added.length > 2 ||
    (!previous && !added.length)
  )
    return;
  const remove = new Set(added.map((t) => t.id));
  if (previous) remove.add(previous.id);
  return (draft: Data) => {
    draft.transactions = draft.transactions.filter((t) => !remove.has(t.id));
    if (previous) draft.transactions.push(structuredClone(previous));
  };
}
