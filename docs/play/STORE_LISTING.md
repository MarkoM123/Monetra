# Google Play store listing – draft

Scope: Full Android Play build after acceptance. Default language proposed: English (US); add Serbian localization if supported by Console. Category: Finance. Type: App. Initial optional public pricing decision: free download (confirm before production; free-to-paid download change is restricted). No ads proposed. Developer: **Marko Milinkovic**. Support/privacy email: **markomilinkovic10@gmail.com**. The final privacy URL must be confirmed. Only list functions actually present in the test artifact.

## English (en-US)
**App name:** Monetra

**Short description (≤80 characters):**  
Track accounts, budgets and spending with automatic bank SMS tracking.

**Full description (≤4,000 characters):**

Monetra is a personal finance journal for understanding where your money goes. Organize cash, bank and card accounts, add income and expenses, record transfers between your own accounts and review your financial activity.

• Keep balances and transactions organized across accounts.  
• Categorize spending, set budgets and track savings goals.  
• Explore monthly summaries, charts and spending trends.  
• Track your portfolio, assets and liabilities with recorded values.  
• Import supported statement files and compare recorded activity.  
• Export your ledger or create a password-encrypted JSON backup.

Automatic transaction tracking from incoming bank SMS is a core feature: it avoids retyping each bank alert and compares balances with the local ledger. With your separate consent and Android RECEIVE_SMS permission, select exact bank senders, link cards to ledger accounts and review newly received transactions. No historical SMS inbox access or SMS sending. Optional, independent bank push tracking reads transaction alerts only from selected reviewed bank applications (initially Yettel Bank and BPŠ mBank), not SMS notifications. When separately enabled, eligible high-confidence purchases can be recorded automatically. Hidden, unsupported or uncertain alerts may need manual entry. Each channel can be stopped or its permission revoked. Monetra does not ask for your banking login.

Monetra is an independent record-keeping tool. It does not hold money or execute real transactions. Always verify your records against your bank's official statements.

## Serbian (sr)
**Naziv:** Monetra

**Kratak opis (≤80 znakova):**  
Prati račune, potrošnju i budžete uz praćenje bankarskih SMS poruka.

**Dug opis:**

Monetra je aplikacija za ličnu finansijsku evidenciju koja ti pomaže da razumeš gde odlazi novac. Odvojeno vodi gotovinu, bankovne i kartične račune, unosi prihode i rashode, evidentiraj prenose između svojih računa i prati finansijsku aktivnost.

• Organizuj stanja i transakcije po računima.  
• Razvrstaj potrošnju i postavi budžete i ciljeve štednje.  
• Pregledaj mesečne izveštaje, grafikone i trendove.  
• Prati portfolio, imovinu i obaveze na osnovu evidentiranih vrednosti.  
• Uvezi podržane datoteke izvoda i uporedi promet.  
• Izvezi evidenciju ili napravi JSON kopiju zaštićenu lozinkom.

Automatsko prepoznavanje novih bankarskih SMS transakcija je ključna funkcija: izbegavaš prepisivanje svakog bankarskog alarma i porediš stanje sa lokalnom evidencijom. Uz posebnu saglasnost i Android RECEIVE_SMS dozvolu odaberi tačne pošiljaoce banke, poveži kartice sa računima i pregledaj nove transakcije. Nema pristupa istoriji SMS poruka niti slanja SMS-a. Opciono, nezavisno praćenje push obaveštenja radi samo sa izabranim proverenim bankarskim aplikacijama (za početak Yettel Bank i BPŠ mBank), ne SMS notifikacijama. Ako posebno uključiš automatsko knjiženje, dovoljno pouzdane kupovine mogu biti evidentirane automatski. Nepodržani ili nejasni alarmi mogu zahtevati ručni unos. Svaki kanal možeš zaustaviti ili opozvati dozvolu. Monetra ne traži bankarsku lozinku.

Monetra je nezavisna aplikacija za finansijsku evidenciju. Ne čuva stvarni novac i ne izvršava realne transakcije. Uporedi podatke sa zvaničnim bankarskim izvodom.

## Initial internal release notes (use actual version)
en-US: Initial Google Play internal test: account-based ledger, spending analysis, budgeting and optional new bank SMS and bank push tracking. Please report problems using synthetic examples.
sr: Prvi interni test: evidencija po računima, analiza potrošnje, budžeti i opciono praćenje novih bankarskih SMS poruka i bankarskog push-a. Greške prijavite izmišljenim primerima.

## Listing assets to produce from the accepted build
- 512 × 512 app icon: existing repository public/512.png is a candidate; verify requirements and appearance.
- 1024 × 500 feature graphic: Monetra branding, no fake bank logo, awards or misleading claims.
- At least two real phone screenshots (recommended 4–6: home, transactions, accounts/transfers, budgets, automation disclosure and review). Use only synthetic balances and merchants. Capture actual Play UI; do not remove FLAG_SECURE from production to enable screenshots. Use a controlled debug/test capture or emulator test fixture, then verify visual equivalence.
- Verify Play Console's current file type, dimensions, screenshot count and localized metadata requirements. Do not upload unrelated screenshots or bank branding.

## Pre-submission preview artifact
The Play QA workflow generates `Monetra-Play-listing-previews-not-for-submission`, containing the existing 512×512 icon, a branded 1024×500 feature-graphic candidate, and phone-sized screenshots from the actual Play web build with a generated fictional EUR ledger. The separate SMS review image is from the synthetic bridge test; it is not proof of Android permission or delivery. The fixture and generator are test-only, never included in the shipping assets. Review visuals and reproduce/verify on the final real Android artifact before submission.
