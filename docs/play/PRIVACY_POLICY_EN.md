# Monetra – Privacy Policy (Android Google Play edition)

**Last updated: 24 December 2026.**  
**Developer / privacy contact:** Marko Milinkovic, markomilinkovic10@gmail.com.  
**Scope:** Monetra Android app distributed through Google Play, including the internal test. This does not describe other Monetra editions or the website.

## 1. What Monetra does
Monetra is a personal budgeting and financial record-keeping tool. It does not provide a bank account, execute payments or transfers, access online banking accounts, ask for banking passwords, provide brokerage services or offer credit. Account and transfer entries are records in your personal ledger. The app can be used without creating a developer-managed account.

## 2. Information processed and why
- **Data you enter or import:** account labels, balances, currencies, income, expenses, transfer records, categories, budgets, goals, assets and liabilities, dates, descriptions, notes, exchange rates and statement files. These support calculation, categorization, reconciliation, reporting and export.
- **Optional automatic transaction tracking:** Android notification access allows the app's service to receive notifications from other apps, potentially including unrelated and sensitive notifications, while Monetra is not open. Monetra is designed to process only bank apps you select and notifications from your default SMS app whose sender label matches your configured list. It does not read the SMS inbox directly, retrieve historical SMS messages or send SMS. It can process information present in visible notification content, such as sender/source, notification time, amount, currency, merchant, transaction type, last four card digits, transaction reference and available balance. Hidden or incomplete notifications may not be usable. A sender label is not proof of a bank's identity.
- **App source selection:** the app queries launcher-visible apps and identifies the default SMS app locally so you can configure sources. Your choices and tracking settings are stored on the device.
- **Security and settings:** local screen-lock PIN verifier if enabled (not a bank PIN), manual tracking rules, settings and encrypted backup configuration. The local PIN restricts viewing; it is not the database encryption key.
- **Communication with the developer:** if you contact the support address, the developer receives your email address and what you voluntarily provide. Use synthetic examples only; never send bank messages, credentials, OTPs, complete card numbers or financial exports. Support data is used for responding to the request and investigating issues.

## 3. Notification access and controls
Tracking is optional, off by default and requires an affirmative choice plus Android's notification-access approval. The app is designed to discard non-selected sources and filter apparent authentication codes, passwords, PINs and other non-transaction content; it redacts patterns resembling full card numbers. These safeguards are heuristic and are not guarantees that every sensitive string is recognized. Do not select non-bank sources. No SMS inbox, contacts, location or call-log access is required.

Accepted notification events may be held in an encrypted local queue while the app is closed. When you open Monetra, it extracts transaction evidence and imports it into your ledger for review or, if you separately enable automatic posting, automatically records sufficiently confident linked purchases. Other or uncertain transactions may need your confirmation. You can disable monitoring in Automation & statements at any time, revoke notification access in Android settings and clear stored events. Revoking access does not delete existing ledger entries. Manual use remains available.

## 4. Storage, security, transfers
The Play edition processes the ledger, notification contents, application selections and statement files on your device, without uploading them to a Monetra server. Monetra does not include advertising or analytics SDKs. Android records and notification queues use AES-GCM with Android Keystore keys; migration checkpoints are encrypted. This does not protect a compromised/unlocked or rooted device in every scenario. The app disables Android system backup for app data and uses Android screen-capture protection. Keep the device and OS secure.

You may select files for import and choose where to export JSON/CSV or print/PDF reports using the system document and print interfaces. Plain files and print jobs may contain financial information. If you choose a cloud location, printer or sharing destination, that provider processes your data under its own terms. Password-encrypted JSON export is available; use a strong passphrase and store a separate protected copy. There is no developer-hosted recovery or sync service. The developer does not sell your financial or notification information or use it for advertising.

Google Play and Android may independently process information required to deliver, update or protect the app, under Google's own privacy terms. The Play build does not make direct APK-update requests and has no Internet permission. Exchange rates are entered manually in this edition. If a network-based rate provider or other external integration is introduced, its data flow will be described and the policy and Play declarations updated before enabling it.

## 5. Retention and erasure
The raw notification queue defaults to 7 days; configurable options are 1, 7 or 30 days. Successfully imported entries are acknowledged and removed from the queue. Expiry cleanup occurs on the next relevant queue access, not necessarily at the exact deadline. Parsed evidence, linked records, settings and ledger transactions remain until you delete them or clear app data. Clearing events in Automation & statements removes queued and processed events but does not delete posted transactions. Delete individual ledger records through the app; remove migration checkpoints separately in Data & backup. To erase all app-held data, disable tracking and use Android Settings > Apps > Monetra > Storage > Clear data (or uninstall). This is destructive: make a backup first if wanted. Also delete exported files and remote/printed copies yourself. The developer cannot recover or remotely erase your local records.

Support correspondence is retained only as needed to resolve the request and meet applicable obligations. You may request deletion of support correspondence subject to applicable law.

## 6. Your choices and rights
You control the optional notification tracking by consent, which can be withdrawn without affecting manual record keeping. Where applicable data-protection law applies, you may have rights to access, correct, delete, restrict or object to processing, obtain portable data and withdraw consent, and lodge a complaint with the competent supervisory authority. Contact the developer at the privacy email above; the developer has no remote access to the local ledger. In Serbia, the supervisory authority is the Commissioner for Information of Public Importance and Personal Data Protection (https://poverenik.rs/).

## 7. Audience and changes
This internal test is intended for invited adults; it is not designed for children. Review the notice when permissions, storage or integrations change. A new version will be dated and made available in the app and at the public policy URL. Contact the developer for privacy questions. 
