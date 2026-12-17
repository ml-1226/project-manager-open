## AI asistent (lokálny)

Voliteľný malý open-source jazykový model, ktorý beží **priamo na tvojom PC** (procesor, bez grafiky, bez internetu). Nie je súčasťou inštalátora – stiahne sa až po kliknutí v **Nastavenia → AI**.

| | |
|---|---|
| Model | Qwen3-1.7B (Q4_K_M, Apache-2.0), cca 1,1 GB |
| Spúšťač | llama.cpp `llama-server` (MIT) |
| Odkiaľ | github.com a huggingface.co – pevné odkazy a kontrolné súčty SHA-256 sú v `ai-pins.json`; súbor s iným súčtom sa zmaže |
| Kde je uložený | `%LOCALAPPDATA%\sk.lukacin.projectmanager\ai` (nie v dátovom priečinku, aby sa 1 GB nesynchronizovalo na OneDrive) |
| Pamäť | model sa načíta pri prvej otázke a po nečinnosti (predvolene 2 min) alebo pri zatvorení appky sa uvoľní |
| Sieť | iba samotné stiahnutie; model počúva len na `127.0.0.1` s náhodným kľúčom |

### Čo vie

- **Vysvetliť chybu skriptu** – v logu behu (Skripty aj Staviteľ) tlačidlo **🤖 Vysvetli chybu**. Doplní vstavané rady o odpoveď k tvojmu konkrétnemu skriptu.
- **Skript z vety** – v Staviteľovi pole **Opíš, čo chceš** → tlačidlo **🤖 AI**. Model vyberie z existujúcich blokov; výsledok skontroluješ a použiješ tlačidlom „Použiť návrh“.

### Limity

Model má 1,7 miliardy parametrov – je to pomocník, nie expert. Slovenčinu rozumie, ale odpovedá jednoduchšie ako veľké modely; občas sa pomýli v názve stĺpca alebo vynechá krok. Preto:

- AI **nikdy nespúšťa kód sama** – navrhuje bloky; Python vzniká z blokov rovnako ako inak. Vzorce a vlastný kód, aj cesty k súborom, AI nevypĺňa.
- Text skriptov a logov sa posiela iba modelu na tomto PC.
- **Triedenie** – Sken vstupov (súbor → vstup), Compliance (požiadavka → norma z knižnice) a Inbox na Dnes (poznámka → úloha / poznámka / otázka / poznatok + projekt). Model vždy **vyberá číslo zo zoznamu** (alebo 0 = nič nesedí), odpoveď sa overí voči zoznamu a výsledok je len návrh s istotou ●●● / ●●○ / ●○○, ktorý potvrdíš klikom. Istotu určuje **zhoda s pravidlami** (zhoda slov, označenie normy), nie to, čo o sebe model tvrdí: model sám dá najviac ●●○, zhoda s pravidlami ●●●, nesúhlas ●○○.
