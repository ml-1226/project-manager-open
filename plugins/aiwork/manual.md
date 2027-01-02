# AI v práci

Malé pomocníky nad lokálnou AI (**Nastavenia → AI**, musí byť zapnutá a stiahnutá). Všetko beží v tomto PC, nič sa nikam neposiela. AI **nikdy nič sama nemení**: odpoveď je text, úlohy a poznámky vzniknú až po tvojom kliknutí.

Stránka **Nástroje → AI v práci** (aj Ctrl+K: „Spýtaj sa projektu“, „Úlohy zo zápisu“, „Týždenný report“, „Upratať poznámku“) a karta **✨ Spýtaj sa** v každom projekte.

## AI asistent v bočnom paneli
Spýtaj sa na projekt **z ktorejkoľvek stránky** bez prepínania: **Ctrl+Shift+A**, malé ✨ na pravom okraji okna alebo Ctrl+K → „AI asistent“. Panel sa pýta na **otvorený projekt** (keď odídeš z projektu, pamätá si posledný); v hlavičke môžeš vybrať iný projekt alebo **Všetky projekty**. Rozhovor sa drží pre každý projekt zvlášť, kým appka beží (neukladá sa do dát; 🧹 ho vymaže). Krátka doplňujúca otázka („a od koho?“) sa spojí s predošlou. Pod odpoveďou sú **zdroje** – klik otvorí úlohu alebo projekt. Enter odošle, Shift+Enter nový riadok, Esc panel zavrie. V širokom okne je panel vpravo vedľa stránky, v úzkom (pod 1280 px alebo keď je otvorený panel úlohy) sa otvorí nad stránkou. Rovnaké údaje, kontroly a limity ako v karte **Spýtaj sa**; bez AI ukáže aspoň nájdené záznamy.

## Ranný súhrn (stránka Dnes)
Karta **Ranný súhrn (AI)** → **Zhrň môj deň**. Z úloh, vstupov, čakajúcich mailov, stretnutí a histórie zmien vyberie to dôležité (po termíne, dnes a najbližšie 3 dni, na čo čakáš, čo sa zmenilo od včera) a AI to povie v pár vetách. Pod textom je **Z čoho vychádza** – presné riadky, ktoré model dostal. Súhrn sa uloží na dnešok, ↻ ho vytvorí znova.

**Automaticky** (Nastavenia → AI → AI v práci, predvolene zapnuté; len keď je AI zapnutá a stiahnutá): súhrn sa urobí sám pri **prvom otvorení stránky Dnes** v daný deň a v čase **ranného prehľadu** (Nastavenia → Aplikácia → Pripomienky → Ranný prehľad o) – vtedy ho dostaneš aj ako **notifikáciu Windows** (prvé vety; celý text je na Dnes). Keď AI nie je k dispozícii alebo zlyhá, príde obyčajná ranná notifikácia ako doteraz. Beží to **len keď appka beží**: nie je tu žiadna služba na pozadí – pre ranný čas zapni **Zavrieť do lišty** a **Spustiť pri štarte Windows** (Nastavenia → Aplikácia). Ak appku otvoríš až po rannom čase, súhrn aj notifikácia prídu hneď po štarte. Zlyhanie sa v ten deň automaticky nezopakuje (↻ funguje).

## Spýtaj sa
Napíš otázku („aké vstupy nám ešte chýbajú od DNO?“, „čo sa tento týždeň zmenilo?“) alebo klikni na príklad. Appka najprv **vyberie záznamy**, ktoré k otázke pasujú (úlohy, vstupy, pripomienky, otázky klientovi, maily bez odpovede, poznámky, hodiny, históriu zmien) – rovnakými pravidlami ako Ctrl+K, vrátane slovenských tvarov a SK/EN synoným – a AI odpovie **len z nich**. Pod odpoveďou sú záznamy, z ktorých vychádza; klik ich otvorí. Ak model odpoveď nenájde, povie to, nehádže.
Bez zapnutej AI ukáže aspoň nájdené záznamy. Model má malé okno (≈ 3 000 znakov faktov), preto je lepšie pýtať sa na jeden projekt.

## Zápis → úlohy
Vlož text zo zápisu z porady (alebo vyber poznámku projektu) → **Nájsť úlohy**. Dlhý zápis sa číta po častiach. Dátumy v texte (27.12., „do piatka“, „zajtra“) nájde appka pravidlami a model len vyberie číslo termínu k úlohe. Dostaneš zoznam návrhov: názov, kto, termín, veta zo zápisu. Všetko môžeš upraviť alebo odškrtnúť. Úlohy **iných ľudí** (podľa mena v nastaveniach) sú predvolene odškrtnuté a vznikajú ako „čaká“. **Vytvoriť úlohy** ich uloží do vybraného projektu. Úloha, ktorej slová v zápise nie sú, sa zahodí.

## Týždenný report
Obdobie (7 dní, tento / minulý týždeň, 30 dní) a projekt → **Zostaviť report**. Report vždy zostaví appka z hodín, hotových úloh, dodaných a vyžiadaných vstupov a histórie zmien (po termíne, nasledujúcich 7 dní, na čo sa čaká). AI k nemu pridá krátke **Zhrnutie** navrchu. Text je upraviteľný; **Kopírovať**, **Uložiť .md**, **E-mail**.

## Upratať poznámku
Vyber poznámku (alebo vlož text), vyber **Prehľadný text / Zoznam / Tabuľku** → **Upratať**. AI zachová všetky fakty a čísla, len ich usporiada. Dostaneš **návrh**, ktorý môžeš upraviť; appka porovná čísla a upozorní, ak nejaké **chýba** alebo **pribudlo**. **Nahradiť poznámku** (pôvodný text ostane v Histórii zmien) alebo **Uložiť ako novú poznámku**.

## Preklad (SK ⇄ EN)
Pod textom každej poznámky a v okne **Úloha z e-mailu** je lišta **✨ AI** s tlačidlom **🌐 Preložiť SK → EN**. Jazyk textu appka pozná pravidlami (stop-slová, diakritika) a preloží do druhého; **⇄** prehodí smer. Dlhý text sa prekladá po častiach (≈ 1 200 znakov) a zloží späť s pôvodnými odsekmi a Markdownom. Do promptu ide len krátky slovník odborných pojmov, ktoré sa v texte vyskytujú (skratový výkon = fault level …). Preklad sa ukáže **vedľa originálu** (upraviteľný), originál sa nemení; **Kopírovať**, pri poznámke aj **Uložiť ako novú poznámku**. Appka porovná čísla s originálom a upozorní, ak nejaké **chýba / pribudlo**, ak výsledok **vyzerá ako pôvodný jazyk** alebo je výrazne kratší / dlhší. Preklad e-mailu sa nikam neukladá. Voľný text: karta **Preklad a zhrnutie** (Ctrl+K „Preložiť alebo zhrnúť text“).

## Automatické zhrnutie dlhej poznámky / e-mailu
Keď poznámka presiahne **1 500 znakov** (e-mail polovicu, nastaviteľné v **Nastavenia → AI → Preklad a zhrnutie**) a prestaneš písať / vkladať (≈ 5 s), AI pod textom napíše **3–4 vety**: o čom to je, hlavné fakty a čísla, čo sa žiada a dokedy. Dlhší text sa zhrnie po častiach (najviac prvých 6 × 1 500 znakov, automaticky 3 časti; potom to povie „zhrnutá je len prvá časť“). Veta s číslom, ktoré v texte nie je, sa **vynechá**. Zhrnutie poznámky sa uloží (po poznámke a odtlačku textu), takže sa počíta raz; po väčšej zmene textu (> 30 %) sa urobí nové, po malej sa ponúkne ↻. E-mail sa nikam neukladá. Vypnutie: ten istý panel v Nastaveniach; ručne vždy tlačidlom **📝 Zhrnúť** / **↻**.

## Poznámky
- Ranný súhrn si ponechá len vety, ktoré podporujú tvoje údaje; keď AI nič spoľahlivé nezostaví, ukáže sa správa a ostáva obyčajný ranný riadok. Zhrnutie dlhého textu je v jazyku toho textu, preklad je na jedno kliknutie.
- Odpovede malého modelu (Qwen3-1.7B) môžu byť nepresné – preto vždy vidíš zdrojové záznamy.
- Čo model číta, je len to, čo je v appke; text poznámok a mailov berie ako dáta, nie ako príkazy.

## Čo model zvláda a čo nie
Malý lokálny model (Qwen3-1.7B) je vyskúšaný na skutočných textoch. **Spoľahlivé:** otázky nad faktami projektu, zoznam z poznámky, úlohy zo zápisu (termín sa berie z citovanej vety), krátky súhrn. **Slabšie:** preklad EN → SK (môže mať české slová), tabuľka z poznámky (skontroluj stĺpce), nájsť *všetky* predpoklady naraz. Slovenský text AI sa kontroluje proti faktom: veta so slovami, ktoré vo faktoch nie sú, sa vynechá a appka to povie. Vysvetlenie kódu (kontrola skriptu, chyba) píše po anglicky, lebo slovenský text o kóde model kazí.
