# Odhad hodín a ďalší krok

Dva tiché pomocníky, ktoré sa učia z **tvojej vlastnej histórie**. Nič nerobia samy: ukážu návrh, ty klikneš (alebo ho ignoruješ). Všetko beží v tomto PC. Pravidlá fungujú aj **bez AI**; zapnutá lokálna AI (**Nastavenia → AI**) len posúdi krátky číslovaný zoznam – číslo hodín ani krok si **nikdy nevymyslí**.

## Odhad hodín v úlohe
Keď v okne alebo paneli úlohy napíšeš názov a pole **Odhad (h)** je prázdne, pod formulárom sa ukáže napr. **Odhad 8 h (7,5–9 h) · z 3 podobných hotových úloh** a tlačidlo **Použiť 8 h**.

- **Podobné úlohy** = tvoje *hotové* úlohy s podobným názvom (tie isté pravidlá ako Ctrl+K: slovenské tvary, SK/EN synonymá – „FRT simulácie“ nájde „FRT simulations“). Úloha z rovnakého projektu alebo s rovnakým štítkom má malý bonus.
- **Hodiny úlohy** = zapísané hodiny na tej úlohe (Hodiny → úloha), ak žiadne nie sú, tak jej odhad. Rozbaľ **Z čoho vychádza** – vidíš každú úlohu aj s hodinami.
- **Číslo** je medián (jedna divná úloha ho nepohne), rozsah je 25.–75. percentil, zaokrúhlené ako by si to napísal (¼ h pod 2 h, ½ h pod 10 h). Pri 1–2 úlohách sa pridá „málo údajov“ a rámik je sivý.
- **✨ AI skontrolovať** (len keď je AI zapnutá): model dostane názvy podobných úloh (bez hodín) a vyberie, ktoré sú naozaj ten istý druh práce. Hodiny sa potom prepočítajú len z nich. Ak nevyberie žiadnu, číslo ostane, ale s upozornením.
- Ak už odhad máš a líši sa od podobných úloh viac ako dvojnásobne, ukáže sa len upozornenie „Podobné úlohy trvali ≈ 8 h, ty si zadal 2 h“. **✕** návrh skryje.

Nič sa neukáže, kým nemáš aspoň jednu hotovú podobnú úlohu s hodinami alebo odhadom.

## Ďalší krok (Prehľad projektu)
Karta **🧭 Ďalší krok** v prehľade projektu hovorí, čo typicky nasleduje.

- **Podľa čoho**: iné projekty s rovnakým **Frameworkom** (pole v Prehľade – napr. G99, NC RfG) s aspoň 3 úlohami a **šablóny štúdií** (vstavané aj tvoje) s tým istým frameworkom. Úlohy sa zoradia podľa termínu, rovnaké kroky rôznych projektov sa spoja („FRT simulácie“ = „FRT study“).
- **→ Typicky nasleduje**: krok, ktorý aspoň 40 % podobných projektov má a tento projekt ho ešte nemá a patrí za bod, kam sa dostal. Pod krokom je, v koľkých podobných bol a po čom nasleduje.
- **↩ Býva skôr**: krok, ktorý podobné projekty robili *pred* miestom, kde si, ale tu chýba – možno zabudnutý.
- **⏳ Čaká sa**: vstup, na ktorý čakáš 10 a viac dní alebo je po termíne.
- Pri kroku je `≈ 8 h`, ak sú podobné hotové úlohy (rovnaký výpočet ako vyššie).
- **＋ Úloha** vytvorí úlohu (s odhadom hodín, ak sú aspoň 2 podobné), **✕** krok skryje (**↺ n skrytých** ich vráti). **Ďalšie (n)** ukáže ďalších kandidátov.
- **✨ Čo sedí teraz** (AI): model dostane stav projektu (hotové, otvorené úlohy, nedodané vstupy, otvorené pripomienky) a číslovaný zoznam kandidátov a vyberie najviac 2 s krátkym dôvodom. Vybraté sa dajú navrch so značkou ✨. Dôvod s číslom, ktoré nie je v údajoch, sa zahodí. Model sa spustí len na tvoje kliknutie.

Prázdna karta: bez Frameworku ťa vyzve ho vyplniť; bez iného projektu / šablóny s tým frameworkom povie, že nemá s čím porovnať. Karta sa nezobrazuje pri dokončených projektoch.

## Poznámky
- Čím viac hotových úloh s odpracovanými hodinami, tým lepší odhad. Kľúčové je **zapisovať hodiny k úlohám** (▶ ⏱ v úlohe).
- Poradie krokov v projekte sa odhaduje z termínov úloh (potom z poradia v stĺpci) – bez termínov je poradie menej spoľahlivé.
- Modul sa dá vypnúť v Nastavenia → Moduly.
