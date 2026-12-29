# D1 · Opt-in household service

Decision before implementation, for the Full Android channel. Keep the personal ledger authoritative and unchanged. The server coordinates a separate shared book. A phone can belong to one online household at a time. Individual use remains independent of the service.

## Local state and sharing

Use a separate Android Keystore-sealed snapshot with an outbox, last applied server sequence and record revisions. Commit locally before upload. Sync on edits, on reconnect and periodically while visible and unlocked. Retain unsent writes on interruption. Avoid background access to household keys. WebView network access stays disabled. A narrow Android bridge posts JSON over system-validated HTTPS to the chosen service only, without redirects.

Individual accounts and transactions stay in the current ledger. Shared accounts have their own IDs, currency and label. Income, expense and monthly limits use integer minor units. Show calendar-month reports per currency without guessed conversions. Create shared records explicitly. If copying a private entry, project only date, direction, amount and currency onto a chosen shared account. Never serialize a personal ledger, bank message, merchant description, notification, PIN, biometric or card identifier into this protocol.

## Authentication, access and encryption

A host provides a random registration secret for creation. Each client generates its own high-entropy device bearer credential before onboarding. Store only its digest on the service. A single-use expiring invitation binds a new member role or a second device to an existing member. Exchange the invitation through a confidential authenticated channel. It contains a server capability and the household encryption key. Only the capability goes to the service. Trust the operator for access control, availability and ordering. Treat members with edit access as trusted bookkeepers.

Use Web Crypto AES-256-GCM with a new random 96-bit nonce for every encrypted record. Bind record ID and target revision as authenticated data. Each household has a fresh random key. Only ciphertext and operational metadata such as random IDs, roles, activity, network origin, record lengths and revisions reach the service. Do not log credentials or bodies. Owners may invite editors or viewers, pair devices, cancel invitations, remove members and revoke devices. Authorize inside each database transaction. Revocation blocks future service access. It cannot reclaim copies or keys already received. After key compromise create a new household and share again with trusted members. No automatic key rotation or protection against collusion.

## Protocol and consistency

Use a single versioned HTTPS POST route and SQLite transactions. Scope records by authenticated device. Append accepted writes to a paged sequence. Deduplicate retries by operation UUID and exact payload. Compare expected record revisions under a write lock. The first accepted revision wins. Keep the other draft for explicit reconciliation. Store a cursor only with its applied page. Fail closed on malformed or unauthenticated records and preserve the prior snapshot.

## Recovery, migration and operations

Persist onboarding credentials before the first request. Retry with the same device credential to recover an interrupted registration. Pair a second owner device before loss. A surviving owner can revoke a lost device and invite a replacement to fetch the log. Back up SQLite consistently, test restore on an isolated host and reconcile revocations before reopening access. The host cannot recover records without a surviving key. Unsent edits on a lost device cannot be restored from the server.

Preserve 10014 folder exchange and encrypted imports unchanged. Members opt into the new book separately. No legacy password, account or totals are uploaded or automatically migrated. Stop folder exchange separately to retire it. Disconnecting never deletes the private ledger. Managed databases and push relays would add operating costs and dependencies. Use a local Python standard-library service and SQLite on one host for initial verification with no cloud spend. An existing server with a TLS reverse proxy and encrypted backups is an option after separate operational review. Storage grows with edit history. No deployment, paid provisioning or destructive migration.
