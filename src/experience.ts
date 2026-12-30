import { projectedRules } from "./subscriptions";
import type { Data, Tx } from "./model";
import { days, spent, rows, today, at, shift, period } from "./finance";
import { overview } from "./overview";
export function health(v: {
  play?: boolean;
  on: boolean;
  connected: boolean;
  granted: boolean;
  smsLost?: boolean;
  pushLost?: boolean;
  smsOn?: boolean;
  pushOn?: boolean;
  smsGranted?: boolean;
  pushGranted?: boolean;
  postingError?: boolean;
  overdue?: boolean;
  error: boolean;
  expired: boolean;
  smsConsented?: boolean;
  pushConsented?: boolean;
}) {
  const sms = !!(v.smsOn && v.smsGranted);
  const bank = !!(
    (v.play ? v.pushOn && v.pushGranted : v.on && v.granted) && v.connected
  );
  const problem =
    v.smsLost || v.pushLost ||
    v.error || v.postingError || v.overdue ||
    v.expired ||
    (!!v.pushOn && !bank) || (!!v.pushConsented && !v.pushGranted) ||
    (!!v.smsOn && !sms) || (!!v.smsConsented && !v.smsGranted) ||
    (!v.play && v.on && !bank);
  return sms || bank
    ? problem
      ? "partial"
      : "ok"
    : v.on || problem
      ? "off"
      : "manual";
}
export function sufficient(ts: Tx[]) {
  const dates = new Set(
    ts.filter((t) => t.type === "out" && t.date <= today()).map((t) => t.date),
  );
  const sorted = [...dates].sort();
  return dates.size >= 5 && days(sorted[0], sorted.at(-1)!) >= 7;
}
export function notices(
  d: Data,
  system: string,
  retention: number,
  now = Date.now(),
) {
  const m = period(today(), d.settings.first),
    cut = now - retention * 86400000;
  const events = d.inbox?.events || [];
  const result: {
    id: string;
    group: number;
    status?: import("./journal").RecordState["status"];
    time: number;
    title: string;
    target: string;
    receipt?: string;
    account?: string;
    tx?: Tx;
    value?: number;
    currency?: Tx["currency"];
    focus?: string;
  }[] = [];
  const l = (sr: string, en: string) => (d.settings.lang === "sr" ? sr : en);
  const current = today();
  for (const t of d.transactions)
    if (t.created >= cut && t.date <= current)
      result.push({
        id: "t:" + t.id,
        group: 1,
        time: t.created,
        title: "",
        target: "",
        tx: t,
      });
  for (const e of events)
    if (["review", "duplicate", "unknown"].includes(e.state))
      result.push({
        id: "e:" + e.id,
        receipt: e.id,
        group: 2,
        time: e.time,
        title:
          e.state === "duplicate"
            ? l("Mogući duplikat", "Possible duplicate")
            : e.state === "unknown"
              ? l("Neprepoznata poruka", "Unrecognized message")
              : l("Potrebna potvrda", "Review required"),
        target: "inbox",
        value: e.amount,
        currency: e.currency,
      });
    else if (e.time >= cut && e.state === "ignored" && ["failed", "pending"].includes(e.type))
      result.push({
        id: "e:" + e.id, receipt:e.id, group:2, time:e.time,
        title:e.type==="failed" ? l("Odbijena transakcija","Declined transaction") : l("Rezervacija","Pending authorization"),
        target:"inbox", status:e.type==="failed" ? "failed" : "received",
        value:e.amount, currency:e.currency,
      });
  for (const x of overview(d))
    if (x.stamp && !x.pending && (x.alert || (!x.difference && x.stamp >= cut)))
      result.push({
        id: "a:" + x.a.id + ":" + x.stamp + ":" + x.alert,
        group: 2,
        time: x.stamp,
        title:
          x.a.name +
          " · " +
          (x.alert ? l("Razlika", "Difference") : l("Usklađeno", "Matched")),
        value: x.alert ? x.difference : undefined,
        currency: x.a.currency,
        target: "details",
        account: x.a.id,
      });
  const ts = rows(d, m).filter((t) => t.date <= current);
  for (const b of d.budgets.filter((x) => x.month === m)) {
    const n = spent(d, ts, b.category, b.currency) / b.amount;
    if (Number.isFinite(n) && n >= 0.9)
      result.push({
        id: "b:" + b.id + ":" + (n >= 1),
        group: 2,
        time: 0,
        title:
          (d.cats.find((c) => c.id === b.category)?.name ||
            l("Budžet", "Budget")) +
          " · " +
          (n >= 1
            ? l("Limit dostignut", "Limit reached")
            : l("Blizu limita", "Near limit")),
        target: "budgets",
        focus: b.id,
      });
  }
  for (const r of projectedRules(d))
    if (
      r.active &&
      r.type === "out" &&
      days(today(), r.next) >= 0 &&
      days(today(), r.next) <= 7
    )
      result.push({
        id: "r:" + r.id + r.next,
        group: 2,
        time: 0,
        title: r.next + " · " + r.description,
        target: "rules",
        focus: r.id,
        value: r.amount,
        currency: r.currency,
      });
  for (const card of d.cards || [])
    if (
      card.kind === "credit" &&
      card.due &&
      days(current, card.due) >= 0 &&
      days(current, card.due) <= 7
    )
      result.push({
        id: "card:" + card.id + card.due,
        group: 2,
        time: 0,
        title:
          l("Dospeće kartice", "Card due") +
          " · " +
          card.name +
          " · " +
          card.due,
        target: "cards",
        focus: card.id,
      });
  if (["partial", "off"].includes(system))
    result.push({
      id: "s:" + system,
      group: 3,
      time: 0,
      title:
        system === "partial"
          ? l("Deo automatike nije dostupan", "Monitoring partially available")
          : l("Praćenje prekinuto", "Monitoring interrupted"),
      target: "inbox",
    });
  const last = shift(m, -1);
  if (
    d.transactions.some(
      (t) =>
        t.date >= at(last, d.settings.first) &&
        t.date < at(m, d.settings.first),
    )
  )
    result.push({
      id: "summary:" + last,
      group: 3,
      time: new Date(at(m, d.settings.first) + "T00:00").getTime(),
      title: l("Mesečni pregled", "Monthly summary") + " · " + last,
      target: "analytics",
    });
  return result.sort((a, b) => (b.time || now) - (a.time || now));
}
