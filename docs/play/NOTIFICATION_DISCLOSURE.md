# Prominent disclosure and consent – implementation specification

**Status:** The Play candidate implements a native bilingual pre-grant dialogue and versioned consent gate (`android/BankBridge.java`, `android/NotificationConsent.java`, `android/BankListener.java`). The wording below is the design specification; verify the actual native wording and all acceptance criteria on device before submission. Google expects meaningful disclosure before sensitive access, not merely a privacy policy link. Display it as a dedicated screen/dialog in the normal activation flow. A permission already granted in Android does not imply agreement to new processing.

## English copy

**Enable bank notification tracking?**

Monetra uses Android notification access to detect transactions in bank alerts, including visible notifications from your SMS app, even when Monetra is not open. Android can give Monetra access to all app notifications. Monetra processes only the bank apps and SMS sender labels you select, to identify amounts, currencies, merchants, card endings, transaction types and available balances.

Accepted alerts are temporarily stored in an encrypted queue on your device. Extracted transaction information is saved locally for review or optional automatic posting. Monetra does not send notification contents or your ledger to its servers. Filters attempt to exclude authentication codes and other unrelated messages, but are not perfect.

Tracking is optional. You can stop it in Automation & statements, revoke notification access in Android Settings, and clear events. Manual entry works without this permission.

Buttons: **Not now** | **I agree – continue to Android settings**  
Secondary link: **Privacy policy**

## Srpski tekst

**Uključiti praćenje bankarskih obaveštenja?**

Monetra koristi Android pristup obaveštenjima za prepoznavanje transakcija iz bankarskih obaveštenja, uključujući vidljiva obaveštenja SMS aplikacije, čak i kada Monetra nije otvorena. Android može omogućiti Monetri pristup svim obaveštenjima. Monetra obrađuje samo izabrane bankarske aplikacije i SMS pošiljaoce radi prepoznavanja iznosa, valuta, trgovaca, završnih cifara kartice, tipa transakcije i raspoloživog stanja.

Prihvaćena obaveštenja privremeno se čuvaju u šifrovanom redu na uređaju. Izdvojeni podaci se čuvaju lokalno radi pregleda ili opcionog automatskog knjiženja. Monetra ne šalje sadržaj obaveštenja ili tvoju evidenciju na svoje servere. Filteri pokušavaju da isključe autentikacione kodove i nepovezane poruke, ali nisu nepogrešivi.

Praćenje je opciono. Možeš ga zaustaviti u Automatika i izvodi, opozvati pristup u Android podešavanjima i obrisati događaje. Ručni unos radi i bez ove dozvole.

Dugmad: **Ne sada** | **Slažem se – nastavi u Android podešavanja**  
Dodatni link: **Politika privatnosti**

## Acceptance criteria
- Default off: neither listener data processing nor auto-posting until explicit current-version consent, source configuration, activation and actual Android grant.
- Show the disclosure before any route opening notification access settings. Back/dismiss/Not now cannot enable monitoring. Save affirmative choice and version locally; request fresh consent after material changes or withdrawal. Do not preselect agreement. Display terms in selected language; don't force the consent to use manual finance features.
- Prevent capture at the native boundary if consent/activation is absent. If system grant is revoked, stop processing/importing; show correct status, do not silently re-enable. Stop option and separate clear-events option must be discoverable.
- Verify retention when disabled, revoked, expired and after process restart. Current queue expiry is lazy. Explicitly inform users that booked transactions are retained and exports are outside app deletion.
- Require separate user opt-in for automatic posting and source selection. Use only trusted bank sources; do not automatically trust a visible sender label.
- Verify on Honor/MagicOS and supported Android; obscured/redacted content and restricted notifications cannot be reconstructed or bypassed.
- Add an accessible in-app privacy-policy screen or safe external browser link using the confirmed public URL; keep WebView origin restrictions intact. No generalized web navigation through the native bridge.
