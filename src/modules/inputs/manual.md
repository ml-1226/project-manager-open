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

**🤖 AI návrh pre nezaradené** (iba keď je zapnutý lokálny AI asistent, Nastavenia → AI) – pre súbory bez jasnej zhody podľa slov pošle modelu názov, podpriečinok a prvých ~600 znakov textu (text/CSV/e-mail a prvá strana PDF s textovou vrstvou; skeny bez textu cez Converter → OCR) a model **vyberie zo zoznamu tvojich vstupov** (alebo povie „nič nesedí“). Pri súbore sa ukáže návrh s istotou ●●● / ●●○ / ●○○:
- **●●●** AI aj pravidlá (zhoda slov) vybrali to isté,
- **●●○** vybralo len jedno z nich,
- **●○○** AI a pravidlá sa líšia alebo si je model sám nie je istý – skontroluj.
Návrh sa **nikdy nepoužije sám**: klikni na štítok (alebo „Prijať istejšie návrhy“ pre všetky ●●●) a až potom **Priradiť**. Model vidí len názvy vstupov, nič nechodí von z PC.
