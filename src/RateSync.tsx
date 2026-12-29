import { useEffect, useState } from "react";
import {
  applyCachedRates,
  cacheQuotes,
  FrankfurterProvider,
  neededDates,
} from "./rates";
import { today } from "./finance";
import { useApp } from "./ui";

export const consentKey = "auto-nbs-rates-v1";
const retry = new Map<string, number>();
const ready = () =>
  !document.hidden &&
  !document.querySelector(
    "[data-ledger][inert], dialog[open], .undoEntry, #notice-rates input:focus",
  );

// Only run while the authenticated UI is visible. Sync is optional per device.
// Revisions are checked by save, so a response never replaces newer edits.
export function RateSync() {
  const { s, d, save } = useApp();
  const [wake, tick] = useState(0);
  useEffect(() => {
    if (
      !s.autoRates ||
      !window.RateBridge ||
      localStorage.getItem(consentKey) !== "1"
    )
      return;
    let cancelled = false;
    const run = async () => {
      if (cancelled || !ready()) return;
      const now = Date.now();
      const next = neededDates(d, today(), true).find(
        ([day, cached]) =>
          cached || (navigator.onLine && (retry.get(day) ?? 0) <= now),
      );
      if (!next) return;
      const [day, cached] = next;
      try {
        const fx = cached ? null : await new FrankfurterProvider().rates(day);
        if (cancelled || !ready() || localStorage.getItem(consentKey) !== "1")
          return;
        const saved = await save(
          (data) => {
            if (!data.settings.autoRates) return;
            if (fx) cacheQuotes(data, fx);
            applyCachedRates(data, day);
          },
          () => {},
        );
        if (saved && fx) retry.set(day, Date.now() + 6 * 3600000);
      } catch {
        retry.set(day, Date.now() + 15 * 60000);
      }
    };
    const refresh = () => tick((n) => n + 1);
    const start = window.setTimeout(() => void run(), 1800);
    const timer = window.setTimeout(refresh, 30000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearTimeout(start);
      window.clearTimeout(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [d, wake, s.autoRates]);
  return null;
}
