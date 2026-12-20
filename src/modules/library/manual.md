## Knižnica noriem

Evidencia noriem a grid code dokumentov (EREC G99, IEC 61000-3-6, Synergrid C10/11 …).

| Funkcia | Ako |
|---|---|
| Norma | ＋ Norma – označenie, názov, vydanie / revízia, rok, stav (platná / nahradená), súbor PDF, štítky |
| Zložky (vlajky) | vlastné zložky s farbou (✎ upraviť), normu priradíš potiahnutím karty na zložku; ✨ roztriedi automaticky |
| Bez štítku | normy bez zložky sú v skupine Untagged |
| Prehľadať priečinok… | načíta PDF normy z priečinka; označenie a názov pred importom opravíš, rovnaké označenie = jedna norma |
| Prehľad | tabuľkový pohľad, triedenie, filter podľa stavu a projektu |
| Normy projektu | v Prehľade projektu priradíš normy z knižnice |

## Fulltext a záložky
- **🔤 Indexovať text PDF** – raz načíta text všetkých PDF noriem; potom vyhľadávanie (aj Ctrl+K) hľadá aj v obsahu noriem.
- **📖** pri PDF súbore normy ho otvorí v aplikácii; **🔖** v prehliadači uloží záložku na aktuálnej strane („IEC 60909 s. 32 – Z0“). Záložky sú v norme, v zozname „Záložky v normách“ a dajú sa prepojiť s úlohou či výpočtom.
- Súbory alebo priečinok môžeš do knižnice **pretiahnuť** z Windows.

## Opýtať sa v PDF (✨)
Pole nad zoznamom noriem: napíš otázku („kde je limit napätia v G99?“) a knižnica nájde **strany**, na ktorých to je – s krátkym úryvkom (nájdené slová sú zvýraznené). Klik otvorí PDF na tej strane.
- Hľadá sa v texte PDF, ktorý si zaindexoval tlačidlom **Indexovať text PDF** (strany sa pamätajú; staršie indexy appka ponúkne zaindexovať raz znova).
- Funguje aj **bez AI**: otázka sa rozloží na slová (aj tvary slov a synonymá SK ↔ EN – „napätie“ nájde „voltage“), slovo s číslom z názvu normy („G99“) zúži hľadanie na tú normu, strany sa zoradia podľa toho, koľko slov obsahujú a ako blízko sú pri sebe.
- So zapnutou **AI** (Nastavenia → AI) model pridá pár hľadaných slov a z 8 najlepších strán vyberie tie, ktoré naozaj odpovedajú. Je to len bonus v poradí – jasný nález neschová. Je to malý model: pri dôležitej hodnote vždy skontroluj stranu v PDF.
- Nič sa nikam neposiela, text PDF zostáva len v pamäti okna.

## Štítky
Pri norme sú **štítky** (označ ich čiarkou). Pod poľom sa objavujú **návrhy** (bodkované štítky): tvoje už používané štítky, ktoré sedia na text, a skratky z názvu (PPC, FRT, G99). Klikni na návrh, ak ho chceš; × ho zahodí; **Pridať všetky** pridá všetky. Tlačidlo **✨ AI štítky** (zapnutá AI) navrhne štítky aj podľa začiatku textu indexovaného PDF.

## Vysvetliť článok normy (📜)
Pod políčkom „Opýtať sa v PDF“ je rozbaľovacie **Vysvetliť článok normy**. Napíš odkaz, napr. `RfG čl. 20`, `Art. 13(2)` alebo `G99 clause 10.4` (označenie normy v texte vyberie normu z knižnice; číslo článku je povinné). Program nájde článok v texte PDF (preskočí obsah, skončí na ďalšom článku, odsek `(2)` vyreže) a ukáže ho s odkazom na stranu – to funguje aj bez AI. S **AI** (Nastavenia → AI) pribudne krátke vysvetlenie **toho textu**: čo článok požaduje, koho sa týka a čo treba v štúdii ukázať. Vety s číslom, ktoré v článku nie je, sa vypustia.
Ak článok v knižnici nie je (norma nie je zaindexovaná alebo číslo sa nenašlo), AI dá len **všeobecné vysvetlenie** označené ako „nie z tvojej kópie normy“, bez čísel; ak nevie, povie to. V Compliance má každá požiadavka tlačidlo ❔, ktoré vysvetlí článok z jej stĺpca „Článok / odkaz“.

## Roztriedenie do zložiek (aj s AI)

**✨ Roztriediť automaticky** (pod zložkami) ukáže všetky normy bez zložky a ku každej navrhnutú zložku. Nič sa nezmení, kým nepotvrdíš **Zaradiť**.

| Zdroj návrhu | Značka | Čo robí |
|---|---|---|
| označenie normy (BS/ENA/G99 → UK, EN → EU …) | 💡 ●●● | pravidlá, fungujú aj bez AI |
| lokálna AI (Nastavenia → AI) | 🤖 ●●○ / ●○○ | vyberie existujúcu zložku z čísla v zozname; ak žiadna nesedí, môže navrhnúť **novú zložku** (napr. Káble, Rakúsko) |

- Nová zložka sa vytvorí **až po potvrdení** a len ak ju používa aspoň jedna zaškrtnutá norma. Názov, skratku aj farbu môžeš v hornom paneli upraviť. Rovnaký názov od viacerých noriem = jedna zložka; názov, ktorý už existuje (aj bez diakritiky / v množnom čísle), AI nevytvorí znova.
- Model sám nikdy nedá ●●● a návrhy s nízkou istotou sú predvolene odškrtnuté. Cieľovú zložku môžeš v riadku zmeniť.
- V editore normy je pri zložkách tlačidlo **🤖 AI zložka**: navrhne jednu zložku (alebo novú); klik na návrh ju vytvorí a normu tam zaradí.
- Štítky s AI: označenie (G99, PPC, EN 50549), ktoré v texte normy nie je, sa už nenavrhne; tip bez opory v texte je označený „?“ a nepridá sa cez „Pridať všetky“.
