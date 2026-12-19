## Converter

Prevody súborov – beží lokálne vo vstavanom Pythone.

| Nástroj | Čo robí |
|---|---|
| Výkres z PDF | vytiahne vektorový výkres z PDF do SVG (alebo JPG / PNG), voliteľne len vybrané strany, min. hrúbka čiary, text ako krivky |
| Word → PDF | cez nainštalovaný Microsoft Word |
| PDF → Word | upraviteľný .docx |
| OCR | sken PDF → prehľadávateľné PDF (Windows OCR); jazyky (slovenčina, angličtina, nemčina …), chýbajúci jazyk sa doinštaluje (potrebuje admin), výber strán a strán na vynútené OCR |

Súbory pridáš tlačidlom alebo pretiahnutím; výstup vedľa pôvodného súboru alebo do priečinka (aj priečinok projektu). Priebeh a chyby sú v boxe Log.

### Chytré pridanie súborov

Po pridaní PDF sa engine na súbor len pozrie (nič nemení): zistí, ktoré strany sú **výkres**, **sken** alebo **text**, a veľkosť listu. Appka potom pod zoznamom navrhne nástroj („2× výkres A1 → odporúčam Výkres z PDF“, tlačidlo **Použiť**). Ak pretiahneš súbory, ktoré aktuálny nástroj neberie (napr. PDF na „Word → PDF“), appka sama prepne na nástroj, ktorý ich berie. Odporúčanie sú pravidlá, funguje aj bez AI.

### Názvy z obsahu (✨)

Tlačidlo **Názvy z obsahu** prečíta rozpisku výkresu (pravý dolný roh) alebo hlavičku dokumentu a navrhne názov výstupu, napr. `HWF-E-102 Jednopólová schéma`. Pri PDF s viacerými výkresmi (Výkres z PDF) dostane každá strana vlastný názov namiesto `_page3`.

- Najprv idú pravidlá (riadky „Číslo výkresu / Drawing No“, „Názov / Title“). Ak je zapnutá lokálna AI (Nastavenia → AI), doplní to, čo pravidlá nenašli. Číslo výkresu musí byť v texte rozpisky presne (znak po znaku), inak ho appka zahodí – AI si nič nevymyslí.
- Návrh vidíš v zozname, môžeš ho prepísať, alebo vrátiť pôvodný názov (↺). Nič sa nepremenuje samo. Ak by dva výstupy mali rovnaký názov, appka ich nespustí.
- Naskenované strany nemajú text, tie nepomenuje (najprv ich preveď cez OCR).

### Chyba pri prevode

Pri chybe appka k nej hneď napíše, čo znamená a čo skúsiť (heslo v PDF, chýbajúci OCR jazyk, otvorený výstupný súbor, málo pamäte, veľký list pre Word …). Pri neznámej chybe a zapnutej AI je tlačidlo **Vysvetli (AI)** – odpoveď malého modelu môže byť nepresná.
