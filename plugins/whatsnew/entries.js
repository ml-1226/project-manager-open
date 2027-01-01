// What's new – the entries of the release. One entry per new thing, newest version first:
//
//   { id: "qcalc", since: "1.7.0", icon: "🧮", order: 10,
//     title: { sk: "Výpočet v Ctrl+K", en: "Calculator in Ctrl+K" },
//     text:  { sk: "Napíš 33 kV * 1,2 a odpoveď je hneď pod hľadaním.", en: "Type 33 kV * 1.2 …" },
//     try:   { route: { view: "today" } } }
//
// try: { route }                       – opens a page (a project tab: { view: "project", projectId: "$project", tab: "assume" } – the first active project)
//      { overlay: "name", props: {} }  – opens a module window (actions.open)
//      { run: (actions, data) => … }   – anything else
// No `try` = the entry has no button. `since` is the version that brings it: it shows once after the update to it (or later).
// A module may also declare its own entries with the manifest key `whatsNew: [ … ]` – same format.
export default [
  { id: "week", since: "1.7.0", icon: "🗓", order: 10,
    title: { sk: "Týždeň na jednej stránke", en: "Week on one page" },
    text: { sk: "Úlohy, termíny a hodiny pod sebou v stĺpcoch po dňoch. Úlohu presunieš myšou na iný deň.", en: "Tasks, deadlines and hours in day columns. Drag a task to another day." },
    try: { route: { view: "weekplan" } } },
  { id: "dictate", since: "1.7.0", icon: "🎙", order: 20,
    title: { sk: "Diktovanie bez internetu", en: "Offline dictation" },
    text: { sk: "Ctrl+Shift+M: povedz úlohu alebo poznámku a program ju prepíše. Model sa raz stiahne v Nastaveniach.", en: "Ctrl+Shift+M: say a task or a note and it is transcribed. The model is downloaded once in Settings." },
    try: { overlay: "dictate" } },
  { id: "look", since: "1.7.0", icon: "🎨", order: 30,
    title: { sk: "Nový vzhľad: Štúdio, témy, hustota, ikony projektov", en: "New look: Studio, themes, density, project icons" },
    text: { sk: "Nastavenia → Vzhľad: rozloženie Štúdio, osem farebných tém, kompaktná / vzdušná hustota (Ctrl+Shift+D). Projekt má farbu aj ikonu.", en: "Settings → Look: the Studio layout, eight colour themes, compact / airy density (Ctrl+Shift+D). Projects get a colour and an icon." },
    try: { route: { view: "settings" } } },
  { id: "today-tiles", since: "1.7.0", icon: "🧩", order: 40,
    title: { sk: "Dnes ako dlaždice", en: "Today as tiles" },
    text: { sk: "Odomkni 🔓, dlaždice presúvaj, zväčšuj, skrývaj a obmedz im výšku.", en: "Unlock 🔓 to move, widen, hide and cap the height of the tiles." },
    try: { route: { view: "today" } } },
  { id: "present", since: "1.7.0", icon: "▶", order: 50,
    title: { sk: "Režim prezentácie", en: "Presentation mode" },
    text: { sk: "Projekt na celú obrazovku, pripravený na poradu. Tlačidlo ▶ Prezentovať je v hlavičke projektu.", en: "A project in full screen, ready for a meeting. The ▶ Present button is in the project header." },
    try: { route: { view: "project", projectId: "$project" } } },
  { id: "aiside", since: "1.7.0", icon: "✨", order: 60,
    title: { sk: "AI asistent v bočnom paneli", en: "AI assistant in a side panel" },
    text: { sk: "Ctrl+Shift+A: opýtaj sa na otvorený projekt z ktorejkoľvek stránky. Potrebuje zapnutú lokálnu AI.", en: "Ctrl+Shift+A: ask about the open project from any page. Needs the local AI switched on." } },
  { id: "scripts", since: "1.7.0", icon: "🧰", order: 70,
    title: { sk: "Skripty: nový editor, kroky, lekcie, kontrola", en: "Scripts: new editor, steps, lessons, checks" },
    text: { sk: "Farebné bloky, ⏭ krok po kroku, lekcie skriptovania, kontrola pred spustením, zmena skriptu vetou, vysvetlenie výsledku klikom, červené hodnoty mimo limitov, viac prípadov naraz a tabuľka do Wordu.", en: "Coloured blocks, ⏭ step by step, scripting lessons, check before running, change a script by a sentence, click a result to explain it, red values outside limits, several cases at once and a Word table." },
    try: { route: { view: "scripts" } } },
  { id: "quickchart", since: "1.7.0", icon: "📈", order: 80,
    title: { sk: "Graf jedným klikom", en: "Chart in one click" },
    text: { sk: "Ctrl+K → Graf z tabuľky: z CSV alebo Excelu vznikne graf s osami podľa hlavičiek.", en: "Ctrl+K → Chart from a table: a CSV or Excel file becomes a chart with axes from the headers." },
    try: { overlay: "quickChart" } },
  { id: "qcalc", since: "1.7.0", icon: "🧮", order: 90,
    title: { sk: "Výpočet v Ctrl+K a Sústredenie", en: "Calculator in Ctrl+K and Focus" },
    text: { sk: "Napíš 50 MVA 33 kV a hneď vidíš prúd. Sústredenie (Ctrl+Shift+F) spustí odpočet pre jednu úlohu a po čase zapíše hodiny.", en: "Type 50 MVA 33 kV and see the current at once. Focus (Ctrl+Shift+F) starts a countdown for one task and logs the hours afterwards." } },
  { id: "dropsort", since: "1.7.0", icon: "📥", order: 100,
    title: { sk: "Roztriedenie pustených súborov", en: "Sorting dropped files" },
    text: { sk: "Pusti súbor alebo e-mail (.eml) na projekt kdekoľvek v programe a navrhne sa, kam patrí. Nič sa nestane bez potvrdenia.", en: "Drop a file or an e-mail (.eml) on a project anywhere in the app and it proposes where it belongs. Nothing happens without your confirmation." } },
  { id: "reliability", since: "1.7.0", icon: "🛡", order: 110,
    title: { sk: "Spoľahlivejšie ukladanie", en: "More reliable saving" },
    text: { sk: "Zamknutý súbor (OneDrive, antivírus) už neznamená stratu dát a zlyhané uloženie sa ukáže hlásením.", en: "A locked file (OneDrive, antivirus) no longer costs data, and a failed save shows a message." } },
];
