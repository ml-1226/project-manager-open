// How to mark the inputs of a script (shown under 📖 in Scripts; also in scripts/README.md of the package)
import { loc } from "../../core/i18n.js";

/** the help in the app language */
export const helpBlocks = () => (loc() === "sk-SK" ? HELP : HELP_EN);

export const HELP_EN = [
  { p: "A script stays a plain .py file – it also runs without the app. The app only reads the comments with @pm (header) and @in (inputs). An input is a top-level (not indented) variable in UPPER_CASE." },
  { h: "1. Header (optional, anywhere in the first lines)" },
  { code: `# @pm name: FFCI plots (G99)             name in the list
# @pm icon: 📊                            icon
# @pm desc: Reactive current envelope     short description (else the 1st docstring line)
# @pm runtime: python                     python | pf | pf if MODE=sim else python
# @pm needs: numpy, matplotlib            packages the script needs
# @pm output: ROOT                        input holding the results folder (plots are looked up there)
# @pm plots: *__FFCI_{plot}.png           which images the script makes; {plot} = value from the plot choice` },
  { h: "2. Inputs – comment at the end of the line" },
  { code: `NAME = value   # @in <type> | <label> | key=value; key=value

ROOT = r"C:\\data"          # @in folder | Folder with CSV | group=Files
SBASE = 21.053             # @in float | S base | group=Grid; unit=MVA; step=0.001
N = 5                      # @in int | Repetitions | min=0; max=20
POC = "POC"                # @in str | POC node | group=PowerFactory
SHOW = True                # @in bool | Show legend
T_EVAL = (0.10, 0.135)     # @in floats | Averaging window | unit=s
MODE = "eval"              # @in choice | Mode | options="eval":Evaluate CSV,"sim":Simulate in PF
DT = 0.001                 # @in float | Step | optional; when=MODE=sim` },
  { p: "Types: str, float, int, bool, folder, file, choice (one of), multi (several), plots (plot choice), floats (tuple of numbers), list (list of texts)." },
  { p: "Keys: group (form group), unit, hint, ph (placeholder), step / min / max, optional (empty = None), when=KEY=value or KEY!=value (shown only then), options=\"value\":Label,… (for choice / multi / plots)." },
  { h: "3. Plot choice" },
  { code: `# @pm plots: *__FFCI_{plot}.png
PLOTS = ["envelope", "locus"]   # @in plots | Plots | options="envelope":Iq envelope,"locus":Locus trajectory

if "envelope" in PLOTS:
    fig.savefig(base + "__FFCI_envelope.png")` },
  { p: "Tick the plots you want in the app. The script gets the PLOTS list and every chosen plot has its own window – found by the @pm plots pattern ({plot} = value). Without @pm plots the app shows the images the last run created in the folder." },
  { h: "4. Without marks" },
  { p: "A script without @in: the app offers every UPPER_CASE constant (type guessed from the value). 🏷 Mark in the editor turns them into @in – just add the labels and groups." },
  { h: "5. Where scripts are" },
  { p: "Built-in (in the app, locked – unlocked edits are saved as your copy, ↺ restores the original), My library (Documents\\Project Manager Data\\scripts\\library), the scripts folder next to the exe and further folders you add to the auto-scan." },
];

export const HELP = [
  { p: "Skript zostáva obyčajný .py súbor – dá sa spustiť aj bez appky. Appka si len prečíta komentáre s @pm (hlavička) a @in (vstupy). Vstup je premenná na najvyššej úrovni (nie odsadená), VEĽKÝMI písmenami." },
  { h: "1. Hlavička (voliteľná, kdekoľvek v prvých riadkoch)" },
  { code: `# @pm name: FFCI plots (G99)             názov v zozname
# @pm icon: 📊                            ikona
# @pm desc: Reactive current envelope     krátky popis (inak 1. riadok docstringu)
# @pm runtime: python                     python | pf | pf if MODE=sim else python
# @pm needs: numpy, matplotlib            balíčky, ktoré skript potrebuje
# @pm output: ROOT                        vstup s priečinkom výsledkov (tam sa hľadajú grafy)
# @pm plots: *__FFCI_{plot}.png           ktoré obrázky skript robí; {plot} = hodnota z výberu grafov` },
  { h: "2. Vstupy – komentár na konci riadku" },
  { code: `NAZOV = hodnota   # @in <typ> | <popis> | kľúč=hodnota; kľúč=hodnota

ROOT = r"C:\\data"          # @in folder | Priečinok s CSV | group=Súbory
SBASE = 21.053             # @in float | S base | group=Sieť; unit=MVA; step=0.001
N = 5                      # @in int | Počet opakovaní | min=0; max=20
POC = "POC"                # @in str | Uzol POC | group=PowerFactory
SHOW = True                # @in bool | Zobraziť legendu
T_EVAL = (0.10, 0.135)     # @in floats | Okno priemerovania | unit=s
MODE = "eval"              # @in choice | Režim | options="eval":Vyhodnotiť CSV,"sim":Simulovať v PF
DT = 0.001                 # @in float | Krok | optional; when=MODE=sim` },
  { p: "Typy: str, float, int, bool, folder, file, choice (výber jednej), multi (viac možností), plots (výber grafov), floats (n-tica čísel), list (zoznam textov)." },
  { p: "Kľúče: group (skupina vo formulári), unit, hint (nápoveda), ph (placeholder), step / min / max, optional (prázdne = None), when=KĽÚČ=hodnota alebo KĽÚČ!=hodnota (zobrazí sa len vtedy), options=\"hodnota\":Popis,… (pre choice / multi / plots)." },
  { h: "3. Výber grafov" },
  { code: `# @pm plots: *__FFCI_{plot}.png
PLOTS = ["envelope", "locus"]   # @in plots | Grafy | options="envelope":Obálka Iq,"locus":Locus trajektória

if "envelope" in PLOTS:
    fig.savefig(base + "__FFCI_envelope.png")` },
  { p: "V appke zaškrtneš, ktoré grafy chceš. Skript dostane zoznam PLOTS a každý vybraný graf má vlastné okno – hľadá sa podľa vzoru z @pm plots ({plot} = hodnota). Bez @pm plots appka ukáže obrázky, ktoré v priečinku vznikli pri poslednom behu." },
  { h: "4. Bez značiek" },
  { p: "Skript bez @in: appka ponúkne všetky konštanty VEĽKÝMI písmenami (typ odhadne z hodnoty). Tlačidlo 🏷 Označiť v editore ich prepíše na @in – stačí doplniť popisy a skupiny." },
  { h: "5. Kde skripty sú" },
  { p: "Vstavané (v appke, zamknuté – po odomknutí sa uloží tvoja upravená kópia, ↺ vráti pôvodný), Moja knižnica (Dokumenty\\Project Manager Data\\scripts\\library), priečinok scripts vedľa exe a ďalšie priečinky, ktoré pridáš do automatického skenu." },
];
