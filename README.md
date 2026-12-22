# Personal Finance Tracker 1.0

Aplikacija za jednu osobu radi lokalno u pregledaču. Početna podešavanja su srpski (latinica), EUR, tamna tema i prvi dan kalendarskog meseca. Početna baza ima kategorije bez transakcija.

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
- U Opcijama unesite broj jedinica druge valute za 1 EUR, do šest decimala. Polje bez vrednosti isključuje valutu. Originalni iznosi se čuvaju. Konverzija za svaku stavku koristi trenutno podešen kurs uz zaokruživanje na najbližu stotinku, pola naviše. Promena kursa menja istorijske prikaze. Nema automatskog preuzimanja kurseva.
- Promet filtrira iznose u glavnoj valuti. Analiza prikazuje period od 6, 12 ili 24 meseca zaključno sa odabranim mesecom. Crtica označava da nedostaju podaci. Prikaz rasta od najmanje 50% je jednostavan signal. Poređenja zavise od potpunosti unosa. Za PDF izaberite Analiza → PDF → Sačuvaj kao PDF. Za štampu u boji uključite pozadinsku grafiku ako je ponuđena.

## Zaštita i prenos podataka

Otvorite Opcije → Podaci i kopije → ↓ JSON i čuvajte preuzetu datoteku na sigurnom. CSV sadrži transakcije za tabelarne programe. Samo JSON je potpuna kopija finansijske evidencije. Napravite kopiju pre svake promene uređaja, pregledača ili adrese. Na drugom uređaju otvorite Opcije → Vrati JSON kopiju i izaberite datoteku. Posle validacije potvrdite zamenu svih lokalnih podataka. Uvoz ne spaja evidencije. Dospela ponavljanja mogu se odmah proknjižiti. Limit uvoza je 50 MB.

IndexedDB je vezan za profil i origin. Brisanje podataka sajta, gubitak uređaja ili oslobađanje skladišta pregledača mogu ukloniti podatke. Ne postoji rezervna kopija na serveru. Opcioni PIN od 6 do 12 cifara zaključava prikaz pri pokretanju i povratku nakon minuta u pozadini. Pre prelaska na drugu aplikaciju sačuvajte otvoreni obrazac. Lokalni proverivač PIN-a u localStorage odvojen je od finansijske baze i izuzet iz kopije. PIN nije enkripcija. Osoba sa pristupom profilu može zaobići zaključavanje. Zaštitite uređaj i kopije. Ako zaboravite PIN, možete koristiti JSON kopiju u drugom profilu.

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

Produkcijska verzija je proverena u Chromiumu sa mobilnim prikazom 360 × 800. Provera uključuje manifest i uslove instalacije, CRUD, JSON, PDF izlaz, navigaciju, temu, budžet, ciljeve, kategorije, PIN, ponavljanja i ponovno pokretanje bez mreže. Provera na fizičkom Honor telefonu, MagicOS-u, Android WebView-u i izgradnja Docker slike nisu obavljene. Isporuka je PWA bez APK-a, biometrije ili sinhronizacije. Jezik interfejsa može biti srpski ili engleski. Imena kategorija su podaci i ostaju kako su sačuvana. Za ličnu upotrebu aplikacija čita celu evidenciju u memoriju. Nije testirana sa višegodišnjim evidencijama velike zapremine.
