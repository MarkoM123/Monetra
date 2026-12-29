import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { at, period, shift, today } from "./finance";
import {
  type AnalysisRange,
  type DateRange,
  type RangeKind,
  monthEnd,
  offset,
} from "./analysisRange";
import { useApp } from "./ui";

export function PeriodPicker({
  kind,
  choose,
  anchor,
  setAnchor,
  custom,
  edit,
  range,
}: {
  kind: RangeKind;
  choose: (k: RangeKind) => void;
  anchor: string;
  setAnchor: (d: string) => void;
  custom: DateRange;
  edit: (r: DateRange) => void;
  range: AnalysisRange | null;
}) {
  const { s, date, l } = useApp();
  const now = today();
  const monthly = ["1", "3", "6", "12"].includes(kind);
  const reference = period(anchor, monthly ? s.first : s.pay);
  function step(n: number) {
    const next =
      kind === "day" || kind === "week"
        ? offset(anchor, n * (kind === "day" ? 1 : 7))
        : monthly
          ? monthEnd(shift(reference, n * Number(kind)), s.first, now)
          : at(shift(reference, n), s.pay);
    return next > now ? now : next;
  }
  const options: [RangeKind, string, string][] = [
    ["day", "Dan", "Day"],
    ["week", "7 dana", "7 days"],
    ["1", "Mesec", "Month"],
    ["3", "3 meseca", "3 months"],
    ["6", "6 meseci", "6 months"],
    ["12", "Godina", "Year"],
    ["pay", "Od plate", "Since payday"],
    ["cycle", "Između dve plate", "Last full pay cycle"],
    ["custom", "Izaberi datume", "Custom dates"],
  ];
  return (
    <div className="periodPicker">
      <div className="periodRow">
        {kind !== "custom" && (
          <button
            aria-label={l("Prethodni period", "Previous period")}
            disabled={step(-1) < "1001-01-01"}
            onClick={() => setAnchor(step(-1))}
          >
            <ChevronLeft />
          </button>
        )}
        <select
          name="analysisPeriod"
          aria-label={l("Period", "Period")}
          value={kind}
          onChange={(e) => {
            if (e.target.value === "custom" && range)
              edit({ from: range.from, to: range.to });
            choose(e.target.value as RangeKind);
          }}
        >
          {options
            .filter(([id]) => !s.noPay || !["pay", "cycle"].includes(id))
            .map(([id, sr, en]) => (
              <option key={id} value={id}>
                {l(sr, en)}
              </option>
            ))}
        </select>
        {kind !== "custom" && (
          <button
            aria-label={l("Sledeći period", "Next period")}
            disabled={
              anchor >= now || (monthly && reference === period(now, s.first))
            }
            onClick={() => setAnchor(step(1))}
          >
            <ChevronRight />
          </button>
        )}
        <button
          aria-label={l("Danas", "Today")}
          onClick={() => {
            setAnchor(now);
            if (kind === "custom") choose("day");
          }}
        >
          <CalendarDays />
        </button>
      </div>
      {kind === "custom" ? (
        <div className="pair">
          {(["from", "to"] as const).map((k) => (
            <label key={k}>
              {k === "from" ? l("Od", "From") : l("Do", "To")}
              <input
                name={k}
                type="date"
                min="1001-01-01"
                max={now}
                required
                value={custom[k]}
                onChange={(e) => edit({ ...custom, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      ) : (
        <label className="anchorDate">
          {monthly ? l("Završni mesec", "Ending month") : l("Datum", "Date")}
          <input
            name="analysisAnchor"
            type={monthly ? "month" : "date"}
            min={monthly ? "1001-01" : "1001-01-01"}
            max={monthly ? period(now, s.first) : now}
            value={monthly ? reference : anchor}
            onChange={(e) => {
              const field = e.target;
              if (field.value && field.validity.valid)
                setAnchor(
                  monthly ? monthEnd(field.value, s.first, now) : field.value,
                );
            }}
          />
        </label>
      )}
      <small role="status">
        {range
          ? range.from === range.to
            ? date(range.from)
            : date(range.from) + " – " + date(range.to)
          : l(
              "Izaberi važeći period do danas.",
              "Select a valid period through today.",
            )}
      </small>
    </div>
  );
}
