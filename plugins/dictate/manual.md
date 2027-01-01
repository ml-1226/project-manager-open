# Diktovanie (offline)

Nahovoríš úlohu alebo poznámku a appka ju prepíše do textu. **Bez internetu**: prepisovač (Whisper, open-source) beží priamo v tomto PC, zvuk nikam neodchádza a po prepise sa nikde neukladá.

## Prvé spustenie
**Nastavenia → Diktovanie** (alebo priamo v okne diktovania) → **Stiahnuť**. Stiahne sa jednorazovo z github.com a huggingface.co (súbory sú pripnuté a overené kontrolným súčtom SHA-256), potom funguje offline.

| Model | Veľkosť | Na čo |
|---|---|---|
| **Presný** (odporúčaný) – Whisper large-v3-turbo | ≈ 574 MB | slovenčina aj angličtina, odborné slová (DNO, G99, PowerFactory…) |
| **Rýchly** – Whisper small | ≈ 190 MB | angličtina; **slovenčina má veľa chýb** (na reálnej reči ≈ 36 % slov zle, Presný ≈ 11 %) |

Prepisovač sa spúšťa len na čas prepisu, v pamäti nič nezostáva (Presný si na chvíľu vezme ≈ 1 GB RAM). Zatiaľ len **Windows**.

## Ako sa diktuje
1. **Ctrl+Shift+D** (alebo Ctrl+K → *Diktovať úlohu alebo poznámku*; v poznámke tlačidlo **🎙 Diktovať**). Nahrávanie začne hneď (dá sa vypnúť v Nastaveniach).
2. Hovor. **Enter** alebo **Hotovo** nahrávanie ukončí a začne prepis (pár sekúnd; dĺžka nahrávky max. 5 min). Tlačidlo **Nahrať ďalej** pridá ďalší kúsok k textu.
3. Text je v poli – **uprav ho**. Potom si vyber, čo z neho bude:
   - **Úlohy** – appka vyčíta projekt, termín a prioritu z vety a ukáže zoznam úloh, ktoré môžeš prepísať a odškrtnúť. Vzniknú až po **Vytvoriť úlohy**.
   - **Poznámka** – nová poznámka (názov z prvých slov, projekt podľa výberu).
   - **Len text** – kopírovať do schránky. V poznámke diktuješ priamo na jej koniec (**Vložiť do poznámky**).

### Čo appka vyčíta z vety
| Povieš | Výsledok |
|---|---|
| „… **projekt Plymouth** …“ alebo len názov projektu | projekt úlohy (názov sa z názvu úlohy vyberie) |
| „**do piatku**“, „v utorok“, „zajtra“, „15. marca“, „15.3.“, „o dva týždne“, „o 3 dni“ | termín (deň týždňa = najbližší taký deň) |
| „**vysoká priorita**“, „urgentné“, „nízka priorita“ | priorita (bežná = bez slova) |
| „**ďalšia úloha**“, „nová úloha“ (alebo nový riadok) | oddelí viac úloh v jednej nahrávke |
| „úloha:“, „pripomeň mi“ na začiatku | odstráni sa |

Angličtina funguje rovnako („by Friday“, „high priority“, „project X“, „next task“). Príklad: *„Zavolať DNO kvôli modelu, projekt Plymouth, do piatku, vysoká priorita. Ďalšia úloha. Poslať report.“* → 2 úlohy.

**✨ Rozdeliť na úlohy (AI)** (len keď je zapnutá lokálna AI, Nastavenia → AI): dlhší súvislý text rozdelí na samostatné úlohy. Berie len slová, ktoré si povedal – čo v texte nie je, zahodí.

## Jazyk
Predvolený je jazyk appky; v okne ho prepneš (SK / EN / CS / Auto). **Auto** je asi 2× pomalšie (najprv hádá jazyk) a slovenčinu občas zamieňa s češtinou – radšej nastav jazyk.

## Mikrofón
Pri prvom použití sa Windows / WebView2 spýta na povolenie mikrofónu. Ak ho odmietneš alebo nič nezachytáva: **Windows → Nastavenia → Súkromie a zabezpečenie → Mikrofón** (zapnúť aj „Povoliť aplikáciám na ploche“).

## Súkromie a obmedzenia
- Zvuk sa nahrá do pamäte, prepíše a zahodí; na disk sa nikdy neukladá okrem krátkej dočasnej kópie počas prepisu (privátny dočasný priečinok, zmaže sa hneď).
- Prepis môže obsahovať chyby (mená, čísla, skratky) – preto ho vidíš a upravíš pred uložením.
- Pri tichu môže Whisper „vymyslieť“ vetu; takéto vety appka zahodí a povie, že nezachytila reč.
