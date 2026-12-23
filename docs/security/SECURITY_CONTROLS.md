# Controls and residual risks

Mapping is by control family, not an ASVS L2 assessment or MASVS certification. Use current MASVS controls with MASTG device tests.

|References|Implementation and boundaries|
|---|---|
|ASVS 5 V1/V2/V3/V5|React text rendering, strict schemas, formula escaping, size/extension limits, bounded XLSX inflate, CSP and no-referrer meta. Inline style attributes support chart dimensions. Frame blocking needs response headers.|
|ASVS V11/V12/V14, MASVS-STORAGE-1, MASVS-CRYPTO-1/2|Android encrypted ledger, notification queue, encrypted export and certificate checks. PIN is a UI gate. Browser and existing iOS ledgers remain plain.|
|MASVS-PLATFORM-1/2/3, MASVS-PRIVACY-1|Only launcher exported. Listener requires system BIND_NOTIFICATION_LISTENER_SERVICE. Launcher query supports source selection. No FileProvider or external filesystem bridge. FLAG_SECURE, origin allowlist, no frames, no file/content access, blocked WebView network, no debugging. JavaScript interfaces remain callable by compromised bundled code.|
|MASVS-NETWORK-1, MASVS-CODE-2/3/4|INTERNET for native HTTPS update requests. REQUEST_INSTALL_PACKAGES only for user-confirmed self-update. No contacts, SMS, location, broad storage or camera permissions. Fixed URLs and expiry, native prompt, Android installer.|
|NIST SSDF PO.3, PS.1–3, PW.4/7/8, RV.1–3, SAMM Secure Build and Defect Management|Read-only CI by default, explicit action revisions, npm audit, SBOM, static policy gates and incident playbook. No independent review, formal attestation or CodeQL result claimed.|

Critical release blockers before rollout: main branch reported unprotected and external signing controls unverified. Original pipeline could fall back to an old signed APK after a test build. Candidate now requires a protected main manual job and production-signing environment. Configure mandatory build check, reviewer, no force pushes or deletion, owner MFA, restricted workflow edits, environment reviewers and environment-only secrets. Do not retain repository-level signing secrets accessible to arbitrary workflows. Dependabot configuration takes effect after merge. Pattern checks cover tracked files, not historical or provider-level secret scanning.

High: prior plaintext Android ledger and broad access from any script in the local document. Current Android encrypts records and checkpoints; on a rooted device a process can invoke the bridge, alter screen lock or capture decrypted content. Notification filters are heuristic. Use trusted apps only. Clear events and turn monitoring off before switching owners. Raw queue expiry is applied at next access. No biometric requirement or device-credential-bound encryption.

Medium: Pages lacks response CSP, frame protection, nosniff, Permissions-Policy and Referrer-Policy on the measured response. Container configuration monetra.conf supplies headers behind a trusted HTTPS terminator. Redirect and TLS configuration there are operator responsibilities. Do not expose port 8080. Production Pages cannot consume this Nginx file. Avoid embedding and use an isolated HTTPS origin. No site pinning.

Low: D8 without R8, build size warnings, compatibility-only deprecated Android methods, last-event diagnostics only. No clipboard automation. User exports may be copied by other apps.
