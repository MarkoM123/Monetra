# Monetra Lite phone test

Separate test application, package rs.monetra.personal.lite. It retains the shared ledger, accounts, cards, investments, budgets, goals, schedules, dashboard, analytics, statement import, reports, local Keystore vault and backup/restore. No NotificationListenerService, BankBridge, bank app enumeration, SMS access, direct update installer or network permission is included in the Lite native build. Automatic SMS/notification ingestion is unavailable. The full application remains unchanged on its own branches.

The phone-test workflow builds and signs the AAB and universal APK with one disposable test key per run; it verifies both signatures and inspects both manifests. Use synthetic data. A new run uses another key and cannot update the former Lite installation. Retain an encrypted backup before testing any later build. No production signing material is involved.

Download the Monetra-Lite artifact from the workflow run and install Monetra-Lite.apk through normal Android installation. AAB is for a test distribution channel. Respect any protection prompt and report a block; no device security changes are required. App installation itself still requires physical verification.
