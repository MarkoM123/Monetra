import type { health } from "./experience";

type State = Parameters<typeof health>[0];
const labels = {
  sms: ["SMS dozvola nije dostupna", "SMS permission unavailable"],
  push: ["Nema pristupa bankarskim obaveštenjima", "Bank notification access unavailable"],
  listener: ["Prekinuta veza sa bankarskim obaveštenjima", "Bank notification listener disconnected"],
  error: ["Greška pri obradi poruka", "Message processing error"],
  overdue: ["Poruke kasne sa obradom", "Delayed message processing"],
  expired: ["Neke poruke su istekle pre obrade", "Some messages expired before processing"],
} as const;
type Issue = keyof typeof labels;
type Incident = { issue: Issue; start: number; end?: number };

export function problems(s: State) {
  const result: Issue[] = [];
  if (s.smsLost || ((s.smsOn || s.smsConsented) && !s.smsGranted))
    result.push("sms");
  if (s.pushLost || ((s.pushOn || s.pushConsented) && !s.pushGranted))
    result.push("push");
  else if ((s.play ? s.pushOn && s.pushGranted : s.on && s.granted) && !s.connected)
    result.push("listener");
  if (s.error || s.postingError) result.push("error");
  if (s.overdue) result.push("overdue");
  if (s.expired) result.push("expired");
  return result;
}

// Only store status transitions. Do not retain a second copy of financial data.
export function readIncidents(raw: string | null): Incident[] {
  try {
    const records = JSON.parse(raw || "[]");
    if (Array.isArray(records))
      return records.filter((x) =>
        x && Object.hasOwn(labels, x.issue) && Number.isSafeInteger(x.start) &&
        (x.end === undefined || Number.isSafeInteger(x.end)),
      ).slice(0, 200);
  } catch { /* ignore corrupt device preferences */ }
  return [];
}

export function recordIncidents(history: Incident[], active: Issue[], days: number, now: number) {
  const cut = now - days * 86400000;
  const next = history
    .filter((x) => !x.end || x.end >= cut)
    .map((x) => x.end || active.includes(x.issue) ? x : { ...x, end: now });
  for (const issue of active)
    if (!next.some((x) => x.issue === issue && !x.end))
      next.unshift({ issue, start: now });
  return next.length === history.length && next.every((x, i) => x === history[i])
    ? history
    : next.slice(0, 200);
}

export function serviceNotices(history: Incident[], lang: string) {
  const sr = lang === "sr";
  return history.map(({ issue, start, end }) => ({
    id: (end ? "closed:" : "s:") + issue + ":" + start,
    group: 3,
    status: end ? "resolved" as const : "failed" as const,
    time: end || start,
    title: (end ? (sr ? "Završeno · " : "Ended · ") : "") + labels[issue][sr ? 0 : 1],
    target: "inbox",
  }));
}
