import type { Raw } from "./detect";
import { postBatch, delivery } from "./posting";

interface Posting {
  batch(): string | null;
  valid(): boolean;
  ack(
    id: string,
    state: string,
    noticeId: string,
    allowPreview: boolean,
  ): boolean;
  finish(ok: boolean): void;
}
declare global {
  interface Window {
    MonetraPosting?: Posting;
  }
}

// A background client cannot prove that an app protected by PIN or
// biometrics is unlocked. Keep the preview private in that case.
export function canPreview() {
  try {
    return (
      window.localStorage.getItem("mask") !== "1" &&
      window.localStorage.getItem("maskStart") !== "1" &&
      !window.localStorage.getItem("finance:screen:" + window.location.pathname) &&
      !window.localStorage.getItem("finance:screen:" + window.location.pathname + ":bio")
    );
  } catch {
    return false;
  }
}

// Never mount the UI or fall back to cleartext storage on the posting path.
// The JobService owns retries, timeout and the lifetime of this WebView.
export async function runBackground() {
  const bridge = window.MonetraPosting;
  if (!bridge) return;
  let ok = false;
  try {
    if (!window.LedgerVault) return;
    for (let i = 0; i < 40; i++) {
      const payload = bridge.batch();
      if (!payload) return;
      const rows: Raw[] = JSON.parse(payload);
      if (!Array.isArray(rows) || rows.length > 25) return;
      if (!rows.length) break;
      const { data } = await postBatch(rows, () => bridge.valid());
      // An interruption before or during this loop replays only unacknowledged
      // receipt IDs through the same idempotent ledger edit.
      for (const row of rows) {
        const { state, noticeId } = delivery(data, row);
        if (!bridge.ack(row.id, state, noticeId, canPreview())) return;
      }
    }
    ok = true;
  } catch {
    // Never log receipt contents, account details, or the vault error.
  } finally {
    bridge.finish(ok);
  }
}
