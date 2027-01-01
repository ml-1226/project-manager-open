# What's new

After an **update** the program shows a **✨ What's new in version …** window once – a short list of the new things. Each has a **Try it** button that opens the feature right in the program. After the click the window closes and **Back to the news** appears at the bottom for a few seconds.

- **Open again:** Ctrl+K → *What's new*, or Settings → *What's new* → **Show the news** (shows every entry of every version).
- **Switch off:** Settings → *What's new* → untick *Show the news after an update* (or switch the module off in Settings → Modules).
- Each computer remembers its own last seen version, so after updating a second PC the window appears there too. A new computer without data does not show it.

## For module authors
Add an entry as a row in `plugins/whatsnew/entries.js`, or with the key `whatsNew: [ … ]` in the manifest of your own module:

```js
{ id: "qcalc", since: "1.7.0", icon: "🧮",
  title: { sk: "Výpočet v Ctrl+K", en: "Calculator in Ctrl+K" },
  text:  { sk: "Napíš 33 kV * 1,2 a odpoveď je hneď pod hľadaním.", en: "Type 33 kV * 1.2 …" },
  try:   { route: { view: "today" } } }
```

`since` = the version that brings it (shown after the update to it or a later one). `try`: `{ route }` opens a page (a project tab: `{ view: "project", projectId: "$project", tab: "assume" }` – the first active project), `{ overlay, props }` opens a module window, `{ run: (actions, data) => … }` anything else. No `try` = no button.
