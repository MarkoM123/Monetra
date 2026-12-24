# Core review before integration
Baseline 2d899b3, Play workflow 51581279017, 10001. Release provenance tied to that SHA and Full signer. No inspection of the installed split APK on the phone. Older GitHub release 1.1.0, initial APK and direct preview do not establish Play freshness. General workflow build and Pages succeeded, iOS cancelled, direct signing skipped. Reviewed tree, commit history, #1 notification intake, #12 SMS matching, #13 Play isolation and separate dependency PRs #2–11. Lite f2d7889 uses generated manifest in phone-test.sh; checking its source manifest alone is misleading. Do not merge branches wholesale. The Play build explicitly chooses android/play instead of direct bridge and updater.

|Request|Baseline|Evidence|
|---|---|---|
|1–2 channel integration|Partially implemented|separate distribution scripts, stale standalone downloads|
|3 guided setup|Not implemented|main.tsx opens route immediately|
|4 total and active accounts|Broken|Dashboard displays net income as primary number|
|5 cards and activation|Implemented but inaccessible|nested Cards details under Accounts, opt-ins behind Inbox|
|6 transfers|Fully implemented and verified|existing paired transfer and credit repayment tests, limited to arithmetic|
|6 account inclusion, audit|Not implemented|cashSummary hardcoded groups|
|7 details|Partially implemented|history exists inside account editor|
|8–10 intake|Partially implemented|generic parser, allowlist, flags, no verified national corpus|
|11 balance comparison|Broken|SMS-only filter rejects bank push|
|12 background mismatch notifications|Not implemented|Monitor polls visible WebView only|
|13–14 analysis, routes, languages|Partially implemented|same Dashboard component, hard-coded strings, mixed statements and automation|
|15 variants|Partially implemented|Lite built on another branch|
|16–17 vault and upgrade|Requires physical device testing|Dexie sealed ledger + Keystore on Android, plain metadata, not database-wide encryption; web fallback unsealed|
|18–19 evidence and About|Partially implemented|synthetic bridge and disposable QA key, no installed provenance UI|
|20–22 integration and user acceptance|Requires physical device testing|not verified on Honor|
