# Core integration • PR #14

[Initial audit](AUDIT.md) · [User guide and device checks](GUIDE.md) · [File diff](https://github.com/MarkoM123/Monetra/pull/14/files) · [Checks](https://github.com/MarkoM123/Monetra/pull/14/checks)

This is a draft. Results for the latest commit are in Actions and the PR description. Previous green checks do not qualify a newer commit.

|Scope|Status|Evidence and remaining work|
|---|---|---|
|1–2 Audit|Partially implemented|Channel and core source inspection. No access to installed phone binary or full binary history.|
|3 Setup|Partially implemented|Six Android steps, optional re-entry, local flag. Existing install, system denial and OEM behavior need validation.|
|4 Home|Partially implemented|Available today, flow, positions, groups, alerts and quick actions. No comprehensive permission or obligation center.|
|5 Profile|Partially implemented|Direct entries, version info and local settings. Some legacy forms and labels remain.|
|6 Cash, debit, ATM, repayment arithmetic|Fully implemented and verified|Covered cases in tests/core.ts, inbox.ts and v11.ts. No double-count of credit limit.|
|6 Wider accounting|Partially implemented|No complete refund lifecycle, automatic fee split or Android exchange feed. Historic conversion may rely on saved configured estimates.|
|7 Details|Partially implemented|Date-level graph, reported and recorded values, manual check, adjustment journal. Day precision for most ledger entries.|
|8 Native SMS|Requires physical device testing|Broadcast receiver and explicit consent, allowlist and generic parser. No confirmed bank coverage.|
|8 Eight validated bank adapters|Not implemented|Need representative anonymized fixtures per format. Do not infer support from package visibility.|
|9 Notification listener|Requires physical device testing|Allowlist limited to two packages. No evidence of real bank payloads or OEM reliability.|
|10 Identity and duplicates|Partially implemented|Explicit links, ambiguity review, conservative amount/date matching. Same-amount purchases may need separate confirmation.|
|11 Comparison|Partially implemented|Latest eligible report in account currency, tolerance, review and correction. No pending-hold ledger or full historical reconciliation of all reports.|
|12 Local alerts|Requires physical device testing|Native opt-in, lock-screen secret, immutable intent, interval, event dedup. Limited background estimate described below.|
|13 Analysis|Partially implemented|Seven filters, monthly comparisons, category and trend views. Saved net worth remains global. No full recalculation of every legacy report per card.|
|14 UX|Partially implemented|Four tabs, profile, separate statement route. Legacy strings, accessibility, Back stack and keyboard still need work.|
|15 Full and Lite QA|Partially implemented|Same web build, separate native packages and checks. Existing stable Lite workflow is separate. No Play approval implied.|
|16 Security|Partially implemented|Keystore-backed sealed ledger and encrypted pending queue on Android, separate encrypted backup. No whole-database encryption claim. Browser storage and metadata are not sealed. Biometric unlock not implemented.|
|17 Migration|Requires physical device testing|Optional fields on version 2 objects, existing Dexie v5 store, checkpoint paths. No fabricated opening funds. Old default account links may need editing. No signing continuity test.|
|18 Tests|Partially implemented|Node, Java fixture and synthetic browser scenarios. No emulator or device results.|
|19 QA packaging|Partially implemented|Disposable signed QA only. Manifest and APK identity, DEX, compiled assets, digest checks. Release signature unavailable on PR.|
|20 GitHub|Fully implemented and verified|Separate branch, draft #14. No merge, Play submission or signing environment invoked.|
|21 Report|Partially implemented|Guide, audit, test links and screenshots. Device evidence outstanding.|
|22 Acceptance|Requires physical device testing|Do not merge as stable. Complete all outstanding items above first.|

## Boundaries

The ledger stays authoritative. The native snapshot contains source, card suffix, account identifier, amount, tolerance and timestamp, encrypted using a distinct Vault context. One matching RSD signal within 24 hours consumes the snapshot. It supports a narrow masked-card pattern and does not roll balances forward, persist new transactions or recover a stream on boot. Prompt delivery can be missed or inaccurate for stale balances, repeated transactions, unsupported formats and Android background restrictions. The next foreground session imports the encrypted queue, rechecks balances and can issue a prompt. Native capture timestamp is receipt time. A late bank message is not a reliable historical timestamp. For manual checks repeat the comparison after a correction by transaction.

No new network service, analytics SDK or Firebase. The ledger payload uses Android Keystore via LedgerVault. A web preview without that bridge uses plaintext IndexedDB. Standard JSON exports are sensitive. The alert preferences retain timing and limited deduplication metadata. Privacy disclosures need owner review and publication before distribution.

Google Play lists SMS-based money management as a reviewable exception. Prepare the restricted-permissions declaration, evidence of core use, prominent disclosure and separate consent, privacy policy, data safety and financial features review against the final bundle. Internal testing is not proof of approval. See [SMS policy](https://support.google.com/googleplay/android-developer/answer/10208820), [user data](https://support.google.com/googleplay/android-developer/answer/10144311) and [Android notification permission](https://developer.android.com/develop/ui/compose/notifications/notification-permission).
