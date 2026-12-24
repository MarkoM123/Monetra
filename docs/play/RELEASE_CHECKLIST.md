# Monetra Full – Internal testing release checklist (SR)

**Nacrt / gate. Status na 24.12.2026: NIJE SPREMNO ZA UPLOAD.** Dokumenti pripremljeni na osnovu main commit-a navedenog u README. Nijedan korak ispod nije označen kao fizički testiran bez dokaza.

## A. Nalog i Play Console
- [x] Personal developer account verifikovan; Create app dostupan, package rs.monetra.personal slobodan (24.12.2026). Aplikacija još nije kreirana.
- [x] Upit BIS o enkripciji poslat uz izričito odobrenje vlasnika 24.12.2026; odgovor nije preduslov za izradu ili potpisivanje AAB-a.
- [ ] Vlasnik pregledao i potvrdio policy, Play App Signing i export deklaracije nakon provere primenljivih obaveza (EXPORT_CLASSIFICATION.md).
- [ ] Odobrenje Google-a za restricted RECEIVE_SMS: SMS-based money management (SMS_PERMISSION_REQUEST.md). Bez odobrenja nema SMS release-a i nema fallback-a na SMS notifikacije.
- [ ] Create app: Monetra, App, Finance, predlog free, English (US), srpski prevod. Potvrditi izbor vlasnika.
- [ ] Internal testing, kreirati listu testera (može samo vlasnik), bez javnog Production rollout-a. Poziv i Google nalog moraju odgovarati.
- [x] Vlasnik je dostavio naziv developera i javni kontakt u politici: Marko Milinkovic, markomilinkovic10@gmail.com.
- [ ] Potvrditi dostupnost sandučeta, datum primene, rokove za podršku i lokalne pravne obaveze.
- [ ] Objaviti odobrenu politiku (EN/SR) kao aktivnu javnu HTTPS stranicu, dostupnu bez naloga i geografskih ograničenja, ne kao PDF. Npr. odvojena statička stranica na odobrenom hostu ili GitHub Pages nakon provere. Trenutni Pages workflow objavljuje build dist, pa Markdown u docs/ sam po sebi nije URL politike. Dodati link/prikaz u aplikaciju. Proveriti status 200, čitanje bez prijave, datum i identitet.
- [ ] Popuniti App content zadatke i listing prema PLAY_DECLARATIONS.md i STORE_LISTING.md. Učitati samo stvarne screenshotove sa izmišljenim iznosima. Ostaviti Production i Closed testing isključene dok ih vlasnik ne zatraži.

## B. Tehnički release blokatori — main i status Play kandidata

P0 promene za AAB/API 36, uklanjanje updater-a, odvojene native consent/grant gate-ove, novosagrađeni sistemski RECEIVE_SMS receiver, bank-only push i politiku implementirane su na ovoj draft grani. Ponoviti build/CI i fizički test; javni URL, potpisivanje, SMS odobrenje i deklaracije proveriti za distribuciju. Odgovor BIS-a nije standardni zahtev konzole.
| Prioritet | Nalaz | Obavezna akcija |
| --- | --- | --- |
| P0 | android/build.sh pravi samo APK; native manifest/SDK target 35 | Izraditi Play AAB kanal, cilj API 36 ili aktuelni zahtev, proveriti bundletool, migraciju i compatibility; CI generiše potpisan AAB |
| P0 | REQUEST_INSTALL_PACKAGES, Updates receiver/Menu i direktni GitHub update | Potpuno izostaviti installer, installer receiver, update bridge, UI i mrežne update pozive iz Play builda; Play ažuriranja su jedini mehanizam |
| P0 | Proveren postojeći informativni tekst, ne i verzionisana pre-grant saglasnost | Implementirati NOTIFICATION_DISCLOSURE.md; native gate i pozitivan/negativan test |
| P0 | Nema potvrđenog javnog policy linka/prikaza unutar aplikacije | Potvrditi datum i rokove; hostovati i povezati; ne otvarati proizvoljnu WebView navigaciju |
| P0 | PWA/Android rate provider UI zbunjujući: WebView blokira mrežu; tekst o odsustvu INTERNET dozvole zastareo | U Play izdanju onemogućiti mrežnu funkciju i tačno objasniti ručne kurseve ili implementirati i dokumentovati ograničen HTTPS provider. Ne tvrditi da je automatski uvoz funkcionalan bez testa. |
| P0 | Nema dokaza o stvarnom Honor testu niti finalnom manifestu i mrežnoj proveri | Izvršiti matricu ispod i arhivirati dokaze pre slanja |
| P0 | Potpisivanje/identitet Play aplikacije nije potvrđeno | Odabrati Play App Signing i upload ključ; ne mešati Lite i Full, ne oslanjati se na postojeći direct signer bez dogovora |
| P1 | Opciono praćenje čuva privremeni red i dugoročno izdvojene događaje; expiry je lazy | Proveriti opoziv, čišćenje, izveštaje, lokalne checkpoint-e i izvezene kopije |
| P1 | SMS i push mogućnost zavisi od Play dozvole, Android/MagicOS, vidljivosti i formata | Testirati odobren pristup, bez pokušaja zaobilaženja sistemske zaštite; obraditi skriven/ograničen sadržaj kao nedostupan |
| P1 | Srpski UI u delu Automatika ima neprevedene delove | Pre prijave proveriti EN/SR disclosure, glavne sekcije i reviewer tok |

## C. Potpisivanje i bezbedno ažuriranje
- [ ] Odlučiti da li Play zadržava rs.monetra.personal i postojeći Full signing key (ako je legitimno dostupan i želimo kompatibilnost) ili koristi drugi identitet/potpis. Promena potpisa može onemogućiti in-place update postojeće direct instalacije. Lite ima odvojeni paket/bazu.
- [ ] Ako je potrebno preneti postojeće lokalne podatke, napraviti i proveriti password-encrypted JSON restore pre prelaska. Ne deinstalirati popunjenu postojeću aplikaciju pre provere backup-a. Play App Signing key i upload key su različite uloge; odabrani potpis i package name ostaju stabilni.
- [ ] GitHub Actions: zaštićeno okruženje production-signing za Full sa proverom otiska i šifrovanom isporukom AAB-a, upload key kroz environment secrets, least-privilege, bez keystore-a i lozinki u repozitorijumu/artefaktima/logu; monotoni versionCode, manual approval, final .aab i SHA-256. Zahtevati branch protection i proveriti postojeća pravila. Ne pokretati direktno javno objavljivanje.
- [ ] Build npm ci, npm audit, npm test, npm run lint, npm run build, postojeći security testovi plus Play-specific testovi. Proveriti signing cert, bundletool validate, manifest, package, version code, target SDK, listu SDK/dependencies i odsustvo prohibited direct updater komponenti.
- [ ] Proveriti da se Play verzija zaista instalira preko Internal testing, izlaskom novog većeg versionCode ažurirati JE bez brisanja podataka. Uporediti lokalne podatke i postavke nakon update. Ne prikazivati garanciju pre testa.

## D. Test matrica / evidence log
Za svaki red upisati PASS/FAIL, datum, API/MagicOS, app version/versionCode/hash i put do privatnog dokaza. **Svi redovi su PENDING**, ne potvrda testiranja. Koristiti samo sintetičke poruke i test račune.
| ID | Scenario / očekivanje | Status |
| --- | --- | --- |
| T01 | Sveža instalacija: manualni trošak, budžet, analiza rade bez dozvole za obaveštenja | PENDING |
| T02 | Ne sada, back, Android denial, revoke za oba kanala odvojeno; nema hvatanja ili knjiženja neodobrenog kanala; drugi ostaje aktivan | PENDING |
| T03 | Dve EN/SR disclosure pre SMS runtime dozvole i push system settings; potvrda, odvojeno isključenje, politika dostupna | PENDING |
| T04 | Yettel primer 338 RSD, maskirana kartica i Maxi: tačno izvučen iznos, merchant, kategorija i račun nakon mapiranja; FX proveriti | PENDING |
| T05 | Poštanska odliv 1.500 RSD bez kartice: review, ne automatski pogrešan račun; raspoloživo stanje | PENDING |
| T06 | Nepoznat izvor, neizabran SMS sender, SMS aplikacija kroz push, OTP/lozinka, grupno/secret/message-style: bez obrade/knjiženja | PENDING |
| T07 | Ponovljeno obaveštenje, SMS/push duplikat, postojeća ručna transakcija: bez duplog knjiženja; legitimne iste kupovine proveriti | PENDING |
| T08 | ATM i transfer račun–račun: kretanje sredstava, nije rashod; refund, neuspešna/pending transakcija traži adekvatan tretman | PENDING |
| T09 | Zaključan ekran, zatvorena aplikacija, restart, skriven tekst, OS battery limitations: veran status, nema lažne potvrde | PENDING |
| T10 | Queue 1/7/30 dana, plafon 500, ACK i cleanup, revoke, clear events: ne uništava postojeće ledger stavke; test isteka pri narednom pristupu | PENDING |
| T11 | Izvoz/restore encrypted JSON, pogrešna lozinka, tamper fail, checkpoint deletion i clear app data; ne slati osetljiv sadržaj | PENDING |
| T12 | Mrežna provera na stvarnom Play build-u: opening/idle, notification capture, import/export (lokalni fajl), rate screen; nema app-origin upload ledger, notif ili app list; zabeležiti svaki endpoint | PENDING |
| T13 | API 36 / kompatibilnost; Play AAB validate i install/update sa stabilnim identitetom; podaci očuvani | PENDING |
| T14 | App link/policy 200 bez prijave i bez geoblokiranja, app screenshotovi i video tačni; nema privatnih podataka | PENDING |
| T15 | Android UI PIN, FLAG_SECURE, native vault, process death, invalid key, low storage; dokumentovati ograničenja | PENDING |
| T16 | Dva računa + keš, prenos ATM/card, račun po transakciji, budžet i graficiranje decembra; korisnička prihvatljivost | PENDING |

## E. Objavljivanje i novi release

Play Console: verifikacija završena; vlasnik potvrđuje deklaracije nakon provere primenljivih obaveza. Za sada upload/objavu pokrenuti u Console u vlasnikovoj sesiji; ne deliti Google lozinku, MFA ili ključeve. Eventualni kasniji owner-operated CI koristi Google Play Developer API samo u okviru sopstvenog projekta/organizacije, sa uskim dozvolama za test track, zaštićenim tajnama i ručnim odobrenjem. Google-ova API pravila ne dozvoljavaju davanje trećim stranama API pristupa za objavljivanje u ime vlasnika; ne davati API service-account ključ trećoj strani. Vlasnik može kreirati/odobriti release kroz Play Console. Povezivanje API-ja nije zamena za deklaracije i verifikaciju.
1. U Play Console otvoriti Test and release > Testing > Internal testing > Create new release.
2. Podesiti Play App Signing, uploadovati potpisani AAB i proveriti sve poruke. Odgovoriti eventualnim policy zahtevima tačno; ne isključivati zaštite telefona.
3. Posle uspešnog review-a konfiguracije pokrenuti rollout **samo na Internal testing**. Kopirati tester opt-in link i otvoriti ga na Honor telefonu sa istim Google nalogom. Install / Update iz Play Store.
4. Za svaki sledeći release: proveriti promene u permissions, network i data inventory, ažurirati policy ako treba, verifikovati novu verziju, objaviti novi AAB na istom test track-u i ponoviti upgrade test.
5. Ako release ima grešku: pauzirati dostupnost kad Console omogućava, zabeležiti zahvaćenu verziju, pripremiti popravljenu verziju sa višim code (ne obećavati OS downgrade), i zaštititi korisničke podatke. Ako je sigurnosni incident, primeniti [incident response](../security/INCIDENT_RESPONSE.md) i proceniti obaveze obaveštavanja.
