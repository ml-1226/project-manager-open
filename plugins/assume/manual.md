# Predpoklady a rozhodnutia

Každá štúdia stojí na vstupoch, ktoré niekto nedodal a ty si ich museli **predpokladať**, a na veciach, ktoré sa **dohodli**. Táto záložka v projekte (**📌 Predpoklady**, v ponuke „Viac“) ich drží na jednom mieste, aby si ich v reporte nemusel zbierať z mailov.

- **Pridanie**: napíš do poľa hore a stlač **Enter** (Shift+Enter = nový riadok). Ctrl+K → „Nový predpoklad“ to urobí aj z ktorejkoľvek strany projektu.
- **Stav**: klik na štítok ho posúva *na potvrdenie → potvrdené → zamietnuté → na potvrdenie*. Pri potvrdení sa zapíše dnešný dátum.
- **▾ Podrobnosti**: kto potvrdil, dňa, zdroj (mail, dokument, stretnutie), poznámka a druh (predpoklad / rozhodnutie).
- **Filtre**: všetko / na potvrdenie / potvrdené / zamietnuté / rozhodnutia.
- **✉ Požiadať o potvrdenie**: pripraví mail so zoznamom nepotvrdených predpokladov. Otvorí sa ako koncept v Thunderbirde (alebo sa skopíruje) – **nikdy sa neodošle sám**.
- **⬇ Export**: tabuľka do schránky (Markdown, vložíš do reportu), súbor `.md` alebo Excel vo firemných farbách. Exportuje sa to, čo je v zobrazenom filtri.
- Prehľad projektu ukáže kartu, ak niečo čaká na potvrdenie; ranný súhrn spomenie počet v aktívnych projektoch.

Všetko sa ukladá lokálne (kolekcia `assumptions`), zmazanie ide cez kôš a Späť. Pri zmazaní projektu sa zmažú aj jeho predpoklady.

## ✨ Nájsť predpoklady v texte (AI)

Pod poznámkou a pod e-mailom (okno „Úloha z e-mailu“) je tlačidlo **✨ 📌 Nájsť predpoklady a rozhodnutia** (ukáže sa, keď je zapnutá lokálna AI a text má aspoň pár viet). Model prečíta text a **navrhne** zoznam: čo sa má v štúdii brať ako dané (čísla od DNO/klienta, nastavenia, čo ešte treba potvrdiť) a čo sa dohodlo (model, norma, scenár, rozsah).

- Každý návrh je text + druh (predpoklad / rozhodnutie) + citát zo zdroja. Text aj druh môžeš upraviť, nechcené odškrtni.
- **Čo nie je v texte, sa zahodí:** návrh s číslom, ktoré v texte nie je, alebo s vetou, ktorej slová sa v texte nenachádzajú, sa neukáže (AI si nemôže vymyslieť hodnotu). Aj tak čísla skontroluj – malý model sa môže mýliť vo význame.
- Návrhy, ktoré už v zozname projektu sú, sú sivé a nepridajú sa znova.
- **Pridať do predpokladov** uloží vybrané so stavom „na potvrdenie“, zdrojom (poznámka / e-mail + názov) a citátom v poznámke. Nič sa neuloží samo.
