# Monetra 1.4 QA • Uputstvo za Android

Ovo je razvojna verzija iz PR #14. Glavni Play kanal i ranije instalacije ostaju nepromenjeni.

## Instalacija i nadogradnja

1. U postojećoj aplikaciji izvezite šifrovanu rezervnu kopiju i sačuvajte lozinku odvojeno. Na zasebnom testnom uređaju proverite vraćanje kopije sa izmišljenim podacima. Ne delite kopije, SMS poruke ni kodove sa testerima.
2. Iz poslednjeg uspešnog posla Full Play za tačan commit preuzmite ZIP Monetra-Core-QA-disposable-signature. Raspakujte ga i u PowerShell-u proverite `Get-FileHash .\Full.apk -Algorithm SHA256` ili `Get-FileHash .\Lite.apk -Algorithm SHA256`. Uporedite sa SHA256SUMS iz istog paketa i proverite izvor na GitHub-u.
3. QA potpis je privremen. Koristite samo zaseban testni uređaj ili emulator bez postojeće instalacije tog paketa. Otvorite APK na uređaju ako Android dozvoljava instalaciju. Ako je sistem blokira, prekinite. AAB nije instalacioni fajl. Ne šaljite QA AAB na Play.
4. **Ne brišite postojeću aplikaciju.** Za pravu nadogradnju sačekajte odobreno izdanje sa većim versionCode kroz isti kanal i sa istim identitetom potpisa. Za Full iz interne grupe koristite Ažuriraj u Play prodavnici. Za Stable Lite potreban je originalni Lite ključ. Lite i Full čuvaju podatke odvojeno. Povratak na stari kod posle upisa novih polja nije testiran.

## Prvo otvaranje

- Izaberite jezik, valutu, temu i prvi dan obračuna. Dan plate je opcioni. Promena glavne valute ne menja valute postojećih računa. Prazan kurs ne znači nulu.
- Dodajte račune. Prvi tekući račun može zameniti prazan početni račun iste valute. Ako već postoji promet, uredite postojeći račun. Ne unosite dvaput isti početni saldo. Sačuvajte svaki obrazac pre prelaska na sledeći korak.
- Za gotovinu izaberite Gotovina. Za kreditnu karticu prvo otvorite kreditni račun i unesite postojeći dug sa minusom. Kartice su opcione. Na koraku Kartice izaberite „Dodaj ili pregledaj kartice“ ili preskočite ovaj korak. Više kartica može da koristi isti račun. Unosite samo poslednje četiri cifre. Limit ne povećava imovinu.
- U Full verziji odvojeno uključite SMS i bankarska obaveštenja. Unesite tačan naziv pošiljaoca, prihvatite objašnjenje, dodelite dozvolu i uključite praćenje. Za push odaberite instaliranu bankarsku aplikaciju, dajte poseban pristup i uključite ga. Android može ograničiti ove dozvole. Ime pošiljaoca nije dokaz autentičnosti.
- U istom koraku povežite izvor, poslednje četiri cifre i račun. Ponovite za svaki kanal. Proverite anonimni primer lokalno pre nego što uključite pouzdane kupovine. Potvrdite kategorije ručno dok ne proverite pravila. Lokalna upozorenja imaju posebno uključivanje i razmak u minutima. Za opoziv zaustavite kanal i opozovite odgovarajući pristup u Android podešavanjima. Sve je dostupno kasnije kroz Profil.
- Potvrdite pregled. Profil → Vođeno podešavanje ponovo otvara postupak. Lite nudi ručni unos i uvoz izvoda.

## Svakodnevna upotreba

- Početna prikazuje današnji zbir uključenih aktivnih računa, bez kreditnih limita i kreditnih računa. Neto imovina uključuje dugove i procenjene pozicije. Obojeni delovi kruga predstavljaju udele računa. Ako je neko stanje negativno ili nema potrebnog kursa, udeli se ne crtaju. Prihodi i rashodi su za izabrani period do danas. Crtica označava nedostajuću vrednost. Kursevi u Android izdanju unose se ručno kroz podešavanja.
- U odeljku „Potrošnja po danima“ dodirnite datum za pojedinačne troškove. Prenosi nisu uključeni. Mesečni pregled počinje od obračunskog perioda u kojem prvi put pokrenete ovu verziju. Stariji promet ostaje dostupan izborom meseca.
- U Profilu uključite „Prikaži portfolio na početnoj“ ako pratite ulaganja. Isključivanje prikaza čuva sve podatke o ulaganjima.
- Dodirnite račun za detalje. Za podizanje novca izaberite Prenos sa tekućeg računa na gotovinu. Za otplatu kreditne kartice prenesite sa tekućeg na kreditni račun. Proviziju unesite kao poseban trošak. Za novu uplatu ili trošak izaberite račun ili povezanu karticu.
- Proveri stanje → unesite trenutno stanje i prag u valuti računa → Uporedi. Uporedite vreme, rezervacije i naknade. Kod upozorenja iz banke iz detalja unesite nedostajuću stavku samo ako zaista nedostaje. Ručnu proveru ponovite posle knjiženja. Povezivanje zapisa čuva vezu i ne menja saldo. Privremena razlika ostaje otvorena. Odbacivanje zahteva razlog. Korekcija uz potvrdu menja saldo i istoriju, bez prihoda ili rashoda.
- Profil → Uvoz izvoda za očišćen CSV/XLSX, zatim pregled i potvrda. Analiza → Filteri analize za račun, grupu, karticu, kategoriju, vrstu, valutu ili izvor. Snimci neto imovine obuhvataju sve račune.
- Profil → Podešavanja za PIN, kopije, jezik, temu i valutu. Verzija, varijanta, datum i Git SHA su na dnu profila u paketima ovog PR-a.

## Provera na telefonu • još nije izvršena

- [ ] Zabeležiti model, Android, varijantu, potpis i verziju. Testirati novu instalaciju i odvojeno stvarnu nadogradnju sa testnim podacima i originalnim potpisom. Proveriti promet, kartice, pravila, kopije, ciljeve, budžete, portfolio i istoriju pre i posle.
- [ ] Srpski i engleski, svetla, tamna i sistemska tema, veličina teksta, tastatura, Back, zaključavanje, pogrešan PIN, bez interneta.
- [ ] Dodati 180.000 + 155.000 + 50.000 RSD. Platiti gotovinom 500 i podići 2.000 sa prvog računa. Zbir 384.500, gotovina 51.500. Kartica ne dodaje stanje.
- [ ] Odvojeno odbiti, dati, opozvati i ponovo odobriti svaku dozvolu. Neodobren izvor, autentifikaciona poruka i OTP ne smeju napraviti zapis. Lite nema prijem ni ove zahteve.
- [ ] Sa testnim bankarskim podacima ponoviti kupovinu od 3.500 SMS-om i push porukom. Očekuje se jedna kupovina i saldo prvog računa 174.500. Prijavljenih 172.000 otvara razliku 2.500. Proveriti dodir notifikacije, tačan račun, unos troška, zatvaranje upozorenja, zbir 378.500 i rashode 6.500.
- [ ] Ponoviti sa zaključanim telefonom, ugašenim WebView, Battery Saver, posle ubijanja procesa i restarta. Proveriti sakrivanje sadržaja, razmak i duplikate. Posebno zabeležiti izostanak signala pri starom ili potrošenom sažetku.
- [ ] Devizni prenos, nedostajući kurs, povraćaj, rezervacija, kašnjenje, kartice iste banke, dve jednake kupovine, dug i otplata, obnova šifrovane kopije i odbijanje pogrešne lozinke.
