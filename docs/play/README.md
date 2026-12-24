# Monetra Full · Google Play submission dossier
**Status:** DRAFT — not submitted, not approved  
**Prepared:** 24 December 2026  
**Scope:** Android Full (not Lite, not PWA/iOS), planned Google Play Internal testing  
**Source baseline:** main commit `895fb7633538a554d8f9627b69c729c7f5552300d4eda426dde6b9c3c4e789b8`; application ID `rs.monetra.personal`.

## Dokumenti / documents
| File | Purpose |
| --- | --- |
| [Privacy policy EN](PRIVACY_POLICY_EN.md) / [SR](PRIVACY_POLICY_SR.md) | Public privacy notice drafts for the Play build |
| [Beta terms EN/SR](BETA_TERMS.md) | Optional internal-test terms, important limitations and feedback rules |
| [Store listing EN/SR](STORE_LISTING.md) | Copy-ready draft metadata, graphic requirements and release notes |
| [Reviewer brief](REVIEWER_BRIEF.md) | Permission justification, test instructions and synthetic example |
| [Consent specification](NOTIFICATION_DISCLOSURE.md) | Exact bilingual consent copy and implementation acceptance criteria |
| [Data safety and declarations](PLAY_DECLARATIONS.md) | Field-by-field proposed answers and data inventory |
| [Play build and signing runbook](PLAY_BUILD_RUNBOOK.md) | Full AAB channel, signing, account setup and Internal testing upload |
| [SMS permission request](SMS_PERMISSION_REQUEST.md) | Core-use exception, restricted RECEIVE_SMS declaration and acceptance gates |
| [Export classification dossier](EXPORT_CLASSIFICATION.md) | Factual encryption inventory and optional inquiry sent to BIS; not a classification decision |
| [Release checklist](RELEASE_CHECKLIST.md) | Setup, technical blockers, evidence, physical acceptance and rollback |
| [Sources and evidence](SOURCES.md) | Official policy references and source paths |

## Status and ownership
The draft includes a dedicated Play Full channel with RECEIVE_SMS for newly incoming bank SMS, separate bank-only push channel, separate native consent gates, bilingual offline/public privacy assets and a protected-main signing workflow. Nothing has been uploaded to Play Console. Local TypeScript lint, 45 tests and direct/Play web builds passed; Chromium regression could not launch in the local environment. Play QA passed on revision 9388e7d5 with a disposable signing key. Owner signing, real-device testing, SMS exception approval and public privacy URL verification remain pending. The optional BIS inquiry does not block candidate signing. Assess applicable export obligations before acknowledging the Play declaration. Main's direct APK and Lite remain separate. The notices and answers apply only to the **Play-specific artifact**, contingent on the release checklist. Do not submit these as final statements for the direct APK. Internal testing does not eliminate sensitive-data obligations.

Owner-confirmed public developer: **Marko Milinkovic**; support/privacy email: **markomilinkovic10@gmail.com**. Before use, verify the mailbox is monitored, intended markets and age audience, effective date, the live privacy-policy URL and final AAB behavior. Confirm the dates, support retention and any outstanding placeholders in the reviewer brief and beta terms. Keep a dated version of the actual policy linked in-app and on Play. Do not publish a placeholder as the live legal notice. The public repository must never include real bank messages, ledger exports, personal addresses, signing secrets or tester email lists.

## Internal testing vs production
Use Internal testing for the owner and explicitly invited testers. Do not enable public distribution yet. Play's current personal-account production access may require a separate closed test with 12 continuous opt-ins for 14 days. Internal-only apps are exempt from the Play Data safety section, but prepare it now for any expansion. Check the actual Console tasks; answer every required declaration truthfully.
