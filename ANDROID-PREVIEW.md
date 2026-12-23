# Monetra 1.2 Android preview
> See [SECURITY.md](SECURITY.md) for the subsequent Android vault, update permissions and deployment gates.


Development branch only. No store release, upgrade package or physical-device certification.

## Audit and sequence

The starting main revision f9c2be2453 passed Actions. Retain Vite/React, TypeScript integer minor units, offline service worker, Dexie optimistic revision check, recurring transactions, goals, budgets, portfolio, frozen FX, import/restore checkpoints, PIN and encrypted JSON exports. Keep the existing iOS files unchanged. The WebView can be killed and cannot receive background messages. The Activity only served packaged assets and exposed print and save. The build script compiled a single Java file. Multiple notifications and statement postings cannot be treated as independent payments. Account balances already derive both sides of a transfer, so a second card ledger would double count debt.

Implemented in order with tests and builds between phases. Paths are relative to the repository root.

| Area | Files | Changes |
|---|---|---|
| Capture | android/AndroidManifest.xml, android/BankListener.java, android/BankBridge.java, android/MainActivity.java, android/build.sh, src/native.d.ts | Restricted listener, launcher query, local encrypted SQLite queue, allowlist, settings, batch and acknowledgement bridge, file picker and Java compilation |
| Parsing | src/detect.ts, tests/detect.ts | Serbian Latin and English detector, monetary punctuation, merchant aliases, evidence and risks |
| Posting | src/inbox.ts, src/Inbox.tsx, src/main.tsx, src/editors.tsx, tests/inbox.ts | Review, links, rules on confirmation and correction, automatic purchase gate and visible monitoring status |
| Persistence | src/model.ts, src/db.ts, tests/migration4.ts | Dexie 3 to 4 adds extensions keyed by state in the existing transaction. No rewrites on upgrade. Optional inbox, cards, positions and institution in v2 JSON. Previous v1/v2 backups remain readable. Older versions may reject new fields. Restore disables automatic posting. |
| Cards | src/Cards.tsx, src/wealth.tsx | Institution, debit or credit by account type, optional last four, limit, cycle and due date. Shared negative account balance determines debt. Record repayments and ATM withdrawals as transfers. |
| Position | src/positions.ts, src/Positions.tsx, src/ledger.ts | Accounts page, signed balances including archived balances, latest eligible lot values, same-date FX for today's net worth, per-date frozen lines, source labels and change in same reporting currency |
| Statements | src/statement.ts, src/Statements.tsx, src/xlsx.ts, android/MainActivity.java | Local staging, same-file identity, explicit row posting and reconciliation |
| QA | tests/mobile_inbox.py, .github/workflows/monetra.yml | Simulated bridge replay and synthetic OOXML plus existing mobile suites. Preview branch compiles with a disposable signing key. Main retains production gates. |
| Notes | README.md, CHANGELOG.md, ANDROID-PREVIEW.md | Preview guide and limitations |

## Enable on a test device

Export an encrypted JSON backup off device first. Use a separate test device with synthetic data. Never uninstall a populated production app to install a differently signed test APK. Open Automatika i izvodi. Android notification access is broad. Select only trusted bank package IDs, grant system notification access, then enable monitoring. Disable monitoring there and revoke system access when done. Android may restrict sideloaded listeners. Respect OS and administrator restrictions. The status indicator appears while Monetra is open. Do not grant access on a shared phone.

The listener filters before queuing, skips secret notifications, group summaries and common authentication terms, redacts long digit sequences and never logs notification content. Filtering is heuristic and cannot guarantee every bank masks credentials. Test sanitized examples first. No Internet, SMS, accessibility or background exemption permissions added. Android Keystore AES-GCM protects queued payloads. IDs and timestamps are metadata. Raw messages expire on the next queue access after 1, 7 (default) or 30 days. Expiry and write failures raise status flags. Disabling does not delete outstanding items. Unlock and open the app to process up to 25 per poll. Transport retries until Dexie commits. Dismissal does not undo a financial entry. Redelivery of the same event ID is idempotent. Deleting events clears the queue and review links including statements, preserves ledger postings, and cannot erase earlier backups. Retained parsed data is in unencrypted IndexedDB. Full database protection needs a new encrypted store, tested rekey, recovery, migration rollback and separate PWA threat model.

In Automatika i izvodi map package and optional last four to a specific account. Blank maps only messages without an identifier. Auto posting defaults off. Each of amount, currency, recognized type, merchant and reference or masked card contributes one of five evidence checks. This is coverage, not probability. Thresholds 80 and 100 never override mandatory checks. Only detected successful purchases with matching account, currency, date, category and no risk or duplicate flag may post. Known merchants include Lidl, Maxi, NIS Petrol and Netflix. Explicit rules precede history and defaults. Same amount and currency within five days can flag unrelated purchases. Review before linking. Original extracted merchant and related ledger ID are retained, not the full message. Pending, failed and balance messages never post. Refunds and reversals suggest links only. Manual income raises reported income. Transfers, repayments and withdrawals require manual source and destination. Use the existing transfer editor for FX transfers. Corrections remain subject to user judgement.

Accounts → Stanje imovine saves one point per day. Older foreign balances require a rate history entry on that date. Check all balances before marking confirmed. Missing valuations block a snapshot. Confirmation applies to all account lines, investment marks remain estimates. Points cannot be edited in the UI. Backup replacement still replaces the ledger and points. This is not a tamper-proof audit log. Use negative other accounts for loans. There is no amortization engine.

## Statement contract

UTF-8 comma/semicolon CSV or simple XLSX sheet1, columns A–Z, text dates YYYY-MM-DD or DD.MM.YYYY, no formulas, maximum 1000 rows and 3 MB, 4 MB decoded worksheet and strings. Use date,description,amount,currency or datum,opis,iznos,valuta. Debits use negative signed amounts or separate debit/credit (duguje/potražuje) columns with exactly one populated positive value. Account selected manually. Period derived from dates. Use sanitized descriptions. No external upload. All rows require review. PDF has only the StatementReader extension point. No real bank format has been verified.

## Before production

Run npm ci, npm test, npm run lint, npm run build and the three mobile scripts as in CI. Android requires SDK 35. Test grant/revoke, allowlist changes, pending-to-final, dismissal, repeated delivery, queue failures, device restart and reboot, WebView closed/reopened, screen lock, battery saver, Honor/MagicOS app launch settings, CSV/XLSX and encrypted restore, offline use and signed upgrade with seeded v1.1 data. Android can delay or suppress notifications after force-stop, OS redaction or battery restrictions. No guarantee of complete capture. Verify real sanitized bank fixtures before enabling rules. Still needed: native instrumentation and physical QA, broader languages and currency model beyond the five supported codes, refund accounting, automatic historical reconciliation, bounded ledger indexing for large histories, full UI translation, PDF adapters and encrypted ledger migration. Existing iOS is untouched.
