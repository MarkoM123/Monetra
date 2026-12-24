# Reviewer brief — optional notification access (English)

**Draft for Play Console, after final AAB acceptance. Not a submitted declaration.**  
App: Monetra, application ID rs.monetra.personal if unchanged. Track: Internal testing. Version/code: [FINAL VERSION]. Developer: Marko Milinkovic. Contact: markomilinkovic10@gmail.com. Privacy policy: [PUBLIC HTTPS URL].

## Core functionality and necessity
Monetra organizes personal finances and helps users record purchases, income and transfers against their own local accounts. Notification access is used only for the optional user-enabled bank transaction alert import feature. It allows eligible bank push alerts and visible SMS notifications to be interpreted without the user retyping each transaction. The manual ledger remains fully usable without granting this access.
The Android notification access grant is system-wide. The application restricts its own processing to user-selected trusted bank apps or sender labels from the default SMS app. The source and sender are checked locally before transaction parsing. Controls reject group summaries, secret notifications, apparent authentication messages and non-transaction patterns; redact long digit patterns; and limit queue payloads. Filters are heuristic and a sender label is not authentication. Raw accepted alerts are kept temporarily under AES-GCM and Android Keystore, then acknowledged after local ingestion. Parsed evidence and selected financial fields remain in the local ledger until the user deletes them. No notification content is transmitted to a Monetra server. No bank authentication, payment initiation, credential collection, SMS inbox reading, SMS sending or call-log access is implemented.
The Play-specific candidate excludes the direct APK installer and has no READ_SMS, RECEIVE_SMS, SEND_SMS, READ_CALL_LOG, QUERY_ALL_PACKAGES, AccessibilityService or broad storage permissions. Verify the compiled manifest and runtime before submitting this text. The native pre-grant consent dialogue is implemented; capture/denial/revocation evidence remains pending.

## Permissions declaration decision
- Notification access uses the Android NotificationListenerService with system binding permission on the service; it is not a dangerous READ_SMS permission. Special access is granted by the user via Android Settings.
- Upload the actual AAB and respond to any declaration Google surfaces. If the form specifically asks for SMS or Call Log permissions, do not claim a permission that is absent. Explain notification-based processing accurately; never claim this approach is exempt from User Data or sensitive APIs policy.
- Google's SMS-based money management exception exists for apps that actually request restricted SMS permissions and are approved for that use. Do not request or apply for that exception in this build unless a deliberate change to permissions and policy review occurs.
- The app does not mimic bank login or impersonate banks; use descriptions of supported formats, not bank endorsements.

## App access instructions (copy only after checking actual UI)
No sign-in, credential, subscription or paid feature is required. A local PIN is optional and should not be set on the fresh reviewer install. Use manual entry or the synthetic message preview in Automation & statements without exposing real messages.

1. Open Monetra and complete or dismiss initial setup, if present. Create a test RSD account named Test card. Add a manual expense to demonstrate the base ledger.
2. Open Automation & statements / Automatika i izvodi. Read the notification disclosure; test both Not now and Continue, then the Android settings screen and optional permission grant.
3. Select a trusted test bank app, or add a test sender label under SMS banke. Choose the correct source and map the synthetic last four digits 1234 to the test RSD account. Enable monitoring only after selection. Auto-posting remains separately optional.
4. Use the built-in preview with synthetic values (see below) to inspect merchant, amount, category, last four digits and suggested account. Preview must not persist a transaction.
5. For end-to-end background notification capture, use a controlled test device/default SMS test fixture delivering a fabricated notification in the actual selected source. A preview alone does not prove Android background capture.
6. Open the app and review the recognized event. A reliable configured purchase may be booked if automatic posting is enabled; transfers, no-card debits and uncertain items require review. Check ledger and available-balance comparison. Disable monitoring and revoke Android access; verify subsequent messages are not queued. Clear events and confirm already posted transactions are retained as documented.

Synthetic examples (not guaranteed bank templates; validate against actual parser with fabricated data, never include full PAN):
- Yettel-style: `Karticom ****1234 iznos 338 Maxi Novi Beograd trenutno raspolozivo 20.000 RSD` (test amount/category/account; exact expected parsing must be recorded).
- Poštanska-style: `Evidentiran je odliv sa racuna u iznosu od 1.500 RSD, raspolozivo stanje 25.000 RSD` (no confirmed card mapping — review, not automatic posting).
- Reject sample: `TEST OTP kod 123456. Ne delite kod.`
- Repeat matched purchase twice to verify duplicate handling; test ATM withdrawal / transfer separately as ledger movement, not ordinary purchase.

## Evidence attachment checklist
If requested by the Console, attach a short video from the actual accepted Play build showing disclosure, explicit user decision, Android access settings, source/mapping configuration, fabricated notification-to-ledger path, revocation and manual fallback. Include captions for the background behavior. A video is not produced here: device test and recording are pending. Share reviewer access with Google only, using synthetic fixtures and no real bank credentials or data. Use current screenshots and actual version/hash when responding to a policy question.
