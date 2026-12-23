# Personal data paths
- Manual entries and document picker CSV/XLSX → statement validation → review → local ledger. Manual entries bypass statement staging.
- Opted-in Android source → native filter and redaction → Keystore-backed AES-GCM SQLite queue → BankInbox batch → local classification and reconciliation → acknowledge after commit. Selected evidence persists separately from queue expiration. Inspect retained descriptions and exported backups for unintended secrets.
- Android ledger → sealed Dexie record. Web ledger → plaintext Dexie. Local recovery checkpoints differ from external portable backups. Users control document destinations, printing and sharing.
- Direct updater → external HTTPS release endpoints. Browser rate lookup → Frankfurter with date and currencies. Play staging omits direct networking and installer. No financial sync added.
