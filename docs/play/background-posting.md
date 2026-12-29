# Android Full background posting

## What the user can expect

Once Android access, consent, the source list and the channel switch are all enabled, new matching messages can be processed with the screen closed or the Monetra interface locked. Posting still requires the same account, card, rule, amount, risk and confidence checks as the open app. An ambiguous message can be waiting for review even when the native queue is empty. Review and transaction links go through the usual lock screen.

The Android notification is optional. Private preview is the default. A locked Android device always gets the generic body. The worker also suppresses amount and category previews whenever a Monetra screen lock is configured or the setting cannot be read. Android notifications request secret lock-screen visibility. Each receipt has a distinct notification tag and immutable tap target. An already recognized transaction shared by two receipts uses the same posting identity to suppress a second transaction alert. Budget, reminder and service notices carry their own destinations. The app never depends on an Android alert reaching the user for the ledger commit to succeed.

## Retention and recovery

* Pending payloads stay encrypted in the app's credential-protected storage. The 1, 7 or 30 day setting is a delay warning. A backlog of 500 pending messages also triggers a warning. Neither condition deletes a receipt. An older release's expiration flag can still describe a past loss. Already deleted messages cannot be reconstructed.
* Removing a source clears its pending messages. Switching off a channel, withdrawing consent or detecting revocation clears that channel's pending messages. A manual queue clear removes all pending payloads. Posted entries remain. A complete Android data reset or uninstall removes the local database and keys. Before removing sources, review unresolved messages and export the ledger separately. The ledger export does not include the native queue.
* Acknowledgement deletes the native ciphertext and retains the receipt digest and a digest of its notification identity for replay protection. These records contain no body, amounts, card number or merchant. The ledger retains its own processed IDs independently of the visible event list. These indexes grow with the number of receipts and last until local data is reset.
* Native diagnostics expose queue length, warning and failure flags, failure count and last failure/success times. The worker reports an interruption without message text. An unreadable payload remains in place and gets a delayed retry. Check free storage, permission state, notification listener access and WebView updates. Reopening the app also checks the queue. Avoid clearing storage when investigating a failure.
* If storage is full, the Keystore is unavailable at reception, or the system kills capture before the first durable insert, the original input may be unavailable. Android may never deliver a notification or SMS in the first place. Monetra cannot read SMS history to fill a gap. Compare against the bank's records and use reconciliation or manual entry.

## Execution model

The Full receiver and notification listener use the existing allowlist, sender verification, authentication-message exclusion and masking before capture. The SQLite migration keeps the 10014 event table, payload format, Keystore alias and receipt IDs. Additional tables store retry state and completed IDs. The queue opens with a non-destructive corruption handler.

The app requests two persisted jobs before inserting. A one-off job requests prompt work and exponential retry. A periodic guard requests another opportunity at the Android 15-minute minimum and is cancelled after the queue drains. Neither interval is a delivery guarantee. The app checks for remaining work on activity creation, successful configuration and listener connection. Jobs run in the app process. No Activity, foreground service, wake lock or separate database profile is created.

The worker loads only the packaged entry page and JavaScript/CSS assets from the exact app origin in a temporary WebView unattached to a window. Network loads, file and content access, navigation, frames and workers are blocked. Only the ledger vault and a per-run session for batch delivery, consent checks, acknowledgement and completion are installed. No authentication, document, account, network or household bridge is installed. The worker skips React rendering and service-worker registration. The vault must be available. Screen authentication protects display access. The ledger key must remain usable by background code after Android's first unlock.

1. Read up to 25 eligible receipts in queue order without deleting them. Authenticate ciphertext and verify selected sources. Temporarily delayed rows can be overtaken by newer receipts.
2. Run the same TypeScript `postBatch` as the foreground inbox. The Dexie read/write transaction checks already processed IDs, applies the authoritative ingest and booking rules, and commits the ledger plus processed IDs. Consent and membership in the pending batch are rechecked around the edit. If a competing consumer wins, retry reads the committed IDs.
3. Only after that transaction resolves, acknowledge each receipt. A native SQLite transaction writes its completion marker and removes its pending payload together. A crash between stores replays an already committed ID without booking twice. The two stores are not a distributed transaction. Android alert delivery after acknowledgement is best effort, so process death at that point may leave only the in-app record.
4. A worker run is bounded to 40 batches and a two-minute timeout. Failed receipts retry individually after increasing delays, starting at 30 seconds and capped at 64 minutes. Android scheduling can add further delay. A stopped or expired session cannot acknowledge a later session's batch.

## Android limits and release checks

Force-stop can cancel jobs and block delivery until an explicit launch. A reboot can defer credential-protected work until the first device unlock. Doze, standby, OEM battery managers, job quotas, low memory, a disabled WebView and revoked access can delay or prevent work. An ordinary process restart differs from force-stop. On Android 8.0 a disconnected listener cannot conclusively distinguish revocation from a transient disconnect, so push processing pauses until access is available again. No guarantee of immediate processing is made.

| Check | Evidence and boundary |
| --- | --- |
| SQLite schema, old payload, 526 receipts, interrupted transaction, delayed retry, replay and withdrawal | `python3 tests/posting_queue.py` runs the Java SQL constants in desktop SQLite. |
| Ledger error, consent race, interrupted acknowledgement, one BPŠ posting and balance after reopening | `node --import tsx --test tests/background.ts` uses fake IndexedDB and a vault test double. |
| Android job, encrypted receipts, replay and two distinct private taps | `tests/posting-qa.sh` builds separate PR-only instrumentation with the temporary signer. On the disposable emulator it grants Android permissions, injects two synthetic inputs at the app capture boundary, then waits for the real job. No test hook is packaged in Full or Lite. This does not test live bank delivery. |
| Physical devices and OEM restrictions | Verify genuine selected senders, push reconnect, screen lock, PIN/biometrics, notification taps after authentication, interrupted posting, reboot, low storage, Doze, force-stop, battery restrictions and revoked access on actual devices before signing off. |
