# AI v práci

Štyri malé pomocníky nad lokálnou AI (**Nastavenia → AI**, musí byť zapnutá a stiahnutá). Všetko beží v tomto PC, nič sa nikam neposiela. AI **nikdy nič sama nemení**: odpoveď je text, úlohy a poznámky vzniknú až po tvojom kliknutí.

Stránka **Nástroje → AI v práci** (aj Ctrl+K: „Spýtaj sa projektu“, „Úlohy zo zápisu“, „Týždenný report“, „Upratať poznámku“) a karta **✨ Spýtaj sa** v každom projekte.

## Ranný súhrn (stránka Dnes)
Karta **Ranný súhrn (AI)** → **Zhrň môj deň**. Z úloh, vstupov, čakajúcich mailov, stretnutí a histórie zmien vyberie to dôležité (po termíne, dnes a najbližšie 3 dni, na čo čakáš, čo sa zmenilo od včera) a AI to povie v pár vetách. Pod textom je **Z čoho vychádza** – presné riadky, ktoré model dostal. Súhrn sa uloží na dnešok, ↻ ho vytvorí znova.

**Automaticky** (Nastavenia → Ostatné → AI v práci, predvolene zapnuté; len keď je AI zapnutá a stiahnutá): súhrn sa urobí sám pri **prvom otvorení stránky Dnes** v daný deň a v čase **ranného prehľadu** (Nastavenia → Aplikácia → Pripomienky → Ranný prehľad o) – vtedy ho dostaneš aj ako **notifikáciu Windows** (prvé vety; celý text je na Dnes). Keď AI nie je k dispozícii alebo zlyhá, príde obyčajná ranná notifikácia ako doteraz. Beží to **len keď appka beží**: nie je tu žiadna služba na pozadí – pre ranný čas zapni **Zavrieť do lišty** a **Spustiť pri štarte Windows** (Nastavenia → Aplikácia). Ak appku otvoríš až po rannom čase, súhrn aj notifikácia prídu hneď po štarte. Zlyhanie sa v ten deň automaticky nezopakuje (↻ funguje).

## Spýtaj sa
Napíš otázku („aké vstupy nám ešte chýbajú od DNO?“, „čo sa tento týždeň zmenilo?“) alebo klikni na príklad. Appka najprv **vyberie záznamy**, ktoré k otázke pasujú (úlohy, vstupy, pripomienky, otázky klientovi, maily bez odpovede, poznámky, hodiny, históriu zmien) – rovnakými pravidlami ako Ctrl+K, vrátane slovenských tvarov a SK/EN synoným – a AI odpovie **len z nich**. Pod odpoveďou sú záznamy, z ktorých vychádza; klik ich otvorí. Ak model odpoveď nenájde, povie to, nehádže.
Bez zapnutej AI ukáže aspoň nájdené záznamy. Model má malé okno (≈ 3 000 znakov faktov), preto je lepšie pýtať sa na jeden projekt.

## Zápis → úlohy
Vlož text zo zápisu z porady (alebo vyber poznámku projektu) → **Nájsť úlohy**. Dlhý zápis sa číta po častiach. Dátumy v texte (27.12., „do piatka“, „zajtra“) nájde appka pravidlami a model len vyberie číslo termínu k úlohe. Dostaneš zoznam návrhov: názov, kto, termín, veta zo zápisu. Všetko môžeš upraviť alebo odškrtnúť. Úlohy **iných ľudí** (podľa mena v nastaveniach) sú predvolene odškrtnuté a vznikajú ako „čaká“. **Vytvoriť úlohy** ich uloží do vybraného projektu. Úloha, ktorej slová v zápise nie sú, sa zahodí.

## Týždenný report
Obdobie (7 dní, tento / minulý týždeň, 30 dní) a projekt → **Zostaviť report**. Report vždy zostaví appka z hodín, hotových úloh, dodaných a vyžiadaných vstupov a histórie zmien (po termíne, nasledujúcich 7 dní, na čo sa čaká). AI k nemu pridá krátke **Zhrnutie** navrchu. Text je upraviteľný; **Kopírovať**, **Uložiť .md**, **E-mail**.

## Upratať poznámku
Vyber poznámku (alebo vlož text), vyber **Prehľadný text / Zoznam / Tabuľku** → **Upratať**. AI zachová všetky fakty a čísla, len ich usporiada. Dostaneš **návrh**, ktorý môžeš upraviť; appka porovná čísla a upozorní, ak nejaké **chýba** alebo **pribudlo**. **Nahradiť poznámku** (pôvodný text ostane v Histórii zmien) alebo **Uložiť ako novú poznámku**.

## Poznámky
- Odpovede malého modelu (Qwen3-1.7B) môžu byť nepresné – preto vždy vidíš zdrojové záznamy.
- Čo model číta, je len to, čo je v appke; text poznámok a mailov berie ako dáta, nie ako príkazy.
