# Šablóny projektov

**+ Nový projekt** otvorí výber šablóny:
- **Prázdny projekt** – ako doteraz.
- **Vstavané šablóny** – Grid compliance štúdia (G99), RfG / Synergrid štúdia, Malá štúdia. Jedným klikom (**Vytvoriť projekt**, alebo dvojklik na kartu) vytvoria **míľniky, úlohy, požadované vstupy** (karta Vstupy, stav „chýba“) aj **štruktúru priečinkov** (01 Inputs, 02 Model, 03 Simulations …). Termíny sa počítajú od zvoleného **začiatku projektu**. Zoznam vstupov je východisko – skopíruj si šablónu a uprav ju.
- **Priečinky**: dolný riadok dialógu – zaškrtnuté „Vytvoriť priečinok projektu so štruktúrou v:“ + cesta (zapamätá sa). Vznikne `cesta\Názov projektu\…` s podpriečinkami a nastaví sa ako priečinok projektu. Existujúce priečinky sa nemenia; ak sa vytvorenie nepodarí, projekt sa vytvorí aj tak (s upozornením).
- **Moje šablóny** – v hlavičke ľubovoľného projektu klikni na **📋** → projekt (info, míľniky, úlohy **a požadované vstupy**) sa uloží ako šablóna. Termíny sa uložia relatívne od prvého dátumu.

## Správca šablón
**⚙ Správca šablón** (v dialógu nového projektu, alebo Ctrl+K „šablóny“, alebo ✎ na karte šablóny) – vlastné šablóny si vytvoríš, upravíš, premenuješ, duplikuješ a zmažeš:
- názov, ikona, regulácia (G99, RfG …), fáza, popis,
- **míľniky** a **úlohy** s číslom dňa od začiatku projektu (úloha aj s prioritou), riadky sa dajú posúvať ↑ ↓ a mazať,
- **priečinky projektu** (jeden na riadok, podpriečinky cez `/`),
- **požadované vstupy** (skupina, vstup, kto ich poskytne, voliteľný termín v dňoch). Pri vytvorení projektu sa objavia v karte **Vstupy** so stavom „chýba“. Riadky môžeš naplniť aj z **šablóny vstupov** (UK G99 …, tvoje vlastné z karty Vstupy) cez „Pridať zo šablóny vstupov“.
- **očakávané výstupy** – dokumenty, ktoré má projekt vyprodukovať (napr. „Compliance report“). Projekt vytvorený zo šablóny si ich zapamätá a modul **Kontrola úplnosti** ich hľadá v Document control (zoznam sa dá upraviť aj v paneli Kontrola úplnosti v prehľade projektu). 📋 „Uložiť ako šablónu“ ich vezme z projektu a jeho dokumentov.
- vstavanú šablónu nemožno meniť – **⧉ Kopírovať do mojich šablón** z nej urobí vlastnú, ktorú upravíš.

Zmeny sa uložia tlačidlom **Uložiť**. Šablóna sa použije len pri vytvorení nového projektu; už vytvorené projekty sa nemenia. Príkaz v Ctrl+K: „šablóna“.

## Doplniť existujúci projekt (✨)
Tlačidlo **✨** v hlavičke projektu: vyber šablónu (podľa „Grid code“ projektu sa navrhne tá správna), skontroluj, čo sa pridá (míľniky / úlohy / vstupy / priečinky) a potvrď. Pridá sa **len to, čo projektu chýba** – rovnaký názov = už je, nič sa neprepíše ani nezdvojí. Priečinky sa vytvoria pod priečinkom projektu (ak ho má nastavený); existujúce zostanú.
