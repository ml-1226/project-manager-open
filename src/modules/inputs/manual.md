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

**Tagy noriem** – ak názov súboru obsahuje označenie normy (G99, P28, G5/5, RfG, IEC 61000-3-6 …), pri súbore sa zobrazí štítok 📚 a po priradení sa uloží k vstupu. Funguje aj bez AI (len rozpoznanie označenia v názve, žiadny text normy sa nečíta).

**✨ AI návrh pre nezaradené** (iba keď je zapnutý lokálny AI asistent, Nastavenia → AI) – pre súbory bez jasnej zhody podľa slov pošle modelu názov, podpriečinok a prvých ~600 znakov textu (text/CSV/e-mail a prvá strana PDF s textovou vrstvou; skeny bez textu cez Converter → OCR) a model **vyberie zo zoznamu tvojich vstupov** (alebo povie „nič nesedí“). Pri súbore sa ukáže návrh s istotou ●●● / ●●○ / ●○○:
- **●●●** AI aj pravidlá (zhoda slov) vybrali to isté,
- **●●○** vybralo len jedno z nich,
- **●○○** AI a pravidlá sa líšia alebo si je model sám nie je istý – skontroluj.
Návrh sa **nikdy nepoužije sám**: klikni na štítok (alebo „Prijať istejšie návrhy“ pre všetky ●●●) a až potom **Priradiť**. Model vidí len názvy vstupov, nič nechodí von z PC.
### Kľúčové hodnoty z PDF (🔎)
Pri PDF súbore vstupu (správa od DNO / TSO) je tlačidlo **🔎 Výťah hodnôt**. Appka prečíta text PDF (do 120 strán; sken bez textovej vrstvy najprv prever cez OCR v Konvertore) a nájde čísla s jednotkou: **skratový výkon / prúd (max, min), pomer X/R, impedanciu, menovité napätie, frekvenciu, čas vypnutia poruchy**. Pri každom je **strana** (📄 ju otvorí pod zoznamom) a **veta**, v ktorej číslo stojí.
- Číslo vždy **prepisuje dokument** – nič sa nevymýšľa ani nepočíta. Veličinu určia pravidlá (slová pred číslom); s AI model každé číslo ešte zaradí zo zoznamu veličín (alebo „nič“). Zhoda = **AI = pravidlá**; nezhoda: platí pravidlo a AI návrh sa ukáže s tlačidlom *Použiť*; len od AI = nezaškrtnuté.
- **Nič sa neuloží samo** – zaškrtni riadky, skontroluj so zdrojom a klikni **Uložiť vybrané**. Hodnoty sa ukážu v detaile vstupu (**Kľúčové hodnoty**, s ✕ na zmazanie) a ako štítky na karte v pohľade *Súbory*.
- Funguje aj **bez AI** (len pravidlá).

### Kontrola nových súborov (🛡)
Keď ku vstupu pridáš súbor (v detaile vstupu, cez **Scan inputs** alebo pretiahnutím na projekt), appka ho na pozadí skontroluje. Robia to **pravidlá, nie AI model**; súbory sa len čítajú a **nič sa nemení** – výsledkom je len upozornenie v karte **Vstupy** (a hore v Prehľade projektu), ktoré skryješ ✕. Štítok karty ukáže počet (**Vstupy 3/6 ⚠4**).

| Kontrola | Kedy sa ozve |
|---|---|
| **Duplicita** | rovnaká cesta už v inom vstupe • rovnaký text PDF • rovnaká veľkosť a skoro rovnaký názov • rovnaká veľkosť, iný názov • rovnaký názov (bez „rev B“, „v2“, „(1)“, „kópia“ …), iná veľkosť = nová verzia alebo zmena bez novej revízie |
| **Podozrivá zmena hodnoty** | skratový výkon (max / min), X/R a impedancia z PDF sa líšia od predošlých súborov projektu alebo od uložených kľúčových hodnôt **2× a viac** (**10× a viac = silné upozornenie**). Ak je pomer ≈ 1000, pridá sa tip na zámenu jednotiek (MVA ↔ GVA). Jednotky sa prepočítajú (1,25 GVA = 1 250 MVA); porovnáva sa len rovnaká veličina v rovnakej jednotke, a ak sa hodnota blíži k niektorej z predošlých (viac prípojníc v jednom dokumente), upozornenie nevznikne |
| **Rozpor v dokumente** | minimálny skratový výkon väčší než maximálny v tom istom PDF |

Čísla sa berú z textu PDF tým istým hľadaním ako v **🔎 Výťah hodnôt** (do 40 strán, PDF do 30 MB, najviac 25 PDF naraz; sken bez textovej vrstvy sa porovná len podľa názvu a veľkosti). Prvý súbor projektu je len základ, upozornenie vznikne až pri ďalšom. Vypnúť sa to dá v **Nastavenia → Súbory**. Napätie, frekvencia a čas vypnutia sa nekontrolujú (v rôznych dokumentoch sa oprávnene líšia).
