[Monetra 1.4 QA • Uputstvo i provera na telefonu](docs/core/GUIDE.md) · [Status i ograničenja](docs/core/STATUS.md)

# Monetra
> Android security preview on this branch supersedes historical build, storage and release instructions below. See [SECURITY.md](SECURITY.md).


Aplikacija za jednu osobu radi lokalno u pregledaču. Početna podešavanja su srpski (latinica), EUR, tamna tema i prvi dan kalendarskog meseca. Početna baza ima kategorije bez transakcija.

## Instalacija i objava

- [Potpisani APK 1.1.0](https://github.com/MarkoM123/Monetra/raw/refs/heads/main/android/initial/Monetra.apk) i [SHA-256](android/initial/Monetra.apk.sha256). Za novija izdanja pogledajte [Releases](https://github.com/MarkoM123/Monetra/releases).
- Na Androidu 8+ sa ažurnim Android System WebView otvorite preuzet APK. Ako Android zatraži, dozvolite instalaciju iz tog izvora samo za vreme instaliranja, pa opozovite dozvolu. Paket rs.monetra.personal sadrži lokalne web resurse, ne zahteva pristup internetu i koristi sistemski birač dokumenata za uvoz i izvoz. Za PDF je potrebna Android usluga štampanja. APK je izrađen Android SDK alatima uz Java WebView, bez Capacitor-a. Nije testiran na fizičkom uređaju.
- [PWA](https://markom123.github.io/Monetra/) postaje dostupna nakon aktiviranja [Pages](https://github.com/MarkoM123/Monetra/settings/pages) → Source → GitHub Actions i uspešnog pokretanja [Monetra workflow-a](https://github.com/MarkoM123/Monetra/actions/workflows/monetra.yml) na main. Otvorite adresu u Chrome-u i instalirajte kroz meni.
- PWA, APK i iOS aplikacija ne dele podatke. Za prelazak ručno prenesite JSON kroz Opcije. Uvoz zamenjuje prethodnu evidenciju u ciljnoj aplikaciji. Sačuvajte kopiju pre ažuriranja ili deinstalacije.

## GitHub Actions i potpisivanje

Push na main pokreće provere. Objava sajta na GitHub Pages pokreće se zasebno izborom publish_pages u ručnom toku Monetra. To ne potpisuje Android aplikaciju. Za Google Play Internal Testing pokreni Monetra Full - Google Play sa zaštićene grane main. Bez tajni Android job proverava izgradnju sa privremenim ključem i za objavu koristi isključivo prethodno potpisanu verziju 1.1.0. Privremeni paket se ne distribuira.

Za automatsku objavu budućih verzija istim potpisom, vlasnik postavlja dve tajne u Settings → Secrets and variables → Actions. Iz privatnog paketa za potpisivanje sačuvajte Monetra.p12 i password.txt van repozitorijuma. Na svom računaru uz prijavljeni GitHub CLI, u direktorijumu sa ključem pokrenite

    base64 -w0 Monetra.p12 | gh secret set MONETRA_KEYSTORE_BASE64 --repo MarkoM123/Monetra
    gh secret set MONETRA_STORE_PASSWORD --repo MarkoM123/Monetra < password.txt

Na Windows PowerShell-u uz GitHub CLI koristite

    [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path ./Monetra.p12).Path)) | gh secret set MONETRA_KEYSTORE_BASE64 --repo MarkoM123/Monetra
    (Get-Content ./password.txt -Raw).Trim() | gh secret set MONETRA_STORE_PASSWORD --repo MarkoM123/Monetra

Ne stavljajte ključ i lozinku u Git ili u logove. Čuvajte ih odvojeno na sigurnom. Proverite ko ima pravo izmene workflow-a. Otisak sertifikata SHA-256 je c7c662803f112b04117b7b73dc22984b037607ee49a22223b9baaceb55a530de.

Za ručnu izgradnju na Linuxu potrebni su JDK 21, Android SDK platforma 35, build-tools 35.0.0 i zip. Posle npm ci i npm run build podesite ANDROID_HOME, KEYSTORE, STORE_PASSWORD i veći VERSION_CODE, pa pokrenite bash android/build.sh. Rezultat je out/Monetra.apk.

## Pokretanje

Raspakujte arhivu. Gotov sadržaj direktorijuma dist možete odmah poslužiti na statičkom HTTPS serveru. Za probu na računaru, iz osnovnog direktorijuma pokrenite sledeću komandu i otvorite http://localhost:4173/ u Chrome-u.

    python3 -m http.server 4173 --bind 127.0.0.1 --directory dist

Za rad sa izvornim kodom koristite Node 22.12+ ili 24 i npm.

    npm ci
    npm run dev

Za proveru i izgradnju pokrenite sledeće komande. Razvojni režim ne registruje service worker. Za testiranje instalacije koristite produkcijsku verziju.

    npm run lint
    npm test
    npm run build
    npm run preview -- --host 127.0.0.1

Za opcioni kontejner koristite priloženi dist ili ga ponovo izgradite. Kontejner poslužuje statičke fajlove na portu 8080. HTTPS se završava na vašem reverse proxy-ju ili Gateway-u.

    docker build -t personal-finance:1.0 .
    docker run --rm -p 8080:8080 personal-finance:1.0

## Honor / MagicOS

1. Postavite sadržaj dist na stabilnu HTTPS adresu sa sertifikatom kome telefon veruje. Koristite poseban origin za ovu aplikaciju. Nisu potrebni API, nalog ili udaljena baza. Telefon preko lokalne IP adrese i običnog HTTP-a ne dobija bezbedan kontekst. Direktno otvaranje HTML fajla iz arhive ne omogućava instalaciju.
2. U običnom Chrome profilu na telefonu otvorite tu adresu, sačekajte da se aplikacija učita i osvežite stranicu jednom.
3. U meniju ⋮ izaberite Instaliraj aplikaciju ili Dodaj na početni ekran i potvrdite instalaciju. Naziv opcije zavisi od pregledača.
4. Pokrenite je sa početnog ekrana. Uključite režim rada u avionu, zatvorite i otvorite aplikaciju da proverite lokalnu dostupnost pre oslanjanja na nju.
5. Za nadogradnju objavite novi dist na istoj adresi. Otvorite aplikaciju uz mrežu, zatvorite sve prozore aplikacije i ponovo pokrenite.

## Svakodnevni rad

- Pritisnite +, unesite iznos i sačuvajte. Proverite izabranu kategoriju. Za platu odaberite Prihod, Plata, prečicu za dan plate i po želji Ponavljaj. Datum određuje prvi unos. Dospeli unosi se knjiže pri otvaranju ili promeni dana dok je aplikacija aktivna. Nastavak posle pauze nadoknađuje propuštene datume. Uređivanje pojedinačne stavke ne menja pravilo.
- Neto štednja je zbir prihoda umanjen za rashode. Bez prihoda stopa je neodređena. Prenos ne utiče na saldo. Kategorija Štednja u rashodima predstavlja odlazak novca iz praćenog budžeta. Za raspodelu već evidentiranog novca koristite Ciljeve ili Prenos da izbegnete dvostruko računanje. Procena cilja koristi trenutno izdvojeno podeljeno brojem započetih meseci od kreiranja cilja.
- Mesec nosi naziv meseca u kojem period počinje. Dan 31 u kraćem mesecu znači poslednji dan. Izmena početka perioda menja grupisanje istorije. Budžeti ostaju uz oznaku meseca. Za pragove 70%, iznad 90% i iznad 100% prikazuju se različita upozorenja.
- U Opcijama unesite broj jedinica druge valute za 1 EUR, do šest decimala. Polje bez vrednosti označava nepoznat kurs. Originalni iznosi se čuvaju. Svaka stavka čuva svoj kurs, a konverzija se zaokružuje na najbližu stotinku. Novi kursevi ne menjaju istoriju. Frankfurter je opcioni dobavljač.
- Promet filtrira iznose u glavnoj valuti. Analiza prikazuje period od 6, 12 ili 24 meseca zaključno sa odabranim mesecom. Crtica označava da nedostaju podaci. Prikaz rasta od najmanje 50% je jednostavan signal. Poređenja zavise od potpunosti unosa. Za PDF izaberite Analiza → PDF → Sačuvaj kao PDF. Za štampu u boji uključite pozadinsku grafiku ako je ponuđena.

## Zaštita i prenos podataka

Otvorite Opcije → Podaci i kopije → ↓ JSON i čuvajte preuzetu datoteku na sigurnom. CSV sadrži transakcije za tabelarne programe. Samo JSON je potpuna kopija finansijske evidencije. Napravite kopiju pre svake promene uređaja, pregledača ili adrese. Na drugom uređaju otvorite Opcije → Vrati JSON kopiju i izaberite datoteku. Posle validacije potvrdite zamenu svih lokalnih podataka. Uvoz ne spaja evidencije. Dospela ponavljanja mogu se odmah proknjižiti. Limit uvoza je 50 MB.

IndexedDB je vezan za profil i origin. Brisanje podataka sajta, gubitak uređaja ili oslobađanje skladišta pregledača mogu ukloniti podatke. Ne postoji rezervna kopija na serveru. Opcioni PIN od 6 do 12 cifara zaključava prikaz pri pokretanju i odlasku u pozadinu. Pre prelaska na drugu aplikaciju sačuvajte otvoreni obrazac. Lokalni proverivač PIN-a u localStorage odvojen je od finansijske baze i izuzet iz kopije. PIN nije enkripcija. Osoba sa pristupom profilu može zaobići zaključavanje. Zaštitite uređaj i kopije. Ako zaboravite PIN, možete koristiti JSON kopiju u drugom profilu.

## Arhitektura i spisak fajlova

- index.html, src/main.tsx, src/ui.tsx i src/style.css sadrže React ulaz, hash navigaciju, zajedničke kontrole i teme.
- src/model.ts definiše tipove, podrazumevane kategorije i Zod validaciju. src/db.ts koristi Dexie, transakcije i kontrolu revizije radi sprečavanja prepisivanja iz zastarelih kartica. Verzija 2 dodaje indekse za vrstu i pravilo transakcije. JSON format je verzija 1.
- IndexedDB sadrži transactions (id, date, category, type, auto), cats (id, type, parent, order), budgets (id, month, category), goals (id, deadline), rules (id, next) i meta (id, settings, revision). Identifikatori zapisa su UUID. Iznosi su celobrojne stotinke, kursevi milioniti delovi. last i next se ažuriraju u istoj transakciji kao generisane stavke.
- src/finance.ts obavlja obračune, src/export.ts izvoz, src/dashboard.tsx prikaze i grafikone, src/pages.tsx istoriju, limite, kategorije, pravila i ciljeve, src/editors.tsx unos, src/settings.tsx podešavanja i src/lock.tsx zaključavanje.
- public sadrži app.webmanifest, 192.png, 512.png i mask.png. sw.mjs nakon produkcijske izgradnje pravi dist/sw.js sa spiskom lokalnih resursa. dist sadrži i izgrađene HTML, JS i CSS fajlove.
- package.json, package-lock.json, tsconfig.json, vite.config.js, eslint.config.js, .gitignore, .dockerignore i Dockerfile sadrže konfiguraciju projekta i pakovanja.
- tests/finance.ts pokriva obračune, validaciju i bazu. tests/mobile.py proverava izgrađenu aplikaciju sa Chromiumom i privremenim profilom. Za mobilni test uz aktivni preview pokrenite sledeće u drugom terminalu.

    python3 -m pip install playwright

    TEST_URL=http://127.0.0.1:4173/ CHROME=/usr/bin/chromium python3 tests/mobile.py

## Granice provere

Produkcijska verzija je proverena u Chromiumu sa mobilnim prikazom 360 × 800. Provera uključuje manifest i uslove instalacije, CRUD, JSON, PDF izlaz, navigaciju, temu, budžet, ciljeve, kategorije, PIN, ponavljanja i ponovno pokretanje bez mreže. Provera na fizičkom Honor telefonu, MagicOS-u, Android WebView-u i izgradnja Docker slike nisu obavljene. PWA, APK i iOS aplikacija imaju odvojene baze. Biometrija i automatska sinhronizacija nisu uključene. Jezik interfejsa može biti srpski ili engleski. Imena kategorija su podaci i ostaju kako su sačuvana. Za ličnu upotrebu aplikacija čita celu evidenciju u memoriju. Nije testirana sa višegodišnjim evidencijama velike zapremine.

## Monetra 1.1 — migration and finance model

Before updating any phone, export a JSON backup. Install the new Android APK **over the installed app** (do not uninstall the older version). The application ID and certificate are unchanged. PWA updates use the same URL and IndexedDB name; iOS starts with its own database.

The Dexie schema version is 6, while the JSON document version is 2. On first open, a single database transaction creates a v1 checkpoint, preserves IDs and original amounts, and assigns existing income/expense and recurring rules to one default account per currency. Opening balances start at zero because the previous database had no accounts or opening balances. Existing unlinked transfers remain neutral until explicitly linked. Reconcile the opening balances using real statements; recorded net worth is incomplete until actual assets and debts are entered. Legacy investment/savings outflows are preserved as cash outflows, not retroactively matched to lots. When adding a historical lot whose cash payment was already tracked, leave the cash-account link empty to avoid double recording. Credit balances are signed (negative debt). Account balances are derived, never mutable cached totals. Account opening dates cannot follow assigned transactions.

Transactions use original minor units and stored per-date EUR-based integer rate snapshots (1 EUR = 1,000,000). Old conversions are frozen at the settings available during migration and labeled legacy estimates; true historical rates were never captured in v1. A new daily provider snapshot is saved independently; existing transaction snapshots change only through explicit editing. Use the entry editor's manual override checkbox to correct estimated/missing historical rates. Non-convertible totals show —, not zero. The optional Frankfurter provider retrieves explicitly selected dates without transmitting ledger data. The Android package has no network permission; manual inputs remain available everywhere. Rate history and portfolio valuations are included in the v2 backup. Changing monthly boundaries still regroups reports by design.

Portfolio quantities have 8 decimal places and unit prices 6 decimal places; flows use currency minor units. Sales specify a specific purchase lot, so the cost basis is proportional to its quantity and includes purchase fees. Sales fees reduce realized proceeds. Valuations are manual dated prices; original currency is retained, missing valuations or FX produce unknown portfolio totals. No market prices are fabricated. Portfolio money is separate from ordinary income and expenses. Linked investment accounts represent cash, not duplicate marked-to-market asset values. Reports are recorded net worth, not complete audited statements or tax returns. Goals reserve recorded liquid cash without adding any assets. Forecasts extrapolate unscheduled variable expenses and add known upcoming schedules; income estimate includes recorded and scheduled income only. Comparisons use equivalent elapsed days and are based on recorded entries, which may be incomplete.

Export encrypted backups from Settings with a passphrase of at least 12 characters. The backup envelope uses a random salt (PBKDF2-SHA256 600,000 iterations), unique random 96-bit IV, AES-256-GCM and authenticated version context. Wrong passwords/tampered bytes are rejected before restore. Import either legacy JSON, v2 JSON, or encrypted v2 JSON. The previous ledger is checkpointed before replacing it. Keep a separate backup off-device; the local checkpoints cannot survive device loss or browser data deletion. There is no password recovery.

PIN is still a screen gate, using a salted PBKDF2 verifier; repeated failures are delayed in-session. It locks on backgrounding. Android FLAG_SECURE prevents screenshots/app-switcher capture; iOS covers its window during resign-active and emits a background lock signal. Browser/device environments may differ. **The live IndexedDB database is not encrypted by Monetra. Android Keystore/Apple Keychain-backed database encryption is not enabled.** OS sandbox/device encryption is platform-dependent. Browser storage may be evicted. The verifier is not a database key, and clearing browser data bypasses screen gating. Use long device credentials and encrypted exports. Web Crypto must be available for PIN and encrypted backup features.

## Native iOS

The Xcode project in `ios/App` targets iOS 16.4+ and uses Capacitor 7 and Swift Package Manager, same application identity and bundled offline assets. Import uses the system file picker via WebKit. Native export uses the document share sheet and PDF uses the system print interaction. Build locally on macOS with Xcode and Apple signing:

    npm ci
    npm run build
    npx cap sync ios
    npx cap open ios

Select the App target and a valid development team and provisioning profile; select the iPhone and run. For TestFlight/distribution, archive and sign using the owner's Apple Developer setup. CI compiles an unsigned iOS device app artifact, which cannot be installed directly. No Apple signing credentials are included. PWA on Safari is available separately at the Pages URL.

## QA and CI

GitHub repository uses SHA-256 Git object IDs. Standard checkout initialized SHA-1 and failed with exit 128; CI now initializes the repository format from the SHA length, fetches the exact triggering commit and asserts revision equality. The workflow runs lint, unit and IndexedDB migration tests, TypeScript/Vite build, Chromium mobile PWA QA, Pages deployment, Android package/signature verification, and unsigned iOS compilation. Without the original signing secrets Android CI builds a test package but only publishes the checked-in signed production APK after its SHA-256 and certificate are verified. Version 1.1.0 uses the existing certificate and versionCode 110; subsequent signed CI updates use 110 + run number.

Physical-device checklist (Honor/MagicOS and iPhone): export JSON/CSV to Files, import plain and encrypted JSON, PDF/system printing, rotation and keyboard in entry dialogs, native back navigation, safe areas/cutouts, PIN through background/resume and app-switcher privacy, offline launch/data persistence, upgrade over a populated v1 installation, low storage and app process death during file picker. Chromium tests exercise web equivalents and data migration; APK signature/package verification alone does not verify device behavior. Native iOS unsigned build is not an install test. Live database encryption, biometric access and direct Apple signing/distribution are future work.

## Android preview

[Audit, setup, supported formats, changed files and device test plan](ANDROID-PREVIEW.md)
