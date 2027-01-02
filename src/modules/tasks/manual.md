## Úlohy

- **Rýchle pridanie** (`Ctrl+N`, tlačidlo v ľavom paneli alebo globálna skratka z Nastavení, aj mimo aplikácie) – jedno okno na **úlohu, poznámku aj hodiny**. Druh prepneš klávesom **Tab** (alebo `Alt+1/2/3`, alebo klikom navrchu); Enter uloží, `Ctrl+Enter` uloží a nechá okno otvorené na ďalší záznam. Aj cez Ctrl+K: „Rýchla poznámka“, „Rýchlo zapísať hodiny“.
  - **Úloha:** `Poslať G99 formuláre #bess !2 zajtra` – názov, `#projekt`, `!` priorita, termín (zajtra, piatok, `@po`, 15.1., `+3d`).
  - **Poznámka:** `Stretnutie DNO: chcú Q(U) krivky do piatka #bess` – text pred dvojbodkou (alebo prvý riadok) je názov, zvyšok obsah; `Shift+Enter` = nový riadok. Poznámka je hneď v Poznámkach projektu (toast má „Otvoriť“).
  - **Hodiny:** `1,5h #bess review modelu včera` – hodiny (`1,5`, `1:30`, `90min`), `#projekt`, deň (dnes, včera, predvčerom, `-2d`, `3.1.`), zvyšok je popis; tlačidlo **➕ Extra práca** zapíše extra prácu (CR doplníš neskôr v Hodinách). Karty Poznámka / Hodiny sa ukážu, len ak sú zapnuté moduly Poznámky / Evidencia hodín.
- Stránka **Úlohy** – kanban (Treba urobiť / Robím / Čakám / Hotovo) cez všetky projekty, filter podľa projektu. Kartu presunieš ťahaním do iného stĺpca.
- Úloha môže mať **checklist** (podúlohy s priebehom), termín, poznámku a väzbu na mail z Thunderbirdu (✉).
- Úlohy s termínom sa zobrazujú na **Časovej osi**, v mini kalendári a v pripomienkach („úlohy na dnes“).

## Môj deň
Na **Dnes** je panel **☀ Môj deň** – pretiahni doň úlohy, ktoré chceš dnes urobiť (alebo ☀ v úlohe). Odškrtávaš ich priamo tam; pod zoznamom sú návrhy (po termíne, rozpracované). V predvolenom rozložení sa panel ukáže, až keď je v ňom aspoň jedna úloha (☀ v úlohe alebo **Prijať plán** v Pláne dňa); ak si Dnes upravíš (Mriežka → odomknúť), zostane stále viditeľný.

## Opakované úlohy
V úlohe pole **Opakovať** (každý deň, pracovný deň, týždeň, 2 týždne, mesiac, štvrťrok, rok). Keď úlohu označíš ako hotovú, hneď sa vytvorí ďalšia s novým termínom.

## Hromadné úpravy
Na karte úlohy (keď na ňu ukážeš myšou) je **zaškrtávacie políčko** – označí úlohu. **Shift+klik** vyberie všetko od poslednej označenej po túto, **Ctrl+klik** pridá/odoberie jednu, políčko pri názve stĺpca vyberie celý stĺpec. Funguje na stránke Úlohy, v karte Úlohy projektu aj na Dnes. Hore sa objaví lišta:

| Čo | Ako |
|---|---|
| Stav, priorita, projekt | výber zo zoznamu (projekt aj „Bez projektu“) |
| Termín | Dnes, Zajtra, Budúci pondelok, **Odložiť o deň / týždeň / mesiac**, Bez termínu, alebo presný dátum |
| Štítok | napíš do poľa **＋ štítok** a Enter; **− Odobrať štítok** vyberie zo štítkov označených úloh |
| Môj deň, vymazať | tlačidlá |

„Odložiť“ počíta od neskoršieho z termínu úlohy a dneška (úloha po termíne sa posunie od dneška, úloha bez termínu tiež). Úlohy, ktorým by sa nič nezmenilo, lišta preskočí a napíše koľko. Označené karty môžeš aj **potiahnuť na iný stĺpec** – presunú sa všetky. **Ctrl+Z** vráti celú hromadnú zmenu naraz (aj v tlačidle **Späť** v hlásení). Opakujúca sa úloha označená ako hotová vytvorí ďalšiu a úlohy, ktoré na ňu nadväzujú, sa posunú. Esc alebo ✕ zruší výber; úloha, ktorá zmizne z pohľadu (filter, iný projekt), sa z výberu odstráni.

## Prepojenia a stopky
V úlohe **🔗 Prepojiť** – norma, záložka v PDF, poznámka, výpočet, dokument, iná úloha. Na druhej strane (napr. v norme) je „Odkazuje sem“. Tlačidlá **▶ ⏱** (stopky na úlohu), **＋ h** (zapísať hodiny) a **🕘** (história zmien).

## Zo zápisu úlohy
V poznámke tlačidlo **☑→** urobí z nezaškrtnutých bodov `- [ ] …` úlohy (každý bod raz). `@12.12.` alebo `@2026-12-12` v bode = termín.

## Pripomienky
**🔔 Pripomenúť** – o hodinu, o 3 h, poobede, zajtra ráno, v pondelok. Keď príde čas, dostaneš notifikáciu Windows a v aplikácii kartu: **Hotovo**, znova odložiť alebo ✕.

## Nadväznosť
**⛓ Nadväzuje na** – úloha začína po inej úlohe. Keď sa termín predchádzajúcej úlohy posunie (aj ťahaním na časovej osi), nadväzujúce úlohy sa posunú o rovnaký počet dní.

## Panel detailu úlohy
Klik na kartu otvorí úlohu v **paneli vpravo** (okno širšie ako 1240 px; užšie okno používa dialóg). Zmeny sa ukladajú samy – nie je tlačidlo Uložiť. V paneli: stav a priorita jedným klikom, **⏱ Odpracované** voči odhadu (ak je odhad zadaný, pruh sčervenie po prekročení), **＋ Zapísať hodiny**, ▶ stopky, **✓ Hotovo**, ☀ Môj deň, 🕘 história, 🗑 zmazať a zoznam úloh, ktoré na túto nadväzujú.
- **Alt+↑ / Alt+↓** (alebo ↑ ↓ v hlavičke) – predošlá / ďalšia úloha v poradí tabule, **Esc** – zavrieť.
- V hlavičke úloh prepínač **◨ Panel / ▢ Okno** – ak ti viac vyhovuje dialóg. Nová úloha sa vždy otvára v dialógu.
- Karta s odhadom ukazuje **⏱ odpracované/odhad h**.

## Filter a uložené pohľady
Nad tabuľou (Úlohy aj záložka Úlohy v projekte): hľadanie (názov, popis, predmet mailu, názov projektu – bez ohľadu na diakritiku, všetky slová musia sedieť), termín (**po termíne · dnes · 7 dní · bez termínu**), priorita (viac naraz), **☀ Môj deň**, **✉️ Z e-mailu**, **Skryť hotové**. Počet „n z m“ a **✕ Zrušiť filter** sa ukážu, keď je filter zapnutý. Filter sa medzi návštevami nepamätá (aby ti nič nezmizlo); časté kombinácie uložíš cez **📁 Uložené** (ukladanie, premenovanie, mazanie, história – ako pri výpočtoch).

## Štítky
Úloha má **štítky** (napr. PPC, FRT) – v dialógu / paneli pod poľami, na karte ako `#PPC`. Hľadanie v úlohách aj Ctrl+K ich berie do úvahy (`#frt`). Pod poľom sa objavujú **návrhy** (bodkované štítky) z tvojich už používaných štítkov a skratiek v názve; pri rýchlej úlohe (Ctrl+N) aj počas písania. Klik = pridať, × = nenavrhovať, **Pridať všetky**. **✨ AI štítky** (zapnutá AI) vyberie z tvojich štítkov a môže navrhnúť pár nových. Nič sa nepridá samo.

Dlhé zoznamy ukážu prvých pár riadkov (stĺpec tabule 40 kariet, na stránke Dnes 30 + 30 + 15); zvyšok ukáže **Zobraziť ďalšie (n)**. Počty v hlavičke stĺpca ostávajú celkové.
