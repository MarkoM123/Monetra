import { at, days, period, shift, today } from "./finance";
import { validDate, type Settings } from "./model";
import { closedPayPeriod } from "./planning";

export type RangeKind =
  "day" | "week" | "1" | "3" | "6" | "12" | "pay" | "cycle" | "custom";
export type DateRange = { from: string; to: string };
export type AnalysisRange = DateRange & {
  kind: RangeKind;
  month: string;
  previous: DateRange | null;
};
export const offset = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);

export function monthEnd(m: string, first: number, now = today()) {
  const end = offset(at(shift(m, 1), first), -1);
  return end < now ? end : now;
}

// Inclusive ISO dates. Multi-month choices include the selected accounting
// month through its last observed day, plus the preceding full months.
export function analysisRange(
  s: Pick<Settings, "first" | "pay" | "noPay">,
  kind: RangeKind,
  anchor: string,
  custom: DateRange,
  now = today(),
): AnalysisRange | null {
  const last = kind === "custom" ? custom.to : anchor;
  if (!validDate(last) || last > now || last < "1001-01-01") return null;
  const month = period(last, s.first);
  const payday = kind === "cycle" || kind === "pay";
  if (payday && s.noPay) return null;
  if (kind === "cycle") {
    const { from, to, previousFrom, previousTo } = closedPayPeriod(last, s.pay);
    return {
      kind,
      month,
      from,
      to,
      previous: { from: previousFrom, to: previousTo },
    };
  }
  const from =
    kind === "custom"
      ? custom.from
      : kind === "pay"
        ? at(period(last, s.pay), s.pay)
        : kind === "day"
          ? last
          : kind === "week"
            ? offset(last, -6)
            : at(shift(month, 1 - Number(kind)), s.first);
  const to = ["1", "3", "6", "12"].includes(kind)
    ? monthEnd(month, s.first, now)
    : last;
  if (!validDate(from) || from > to || from < "1000-01-01") return null;
  const previousFrom = offset(from, -days(from, to) - 1);
  const previous = validDate(previousFrom)
    ? { from: previousFrom, to: offset(from, -1) }
    : null;
  return { kind, month, from, to, previous };
}
