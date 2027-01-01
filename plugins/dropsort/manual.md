# Triedenie pustených súborov

Súbor (alebo e-mail uložený ako **.eml**) môžeš pustiť z Windowsu na **projekt kdekoľvek v appke**: na kartu v **Projektoch**, na projekt v ľavom menu alebo v lište projektov, na stránku projektu. Môžeš ho pustiť aj **mimo projektu** (napr. na stránku Dnes) – appka sa opýta, do ktorého projektu patrí.

Otvorí sa okno **Kam patria pustené súbory?** a pri každom súbore navrhne:

| Cieľ | Kedy |
|---|---|
| **Vstup, na ktorý projekt čaká** | názov súboru (a priečinka) sa zhoduje s názvom / popisom / skupinou vstupu – súbor sa k nemu pripojí a vstup sa označí ako prijatý |
| **Dokument** (Document control) | súbor sa pridá k odoslaným súborom poslednej revízie dokumentu |
| **Úloha z tohto e-mailu** | súbor `.eml` – otvorí sa „Úloha z e-mailu“ s predvyplneným projektom |
| **Nový prijatý vstup** | nič lepšie sa nenašlo (ako doteraz) |
| **vynechať** | súbor sa nezaradí |

- **Projekt** pri súbore pustenom mimo projektu: najprv pravidlá (súbor leží v priečinku projektu = istota, inak zhoda slov s názvom projektu / klienta), potom voliteľne AI.
- **Istota návrhu** ukazujú bodky ●●● (vysoká) až ●○○ (nízka); 💡 = z pravidiel, ✨ = AI. Čokoľvek zmeníš výberom v zozname.
- **AI** (Nastavenia → AI) vyberá iba z krátkeho zoznamu tvojich vstupov a dokumentov, nevymýšľa nové. Ak model už beží, spustí sa sám; inak tlačidlo **Navrhnúť s AI**. Bez AI fungujú návrhy z pravidiel.
- **Nič sa nezaradí samo** – až tlačidlom **Zaradiť**. Súbory ostávajú tam, kde sú; do vstupu sa uloží len odkaz. Po zaradení beží obvyklá kontrola vstupov (duplicity, skoky v hodnotách) – iba upozornenie.
- Viac súborov-e-mailov naraz: otvorí sa prvý, ostatné pusti na projekt po jednom.
- Priamy ťah e-mailu z Thunderbirdu do okna funguje, len ak ho Thunderbird odovzdá ako súbor; spoľahlivá cesta je uložiť e-mail ako `.eml` a pustiť súbor.

**Nastavenia → Súbory pustené na projekt**: vypnuté = súbory pustené na projekt sa rovno pridajú do Vstupov ako prijaté (ako pred týmto modulom). Súbor pustený mimo projektu sa vždy opýta na projekt.
