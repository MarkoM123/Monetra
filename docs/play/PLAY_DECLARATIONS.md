# Play Console forms and data inventory

**Working answers, not an attestation.** This inventory is based on inspected main code and the intended Play-only release. The current direct APK differs. Finalize against exact AAB, merged manifest, dependencies, device network trace and actual live policy. If the Console's options differ use the closest accurate option; never pick a false negative to pass review.

## App content and distribution

| Console item | Proposed answer / action | Condition |
| --- | --- | --- |
| Track | Internal testing | Add owner Gmail and any explicitly invited tester; do not commit addresses |
| App access | All functions accessible without developer account; optional Android access and user-defined local PIN | Fresh install, synthetic preview and reviewer steps verified |
| Ads | No | Verify final artifact contains no ads or SDK |
| Target audience | Adults 18+ for internal test | Owner confirm; complete questionnaire honestly, avoid child-directed claims |
| Content rating | Complete IARC questionnaire in Console | Do not invent assigned rating; money record keeping, no real gambling/trading or UGC service |
| Privacy policy | Public HTTPS, non-editable to viewers, no login/geofencing, stable URL; same policy available inside app | Developer name and contact provided; confirm date and deploy on approved host |
| Financial features | **Yes; declare relevant features**, not "none". Support services: **Other** for budget and transaction tracking. Assess **Stock trading and portfolio management** for actual portfolio tracking if form groups them; disclose portfolio functionality even though there is no trading. | Do not select real payment, money transfer, lender, insurance, crypto wallet/exchange, brokerage or financial advice unless actual implementation warrants it. Ledger movements are not payment services. Verify actual form choices and local requirements. |
| SMS / Call Log | Restricted RECEIVE_SMS only. Request **SMS-based money management** exception; see SMS_PERMISSION_REQUEST.md. No READ_SMS, SEND_SMS, MMS or Call Log permissions. | Google approval required; declare accurately, no SMS via notification fallback. If rejected, stop the SMS feature in the Play artifact rather than bypass it. |
| Account deletion | No Monetra account creation or server login; bank-account records are ledger objects not login accounts | Verify actual artifact. Provide local data deletion controls; reassess if user registration is added. |
| Data safety | Internal-only track is exempt from published section; prepare answers now for closed/open/production | Form may still appear as setup task; never use exemption to ignore privacy rules. |
| App signing | Play App Signing + dedicated upload key; stable app signing identity and package | Owner chooses identity before first upload; do not conflate direct APK signer and Play signing key. |

## Permission inventory

Direct source `android/AndroidManifest.xml` requests INTERNET and REQUEST_INSTALL_PACKAGES. Play candidate `android/play/AndroidManifest.xml` requests neither; it requests RECEIVE_SMS and optional POST_NOTIFICATIONS, registers a system-sender-protected SMS_RECEIVED receiver, and retains a separate NotificationListenerService guarded with BIND_NOTIFICATION_LISTENER_SERVICE. Exact package queries are restricted to reviewed Yettel Bank and BPŠ mBank. No READ_SMS/SEND_SMS/CALL_LOG/contacts/location/broad external storage permissions found in this Play manifest. The dedicated Play build excludes the direct installer/receiver and bridge; confirm the compiled bundle and package/service declarations with CI. Notification access is broad at OS level; source filtering is app-side. SMS_RECEIVED delivers new SMS even while the app is closed, not history. The Play push implementation does not inspect SMS applications, messaging-style notifications or default-SMS alerts; no indirect fallback. Do not describe the permission as restricted by Android exclusively to bank notifications.

## Data safety inventory — proposed local-only Play design

| Play data type / information | Accessed or held | Intended destination / collection |
| --- | --- | --- |
| Financial information: account/balance, purchase history, credit/debt/portfolio records, transfer ledger | Yes, manual/import/detected | Local encrypted ledger, optional user exports. No automatic off-device transmission |
| SMS/MMS / other messages: visible selected transaction alert | Yes, newly arriving SMS via RECEIVE_SMS only after consent, and bank push; no direct SMS history | Local temporary encrypted queue and retained extracted evidence; no server transfer |
| App activity / installed apps: two bank package IDs and their installed labels | Yes, for source selector and saved allowlist | Local only; no usage analytics |
| Personal info: names/notes or arbitrary text entered in transactions or imported statements | Possible | Local, optionally included in user-directed files |
| Files and docs: selected CSV/XLSX/JSON imports, exports/print | Yes, with Android document/print UI | User chooses source/destination; review explicit user-directed sharing exception and providers |
| Device or other IDs, diagnostics/crash logs, interaction telemetry | No collection found in reviewed application integration; do not assume OS/Play telemetry is app collection | Confirm dependency and network inspection before assertion |
| Contacts, location, microphone, camera, call history, browsing history | Not required by current manifest | Verify final manifest and runtime |
| Support email/content | Only if user voluntarily contacts developer outside app | Support mailbox; confirm provider, applicable disclosure, retention and deletion process |
| Exchange rate lookup | Current Android WebView blocks network loads; web provider exists with date/base/quotes | Play candidate disables the network provider; manual rates remain available. Confirm actual artifact |
| Direct update requests | Present in current direct build | Excluded in the Play candidate; verify compiled DEX and UI. Google Play handles distribution independently |

According to Google's Data safety definitions, merely local processing is not off-device collection. User-directed export/share may fall under the documented user-initiated transfer exception; verify the exact implementation and disclosure. **Proposed answers only after validation of no app or SDK off-device data collection or sharing:** no collection and no sharing. If a single SDK/network request collects covered data, declare its actual purposes, required/optional status, transit encryption and deletion. Do not assert that all data is encrypted in transit merely because no transfer is designed; answer the Console's conditional questions as shown. Server account deletion is not applicable to this local ledger, but users can erase local records and app data.

## Privacy and legal confirmation
- Owner provided public developer name Marko Milinkovic and support/privacy email markomilinkovic10@gmail.com. Confirm effective date, monitored mailbox, location/markets, age audience, support retention and mailbox provider. No private ID, address, card information or credentials in this public repo.
- Determine applicable legal bases for optional consent, requested local features and support correspondence; confirm applicable privacy obligations and international transfer details, and whether additional notices or records are needed under Serbian law or law in target markets. Obtain qualified legal review before commercial distribution. This dossier is not a legal opinion.
- Provide a real support process: acknowledge and answer privacy requests within applicable deadline; do not request bank statements or identity documents when unnecessary. Explain that developer cannot access local ledger. Handle accidental sensitive content privately and delete when lawful.
- Maintain change review whenever permissions, SDK, network, analytics, account creation or financial services change.
