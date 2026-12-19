import { test } from "node:test";
import assert from "node:assert/strict";
import { folderPrompt, parseFolder, cleanFolderName, folderKey, shortOf } from "../src/modules/ai/folders.js";
import { newFolderBook, planRow, applyPlan, ruleFolders, unfiled, folderOptions } from "../src/modules/library/foldersort.js";
import { parseTags, tagsPrompt } from "../src/modules/ai/tags.js";
import { tagInText, isDesignation } from "../src/core/tags.js";

const flags = [{ id: "uk", name: "UK", short: "UK", color: "#1" }, { id: "iec", name: "IEC", short: "IEC", color: "#2" }, { id: "de", name: "Germany", short: "DE", color: "#3" }];
const folders = flags.map(f => ({ id: f.id, name: f.name, short: f.short }));

test("folderPrompt: numbered folders, schema enum 0..N, item fenced as data", () => {
  const p = folderPrompt({ item: { designation: "IEC 60502", title: "Power cables" }, folders });
  assert.match(p.system, /1\. UK/);
  assert.match(p.system, /3\. Germany/);
  assert.deepEqual(p.schema.properties.folder.enum, ["0", "1", "2", "3"]);
  assert.match(p.user, /^<data kind="standard">/);
});

test("parseFolder: pick, none, new folder, duplicate names map to the existing folder, junk -> null", () => {
  assert.deepEqual(parseFolder({ folder: "2", new: "", certainty: "high" }, folders), { id: "iec", name: "", certainty: "high" });
  assert.deepEqual(parseFolder('{"folder":"0","new":"cables","certainty":"medium"}', folders), { id: "", name: "Cables", certainty: "medium" });
  assert.deepEqual(parseFolder({ folder: "0", new: "", certainty: "x" }, folders), { id: "", name: "", certainty: "low" });
  assert.equal(parseFolder({ folder: "0", new: "uk", certainty: "low" }, folders).id, "uk", "same name as an existing folder");
  assert.equal(parseFolder({ folder: "0", new: "Germany", certainty: "low" }, folders).id, "de");
  assert.equal(parseFolder({ folder: "9", new: "", certainty: "high" }, folders), null, "outside the list");
  assert.equal(parseFolder("nonsense", folders), null);
});

test("cleanFolderName: rejects catch-alls, sentences, numbers; keeps short names", () => {
  assert.equal(cleanFolderName("Other"), "");
  assert.equal(cleanFolderName("ostatné"), "");
  assert.equal(cleanFolderName("Standards"), "");
  assert.equal(cleanFolderName("12"), "");
  assert.equal(cleanFolderName("this is a long sentence of words"), "");
  assert.equal(cleanFolderName("x"), "");
  assert.equal(cleanFolderName(" “cigre” "), "Cigre");
  assert.equal(cleanFolderName("Cables"), "Cables");
  assert.equal(folderKey("Cables"), folderKey("cable"));
  assert.equal(shortOf("Cables"), "CABL");
  assert.equal(shortOf("Power Quality"), "PQ");
});

test("newFolderBook: the same name twice = one new folder; an existing folder is never duplicated", () => {
  const b = newFolderBook(flags);
  const a1 = b.add("Cables", "IEC 60502"), a2 = b.add("cable", "IEC 60840");
  assert.equal(a1, a2);
  assert.equal(b.list().length, 1);
  assert.deepEqual(b.list()[0].codes, ["IEC 60502", "IEC 60840"]);
  assert.equal(b.add("uk"), null);
  assert.equal(b.add("Germany"), null);
});

test("planRow: rules win and need no AI; the model alone is at most medium; a new folder carries its key", () => {
  const s = { id: "a", code: "G99" };
  assert.deepEqual(planRow(s, ["uk", "iec"], null), { std: s, target: "uk", extra: ["iec"], src: "rules", conf: "high" });
  assert.equal(planRow(s, [], { id: "iec", name: "", certainty: "high" }).conf, "medium");
  assert.equal(planRow(s, [], { id: "iec", name: "", certainty: "low" }).conf, "low");
  const n = planRow(s, [], { id: "", name: "Cables", certainty: "medium" });
  assert.equal(n.target, "new:" + folderKey("Cables"));
  assert.ok(n.fresh);
  assert.equal(planRow(s, [], { id: "", name: "", certainty: "low" }), null);
  assert.equal(planRow(s, [], null), null);
});

test("ruleFolders / unfiled / folderOptions", () => {
  assert.deepEqual(ruleFolders({ code: "G99", title: "x" }, flags), ["uk"]);
  assert.deepEqual(ruleFolders({ code: "IEEE 1547", title: "" }, flags), [], "folder ieee does not exist here");
  assert.equal(unfiled([{ flags: ["uk"] }, { flags: [] }, {}]).length, 2);
  const o = folderOptions(flags, [{ code: "G99", flags: ["uk"] }], [{ id: "new:c", name: "Cables", short: "CABL", codes: ["IEC 60502"] }]);
  assert.equal(o[0].hint, "G99");
  assert.equal(o[3].name, "Cables");
});

test("applyPlan: creates only used new folders, one per name, files the standards, keeps old folders", () => {
  const b = newFolderBook(flags);
  b.add("Cables", "A"); b.add("CIGRE", "C");
  const s1 = { id: "1", flags: [] }, s2 = { id: "2", flags: ["uk"] }, s3 = { id: "3", flags: [] }, s4 = { id: "4", flags: [] };
  const rows = [
    { std: s1, target: "new:" + folderKey("Cables"), extra: [] },
    { std: s2, target: "new:" + folderKey("Cables"), extra: [] },
    { std: s3, target: "iec", extra: ["uk"] },
    { std: s4, target: "" },
  ];
  const r = applyPlan(rows, b.list(), flags, 1000);
  assert.equal(r.created, 1, "CIGRE is unused and is not created");
  assert.equal(r.flags.length, 4);
  const cab = r.flags[3];
  assert.equal(cab.name, "Cables");
  assert.deepEqual(r.updates.find(s => s.id === "1").flags, [cab.id]);
  assert.deepEqual(r.updates.find(s => s.id === "2").flags, ["uk", cab.id]);
  assert.deepEqual(r.updates.find(s => s.id === "3").flags, ["iec", "uk"]);
  assert.equal(r.updates.length, 3, "a row without a target is not filed");
});

test("tags: a designation the text does not contain is dropped (G99 on a cable standard), weak tags are capped and marked", () => {
  const vocab = [{ tag: "power quality", n: 3 }, { tag: "G99", n: 5 }, { tag: "cable", n: 2 }, { tag: "earthing", n: 1 }];
  const text = "IEC 60502-2 Power cables with extruded insulation for rated voltages from 1 kV up to 30 kV";
  const r = parseTags({ pick: [1, 2, 3, 4], new: ["g99", "xlpe"] }, vocab, text);
  const tags = r.map(x => x.tag);
  assert.ok(!tags.includes("G99") && !tags.includes("g99"), "designation not in the text");
  assert.ok(tags.includes("cable"), "supported by the text");
  assert.equal(r.filter(x => x.weak).length, 1, "only one unsupported topic tag");
  assert.equal(r.find(x => x.tag === "cable").weak, false);
  // the text really contains it → kept
  assert.ok(parseTags({ pick: [2], new: [] }, vocab, "Connection under G99 for a type B generator").some(x => x.tag === "G99" && !x.weak));
  // no text to check against → as before
  assert.equal(parseTags({ pick: [1, 2], new: [] }, vocab, "").length, 2);
  assert.ok(tagInText("voltage", "limity napätia"));
  assert.ok(isDesignation("EN 50549") && isDesignation("PPC") && !isDesignation("earthing"));
});

test("tagsPrompt: no example designations that a small model copies", () => {
  const p = tagsPrompt({ kind: "standard", title: "t", vocab: [{ tag: "x", n: 1 }] });
  assert.ok(!/G99/.test(p.system));
});
