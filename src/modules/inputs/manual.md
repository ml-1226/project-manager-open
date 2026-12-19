## Vstupy

Karta **Vstupy** v projekte eviduje podklady, ktoré potrebuješ (SLD, parametre meničov, transformátory, sieťové dáta …).

| Funkcia | Ako |
|---|---|
| Stav vstupu | chýba / vyžiadané / čiastočne / prijaté, s dátumom a poznámkou |
| Vymazať | 🗑 v riadku vstupu, v hlavičke skupiny (celá skupina) alebo 📋 Šablóna ▾ → Vymazať všetky vstupy; ide do koša (↶ Späť), súbory na disku zostanú |
| Ďalšie akcie | **⋯** v lište: nová skupina, 🔎 Skenovať vstupy, Export do Excelu (tento projekt alebo všetky) |
| Skupiny | vstupy sú v skupinách (napr. Elektráreň, Zariadenia a modely); skupinu premenuješ v jej hlavičke |
| Súbory | k vstupu pridáš súbory (ťahaním alebo cez menu), otvoríš ich jedným klikom |
| Zobrazenie | Súbory / Zoznam / Mriežka, filter podľa stavu, „len prijaté a čiastočne prijaté“ |
| Šablóny | 📋 Šablóna ▾ – vstavané (UK, všeobecná) aj vlastné; správca šablón (úprava, import / export .json, .csv) |
| Vyžiadať chýbajúce | pripraví mail so zoznamom chýbajúcich vstupov |
| Excel | export zoznamu vstupov |

### Scan inputs

**🔎 Scan inputs** prehľadá priečinok `.inputs` v priečinku projektu (alebo iný, ktorý nastavíš cez tlačidlo v okne skenu). Nájdené súbory (PDF, Excel, …) priradíš k existujúcim vstupom alebo z nich vytvoríš nové vstupy v skupine; appka navrhne priradenie podľa názvu a podpriečinka. Voliteľne ich rovno označíš ako prijaté.

### Kľúčové hodnoty z PDF (🔎)
Pri PDF súbore vstupu (správa od DNO / TSO) je tlačidlo **🔎 Výťah hodnôt**. Appka prečíta text PDF (do 120 strán; sken bez textovej vrstvy najprv prever cez OCR v Konvertore) a nájde čísla s jednotkou: **skratový výkon / prúd (max, min), pomer X/R, impedanciu, menovité napätie, frekvenciu, čas vypnutia poruchy**. Pri každom je **strana** (📄 ju otvorí pod zoznamom) a **veta**, v ktorej číslo stojí.
- Číslo vždy **prepisuje dokument** – nič sa nevymýšľa ani nepočíta. Veličinu určia pravidlá (slová pred číslom); s AI model každé číslo ešte zaradí zo zoznamu veličín (alebo „nič“). Zhoda = **AI = pravidlá**; nezhoda: platí pravidlo a AI návrh sa ukáže s tlačidlom *Použiť*; len od AI = nezaškrtnuté.
- **Nič sa neuloží samo** – zaškrtni riadky, skontroluj so zdrojom a klikni **Uložiť vybrané**. Hodnoty sa ukážu v detaile vstupu (**Kľúčové hodnoty**, s ✕ na zmazanie) a ako štítky na karte v pohľade *Súbory*.
- Funguje aj **bez AI** (len pravidlá).
