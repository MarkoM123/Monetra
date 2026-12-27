# Monetra • Android Full

## Nadogradnja

Sačuvajte šifrovanu rezervnu kopiju. Kada izdanje postane dostupno, na istom Google Play nalogu otvorite Monetru i izaberite Ažuriraj. Nemojte brisati aplikaciju niti instalirati QA paket preko Play verzije.

## Prvo otvaranje

- Izaberite jezik, valutu, temu i prvi dan obračuna. Dan plate je opcioni. Promena glavne valute ne menja valute postojećih računa. Prazan kurs ne znači nulu.
- Račune i gotovinu dodajte sami kroz Profil → Računi i gotovina. Na praznoj početnoj izaberite Dodaj prvi račun. Stari prazan sistemski račun bez veza se uklanja. Računi sa prometom ostaju.
- Za gotovinu izaberite Gotovina. Za kreditnu karticu prvo otvorite kreditni račun i unesite postojeći dug sa minusom. Kartice su opcione. Na koraku Kartice izaberite „Dodaj ili pregledaj kartice“ ili preskočite ovaj korak. Više kartica može da koristi isti račun. Unosite samo poslednje četiri cifre. Limit ne povećava imovinu.
- U profilu otvorite automatiku. Za SMS izaberite banku i proverite prikazane nazive. Ako se naziv razlikuje, otvorite Drugi pošiljalac. Naziv nije dokaz identiteta. Za push izaberite pronađenu aplikaciju Yettel Bank, BPŠ mBank, Banca Intesa Mobi, Raiffeisen, OTP, NLB, UniCredit ili AikBank (ako je instalirana; novi formati zahtevaju potvrdu). Odobrite i uključite svaki izvor zasebno. Obrađuju se samo nove poruke.
- Kod prve kupovine proverite predloženi račun. Predlog se pojavljuje ako se poslednje četiri cifre poklapaju sa samo jednom odgovarajućom karticom. Potvrdite i zapamtite vezu za svaki izvor. U Pravilima knjiženja možete uključiti automatsko knjiženje pouzdanih kupovina i ručno urediti veze. Za opoziv zaustavite kanal i opozovite dozvolu u Androidu.
- Potvrdite pregled. Profil → Vođeno podešavanje ponovo otvara postupak. Lite nudi ručni unos i uvoz izvoda.

## Svakodnevna upotreba

- Početna prikazuje današnji zbir uključenih aktivnih računa, bez kreditnih limita i kreditnih računa. Neto imovina uključuje dugove i procenjene pozicije. Obojeni delovi kruga predstavljaju udele računa. Ako je neko stanje negativno ili nema potrebnog kursa, udeli se ne crtaju. Prihodi i rashodi su za izabrani period do danas. Crtica označava nedostajuću vrednost. Kursevi u Android izdanju unose se ručno kroz podešavanja.
- U odeljku „Potrošnja po danima“ dodirnite datum za pojedinačne troškove. Prenosi nisu uključeni. Mesečni pregled počinje od obračunskog perioda u kojem prvi put pokrenete ovu verziju. Stariji promet ostaje dostupan izborom meseca.
- U Profilu uključite „Prikaži portfolio na početnoj“ ako pratite ulaganja. Isključivanje prikaza čuva sve podatke o ulaganjima.
- Dodirnite račun za detalje. Za podizanje novca izaberite Prenos sa tekućeg računa na gotovinu. Za otplatu kreditne kartice prenesite sa tekućeg na kreditni račun. Proviziju unesite kao poseban trošak. Za novu uplatu ili trošak izaberite račun ili povezanu karticu.
- Dodirnite račun na početnoj → unesite trenutno stanje i prag u valuti računa → Uporedi. Uporedite vreme, rezervacije i naknade. Kod upozorenja iz banke iz detalja unesite nedostajuću stavku samo ako zaista nedostaje. Ručnu proveru ponovite posle knjiženja. Povezivanje zapisa čuva vezu i ne menja saldo. Privremena razlika ostaje otvorena. Odbacivanje zahteva razlog. Korekcija uz potvrdu menja saldo i istoriju, bez prihoda ili rashoda.
- Profil → Uvoz izvoda za očišćen CSV/XLSX, zatim pregled i potvrda. Analiza → Filteri analize za račun, grupu, karticu, kategoriju, vrstu, valutu ili izvor. Snimci neto imovine obuhvataju sve račune. U Finansijskom pregledu otvorite Detalji troškova i planirane obaveze za razradu procena.
- Profil → Podešavanja za PIN, kopije, jezik, temu i valutu. Verzija, varijanta, datum i Git SHA su na dnu profila u paketima ovog PR-a.

## Provera na telefonu • još nije izvršena

- [ ] Zabeležiti model, Android, varijantu, potpis i verziju. Testirati novu instalaciju i odvojeno stvarnu nadogradnju sa testnim podacima i originalnim potpisom. Proveriti promet, kartice, pravila, kopije, ciljeve, budžete, portfolio i istoriju pre i posle.
- [ ] Srpski i engleski, svetla, tamna i sistemska tema, veličina teksta, tastatura, Back, zaključavanje, pogrešan PIN, bez interneta.
- [ ] Dodati 180.000 + 155.000 + 50.000 RSD. Platiti gotovinom 500 i podići 2.000 sa prvog računa. Zbir 384.500, gotovina 51.500. Kartica ne dodaje stanje.
- [ ] Odvojeno odbiti, dati, opozvati i ponovo odobriti svaku dozvolu. Neodobren izvor, autentifikaciona poruka i OTP ne smeju napraviti zapis. Lite nema prijem ni ove zahteve.
- [ ] Sa testnim bankarskim podacima ponoviti kupovinu od 3.500 SMS-om i push porukom. Očekuje se jedna kupovina i saldo prvog računa 174.500. Prijavljenih 172.000 otvara razliku 2.500. Proveriti dodir notifikacije, tačan račun, unos troška, zatvaranje upozorenja, zbir 378.500 i rashode 6.500.
- [ ] Ponoviti sa zaključanim telefonom, ugašenim WebView, Battery Saver, posle ubijanja procesa i restarta. Proveriti sakrivanje sadržaja, razmak i duplikate. Posebno zabeležiti izostanak signala pri starom ili potrošenom sažetku.
- [ ] Devizni prenos, nedostajući kurs, povraćaj, rezervacija, kašnjenje, kartice iste banke, dve jednake kupovine, dug i otplata, obnova šifrovane kopije i odbijanje pogrešne lozinke.

## SMS • 1.3.10005

- U Profilu otvorite automatiku i izaberite SMS banke. Proverite dozvolu, saglasnost i oznaku pošiljaoca. Ako je praćenje uključeno, videćete vreme poslednjeg prihvaćenog SMS-a ili obaveštenje da još nema poruka.
- Ranije izabran profil Poštanske prepoznaje i oznaku `posted`. Odliv u dinarima bez opisa trgovca ide u Pregled događaja. Proverite račun i odaberite trošak ili prenos. Ako ste ga već ručno uneli, nemojte ga ponovo knjižiti.
- Opciono uključite „Obavesti me o odlivu za proveru” i dozvolite Android obaveštenja. Za nove poruke oblika „Evidentiran je odliv sa računa…” obaveštenje otvara pregled bez prikaza iznosa. Stari SMS se ne učitavaju.
- Oznake običnog SMS-a [NLB](https://www.nlb.rs/stanovnistvo/pomoc-i-alati/sigurnosne-preporuke/opste-bezbednosne-preporuke) i [Raiffeisen](https://preview.raiffeisenbank.rs/sr/news/2024/bezbednost/saveti-u-vezi-sa-prevarnim-porukama.html) se biraju posebno. Nisu potvrđeni svi formati prometa. Ne uključujte automatsko knjiženje dok ne proverite stvarne primere. Brojevi interaktivnih servisa nisu deo tih opcija.


## Uputstvo u aplikaciji i primer

Profil → Uputstvo za korisnike objašnjava naziv, banku, tip i valutu računa, početno stanje i datum, uključivanje u zbir, kartice i poslednje četiri cifre, kategorije, transfere, dozvole, prag razlike i kopije. Primer sa tri računa koristi isključivo izmišljene podatke.

Profil → Banke, SMS, dozvole i pravila → Obaveštenja i razlike stanja: uključiti i obaveštenja o transakcijama za proveru i upozorenja o razlikama; proveriti Android dozvolu. Uplata može biti sopstveni transfer: izabrati Prenos, račun sa kog je novac poslat i račun koji ga je primio. Saldo iz poruke pripisuje se primaocu. Dve poruke za isti transfer povezati sa istom stavkom bez ponovnog knjiženja.

Intesa: izabrati tačan SMS naziv pošiljaoca kroz Drugi pošiljalac (nije potvrđen), ili instaliranu Banca Intesa Mobi aplikaciju za push. Format POTROSNJA po kartici prepoznaje iznos, datum, trgovca i raspoloživo stanje. Ako je kupovina u EUR a račun u RSD, uneti stvarno zaduženje u RSD sa bankarskog izvoda pre potvrde; nema procenjenog preračunavanja. Dodatne banke imaju proverene identifikatore aplikacija, ali ne i format svake poruke. Njihove transakcije se proveravaju ručno.


### Provera obaveštenja i prijavljenog salda

Obaveštenja o novim prihvaćenim bankarskim događajima i mogućoj razlici uključena su po podrazumevanom za aktivno praćenje; prethodno izričito isključivanje se poštuje. Android mora da dozvoli obaveštenja Monetri i njenim kanalima. Ako nema dozvole, na početnoj se pojavljuje dugme za uključivanje. Profil → Banke, SMS, dozvole i pravila → Obaveštenja i razlike stanja → Pošalji probno obaveštenje. Proveriti da li Android prikazuje obaveštenje i da li lokalna dijagnostika prijavljuje poslato ili blokirano. Ovaj test ne kreira transakciju.

Saldo prihvaćene poruke prikazuje se i pre potvrde transakcije. Razlika je privremena, nije automatski rashod. Poruke bez broja kartice mogu da se povežu sa računom po izabranom pošiljaocu bez poslednje četiri cifre. Za Yettel i BPŠ može se prikazati predlog ako postoji tačno jedan račun iste valute sa odgovarajućim imenom banke. U slučaju više mogućnosti potrebno je izabrati račun; saldo se i tada vidi u pregledu događaja. Native pozadinski obračun RSD poredi samo svež zaštićen snimak stanja; nakon jednog događaja na računu, sledeći događaji zahtevaju osvežavanje iz glavne evidencije. Android ograničenja i korisničke dozvole ostaju na snazi.

### Provera salda iz poruke
Otvori račun ili Pregled događaja. Ako banka nije povezana, izaberi račun u valuti prijavljenog salda. Uporedi saldo na vreme poruke. Za pogrešno početno stanje upiši razlog i izaberi „Potvrdi korekciju“. Iznos je unapred izračunat. Korekcija ostaje u istoriji računa, zatvara stavku i ne ulazi u prihod ili potrošnju. Za stvarni prenos izaberi knjiženje ili poveži već evidentiran prenos. Nemoj oboje. Kod mogućeg duplikata prvo proveri povezanu stavku.

Primer sa izmišljenim iznosima — Monetra 2.000 RSD, banka 1.900 RSD. Uz razlog „Pogrešan početni saldo“ potvrđuješ −100 RSD. Za brisanje pojedinačne poruke otvori je i izaberi „Obriši događaj“. Gubi se podatak o izvoru te poruke i njena provera, a knjiženja i korekcije ostaju.

U pravilima izaberi izvor i račun. Za poruke o uplati na račun ostavi polje kartice prazno. Za kartične kupovine unesi poslednje četiri cifre. Sačuvaj pravila. Android pristup, saglasnost u Monetri i izbor instalirane podržane aplikacije su odvojeni. Praćenje uključi tek za željenu banku.

### POSTED i snimci ekrana
Poruka „Evidentiran je odliv“ može biti prenos ili trošak. U pregledu bankarskih događaja izaberi „Trošak ili prenos“, proveri već upisan iznos i račun, odaberi kategoriju ili odredište prenosa i potvrdi. Ako je prenos već unet, poveži ga sa postojećom stavkom. Kartična poruka „Plaćeno kart.br.“ može se automatski knjižiti uz sačuvano pravilo za karticu, uključenu automatiku i prepoznatu kategoriju.

U Android aplikaciji otvori Profil → Snimci ekrana i potvrdi dozvolu. Zaštita se vraća pri napuštanju aplikacije, ponovnim dodirom opcije ili nakon pet minuta. Dok je zaštita isključena moguće je i snimanje ili deljenje ekrana. Ne snimaj PIN ili stvarne bankarske podatke. Pre deljenja sakrij identifikatore i iznose.

## Full 10012 · Interni test / Internal testing

- Dugme + je u donjoj traci. Izaberi trošak, prihod ili prenos. Za prenos sa provizijom unesi i kategoriju provizije. Provizija ostaje poseban rashod, pa je naknadno izmeni zasebno.
- Boja tačke otvara Automatiku. Siva označava ručni režim, zelena aktivne izabrane kanale, žuta delimičan problem i crvena prekid. Proveri Android pristup obaveštenjima ako SMS radi, a bankarske poruke kasne.
- Zvono prikazuje stavke iz trenutne evidencije i aktivna upozorenja. Brisanje iz zvona ne briše promet i ne rešava razliku. Rok 7–365 dana važi za transakcije u zvonu. Oko prikriva iznose za pregled. Pre slanja snimka proveri i slobodan tekst, imena i polja za unos.
- Profil → Podešavanja → Zaključavanje ekrana. Sačuvaj Monetra PIN od 6 do 12 cifara. Za dodavanje biometrije ponovo unesi PIN i potvrdi sistemski zahtev. Na Full Android 11+ sa jakom biometrijom to uključuje i otključavanje šablonom, lozinkom ili PIN-om uređaja. Posle promene otiska koristi Monetra PIN, isključi i ponovo uključi biometriju. Postojeći PIN zadržava trenutno zaključavanje dok ne izabereš drugi rok. Novi PIN podrazumeva 30 sekundi. Snimci su u Profil → Bezbednost i privatnost. Zaštita se vraća posle pet minuta ili izlaska iz aplikacije.
- U Analizi dodirni stub za dnevnu listu. Procene se prikazuju tek od pet dana sa rashodima u rasponu od najmanje sedam dana. To je minimum za prikaz, bez garancije pouzdanosti.

### Release notes

SR · Nova početna, budžet i brzi unos iz donje trake. Zvono sa istorijom, skrivanje iznosa, opciona biometrija i jasnija provera automatike. Poboljšana obrada bankarskih poruka i prikaz grafikona.

EN · Compact home, monthly budget and quick entry from the navigation bar. Activity inbox, amount masking, optional biometrics and clearer monitoring status. Improved bank message processing and charts.

### Porodični budžet i planiranje

- U **Profil → Porodični budžet** dodaj imena ili nadimke i izaberi člana za svaki račun. Zajednički račun ostavi kao „Zajedničko“. Na primer, dodeli kartični račun Ani, a pri kupovini za Petra izaberi Petra u unosu transakcije. Izričit izbor ima prednost. Promena člana računa menja prikaz i ranijih stavki bez izričitog izbora. Prenosi se ne računaju u prihode ili rashode.
- Filter člana postoji u transakcijama i analizi. Svi koriste istu lokalnu evidenciju i pristup. Članovi na istom telefonu nemaju odvojene lozinke ili privatne stavke.
- U **Profil → Prilagodi početnu** pomeraj odeljke strelicama i biraj šta se vidi. Stanje ostaje prikazano. Za procenu do plate podesi dan plate, proveri obaveze i po potrebi unesi rezervu u glavnoj valuti.
- U ponavljajućim transakcijama proveri moguće pretplate. Tri uzastopna mesečna rashoda za istog člana, račun, opis, valutu i iznos na približno isti dan daju predlog. Proveri datum i sačuvaj pravilo samo ako želiš zakazano knjiženje. Sam predlog ne skida novac.
- U analizi otvori detaljno poređenje perioda i koristi filtere iznad njega.
- Pri potvrdi bankarske uplate izaberi priliv i kategoriju prihoda ili prenos za sopstveni novac. Ako je uplata pre datuma početnog stanja, proveri da li je već obuhvaćena tim stanjem. Ne pomeraj datum uplate samo radi knjiženja.

### Domaćinstvo na više telefona

1. Na svakom telefonu dodaj sopstveno različito ime i dodeli mu račune. Svaki račun uključi na samo jednom telefonu. Nedodeljene stavke se izostavljaju.
2. Izaberite isti mesec, valutu i početni dan obračuna. U **Porodični budžet → Razmena između telefona** prvi član bira svoje ime, unosi posebnu jaku porodičnu lozinku i izvozi izveštaj u zajedničku fasciklu. Lozinku prenesite odvojenim putem.
3. Na drugom telefonu izaberi svoje ime, unesi lozinku i prvo uvezi taj fajl. Proveri imena pre potvrde. Izvezi dopunjeni izveštaj i uvezi ga na prvom telefonu. Ponavljaj za svaki telefon i mesec. Ako je drugi uređaj već kreirao zasebno domaćinstvo, napuštanje briše njegove lokalne porodične izveštaje.
4. Ručni izvoz podrazumevano sadrži imena i mesečne zbirove prihoda i rashoda. Možeš posebno odabrati troškove koje želiš da podeliš. Prikaz ne menja lično stanje. Član sa lozinkom može menjati izveštaj. Napuštanje ne opoziva izvezene kopije. Ne kopiraj isti aktivni profil na dva telefona. Ne koristi opciju obnove baze za porodični fajl.

### Automatska razmena na Androidu

Nakon prve ručne razmene otvori **Profil → Porodični budžet → Razmena između telefona → Automatska razmena**. Na svakom telefonu potvrdi domaćinstvo njegovim šifrovanim porodičnim JSON izveštajem i lozinkom. Izaberi posebnu praznu fasciklu koju isti servis sinhronizuje na oba telefona. Servis mora podržavati Androidov izbor fascikle, trajni pristup za čitanje i upis i očuvanje imena fajlova. Dve obične lokalne fascikle sa istim imenom nisu povezane.

Dok je Monetra otvorena i otključana proverava tekući obračunski period na dva minuta. Dodirni **Sinhronizuj period** za ručnu razmenu izabranog meseca. Potvrda poslednje provere govori o čitanju fascikle, ne potvrđuje da je drugi telefon preuzeo promenu. Promeni jedan probni iznos na prvom telefonu i proveri zbir na drugom. U izveštaju se dele imena, zbirovi i stavke koje posebno odabereš. Po uređaju dodeli samo sopstvene račune. Stavke bez člana se ne prenose. Istoriju ranijih meseci možeš osvežiti ručno.

**Isključi razmenu** uklanja lokalnu vezu sa fasciklom. Stari fajlovi ostaju. Za uklanjanje člana ukini mu pristup kod pružaoca skladišta i pokreni novo domaćinstvo sa novom lozinkom. Članovi koji znaju lozinku mogu menjati izveštaje. Koristi poseban folder samo za pouzdane članove. Ako automatika nije podržana, nastavi ručni izvoz i uvoz.

### Prenosi i mesečni rezime

Kada dva poznata računa prijave isti iznos u istoj valuti za najviše deset minuta istog dana, u pregledu događaja proveri predlog prenosa. **Potvrdi jedan prenos bez rashoda** povezuje obe poruke i menja stanja bez stvaranja prihoda ili troška. Ako postoji više kandidata, proveri ručno.

U Analizi otvori **Završen mesec** za poslednji završen obračunski period ili izaberi raniji mesec sa prometom. Poredi prihode, rashode, neto štednju i kumulativnu potrošnju. Budžetski limiti se prikazuju za ceo pregled bez filtera. Projekcija tekućeg meseca zahteva rashode tokom bar pet različitih dana raspoređenih kroz najmanje osam dana.


## Dopune za sledeću verziju Full

### Deljeni troškovi

Prvo ažurirajte Monetru na svim telefonima. U porodičnoj razmeni izaberi člana, zatim **Izaberi svoje troškove**. Za svaki rashod koji želiš da deliš odaberi namenu. Možeš podeliti do 32 stavke po članu i periodu. Deli se datum, iznos u glavnoj valuti i namena, uz identifikator za praćenje izmena. Naziv računa, trgovac, beleške i izvorna bankarska poruka ostaju na telefonu.

Svako uređuje svoje stavke. Poništi izbor namene i sinhronizuj isti period da ukloniš stavku iz sledećeg pregleda. Ako promeniš mesec transakcije, osveži prethodni period i proveri izbor u novom mesecu. Ranije preuzete kopije ostaju dostupne. Zbir deljenih troškova je deo ukupnih rashoda. Tuđe stavke ne knjiže se na tvoje račune.

### Provera poruka i zaštita

- U zvonu se vide prekid i povratak praćenja koje je aplikacija registrovala. Ako izostane očekivana poruka, u **Profil → Provera rada** proveri izabrane kanale i dozvole.
- U **Profil → Bezbednost i privatnost** izaberi prikaz Android obaveštenja. Detalji su podrazumevano skriveni. Možeš uključiti vrstu ili vrstu sa iznosom za prepoznate dinarske poruke. Pregled mogu videti aplikacije sa pristupom obaveštenjima.
- U **Profil → PIN, biometrija i zaključavanje** izaberi **Promeni PIN**. Potrebni su stari PIN i dva unosa novog PIN-a. Za promenu biometrije koristi Monetra PIN.
- Za snimke ekrana izaberi pet minuta ili dozvolu do zaključavanja. Prva dozvola ističe i odlaskom u pozadinu. Druga se može nastaviti nakon povratka u otključanu aplikaciju. Zaključavanje prekida obe dozvole. Dugme **Blokiraj snimke odmah** prekida ih ručno.

### Analiza i kursevi

- U **Analiza → Po danima** dodirni stub za detalje i najveći rashod. Uključi **Prenosi** da vidiš i prebačene iznose. Prenosi ne uvećavaju potrošnju. Pregled **Kretanje ukupnog stanja** koristi račune uključene u raspoloživa sredstva, pre izdvajanja za ciljeve. Ako nedostaje istorijski kurs, na grafikonu ostaje praznina.
- U **Profil → Istorijski kursevi** izaberi datum i unesi koliko jedinica svake valute vredi 1 EUR. Pri izmeni prazna polja zadržavaju ranije vrednosti. Na Androidu je unos ručni. Postojeća knjiženja zadržavaju prvobitne kurseve.
- Ako **Analiza** prijavi da nedostaje kurs za knjiženu stavku, otvori je, proveri datum, valutu i predložene vrednosti, pa izaberi **Dopuni kurs**. Potvrda popunjava samo prazna polja te transakcije.
- Za podelu ručnog rashoda u unosu izaberi **Više opcija → Podeli trošak** i unesi iznos za drugu kategoriju. Za podržane ručne izmene dugme **Poništi izmenu** dostupno je do 15 sekundi ili do sledećeg upisa.

### Otključavanje, pisma i pomoć

- U **Profil → PIN, biometrija i zaključavanje** prvo podesi PIN. Unesi ga i izaberi **Uključi biometriju**. Kada jednom potvrdiš aktivaciju, Android automatski pokreće proveru pri ulasku u zaključanu Monetru. Android 11 i noviji zahtevaju registrovanu jaku biometriju za ovu opciju. Telefon bira odgovarajući senzor i može zatražiti dodatnu potvrdu. Ako otkažeš, možeš ponoviti proveru, koristiti PIN ili zaključavanje uređaja.
- U porukama, pretrazi i pravilima za trgovce možeš koristiti srpsku ćirilicu i latinicu. Nazivi koje uneseš ostaju na izabranom pismu. Dozvoljeni pošiljaoci i identifikatori aplikacija proveravaju se odvojeno.
- U **Pravila za trgovce** izaberi **Dodaj pravilo** ili otvori postojeće pravilo. Upisuješ naziv iz poruke, željeni prikaz i kategoriju. Izmena važi za buduće poruke. Za obračun između poslednje dve plate izaberi **Analiza → Poređenje perioda i potrošnja → Između dve plate**. Poređenje koristi prethodni ceo ciklus plate.
- U **Profil → Trenutno stanje → Istorija provera** možeš poništiti poslednju korekciju dok nema novije provere. Pregledaj novo stanje pre potvrde. Razlog i vreme poništavanja ostaju u istoriji. Proveri ponovo eventualnu bankarsku poruku.
- U **Profil → Pomoć → Prijavi problem** izaberi oblast, pregledaj podatke i kopiraj tekst ako želiš da ga proslediš podršci. Aplikacija ništa ne šalje automatski.

### Beleške za interno izdanje

**SR**

Biometrija se posle aktivacije pokreće automatski. Monetra čita ćirilične i latinične poruke Poštanske štedionice i Yettel Bank. Poboljšali smo obaveštenja i pretragu. Možeš da podeliš ručni trošak, poništiš poslednju korekciju, pratiš stanje na grafikonu i uneseš istorijski kurs. Pre deljenja izabranih porodičnih troškova ažuriraj sve telefone.

**EN**

Biometric verification starts automatically once enabled. Monetra reads Serbian Cyrillic and Latin messages from Poštanska štedionica and Yettel Bank. We improved search and notification privacy. Split manual expenses, undo the last balance adjustment, track your balance over time and enter historical exchange rates. Update all household phones before sharing selected expenses.
