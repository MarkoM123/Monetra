# Household service · operator and verification notes

The architecture decision in [HOUSEHOLD-ADR.md](HOUSEHOLD-ADR.md) predates implementation. This is an optional Full Android feature for a household with a trusted service operator. It has no default destination and no cloud deployment. Browser and Lite users retain the existing local and legacy paths.

## Verify on a development machine

Run from the repository root with Python 3.11+ and Node 24. The relay itself only needs Python and SQLite.

```sh
python3 -B -m unittest discover -s backend -v
```

The suite runs temporary databases, ephemeral loopback listeners and the actual TypeScript cryptographic client with synthetic data. It covers a rejected HTTP origin, isolation, owner recovery, invitation expiry, cancellation, member removal, device revocation, roles, outage and restart before acknowledgement, encryption and tampering, privacy of a copied expense, a race between writers, replay and pagination. Loopback HTTP for these tests bypasses the Android bridge. These tests do not validate an Android build, TLS deployment, Keystore hardware or physical phones.

Run the optional browser check against a locally served production build with Playwright installed. Set TEST_URL to the application root including its trailing slash. CHROME may be set to the local Chromium executable. Run `python3 -B tests/mobile_household.py`. Two independent 360-pixel profiles join by invitation, share a new RSD account, queue an offline 600 RSD expense and verify the remote report after reconnect. The browser fixture simulates Android consent, connectivity and persistence with disposable synthetic data only. It exercises the real React UI, encrypted client and Python relay.

## Local service

Choose a private directory outside the repository. Provision a random 32-byte registration credential as 64 lower-case hexadecimal digits through a trusted secret manager. The command below is for a temporary local test. It intentionally does not print the credential.

```sh
umask 077
export HOUSEHOLD_DB="$(mktemp -d)/household.sqlite3"
export HOUSEHOLD_REGISTRATION="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
python3 -B backend/household.py
```

The service binds only to 127.0.0.1 on port 8765. The optional HOUSEHOLD_PORT variable selects the port. Retain the database path across restarts for persistent use. Deliver the registration code privately to household creators. It authorizes new household creation and can be rotated by restarting the service with a fresh value. Enrollment retries from previously registered devices still work. A stolen registration code alone gives no read access to an existing household.

A phone requires a separate, authorized deployment behind a TLS terminator with a public DNS name, a system-trusted certificate and port 443. The native client requests only POST /v1/household using application/json. No redirects, URL credentials, cleartext, custom CAs, bare addresses, local names or alternate ports. The client screens DNS results for local addresses and independently uses Android TLS hostname and chain verification. DNS preflight is not address pinning. Use trusted DNS and a controlled endpoint. The server does not fetch URLs.

Before any external operation, review deployment hardening. Isolate the loopback service, expose only the route, limit request size to 16 KiB, enforce request and connection rate limits, prohibit body and credential logging, disable response caching and monitor capacity and backup failures. The built-in HTTP server is a serial local reference service. Review concurrency, abuse resistance and denial-of-service controls before public use. The operation history grows with every accepted edit. Retain it so fresh clients can replay the book. No automatic history expiry or log compaction is configured.

## Two Android clients

1. In Profile open Family budget and Household across devices. Choose Create household. Enter the verified public HTTPS origin and registration code. Opt in and check the native Android trust dialog before accepting. On a second phone use Accept invitation with the same origin. Send the owner's 15-minute code through a confidential authenticated channel. It includes the household key. Keep it out of shared screenshots and logs.
2. Compare member and device ID prefixes with the other person. Pair a second owner device while the first one is still available. Pairing grants the same access as that member. A viewer can read all shared history. An editor can change shared records. Only the owner manages invitations and access. To change someone's role remove that member and invite them again.
3. Add a shared account and set a monthly budget. Create an expense offline, restart, reconnect and verify one copy on the other phone. Copy a selected private income or expense only after checking the preview. The private ledger is never edited. Shared changes and private changes are independent. A repeated selection of the same private transaction is rejected. The limits and summaries use calendar months and the shared account currency.
4. Correct the same amount offline on both devices. The first committed revision is retained. The second phone should offer the server version and its own draft. Verify both choices. Revoke one device, then remove a multi-device member and confirm all affected credentials are rejected. Local copies already downloaded cannot be erased remotely.
5. Verify a locked or backgrounded device does not initiate automatic exchanges. Unlock to resume. Reconnect, manual sync, edits and a one-minute foreground check initiate retries. Unsent drafts remain sealed in the no-backup file. A denied device must be paired again using a valid invitation. Disconnect erases that phone's shared cache, key and unsent drafts after confirmation. It does not revoke the server-side credential. Revoke lost devices separately from a surviving owner phone.

## Recovery and limitations

Back up the service with SQLite's online backup API to a separate access-controlled encrypted volume. Test integrity, record counts, operation sequence and access revocations on a private restored copy. Never reopen an old backup that would revive revoked devices or spent invitations. Stop writes and reconcile missing changes and revocations from a newer consistent copy first. A client refuses a server cursor rollback. If reconciliation is impossible keep the restored instance isolated and recreate the book with a new key and vetted members.

An owner can pair a replacement phone and replay the history. Preserve the last owner phone and key until another owner device has completed sync. Device-only drafts and a lost last encryption key cannot be recovered by the operator. A member who retained a key and obtained new ciphertext outside this service could still decrypt it. After compromise start a fresh household. Editors are trusted. Malformed encrypted writes can block replay and require operator intervention. No automatic key rotation, remote erasure, destructive migration or external deployment is provided. Android TLS, device locking, storage exhaustion, app upgrades with 10014 folder state and physical multi-phone behavior still require verification.
