# Urgovanie vstupov

Keď ti DNO, TSO alebo klient dlhuje **vstup po termíne**, na **Dnes** sa objaví karta **✉ Treba pripomenúť vstupy** s už **pripraveným návrhom mailu** – jeden pre každý projekt a poskytovateľa. Ty ho len skontroluješ a odošleš. **Program nikdy nič neodošle sám.**

## Kedy sa vstup ukáže
Vstup (Projekt → Vstupy) je na rade, ak:
- má stav chýba / vyžiadané / čiastočne a **termín** (bez termínu sa neurguje),
- je **po termíne aspoň N dní** (predvolene 3),
- projekt nie je hotový,
- poskytovateľ vyhovuje filtru (prázdny filter = všetci),
- ho nepripomínaš práve teraz: po pripomenutí je pokoj **N dní** (predvolene 7) a po 💤 tri dni.

Ranný súhrn (a natívna pripomienka) spomenie počet vstupov na pripomenutie.

## Návrh mailu
**✉ Pripraviť mail** otvorí okno s komu / predmetom / textom – všetko si môžeš upraviť. Zoznam vstupov (názov, popis, termín, o koľko dní je po termíne, kedy sme ich vyžiadali) píše program, nie AI.
- **Tón sa sprísňuje**: 1. pripomienka priateľská, 2. o niečo vecnejšia, 3. a ďalšie dôrazné (predmet nesie „2. pripomenutie“…).
- **Komu**: ak je v poli Poskytovateľ e-mail, predvyplní sa; inak adresu doplníš sám.
- **✨ Prepísať úvod (AI)** (len keď je zapnutá lokálna AI): model prepíše iba úvodné vety z faktov (projekt, komu, počet, o koľko dní), nič si nevymýšľa; zoznam vstupov zostáva. Ak si text upravil, program sa najprv opýta.
- **Otvoriť v Thunderbirde / skopírovať**: s pripojeným Thunderbirdom sa otvorí nový mail (koncept), inak sa text skopíruje do schránky. Vstupy sa označia ako **pripomenuté** (dátum + počet; „chýba“ → „vyžiadané“) a hláška ponúkne **↶ Späť**.

## Nastavenia
**Nastavenia → Urgovanie vstupov**: po termíne aspoň (dní), pripomenúť znovu po (dní), len od poskytovateľov (napr. `DNO, TSO`).
Modul vyžaduje modul **Vstupy** a dá sa vypnúť v Nastavenia → Moduly.
