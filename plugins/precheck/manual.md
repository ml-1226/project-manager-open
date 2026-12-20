# Kontrola úplnosti pred odovzdaním

Keď projekt prepneš na **hotový** alebo keď **odovzdáš míľnik** (zaškrtnutie v prehľade projektu alebo na obrazovke Dnes), appka najprv skontroluje, čo ešte chýba, a ukáže zoznam. Nič sa neblokuje potichu:
**Späť a doplniť** nechá všetko ako bolo (kliknutím na riadok sa otvorí príslušná karta), **Pokračovať aj tak** krok dokončí. Enter nepotvrdzuje – predvolené je „Späť“. Kontrola je podľa pravidiel, nepoužíva AI, takže je rovnaká vždy.

## Čo sa kontroluje
| Oblasť | Upozornenie (červené) | Poznámka (sivé) |
|---|---|---|
| Vstupy | vstup nie je prijatý ani „nerelevantný“ | prijatý vstup bez súboru aj poznámky; vstup zo šablóny, ktorý v projekte už nie je |
| Úlohy | otvorené úlohy (pri míľniku len s termínom do jeho dátumu), koľko je po termíne | |
| Míľniky | neodovzdané míľniky (pri míľniku len skoršie) | |
| Pripomienky DNO/TSO | stav „otvorené“ alebo „rieši sa“ | |
| Otázky na klienta | bez odpovede | |
| Compliance | požiadavka nie je splnená ani nerelevantná | |
| Simulačné prípady | výsledok iný ako „pass“ | |
| Document control | dokument bez revízie; posledná revízia bez kontroly alebo schválenia | posledná revízia bez priložených súborov |
| Očakávané výstupy | výstup zo šablóny nie je v Document control (názov alebo označenie obsahuje text); pri uzavretí projektu aj nie je odovzdaný | |

Dialóg sa ukáže len keď je aspoň jedno červené upozornenie; sivé poznámky sú v ňom pod nimi. Karty, ktorých modul je vypnutý (alebo bez dát), sa preskočia.

## Panel „Kontrola úplnosti“ v prehľade projektu
Ten istý zoznam kedykoľvek (číslo = počet upozornení, ✓ = nič nechýba), riadok otvorí kartu. **Očakávané výstupy** si tu môžeš upraviť: pridať dokument (napr. „Compliance report“) alebo ho odstrániť. Predvyplnia sa zo
šablóny projektu (Šablóny projektov → Správca šablón → Očakávané výstupy). Projekty vytvorené pred touto funkciou majú zoznam prázdny, kým ho nevyplníš.

Modul sa dá vypnúť v Nastaveniach → Moduly; potom sa projekt uzatvára a míľniky odovzdávajú bez kontroly.
