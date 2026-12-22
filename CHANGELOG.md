# Changelog

## 1.2 Android preview (unreleased)
- Opt-in native notification queue, offline review, mapping, rule learning and duplicate suggestions.
- Cards, dated financial positions and CSV/XLSX review. Dexie v4 adds optional extensions.
- Physical device validation pending. See ANDROID-PREVIEW.md.

## 1.1.0
- Fixed repository SHA-256 checkout and explicit Pages deployment.
- Versioned data migration, original v1 backup checkpoint and pre-restore checkpoint.
- Frozen per-transaction exchange rates with provenance, historical rate lookup and manual overrides. Missing conversions are not treated as zero.
- Multi-currency account ledger, balances and history, atomic one-row transfers with explicit received amounts.
- Investment lots with independent manual valuations, sales, fees, proportional cost basis, realized/unrealized results and allocation. Optional linked cash movements are counted only in account balances.
- Dashboard expense classification, scheduled payments, same-day-count comparisons, estimates and remaining daily budget.
- Password-encrypted JSON backups (AES-256-GCM), background lock and native privacy protections. Live IndexedDB remains unencrypted.
- Native iOS Xcode project through Capacitor with bundled assets, document export and print bridge. Apple device signing is separate.
- Android package identity and original certificate preserved; version code 110.
