# Monetra – Politika privatnosti (Android Google Play izdanje)

**NACRT — datum primene [DATUM PRIMENE]; ne objavljivati pre provere finalnog Play paketa i javnog kontakta.**  
**Developer / kontakt za privatnost:** [JAVNI NAZIV DEVELOPERA ILI RUKOVAOCA], [EMAIL ZA PRIVATNOST].  
Odnosi se na Android izdanje aplikacije Monetra distribuirano preko Google Play-a, uključujući interni test. Ne opisuje druga izdanja ili veb-sajt.

## 1. Namena
Monetra služi ličnom vođenju finansijske evidencije i planiranju budžeta. Ne pruža bankarski račun, ne izvršava stvarne uplate, isplate ili prenose, ne pristupa elektronskom bankarstvu, ne traži bankarske lozinke, ne obavlja brokerske usluge i ne odobrava kredite. Računi i prenosi u aplikaciji predstavljaju evidenciju. Nije potreban korisnički nalog kod developera.

## 2. Podaci i svrha obrade
- **Ručni unos i uvoz:** nazivi računa, stanja, valute, prihodi, rashodi, prenosi, kategorije, budžeti, ciljevi, imovina i obaveze, datumi, opisi, napomene, kursevi i datoteke izvoda. Služe obračunu, kategorizaciji, usaglašavanju, izveštavanju i izvozu.
- **Opciono praćenje transakcija:** Android pristup obaveštenjima omogućava servisu prijem obaveštenja drugih aplikacija, uključujući potencijalno privatna i osetljiva obaveštenja, čak i dok Monetra nije otvorena. Aplikacija je projektovana da obrađuje samo odabrane bankarske aplikacije i obaveštenja podrazumevane SMS aplikacije čiji naziv pošiljaoca odgovara listi koju korisnik odredi. Ne čita SMS sanduče direktno, ne preuzima istorijske SMS poruke i ne šalje SMS. Iz vidljivog obaveštenja može izdvojiti izvor, pošiljaoca, vreme, iznos, valutu, trgovca, tip transakcije, poslednje četiri cifre kartice, referencu i raspoloživo stanje. Skriven sadržaj možda nije dostupan. Naziv pošiljaoca ne dokazuje identitet banke.
- **Izbor izvora:** lokalno se prikazuju aplikacije vidljive pokretaču i podrazumevana SMS aplikacija radi izbora izvora. Izbor i podešavanja ostaju na uređaju.
- **Podešavanja i zaštita:** lokalni proverivač opcionog PIN-a aplikacije (ne bankarskog PIN-a), pravila i podešavanja i konfiguracija šifrovane kopije. PIN ograničava pristup prikazu; nije ključ za šifrovanje baze.
- **Kontakt:** ako pošaljete poruku developeru, on dobija email adresu i sadržaj koji dobrovoljno pošaljete radi odgovora i rešavanja problema. Šaljite samo izmišljene primere, nikada stvarne bankarske poruke, lozinke, OTP, potpune brojeve kartica ili finansijske kopije.

## 3. Pristup obaveštenjima
Praćenje je opciono, inicijalno isključeno i zahteva izričit izbor i Android odobrenje. Monetra je projektovana da odbacuje neizabrane izvore, filtrira prepoznatljive kodove za autentikaciju, PIN, lozinke i netransakcijska obaveštenja, i maskira obrasce nalik punom broju kartice. Filteri su heuristički i ne garantuju prepoznavanje svakog osetljivog niza. Birajte samo bankarske izvore. Nije potreban direktan pristup SMS sandučetu, kontaktima, lokaciji ili istoriji poziva.

Prihvaćeni događaji se mogu privremeno čuvati u šifrovanom lokalnom redu dok aplikacija nije otvorena. Po otvaranju Monetra izdvaja podatke za pregled ili automatski knjiži dovoljno pouzdane kupovine sa povezanim računom ako korisnik posebno uključi automatsko knjiženje. Nepouzdani i drugi tipovi događaja mogu zahtevati potvrdu. Praćenje se može isključiti u Automatika i izvodi, Android dozvola opozvati u sistemskim podešavanjima, a događaji obrisati. Opoziv ne briše već sačuvane stavke. Ručni unos ostaje dostupan.

## 4. Čuvanje, bezbednost i prenosi
Play izdanje je projektovano za obradu finansijske evidencije, obaveštenja, izbora izvora i izvoda lokalno na uređaju, bez slanja na Monetra server. Nisu planirani reklamni ili analitički SDK-ovi. Android finansijski zapisi i red obaveštenja koriste AES-GCM i Android Keystore ključeve; kontrolne kopije migracije su projektovane za šifrovano čuvanje. Zaštita ne garantuje bezbednost kompromitovanog, otključanog ili rootovanog uređaja. Sistemski backup aplikacije je isključen i koristi se Android zaštita prikaza od snimanja. Čuvajte uređaj i OS bezbednim.

Vi birate datoteke za uvoz i odredište za JSON/CSV izvoz, štampu i PDF putem sistemskih dijaloga. Obične datoteke i štampa mogu sadržati finansijske podatke; ako izaberete cloud lokaciju, štampač ili drugo odredište, pružalac obrade postupa prema svojim uslovima. Dostupan je JSON izvoz šifrovan lozinkom. Koristite snažnu lozinku i odvojenu zaštićenu kopiju. Nema serverske sinhronizacije niti oporavka kod developera. Developer ne prodaje podatke o finansijama ili obaveštenjima niti ih koristi za oglašavanje.

Google Play i Android mogu nezavisno obrađivati podatke radi distribucije, ažuriranja i zaštite aplikacije prema sopstvenim pravilima privatnosti. Play izdanje ne treba da koristi direktni APK mehanizam ažuriranja. Ako se uvedu mrežni dobavljač kurseva ili druge integracije, pre aktivacije će biti opisani tokovi podataka i ažurirana politika i Play deklaracije.

## 5. Rokovi i brisanje
Privremeni red obaveštenja podrazumevano čuva podatke 7 dana, uz izbor 1, 7 ili 30 dana. Uspešno preuzeti događaji brišu se iz reda; čišćenje isteklih događaja vrši se prilikom sledećeg odgovarajućeg pristupa redu, ne nužno tačno u trenutku isteka roka. Izdvojeni podaci, podešavanja i proknjižene stavke ostaju do brisanja. Opcija Obriši događaje uklanja red i izdvojene događaje, ali knjiženja ostaju. Stavke evidencije brišite pojedinačno, a kontrolne kopije odvojeno u Podaci i kopije. Za brisanje svih lokalnih podataka isključite praćenje i odaberite Android Podešavanja > Aplikacije > Monetra > Skladište > Obriši podatke (ili deinstalirajte). Pre toga napravite kopiju ako želite da sačuvate podatke. Ručno obrišite izvezene datoteke, udaljene i štampane kopije. Developer ne može daljinski da obriše ili povrati lokalne zapise.

Prepiska sa podrškom čuva se koliko je potrebno za rešavanje zahteva i primenjive obaveze; developer mora potvrditi konkretan rok pre objave. Možete zatražiti brisanje prepiske u skladu sa primenjivim propisima.

## 6. Izbori i prava
Opciono praćenje odobravate svojom saglasnošću, koju možete povući bez gubitka mogućnosti ručnog vođenja evidencije. U zavisnosti od primenjivih propisa, možete imati pravo na pristup, ispravku, brisanje, ograničenje obrade, prigovor, prenosivost, povlačenje pristanka i pritužbu nadležnom organu. Kontaktirajte developera putem navedene adrese; on nema daljinski pristup lokalnoj evidenciji. U Srbiji je nadležni organ Poverenik za informacije od javnog značaja i zaštitu podataka o ličnosti (https://poverenik.rs/). Pre objave potrebno je potvrditi primenjive pravne osnove, rok čuvanja prepiske i eventualne međunarodne prenose. Ovo nije konačna pravna procena.

## 7. Publika i izmene
Interni test namenjen je pozvanim punoletnim testerima; aplikacija nije projektovana za decu. Politika se preispituje kada se promene dozvole, čuvanje ili integracije. Nova verzija ima datum i dostupna je u aplikaciji i na javnom URL-u politike. Za pitanja o privatnosti koristite kontakt developera.
