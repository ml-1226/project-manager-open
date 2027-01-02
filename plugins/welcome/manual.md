# Sprievodca prvým spustením

Pri **prvom spustení** sa otvorí krátky sprievodca (4 kroky, každý sa dá preskočiť). Nič v ňom nie je povinné.

| Krok | Čo robí |
|---|---|
| 💾 **Dáta** | ukáže priečinok, kam sa ukladajú dáta, a či je synchronizovaný (OneDrive, Dropbox …). **Vybrať iný priečinok** ho len prepne – nič nekopíruje ani neprepisuje. Vybraný priečinok s dátami z iného PC sa rovno otvorí (uvidíš „V priečinku je už N projektov“). |
| 🎨 **Vzhľad** | jazyk, svetlý / tmavý / automatický režim, farebná téma a rozloženie. Každá zmena sa hneď ukáže v programe za oknom a uloží. |
| 📁 **Prvý projekt** | názov (povinný len ak projekt chceš), klient, prvá úloha a jej termín. Bez názvu sa krok preskočí. **Radšej z šablóny štúdie…** otvorí výber šablón. |
| 🎉 **Hotovo** | pripomenie Ctrl+K, `?` (skratky) a Nastavenia; **Krátka prehliadka** otvorí pôvodné úvodné okná. |

- **Znova:** Ctrl+K → *Úvodné nastavenie*.
- Po prvom spustení sa sprievodca sám neotvorí znova (ani po aktualizácii – tú oznamuje *Čo je nové*). Na druhom PC s prázdnym priečinkom sa otvorí: vyber tam priečinok z OneDrive a dáta sú hneď tu.
- Ak modul vypneš (Nastavenia → Moduly), pri prvom spustení sa ukáže pôvodná krátka prehliadka.

## Pre autorov modulov
Manifest kľúč `firstRun: "meno-okna"` (názov okna z `overlays`) nahradí prvú prehliadku vlastným sprievodcom. Otvorí sa raz, pri prvom spustení bez uložených nastavení.
