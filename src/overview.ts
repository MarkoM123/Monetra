import { accountBalance } from "./ledger";
import { balanceChecks, pendingBalanceChecks, latestCheck } from "./reconcile";
import { type Data, type Tx, type Evidence } from "./model";
export function eventSource(e: Evidence) {
  return e.source === "statement"
    ? "statement"
    : e.source.startsWith("sms:")
      ? "SMS"
      : "push";
}
export function sourceIndex(d: Data) {
  const sourceByTx = new Map<string, string>();
  for (const e of d.inbox?.events || [])
    if (e.posted && !sourceByTx.has(e.posted)) sourceByTx.set(e.posted, eventSource(e));
  return (t: Tx) => sourceByTx.get(t.id) ?? (t.auto ? "recurring" : "manual");
}
export function source(d: Data, t: Tx) {
  const e = d.inbox?.events.find((x) => x.posted === t.id);
  return e ? eventSource(e) : t.auto ? "recurring" : "manual";
}
export function overview(d: Data) {
  const banks = balanceChecks(d);
  const pending = pendingBalanceChecks(d, banks);
  return d.accounts
    .filter((a) => !a.archived)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    .map((a) => {
      const balance = accountBalance(d, a);
      const b = banks.find((x) => x.account.id === a.id);
      const last = latestCheck(a);
      const p = pending.find(
        (x) =>
          x.account.id === a.id &&
          x.event.time > (b?.event.time ?? 0) &&
          x.event.time > (last?.at ?? 0),
      );
      const manual =
        last && !last.event && last.at >= (b?.event.time ?? 0)
          ? last
          : undefined;
      const bank = p?.bank ?? manual?.bank ?? b?.bank;
      const ledger = p
        ? p.ledger
        : manual
          ? manual.action === "adjust"
            ? manual.bank
            : manual.ledger
          : b?.ledger;
      const difference =
        bank !== undefined && ledger !== undefined ? bank - ledger : undefined;
      const event = p ? p.event : manual ? undefined : b?.event;
      const resolved =
        manual?.action === "dismiss" || (!manual && b && !b.alert);
      const alert =
        !p &&
        difference !== undefined &&
        Math.abs(difference) > (a.tolerance || 0) &&
        !resolved;
      return {
        a,
        balance,
        bank,
        ledger,
        difference,
        alert,
        event,
        pending: !!p,
        stamp: p?.event.time ?? manual?.at ?? event?.time,
      };
    });
}
