# Monetra Android preview — hold beta
Baseline 48daaae988bcaf809ed6e0dc1272d7d5d03df650d4ab6ca3ed96fa77e811057d. Review branch only. No publication, key operations on production credentials, schema migration or encryption format changes. No physical-device claims.

| Area | Status | Evidence and remaining work |
|---|---|---|
| Installation | BLOCKED | Reported message matches Play Protect sensitive access guidance. Internet installation plus listener likely, pending artifact/source verification. See ANDROID_INSTALLATION_GUIDE.md. |
| Play staging | IMPLEMENTED AND AUTOMATED-TESTED | tools/play-source.py and test-play.py verify no installer or Internet permission, preserve BankListener. |
| Signed APK and AAB | BLOCKED | android/build.sh now requires explicit versioning and stages a bundle using bundletool. No SDK, bundletool, approved keys or device in this run. No binary, digest or upgrade certification. |
| Home and Analytics | PARTIALLY IMPLEMENTED | src/dashboard.tsx separates summary, recent activity and budget from charts, comparisons and saved net worth. No arbitrary date interval or complete attribution of returns. |
| English | PARTIALLY IMPLEMENTED | src/main.tsx, Cards, Positions, Statements, Inbox and settings use existing bilingual helpers. Selection persists after reload. Review native messages, enum labels, validation, PIN, defaults and accessibility. No new system language mode. |
| Accounting and imports | IMPLEMENTED AND AUTOMATED-TESTED | src/ledger.ts and statement.ts reconcile dated balances, preflight account currency and reject ambiguous headers and unsigned report CSV. Investment accounting retains existing basis rules. Broader bank fixture review remains. |
| Notifications | PARTIALLY IMPLEMENTED | src/detect.ts gives failure wording precedence. Simulated delivery and duplicate tests passed. No real bank or OEM background results. |
| PIN and recovery | IMPLEMENTED AND AUTOMATED-TESTED | src/lock.tsx rejects an unlock interrupted by backgrounding. security.ts and settings.tsx allow 70 MB encrypted containers with 50 MB plaintext limit, faster byte decoding and unchanged v1 envelope. Validate memory and key invalidation on devices. |
| CI | IMPLEMENTED BUT NOT PHYSICALLY-TESTED | .github/workflows/monetra.yml adds staging and route checks. Remote workflow not verified. |
| Scale and UX | PARTIALLY IMPLEMENTED | Synthetic Node measurements below. Browser checks at narrow viewport only. Full device profiling, accessibility and OEM matrix outstanding. |

## Evidence
Baseline 34 and final 40 passing Node tests. npm run lint and npm run build passed. Vite emitted dist locally with a large chunk warning. No installable release generated. tests/mobile.py, mobile_routes.py, mobile_inbox.py and mobile_v11.py passed in headless Chromium including offline, route isolation, PIN interruption, persisted English and simulated delivery. Added checks in tests/inbox.ts, v11.ts and vault.ts. Java release fixture passed 17 negative checks. Shell syntax, Play source staging and repository policy checks passed on retrieved sources. The local snapshot excluded iOS and historical binary, so full repository CI remains required.

Run node --import tsx tools/scale.ts. Single Node 24 observations in milliseconds, RSS sampled after restore in MiB. Restore measures model validation, not a physical database write. The benchmark uses synthetic input and includes no real financial records.

| Rows | Summary | Month aggregate | Search/sort | JSON | Encrypt | Decrypt | Restore | RSS |
|---|---|---|---|---|---|---|---|---|
| 1k | 1 | 1 | 0 | 2 | 225 | 144 | 59 | 114 |
| 10k | 7 | 4 | 1 | 68 | 622 | 204 | 318 | 240 |
| 50k | 19 | 26 | 5 | 486 | 1281 | 752 | 1084 | 470 |
| 100k | 16 | 55 | 4 | 817 | 2814 | 667 | 2235 | 672 |

These figures precede the final balance aggregation change. Separate 10k/365-day history check returned the same closing balance with elapsed time about 95 ms before and 14 ms after. Avoid extrapolating to Android startup, migration or imports. Test process death, low memory and full restore on spare devices before promotion. Follow docs/google-play/RELEASE_CHECKLIST.md for signing, Play declarations, privacy and internal testing. Keep populated installations intact.
