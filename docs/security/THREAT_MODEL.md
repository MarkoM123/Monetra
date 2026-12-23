# Architecture and STRIDE

Sensitive assets include the ledger, historical checkpoints, notification payloads, card suffixes, PIN verifier, backups, signing infrastructure and release provenance. A static React/Vite PWA uses Dexie directly. No server accounts, API sessions, server-side authorization, cookies for authentication or backend database exist. Server-side SQL controls, password reset and CSRF for authenticated mutations do not apply. Optional Frankfurter requests use a date and currency codes. The browser origin is a trust boundary shared by other projects on the same Pages hostname. Use a dedicated origin for production.

On Android, notification sources enter a service authenticated by the OS. A user allowlist gates encrypted SQLite capture. The local WebView accesses a limited native bridge and the Keystore-backed ledger. A distinct native HTTPS client reads public update data. Android mediates final installation. GitHub build artifacts cross into a manual signing environment. A second custodian signs release metadata offline.

|STRIDE|Threat|Control and remaining exposure|
|---|---|---|
|Spoofing|Impersonated bank, repackaged APK|Explicit packages, mappings, signed metadata, current signer and package comparison. Package names alone do not attest a bank.|
|Tampering|Website, service worker, build or CDN replaced|Restricted CSP and signed update payload. A compromised origin can serve malicious JS and affect first installs. Preserve trusted fingerprints independently.|
|Repudiation|Unreviewed release or unexpected purchase|Revision evidence, reviewed links and local status. No immutable external ledger.|
|Information disclosure|Stolen profile, backups, notifications|Keystore, AES-GCM, FLAG_SECURE, backup exclusions. Plain exports, browser storage, RAM and previously allocated storage pages remain sensitive.|
|Denial of service|Oversized imports, interrupted updates, lost keys|Size bounds, transactional rollback, staged writes, backups. Full-ledger serialization can exhaust memory and a blocked feed can suppress updates.|
|Elevation of privilege|Malicious dependency, GitHub admin or WebView code|No shell bridge, isolated installer, scoped jobs, source pins. An origin compromise or privileged device can use unlocked app functions.|
