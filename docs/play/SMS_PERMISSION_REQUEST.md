# Restricted SMS permission — proposed Google Play declaration

**Working draft, not submitted or approved.** Full Play candidate, package `rs.monetra.personal`. Requested exception: **SMS-based money management**. Google may grant the exception if the permission is necessary for listed core functionality with no alternative method. See [Use of SMS or Call Log permission groups](https://support.google.com/googleplay/android-developer/answer/10208820) and [sensitive APIs policy](https://support.google.com/googleplay/android-developer/answer/16558241). The policy also prohibits alternative extraction of restricted SMS data. This build deliberately removes that route, even if a prior direct APK had it. If the exception is denied, **do not use notification/accessibility or other fallback to derive SMS data**.

## Exact permission and scope

| Item | Candidate |
| --- | --- |
| Permission requested | `android.permission.RECEIVE_SMS` only |
| Reason | Recognize newly arriving transaction alerts for the user's bank accounts without manual transcription; automatic budget/ledger reconciliation and spending categorization. |
| Mechanism | Android `SMS_RECEIVED` protected broadcast, receiver requires system sender `BROADCAST_SMS`. Explicit pre-grant disclosure, fresh consent, actual runtime grant, exact chosen sender, separate enable switch. |
| Excluded | READ_SMS, SEND_SMS, MMS, SMS inbox history, default SMS role, SMS via notification listener, contacts, call log, device identifiers, network, sharing to developer. |
| Why not alternatives | Manual input does not automatically detect incoming bank alerts. SMS Retriever/User Consent are for appropriate verification workflows, not reliable continuous bank transaction alerts. Some banks do not deliver equivalent push alerts; bank push is independent and cannot read message/SMS notifications. Use neither as a way to evade policy. |
| Data minimization | New SMS only; unrelated sender discarded before body; only enabled selected exact bank sender; filters reject likely authentication/non-transaction text, mask long card-like sequences, cap body size and queue at 500. Local Android Keystore AES-GCM; no app INTERNET permission. Not a guarantee against spoofing or all sensitive strings. |
| User control | Two distinct channels. Denial/back, no grant, no consent, no source or disabled = no capture. Stop or detected revocation clears pending queue and requires fresh consent. Manual ledger remains usable. Auto-posting independently disabled until chosen. |
| Hard restriction | RECEIVE_SMS may be installer-restricted: obtain Google Play approval/allowlisting and verify actual permission behavior, rather than instructing removal of device protection. |

## Copy-ready reviewer answer (after final artifact validation)

Monetra's core use case is personal money management from bank transaction alerts. A user enters exact sender names/numbers from banks that send SMS transaction alerts and separately opts in to receiving future messages for categorization, account matching and reconciliation. This feature cannot continuously recognize incoming SMS through manual entry or verification-code APIs. We request only RECEIVE_SMS to process new messages; the app is not a messaging client and cannot query historical SMS or send messages. Every alert is processed locally with transparent consent and source selection; unrelated senders are discarded before reading the body, apparent authentication/other non-transaction content is filtered, and accepted pending records are encrypted on-device. There is no Monetra data server, ads, analytics or Internet permission. SMS notification extraction is deliberately absent. Users can choose to stop or revoke access at any time. Previously posted records remain until the user deletes them. Independent bank push support is limited to reviewed bank app packages, and only processed with separate consent and access. We request review under the SMS-based money management exception.

## Reviewer evidence — do not fabricate
- Actual final signed AAB manifest includes RECEIVE_SMS alone, protected receiver and notification listener; CI evidence with exact candidate SHA.
- Privacy page checks and bilingual consent screen before each Android permission request. Screenshot/video using synthetic values on a controlled device/emulator: fresh install, decline, accept, SMS permission grant, add exact synthetic sender, enable SMS, receive new synthetic transaction while app closed, open/review/book, withdraw and confirm no further capture; repeat with push independent. A direct UI message preview is not proof of SMS capture.
- Demonstrate SMS sender allowlist, OTP exclusion, multi-part handling, no historical reads, no export to server and revoke. Record actual device/version, permission grant behavior, timestamps and AAB hash; do not expose real messages or card data.
- Where Play Console requests app access, no login or bank account required; local test data and reviewer instructions supplied.
- Complete permission declaration and any questions Google surfaces; answer truthfully. Review/approval remains a release gate; keep Production off.
