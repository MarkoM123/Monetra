# Google Play store listing – draft

Scope: Full Android Play build after acceptance. Default language proposed: English (US); add Serbian localization if supported by Console. Category: Finance. Type: App. Initial optional public pricing decision: free download (confirm before production; free-to-paid download change is restricted). No ads proposed. Developer: **Marko Milinkovic**. Support/privacy email: **markomilinkovic10@gmail.com**. The final privacy URL must be confirmed. Only list functions actually present in the test artifact.

## English (en-US)
**App name:** Monetra

**Short description (≤80 characters):**  
Track accounts, spending and budgets with optional bank notification tracking.

**Full description (≤4,000 characters):**

Monetra is a personal finance journal for understanding where your money goes. Organize cash, bank and card accounts, add income and expenses, record transfers between your own accounts and review your financial activity.

• Keep balances and transactions organized across accounts.  
• Categorize spending, set budgets and track savings goals.  
• Explore monthly summaries, charts and spending trends.  
• Track your portfolio, assets and liabilities with recorded values.  
• Import supported statement files and compare recorded activity.  
• Export your ledger or create a password-encrypted JSON backup.

Optional Android notification tracking helps detect bank transaction alerts. Select trusted bank applications or specific bank sender labels in your default SMS app, link cards to the corresponding ledger account and review detected transactions. When separately enabled, eligible high-confidence purchases can be posted automatically. Hidden, unsupported or uncertain notifications may need manual entry. This feature requires special notification access and can be turned off at any time. Monetra does not ask for your banking login or read the SMS inbox directly.

Monetra is an independent record-keeping tool. It does not hold money or execute real transactions. Always verify your records against your bank's official statements.

## Serbian (sr)
**Naziv:** Monetra

**Kratak opis (≤80 znakova):**  
Prati račune, potrošnju, budžete i opcione bankarske notifikacije.

**Dug opis:**

Monetra je aplikacija za ličnu finansijsku evidenciju koja ti pomaže da razumeš gde odlazi novac. Odvojeno vodi gotovinu, bankovne i kartične račune, unosi prihode i rashode, evidentiraj prenose između svojih računa i prati finansijsku aktivnost.

• Organizuj stanja i transakcije po računima.  
• Razvrstaj potrošnju i postavi budžete i ciljeve štednje.  
• Pregledaj mesečne izveštaje, grafikone i trendove.  
• Prati portfolio, imovinu i obaveze na osnovu evidentiranih vrednosti.  
• Uvezi podržane datoteke izvoda i uporedi promet.  
• Izvezi evidenciju ili napravi JSON kopiju zaštićenu lozinkom.

Opciono praćenje Android obaveštenja pomaže u prepoznavanju bankarskih transakcija. Odaberi aplikacije svojih banaka ili izabrane pošiljaoce u podrazumevanoj SMS aplikaciji, poveži kartice sa odgovarajućim računom i pregledaj prepoznate transakcije. Ako posebno uključiš automatsko knjiženje, dovoljno pouzdane kupovine mogu biti automatski evidentirane. Skrivena, nepodržana ili nejasna obaveštenja mogu zahtevati ručni unos. Za funkciju je neophodan poseban pristup obaveštenjima koji možeš isključiti u bilo kom trenutku. Monetra ne traži bankarsku lozinku i ne čita SMS sanduče direktno.

Monetra je nezavisna aplikacija za finansijsku evidenciju. Ne čuva stvarni novac i ne izvršava realne transakcije. Uporedi podatke sa zvaničnim bankarskim izvodom.

## Initial internal release notes (use actual version)
en-US: Initial Google Play internal test: account-based ledger, spending analysis, budgeting and optional bank notification tracking. Please report problems using synthetic examples.
sr: Prvi interni test: evidencija po računima, analiza potrošnje, budžeti i opciono praćenje bankarskih obaveštenja. Greške prijavite izmišljenim primerima.

## Listing assets to produce from the accepted build
- 512 × 512 app icon: existing repository public/512.png is a candidate; verify requirements and appearance.
- 1024 × 500 feature graphic: Monetra branding, no fake bank logo, awards or misleading claims.
- At least two real phone screenshots (recommended 4–6: home, transactions, accounts/transfers, budgets, automation disclosure and review). Use only synthetic balances and merchants. Capture actual Play UI; do not remove FLAG_SECURE from production to enable screenshots. Use a controlled debug/test capture or emulator test fixture, then verify visual equivalence.
- Verify Play Console's current file type, dimensions, screenshot count and localized metadata requirements. Do not upload unrelated screenshots or bank branding.
