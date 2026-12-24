# Reviewer brief — optional notification access (English)

**Draft for Play Console, after final AAB acceptance. Not a submitted declaration.**  
App: Monetra, application ID rs.monetra.personal if unchanged. Track: Internal testing. Version/code: [FINAL VERSION]. Developer: Marko Milinkovic. Contact: markomilinkovic10@gmail.com. Privacy policy: [PUBLIC HTTPS URL].

## Core functionality and necessity
Monetra organizes personal finances. Its core incoming bank SMS automation avoids manual transcription and supports account-based transaction tracking and balance reconciliation. Request the SMS-based money management exception for RECEIVE_SMS only; see [SMS permission request](SMS_PERMISSION_REQUEST.md). No SMS history, SMS sending or default handler. New SMS is checked against the exact sender list before reading the body. A distinct optional push channel reads only the selected, reviewed bank app packages and never derives SMS content through notification access. Both are off by default with separate affirmative consent, respective grant, source and activation. Bank identity is not guaranteed by a sender label. Relevant text is locally filtered, masked and kept temporarily in an encrypted queue; no app INTERNET permission or developer server. Existing posted records survive withdrawal. Manual entry remains available.

## Permissions declaration decision
- RECEIVE_SMS and system-protected SMS_RECEIVED receiver for new SMS only. Submit accurate declaration for the SMS-based money management exception. Google may deny; do not activate or substitute notification-SMS if denied.
- Push uses Android NotificationListenerService, with separate consent, only installed Yettel Bank / BPŠ mBank package choices. SMS apps and message-style notifications are excluded.
- No READ_SMS, SEND_SMS, Call Log, broad app visibility, AccessibilityService, Internet or direct installer permissions. No bank affiliation or bank login. Validate final compiled artifact; actual Google approval, export confirmation and device evidence remain pending.

## App access instructions (copy only after checking actual UI)
No sign-in, credential, subscription or paid feature is required. A local PIN is optional and should not be set on the fresh reviewer install. Use manual entry or the synthetic message preview in Automation & statements without exposing real messages.

1. Open Monetra and complete or dismiss initial setup, if present. Create a test RSD account named Test card. Add a manual expense to demonstrate the base ledger.
2. Open Automation & statements / Automatika i izvodi. Read separate SMS and push disclosures; test Not now and Continue; grant RECEIVE_SMS for new SMS or separately allow notification access in Android settings.
3. Add exact synthetic SMS sender under SMS banke or choose a supported installed bank app for push. Choose the correct source and map the synthetic last four digits 1234 to the test RSD account. Enable monitoring only after selection. Auto-posting remains separately optional.
4. Use the built-in preview with synthetic values (see below) to inspect merchant, amount, category, last four digits and suggested account. Preview must not persist a transaction.
5. For end-to-end use controlled test device/emulator delivering a fabricated newly arriving SMS through Android SMS_RECEIVED (test fixture, not injected bank data), or a controlled test for bank push from the selected supported bank package. Never spoof a bank or bypass system protections. A preview alone does not prove Android background capture.
6. Open the app and review the recognized event. A reliable configured purchase may be booked if automatic posting is enabled; transfers, no-card debits and uncertain items require review. Check ledger and available-balance comparison. Stop and revoke each channel separately; verify its pending queue is cleared and subsequent messages not queued, the other channel remains independent. Clear events and confirm already posted transactions are retained as documented.

Synthetic examples (not guaranteed bank templates; validate against actual parser with fabricated data, never include full PAN):
- Yettel-style: `Karticom ****1234 iznos 338 Maxi Novi Beograd trenutno raspolozivo 20.000 RSD` (test amount/category/account; exact expected parsing must be recorded).
- Poštanska-style: `Evidentiran je odliv sa racuna u iznosu od 1.500 RSD, raspolozivo stanje 25.000 RSD` (no confirmed card mapping — review, not automatic posting).
- Reject sample: `TEST OTP kod 123456. Ne delite kod.`
- Repeat matched purchase twice to verify duplicate handling; test ATM withdrawal / transfer separately as ledger movement, not ordinary purchase.

## Evidence attachment checklist
If requested by the Console, attach a short video from the actual accepted Play build showing disclosure, explicit user decision, Android access settings, source/mapping configuration, fabricated notification-to-ledger path, revocation and manual fallback. Include captions for the background behavior. A video is not produced here: device test and recording are pending. Share reviewer access with Google only, using synthetic fixtures and no real bank credentials or data. Use current screenshots and actual version/hash when responding to a policy question.
