# Monetra – Politika privatnosti (Android Google Play izdanje)

**Poslednja izmena: 24. decembar 2026.**  
**Developer / kontakt za privatnost:** Marko Milinkovic, markomilinkovic10@gmail.com.  
Odnosi se na Android izdanje aplikacije Monetra distribuirano preko Google Play-a, uključujući interni test. Ne opisuje druga izdanja ili veb-sajt.

## 1. Namena
Monetra služi ličnom vođenju finansijske evidencije i planiranju budžeta. Ne pruža bankarski račun, ne izvršava stvarne uplate, isplate ili prenose, ne pristupa elektronskom bankarstvu, ne traži bankarske lozinke, ne obavlja brokerske usluge i ne odobrava kredite. Računi i prenosi u aplikaciji predstavljaju evidenciju. Nije potreban korisnički nalog kod developera.

## 2. Podaci i svrha obrade
- **Ručni unos i uvoz:** nazivi računa, stanja, valute, prihodi, rashodi, prenosi, kategorije, budžeti, ciljevi, imovina i obaveze, datumi, opisi, napomene, kursevi i datoteke izvoda. Služe obračunu, kategorizaciji, usaglašavanju, izveštavanju i izvozu.
- **Opciono praćenje SMS transakcija:** Android dozvola RECEIVE_SMS dostavlja nove dolazne SMS poruke čak i dok Monetra nije otvorena, uključujući potencijalno nepovezane i osetljive poruke. Monetra proverava tačan naziv ili broj pošiljaoca prema listi koju odredite pre čitanja teksta. Ne pristupa SMS sandučetu, ne preuzima istorijske poruke, ne šalje SMS i ne postaje podrazumevana SMS aplikacija. Može izdvojiti iznos, valutu, trgovca, tip transakcije, poslednje četiri cifre kartice, referencu i raspoloživo stanje. Naziv pošiljaoca ne dokazuje identitet banke.
- **Opciono praćenje bankarskih push obaveštenja:** Android pristup obaveštenjima je širok i može dostaviti nepovezana obaveštenja dok aplikacija nije otvorena. Monetra prihvata samo izabrane, unapred proverene pakete bankarskih aplikacija (za početak Yettel Bank i BPŠ mBank), odbacuje obaveštenja tipa poruka, grupne sažetke i tajna obaveštenja; ne koristi ovaj kanal za čitanje SMS obaveštenja. Skriven ili nepotpun push sadržaj možda nije dostupan.
- **Izbor izvora:** lokalno se proverava da li je instalirana neka od dve navedene bankarske aplikacije. SMS pošiljaoce unosite sami. Izbor i podešavanja ostaju na uređaju.
- **Podešavanja i zaštita:** lokalni proverivač opcionog PIN-a aplikacije (ne bankarskog PIN-a), pravila i podešavanja i konfiguracija šifrovane kopije. PIN ograničava pristup prikazu; nije ključ za šifrovanje baze.
- **Kontakt:** ako pošaljete poruku developeru, on dobija email adresu i sadržaj koji dobrovoljno pošaljete radi odgovora i rešavanja problema. Šaljite samo izmišljene primere, nikada stvarne bankarske poruke, lozinke, OTP, potpune brojeve kartica ili finansijske kopije.

## 3. Prijem SMS-a i pristup obaveštenjima
Oba kanala praćenja su opciona i inicijalno isključena. SMS i bankarski push zahtevaju odvojenu izričitu saglasnost, odgovarajuću Android dozvolu ili poseban pristup, izabrane izvore i posebno uključivanje. Monetra je projektovana da odbacuje neizabrane izvore, filtrira prepoznatljive kodove za autentikaciju, PIN, lozinke i netransakcijska obaveštenja, i maskira obrasce nalik punom broju kartice. Filteri su heuristički i ne garantuju prepoznavanje svakog osetljivog niza. Birajte samo bankarske izvore. Nije potreban direktan pristup SMS sandučetu, kontaktima, lokaciji ili istoriji poziva.

Prihvaćeni događaji se mogu privremeno čuvati u šifrovanom lokalnom redu dok aplikacija nije otvorena. Po otvaranju Monetra izdvaja podatke za pregled ili automatski knjiži dovoljno pouzdane kupovine sa povezanim računom ako korisnik posebno uključi automatsko knjiženje. Nepouzdani i drugi tipovi događaja mogu zahtevati potvrdu. Svaki kanal se može zaustaviti u Automatika i izvodi, njegova dozvola ili pristup opozvati u Android podešavanjima, a događaji obrisati. Zaustavljanje ili detektovan opoziv briše neobrađeni red tog kanala i zahteva novu saglasnost; uklanjanje izvora briše njegove događaje na čekanju. Već proknjižene stavke ostaju. Ručni unos ostaje dostupan.

## 4. Čuvanje, bezbednost i prenosi
Play izdanje obrađuje finansijsku evidenciju, obaveštenja, izbor izvora i izvode lokalno na uređaju, bez slanja na Monetra server. Monetra ne sadrži reklamne ili analitičke SDK-ove. Android finansijski zapisi i red obaveštenja koriste AES-GCM i Android Keystore ključeve; kontrolne kopije migracije čuvaju se šifrovano. Zaštita ne garantuje bezbednost kompromitovanog, otključanog ili rootovanog uređaja. Sistemski backup aplikacije je isključen i koristi se Android zaštita prikaza od snimanja. Čuvajte uređaj i OS bezbednim.

Vi birate datoteke za uvoz i odredište za JSON/CSV izvoz, štampu i PDF putem sistemskih dijaloga. Obične datoteke i štampa mogu sadržati finansijske podatke; ako izaberete cloud lokaciju, štampač ili drugo odredište, pružalac obrade postupa prema svojim uslovima. Dostupan je JSON izvoz šifrovan lozinkom. Koristite snažnu lozinku i odvojenu zaštićenu kopiju. Nema serverske sinhronizacije niti oporavka kod developera. Developer ne prodaje podatke o finansijama ili obaveštenjima niti ih koristi za oglašavanje.

Google Play i Android mogu nezavisno obrađivati podatke radi distribucije, ažuriranja i zaštite aplikacije prema sopstvenim pravilima privatnosti. Play izdanje ne koristi direktni APK mehanizam ažuriranja i nema INTERNET dozvolu. Kursevi se u ovom izdanju unose ručno. Ako se uvedu mrežni dobavljač kurseva ili druge integracije, pre aktivacije će biti opisani tokovi podataka i ažurirana politika i Play deklaracije.

## 5. Rokovi i brisanje
Privremeni red SMS i push događaja podrazumevano čuva podatke 7 dana, uz izbor 1, 7 ili 30 dana i do 500 događaja ukupno (najstariji se brišu ako je red pun). Uspešno preuzeti događaji brišu se iz reda; čišćenje isteklih događaja vrši se prilikom sledećeg odgovarajućeg pristupa redu, ne nužno tačno u trenutku isteka roka. Izdvojeni podaci, podešavanja i proknjižene stavke ostaju do brisanja. Opcija Obriši događaje uklanja red i izdvojene događaje, ali knjiženja ostaju. Stavke evidencije brišite pojedinačno, a kontrolne kopije odvojeno u Podaci i kopije. Za brisanje svih lokalnih podataka isključite praćenje i odaberite Android Podešavanja > Aplikacije > Monetra > Skladište > Obriši podatke (ili deinstalirajte). Pre toga napravite kopiju ako želite da sačuvate podatke. Ručno obrišite izvezene datoteke, udaljene i štampane kopije. Developer ne može daljinski da obriše ili povrati lokalne zapise.

Prepiska sa podrškom čuva se koliko je potrebno za rešavanje zahteva i primenjive obaveze. Možete zatražiti brisanje prepiske u skladu sa primenjivim propisima.

## 6. Izbori i prava
Opciono praćenje odobravate svojom saglasnošću, koju možete povući bez gubitka mogućnosti ručnog vođenja evidencije. U zavisnosti od primenjivih propisa, možete imati pravo na pristup, ispravku, brisanje, ograničenje obrade, prigovor, prenosivost, povlačenje pristanka i pritužbu nadležnom organu. Kontaktirajte developera putem navedene adrese; on nema daljinski pristup lokalnoj evidenciji. U Srbiji je nadležni organ Poverenik za informacije od javnog značaja i zaštitu podataka o ličnosti (https://poverenik.rs/).

## 7. Publika i izmene
Interni test namenjen je pozvanim punoletnim testerima; aplikacija nije projektovana za decu. Politika se preispituje kada se promene dozvole, čuvanje ili integracije. Nova verzija ima datum i dostupna je u aplikaciji i na javnom URL-u politike. Za pitanja o privatnosti koristite kontakt developera.

## Lokalna upozorenja o stanju
U Android Full izdanju slanje upozorenja je opciono i odvojeno od pristupa obaveštenjima banke. Na Androidu 13 i novijim sistem traži dozvolu za slanje. Ako uključite ovu opciju, aplikacija na telefonu čuva šifrovani sažetak povezanih RSD računa (izvor, poslednje četiri cifre, lokalni identifikator, evidentirano stanje, vreme i prag). Za pozadinsku procenu koristi se najviše jedan odgovarajući događaj tokom 24 sata od osvežavanja sažetka. Stariji sažetak se ne koristi i zamenjuje se pri sledećem osvežavanju. Isključivanje lokalnih upozorenja uklanja sažetak. Aplikacija pamti vreme poslednjeg događaja i obaveštavanja radi ograničavanja ponavljanja. Upozorenje ne navodi banku, račun ni iznos i ne menja stanje. Upozorenja možete isključiti u Profilu, u delu za banke i dozvole. Lite izdanje nema prijem SMS poruka, praćenje bankarskih obaveštenja niti slanje ovih upozorenja.
