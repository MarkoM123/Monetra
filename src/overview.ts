import { accountBalance } from "./ledger";
import { balanceChecks } from "./reconcile";
import { type Data, type Tx } from "./model";
export function source(d: Data, t: Tx) {
  const e = d.inbox?.events.find((x) => x.posted === t.id);
  return e
    ? e.source === "statement"
      ? "statement"
      : e.source.startsWith("sms:")
        ? "SMS"
        : "push"
    : t.auto
      ? "recurring"
      : "manual";
}
export function overview(d: Data) {
  const banks = balanceChecks(d);
  return d.accounts
    .filter((a) => !a.archived)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    .map((a) => {
      const balance = accountBalance(d, a);
      const b = banks.find((x) => x.account.id === a.id);
      const last = a.checks?.at(-1);
      const manual =
        last && !last.event && last.at >= (b?.event.time ?? 0)
          ? last
          : undefined;
      const bank = manual?.bank ?? b?.bank;
      const ledger = manual
        ? manual.action === "adjust"
          ? manual.bank
          : manual.ledger
        : b?.ledger;
      const difference =
        bank !== undefined && ledger !== undefined ? bank - ledger : undefined;
      const event = manual ? undefined : b?.event;
      const resolved =
        manual?.action === "dismiss" || (!manual && b && !b.alert);
      const alert =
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
        stamp: manual?.at ?? event?.time,
      };
    });
}
