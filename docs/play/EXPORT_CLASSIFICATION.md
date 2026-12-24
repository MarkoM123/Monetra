# Monetra Full — export encryption review dossier

**24 December 2026 • Draft technical facts for qualified export-control review; not legal classification, license, filing or certification.** The developer is in Serbia. Intended distribution is Google Play Internal testing, initially invite-only. Do not select the US export compliance certification merely because standard encryption or public source is used. No export declaration has been accepted.

## Product and cryptography inventory

| Function | Actual implementation | Purpose |
| --- | --- | --- |
| Local financial records | Android Keystore AES-256, GCM / random IV, authenticated data in `android/Vault.java` | Protect ledger stored on Android |
| New SMS / bank push queue | Android Keystore AES-256 in GCM; random IV, per-event authenticated data, see `android/play/PlayCapture.java` | Temporary local protection of accepted transaction alerts |
| Optional password-protected JSON export | Web Crypto PBKDF2-SHA256, 600,000 iterations, random salt; AES-256-GCM and random IV, `src/security.ts` | User-controlled encrypted backup |
| Local PIN verifier | PBKDF2/SHA-256 in `src/lock.tsx` | Local screen-lock verification, not a bank PIN or database key |
| Hashing | SHA-256 for event/statement identity/integrity as implemented | Deduplication and integrity checks |
| Distribution signature | RSA/SHA-256 signed AAB; Google Play App Signing for distribution | Verify origin/integrity; not encryption of financial data |

Uses standard OS/JCA and Web Crypto algorithms, not proprietary encryption, general-purpose crypto library, VPN, messaging platform or cryptanalysis. The app provides personal financial record keeping, including balances, transactions and budgets. The Play candidate has no INTERNET permission, no developer sync/server, no direct APK installer. The user may export their own records locally using Android document/print providers. Direct APK/PWA are separate editions and need separate scope review if distributed. No private keys, passwords, banking messages, or actual financial data are part of this dossier. Public repo: https://github.com/MarkoM123/Monetra ; final source SHA and artifact hash must be added when stable.

## Review questions; no automatic exemption
1. Determine whether EAR applies to the exact Serbia-developed software distributed from Google's servers. Consider origin, incorporated components and actual distribution; do not infer jurisdiction merely from developer location.
2. Determine the correct classification of application-specific local financial-data protection using BIS current Category 5 Part 2 guidance, including primary-function analysis and incorporated crypto. A plausible non-information-security primary function is not a determination. Assess whether 5D002, 5D992.c, EAR99 or another classification is applicable.
3. If mass-market or published-source treatment applies, determine any required classification, notification or reporting and whether invite-only object code meets publicly available criteria. A public GitHub repository alone does not satisfy all conditions. Do not claim an exemption based solely on calling OS cryptography.
4. Confirm applicable limitations to destinations/end users and whether any separate legal obligations apply in Serbia/target countries. Keep evidence and required submissions/approvals. Google Play approval does not determine export classification.
5. Assess applicable obligations before making the Google Play declaration and complete any legally required steps. Seek guidance if uncertain. Google’s [app creation instructions](https://support.google.com/googleplay/android-developer/answer/9859152) require acknowledgment of US export laws. They do not list a BIS response as a standard attachment. This inquiry is advisory and does not gate building or signing.

## References (official)
- Google Play export compliance: https://support.google.com/googleplay/android-developer/answer/113770
- BIS encryption controls: https://www.bis.gov/learn-support/encryption-controls
- BIS classification and primary-function guidance: https://www.bis.gov/learn-support/encryption-controls/5a002-a.1-a.5
- BIS encryption items not subject to EAR: https://media.bis.gov/learn-support/encryption-controls/encryption-items-not-subject-to-ear
- EAR 740 (including 740.17): https://media.bis.gov/regulations/ear/740
- BIS contact and counseling: https://www.bis.gov (use current official Contact/Encryption help channels).

## Inquiry sent with owner's approval (24 December 2026)

Subject: Export classification guidance — Serbian personal budgeting Android app using standard local encryption

Dear Exporter Services / Encryption Controls team,

I am an independent developer in Serbia preparing Monetra, a personal budgeting Android app, for a private Google Play internal test with invited adult testers. It records financial accounts and transactions on the user's phone. Its optional bank SMS and bank push processing is entirely local. There is no app Internet permission, no cloud sync or developer server, no VPN or general-purpose cryptographic tool.

It calls standard Android Keystore/JCA AES-256-GCM for locally stored records and temporary transaction alerts, and Web Crypto PBKDF2-SHA256 (600,000 iterations) with AES-256-GCM for user-controlled password-encrypted JSON backup. SHA-256 supports deduplication/integrity; a local PIN verifier uses PBKDF2. Android distribution uses standard digital app signatures. Source is publicly viewable at https://github.com/MarkoM123/Monetra; the initial compiled Play release would be invite-only.

Before certifying compliance in Google Play, could you advise what facts and procedure are necessary to determine EAR jurisdiction/classification for this product, whether any ancillary/application-specific, mass-market or publicly available source/object-code rules apply, and whether a classification request, notification, report or license is required? I would be grateful for direction to the correct official process; I am not claiming an exemption.

Kind regards,
Marko Milinkovic

**Status:** inquiry sent on 24 December 2026 to the BIS Office of Exporter Services with owner approval; reply pending. No regulatory determination, exemption, certification or filing has been made. Do not send real SMS data, keys or customer records. The owner remains responsible for the declaration and any applicable filings.
