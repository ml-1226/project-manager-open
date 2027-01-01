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
];
