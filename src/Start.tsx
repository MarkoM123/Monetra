import { useState, useEffect, useRef } from "react";
import { currencies } from "./model";
import { today } from "./finance";
import { FrankfurterProvider, importRates } from "./rates";
import { useApp } from "./ui";
export function AutoRates() {
  const { s, d, l, save, go } = useApp();
  const day = today();
  const [failed, fail] = useState(false);
  const enabled =
    s.provider === "frankfurter" && !d.rateHistory.some((x) => x.date === day);
  const latest = useRef({ save, d, s });
  useEffect(() => {
    latest.current = { save, d, s };
  });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fail(false);
    new FrankfurterProvider()
      .rates(day)
      .then(async (fx) => {
        if (cancelled) return;
        const { save, d, s } = latest.current;
        if (
          s.provider !== "frankfurter" ||
          (d.rateHistory.some((x) => x.date === fx.date) &&
            currencies.every((c) => s.rates[c] === fx.rates[c]))
        )
          return;
        await save((data) => {
          importRates(data, fx, day);
        });
      })
      .catch(() => {
        if (!cancelled) fail(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, day]);
  return failed && enabled ? (
    <button onClick={() => go("settings")}>
      {l(
        "Kursna lista nije osvežena · Pokušaj ponovo u Opcijama",
        "Rates unavailable · Retry in Settings",
      )}
    </button>
  ) : null;
}
