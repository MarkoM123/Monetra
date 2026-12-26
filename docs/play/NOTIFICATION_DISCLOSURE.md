# Prominent disclosure and separate consent — Play edition

Draft. The Play-only native dialog in `android/play/BankBridge.java` is the source of truth for actual bilingual text. SMS and bank push are independently gated by versioned affirmative consent, actual Android grant, selected source and activation. No legacy notification-SMS consent or raw queue is reused; the direct APK remains a separate build.

| Channel | What the disclosure says before the permission prompt | User controls |
| --- | --- | --- |
| Incoming SMS | RECEIVE_SMS may deliver all new incoming SMS while the app is closed; checks exact user-selected bank sender before body, never queries history/sends SMS, parses transaction details locally, encrypted temporary queue, filters imperfect. | I agree/Not now, Android runtime permission, add exact bank sender, start/stop SMS. |
| Bank push | Special notification access may deliver all notifications while app is closed; only chosen, reviewed banking packages (Yettel Bank, BPŠ mBank, Banca Intesa, Raiffeisen, OTP, NLB, UniCredit, AikBank), never SMS app or message-style notifications. | I agree/Not now, Android notification-access settings, choose installed reviewed bank, start/stop push. |

Both dialogues disclose on-device-only processing, optional automatic posting, no Monetra data server, revocation/queue deletion, manual use without either grant. Secondary Privacy policy button opens the local bilingual policy. EN/SR text is checked on actual device before submission. Do not preselect agreement or conflate consent with Android's grant.

## Acceptance criteria
- Fresh install: both disabled, even if Android permissions exist. Decline/back grants no consent; revoking one channel does not start/stop the other.
- After explicit consent, actual Android grant and source selection, start that channel. Removing source clears pending records for it. Stopping or detected permission revocation clears that channel's pending raw events, requires fresh consent. Posted ledger stays. Queue is bounded to 500 total, expiry lazy; document limits.
- New SMS must use RECEIVE_SMS via system broadcast (not history, direct messaging, notification-SMS, accessibility or fallback). Verify with only synthetic test data. If Play/OS restricts permission, do not override; request official exception.
- Push only from installed allowlisted bank packages, no arbitrary launcher enumeration, no SMS/messaging-style/group-summary/secret body processing. Verify package & bank identity on actual test device.
- Auto-posting separately chosen, last four digits/card mapping required for linked SMS purchases, uncertain/transfer/ATM events reviewed. Filters are heuristic and sender labels are not authenticated.
- Real Honor/MagicOS consent, denial, revoke and background checks plus actual reviewers' video/screenshots with synthetic data remain pending.
