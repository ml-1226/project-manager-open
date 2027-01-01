// In-app scripting lessons for the block builder (pure – no React). A lesson = a few steps; a step is done when `check(ctx)`
// holds (so the coach always shows the first step that is NOT done and the user can go back by just undoing something).
//   ctx = { program, flat, defs, runState: null | "ok" | "err", saved: bool, manual: Set of step ids }
// step.free = the user's own work (no "Show me"). step.do(program, defs) → a program with that step done ("Show me"); step.act = "run" | "save" | "sample" | "next" (the button of the step).
import { newBlock, insertBlock, updateBlock, scopeEnd, generate } from "./blocks.js";

const b2 = (sk, en) => ({ sk, en });
const flatten = list => list.flatMap(b => [b, ...flatten(b.children || [])]);
const of = (ctx, type) => ctx.flat.filter(b => b.type === type);
const has = type => ctx => of(ctx, type).length > 0;
const filled = (type, k) => ctx => of(ctx, type).some(b => String(b.vals?.[k] ?? "").trim() !== "");
const all = (...fs) => ctx => fs.every(f => f(ctx));
const ran = ctx => ctx.runState === "ok";
const saved = ctx => ctx.saved;
const manual = id => ctx => ctx.manual.has(id);

/** "Show me": add a block (at the end of the root, or into the last container of type `into`) with these values */
const put = (type, vals = {}, into = null) => (p, defs) => {
  const host = into ? [...flatten(p.blocks)].reverse().find(b => b.type === into) : null;
  const parent = host ? host.uid : null;
  const b = newBlock(defs.get(type), scopeEnd(p, defs, parent));
  b.vals = { ...b.vals, ...vals };
  return insertBlock(p, parent, null, b);
};
/** "Show me": fill values into the last block of a type */
const fill = (type, vals) => p => {
  const b = [...flatten(p.blocks)].reverse().find(x => x.type === type);
  return b ? updateBlock(p, b.uid, x => ({ vals: { ...x.vals, ...vals } })) : p;
};
const seq = (...fs) => (p, defs) => fs.reduce((acc, f) => f(acc, defs), p);

/** the sample CSV created by the "sample" step (t;U;I – a voltage dip and recovery, decimal comma like Excel makes it) */
export function sampleCsv(n = 40) {
  const rows = ["t;U;I"];
  for (let i = 0; i < n; i++) {
    const t = i * 0.05;
    const u = i < 10 ? 1 : i < 16 ? 0.35 + (i - 10) * 0.02 : Math.min(1, 0.5 + (i - 16) * 0.025);
    const cur = 0.1 + (1 - u) * 1.8;
    rows.push([t, u, cur].map(x => x.toFixed(3).replace(".", ",")).join(";"));
  }
  return rows.join("\n") + "\n";
}

export const LESSONS = [
  {
    id: "first", icon: "👋", name: b2("Prvý skript", "Your first script"), min: 3,
    desc: b2("Jeden blok, jedno spustenie, uložený skript", "One block, one run, a saved script"),
    intro: b2("Skript je len zoznam krokov, ktoré sa vykonajú odhora nadol. Postavíš najjednoduchší – vypíše text.", "A script is just a list of steps run from top to bottom. You will build the simplest one – it prints a text."),
    steps: [
      { id: "add", text: b2("Pridaj blok „Zobraziť výsledok“ (kategória Ostatné, alebo ho nájdi vyhľadávaním).", "Add the block “Show a result” (category Other, or find it with the search)."),
        hint: b2("Klikni na „＋ Pridať prvý blok“, napíš do hľadania „výsledok“ a vyber ho.", "Click “＋ Add the first block”, type “result” in the search and pick it."),
        check: has("print"), do: put("print") },
      { id: "text", text: b2("Do poľa Text napíš čokoľvek, napr. Ahoj svet.", "Type anything in the Text field, e.g. Hello world."),
        check: filled("print", "text"), do: fill("print", { text: "Ahoj svet" }) },
      { id: "run", text: b2("Klikni na ▶ Spustiť. Výstup uvidíš vpravo na karte Spustiť.", "Click ▶ Run. The output appears on the right, on the Run tab."),
        hint: b2("Tlačidlo je hore vpravo. Skript nemá žiadne vstupy, takže sa spustí hneď.", "The button is at the top right. The script has no inputs, so it runs at once."),
        check: ran, act: "run" },
      { id: "save", text: b2("Ulož skript (💾 Uložiť). Objaví sa v Skriptoch a spustíš ho odtiaľ jedným klikom.", "Save the script (💾 Save). It shows up in Scripts, where you run it with one click."),
        check: saved, act: "save" },
    ],
  },
  {
    id: "calc", icon: "🧮", name: b2("Výpočet a premenné", "Calculations and variables"), min: 4,
    desc: b2("Výsledok jedného bloku použije ďalší blok", "The result of one block is used by the next"),
    intro: b2("Každý blok, ktorý niečo vypočíta, uloží výsledok do premennej s menom. Ďalší blok si ju vyberie z ponuky – nič nepíšeš a nič si nepamätáš.", "Every block that computes something stores the result in a named variable. The next block picks it from a list – nothing to type or remember."),
    steps: [
      { id: "calc", text: b2("Pridaj blok „Vzorec“ a do poľa Vzorec napíš 33 * 1.1.", "Add the “Formula” block and type 33 * 1.1 in the Formula field."),
        hint: b2("Vzorec môže obsahovať čísla, + − * / a mená premenných z blokov nad ním.", "A formula can hold numbers, + − * / and the names of variables from the blocks above."),
        check: filled("calc", "expr"), do: seq(put("calc"), fill("calc", { expr: "33 * 1.1" })) },
      { id: "name", text: b2("Premenovať výsledok môžeš v poli „Uložiť výsledok ako“ – daj mu názov u_max.", "You can rename the result in “Save the result as” – call it u_max."),
        check: ctx => of(ctx, "calc").some(b => b.vals.out === "u_max"), do: fill("calc", { out: "u_max" }) },
      { id: "print", text: b2("Pridaj „Zobraziť výsledok“ a v poli Hodnota vyber u_max.", "Add “Show a result” and pick u_max in the Value field."),
        hint: b2("Premenná u_max je v ponuke, lebo ju vytvoril blok Vzorec nad týmto.", "u_max is in the list because the Formula block above it created it."),
        check: ctx => of(ctx, "print").some(b => b.vals.value === "u_max"), do: seq(put("print", { text: "U max:" }), fill("print", { value: "u_max" })) },
      { id: "run", text: b2("Spusti (▶). Vo výstupe má byť U max: 36.3.", "Run (▶). The output should read U max: 36.3."), check: ran, act: "run" },
    ],
  },
  {
    id: "csv", icon: "📊", name: b2("Hodnoty z CSV", "Values from a CSV"), min: 6,
    desc: b2("Načítať tabuľku, vybrať stĺpec, nájsť maximum", "Read a table, pick a column, find the maximum"),
    intro: b2("Najčastejšia práca: súbor → tabuľka → stĺpec → číslo. Každý krok je jeden blok. Súbor sa vyberie až pri spustení, takže skript funguje pre ľubovoľný CSV.", "The most common job: file → table → column → number. One block per step. The file is chosen only when the script runs, so it works for any CSV."),
    steps: [
      { id: "sample", text: b2("Potrebuješ CSV. Vytvor ukážkový (t; U; I – pokles a návrat napätia), alebo pokračuj s vlastným.", "You need a CSV. Create a sample one (t; U; I – a voltage dip and recovery), or carry on with your own."),
        check: manual("sample"), act: "sample", actNext: true },
      { id: "file", text: b2("Pridaj blok „Súbor“. Nechaj ho „spýtať sa pri spustení“.", "Add the “File” block. Leave it “ask when the script runs”."), check: has("file"), do: put("file") },
      { id: "read", text: b2("Pridaj „Načítať CSV“. Súbor sa doplní sám.", "Add “Read CSV”. The file fills in by itself."), check: has("readcsv"), do: put("readcsv") },
      { id: "col", text: b2("Pridaj „Vybrať stĺpec“ a do Stĺpec napíš U (presne ako v hlavičke súboru).", "Add “Pick a column” and type U in Column (exactly as in the file header)."),
        hint: b2("V karte Dáta si môžeš nahrať ukážkový súbor a stĺpec vybrať kliknutím.", "On the Data tab you can load a sample file and pick the column with a click."),
        check: filled("column", "col"), do: seq(put("column"), fill("column", { col: "U" })) },
      { id: "stat", text: b2("Pridaj „Maximum, priemer, súčet…“ a nechaj maximum.", "Add “Maximum, average, sum…” and keep maximum."), check: has("stat"), do: put("stat", { op: "max" }) },
      { id: "print", text: b2("Pridaj „Zobraziť výsledok“ – hodnota nech je výsledok z bloku nad ním.", "Add “Show a result” – the value should be the result of the block above."),
        check: ctx => of(ctx, "print").some(b => b.vals.value), do: put("print", { text: "max U:" }) },
      { id: "run", text: b2("Spusti (▶), vyber CSV vo formulári na karte Spustiť. Pre ukážku má vyjsť 1.", "Run (▶) and pick the CSV in the form on the Run tab. For the sample it should print 1."),
        check: ran, act: "run" },
    ],
  },
  {
    id: "loop", icon: "🔁", name: b2("Všetky súbory v priečinku", "Every file in a folder"), min: 6,
    desc: b2("Rovnaký postup pre každý CSV – cyklus", "The same steps for every CSV – a loop"),
    intro: b2("Blok „Opakovať pre každý…“ je kontajner: všetko, čo je v ňom, sa vykoná pre každý súbor zvlášť. Takto sa z jedného CSV stane tucet.", "“Repeat for each…” is a container: everything inside runs once per file. That turns one CSV into a dozen."),
    steps: [
      { id: "folder", text: b2("Pridaj blok „Priečinok“.", "Add the “Folder” block."), check: has("folder"), do: put("folder") },
      { id: "find", text: b2("Pridaj „Nájsť súbory“ so vzorom *.csv.", "Add “Find files” with the pattern *.csv."), check: has("find"), do: put("find", { pattern: "*.csv" }) },
      { id: "each", text: b2("Pridaj „Opakovať pre každý…“ so zoznamom súborov.", "Add “Repeat for each…” with the list of files."), check: has("each"), do: put("each") },
      { id: "inside", text: b2("Do cyklu pridaj „Načítať CSV“ – blok vložíš cez „＋ Pridať sem“ vnútri cyklu.", "Put “Read CSV” inside the loop – use “＋ Add here” inside it."),
        hint: b2("Bloky vnútri cyklu sú odsadené. Môžeš ich aj chytiť a pretiahnuť dovnútra.", "Blocks inside the loop are indented. You can also drag blocks into it."),
        check: ctx => of(ctx, "each").some(b => (b.children || []).some(c => c.type === "readcsv")), do: put("readcsv", {}, "each") },
      { id: "calc", text: b2("Tiež dovnútra: „Vybrať stĺpec“ (U), „Maximum…“ a „Zobraziť výsledok“.", "Also inside: “Pick a column” (U), “Maximum…” and “Show a result”."),
        check: ctx => of(ctx, "each").some(b => ["column", "stat", "print"].every(t => (b.children || []).some(c => c.type === t))),
        do: seq(put("column", { col: "U" }, "each"), put("stat", { op: "max" }, "each"), put("print", { text: "max U:" }, "each")) },
      { id: "run", text: b2("Spusti (▶) a vyber priečinok s viacerými CSV (ukážkový súbor môžeš v lekcii „Hodnoty z CSV“ vytvoriť viackrát).", "Run (▶) and pick a folder with several CSVs (you can create the sample several times in the “Values from a CSV” lesson)."),
        check: ran, act: "run" },
    ],
  },
  {
    id: "chart", icon: "📈", name: b2("Graf z CSV", "A chart from a CSV"), min: 5,
    desc: b2("Dva stĺpce → obrázok PNG", "Two columns → a PNG image"),
    intro: b2("Graf potrebuje dva zoznamy hodnôt – os X a os Y. Každý zoznam je jeden stĺpec tabuľky.", "A chart needs two lists of values – the X and the Y axis. Each list is one column of the table."),
    steps: [
      { id: "read", text: b2("Pridaj „Súbor“ a „Načítať CSV“.", "Add “File” and “Read CSV”."), check: all(has("file"), has("readcsv")), do: seq(put("file"), put("readcsv")) },
      { id: "cols", text: b2("Pridaj dvakrát „Vybrať stĺpec“: t (čas) a U (napätie). Daj im rôzne mená výsledku.", "Add “Pick a column” twice: t (time) and U (voltage). Give the results different names."),
        hint: b2("Pole „Uložiť zoznam ako“: napr. cas a napatie.", "The “Save the list as” field: e.g. time and voltage."),
        check: ctx => of(ctx, "column").filter(b => String(b.vals.col || "").trim()).length >= 2 && new Set(of(ctx, "column").map(b => b.vals.out)).size >= 2,
        do: seq(put("column", { col: "t", out: "cas" }), put("column", { col: "U", out: "napatie" })) },
      { id: "plot", text: b2("Pridaj „Graf“: os X = cas, os Y = napatie.", "Add “Chart”: X axis = time, Y axis = voltage."),
        check: ctx => of(ctx, "plot").some(b => b.vals.x && b.vals.y && b.vals.x !== b.vals.y), do: put("plot", { x: "cas", y: "napatie" }) },
      { id: "title", text: b2("Daj grafu nadpis a popisy osí (voliteľné, ale report vyzerá lepšie).", "Give the chart a title and axis labels (optional, but a report looks better)."),
        check: filled("plot", "title"), do: fill("plot", { title: "U(t)", xl: "t [s]", yl: "U [p.u.]" }) },
      { id: "run", text: b2("Spusti (▶) – graf sa ukáže na karte Spustiť a uloží sa do výstupného priečinka.", "Run (▶) – the chart shows on the Run tab and is saved into the output folder."),
        check: ran, act: "run" },
    ],
  },
  {
    id: "code", icon: "🐍", name: b2("Vlastný Python kód", "Your own Python code"), min: 5,
    desc: b2("Keď na niečo blok neexistuje – a ako čítať kód", "When no block exists – and how to read the code"),
    intro: b2("Blok „Vlastný Python kód“ môžeš použiť kdekoľvek medzi ostatnými. Nemusíš vedieť programovať: stačí vedieť zmeniť číslo alebo slovo.", "The “Own Python code” block can sit between any other blocks. You do not need to be a programmer: changing a number or a word is enough."),
    steps: [
      { id: "calc", text: b2("Pridaj „Vzorec“ s 33 * 1.1 (ako v lekcii Výpočet).", "Add “Formula” with 33 * 1.1 (as in the Calculations lesson)."), hint: b2("Výsledok nechaj pomenovať u_max (pole „Uložiť výsledok ako“) – použije sa v kóde nižšie.", "Name the result u_max (field “Save the result as”) – the code below uses it."),
        check: ctx => of(ctx, "calc").some(b => String(b.vals.expr || "").trim() && b.vals.out === "u_max"), do: seq(put("calc"), fill("calc", { expr: "33 * 1.1", out: "u_max" })) },
      { id: "code", text: b2("Pridaj „Vlastný Python kód“ a napíš: limit = 40\nprint(\"rezerva:\", round(limit - u_max, 1))", "Add “Own Python code” and write: limit = 40\nprint(\"margin:\", round(limit - u_max, 1))"),
        hint: b2("Názov u_max je premenná z bloku Vzorec. Riadky píš pod seba, bez odsadenia.", "u_max is the variable from the Formula block. Write the lines one under the other, without indentation."),
        check: ctx => of(ctx, "code").some(b => /print\s*\(/.test(String(b.vals.code || ""))),
        do: put("code", { code: "limit = 40\nprint(\"rezerva:\", round(limit - u_max, 1))" }) },
      { id: "run", text: b2("Spusti (▶). Vo výstupe má byť rezerva 3.7.", "Run (▶). The output should show a margin of 3.7."), check: ran, act: "run" },
      { id: "view", text: b2("Otvor vpravo kartu Kód a nájdi tam svoj riadok – celý skript je obyčajný Python, ktorý môžeš kopírovať.", "Open the Code tab on the right and find your line – the whole script is plain Python you can copy."),
        check: manual("view"), act: "next" },
      { id: "save", text: b2("Ulož skript (💾).", "Save the script (💾)."), check: saved, act: "save" },
    ],
  },
  {
    id: "own", icon: "🚀", name: b2("Vlastný skript na úlohu z práce", "A script for a real job"), min: 10,
    desc: b2("Vyber si opakovanú prácu a postav ju sám", "Pick a job you repeat and build it yourself"),
    intro: b2("Teraz to skús sám. Vyber si niečo, čo robíš ručne opakovane – a rozlož to na kroky: odkiaľ beriem súbor, čo s ním spravím, čo chcem na konci.", "Now try it on your own. Pick something you do by hand repeatedly – and split it into steps: where the file comes from, what I do with it, what I want at the end."),
    steps: [
      { id: "idea", text: b2("Vyber úlohu. Nápady: maximum a minimum napätia zo všetkých PowerFactory exportov · zlúčiť výstupy viacerých prípadov do jednej tabuľky · graf z každého CSV do priečinka · filter riadkov nad limitom.", "Pick a job. Ideas: the maximum and minimum voltage of every PowerFactory export · merge the outputs of several cases into one table · a chart of every CSV into a folder · filter the rows above a limit."),
        hint: b2("Začni v „Začať s ukážkou“ (úvodná obrazovka) – recepty sú hotové skripty, ktoré môžeš upraviť.", "Start from “Start with an example” (the welcome screen) – recipes are ready scripts you can change."),
        check: manual("idea"), act: "next" },
      { id: "build", text: b2("Postav skript z blokov (3 až 8 blokov je bežné). Pomôž si kartou Dáta a tlačidlom „Čo robí tento blok?“.", "Build the script from blocks (3 to 8 blocks is normal). Use the Data tab and the “What does this block do?” button."),
        check: ctx => ctx.flat.length >= 3, free: true },
      { id: "name", text: b2("Daj skriptu názov a popis hore (napr. „Maximum U zo všetkých CSV“).", "Give the script a name and a description at the top (e.g. “Maximum U of every CSV”)."),
        check: ctx => String(ctx.program.name || "").trim().length > 2, free: true },
      { id: "run", text: b2("Spusti (▶) na skutočných dátach a skontroluj výsledok.", "Run (▶) on real data and check the result."), check: ran, act: "run" },
      { id: "save", text: b2("Ulož (💾). V Skriptoch ho môžeš pridať ako nástroj do ľavého menu alebo naplánovať.", "Save (💾). In Scripts you can add it as a tool to the left menu or schedule it."), check: saved, act: "save" },
    ],
  },
];

export const lessonById = id => LESSONS.find(l => l.id === id) || null;

/** where the learner is: the first step that is not done; done = every step done */
export function progress(lesson, ctx) {
  const flags = lesson.steps.map(s => ctx.manual.has(s.id) || !s.check || !!s.check(ctx)); // marked = "Next" / "Skip" pressed
  const at = flags.indexOf(false);
  return { flags, at, done: at < 0, n: flags.filter(Boolean).length };
}

/** build the ctx of a lesson check from the builder state */
export const lessonCtx = ({ program, defs, runState, dirty, file, manual = [] }) =>
  ({ program, defs, flat: flatten(program.blocks), runState, saved: !!file && !dirty, manual: new Set(manual) });

/** after "Show me" the program must generate without warnings except for asked-at-run inputs (used by the tests) */
export const warningsOf = (program, defs) => generate(program, defs, { lang: "sk" }).warnings;
