import { test } from "node:test";
import assert from "node:assert/strict";
import { explainError, errText } from "../src/core/errors.js";

const kind = raw => explainError(raw).key;

test("explainError: Windows and Rust messages map to a kind", () => {
  assert.equal(kind("The process cannot access the file because it is being used by another process. (os error 32)"), "locked");
  assert.equal(kind("data.json is locked by another program (OneDrive / antivirus?) – not saved, try again in a moment"), "locked");
  assert.equal(kind("There is not enough space on the disk. (os error 112)"), "space");
  assert.equal(kind("Access is denied. (os error 5)"), "denied");
  assert.equal(kind("The system cannot find the file specified. (os error 2)"), "missing");
  assert.equal(kind("folder not found"), "missing");
  assert.equal(kind("exists"), "exists");
  assert.equal(kind("bad name"), "name");
  assert.equal(kind("file larger than 40 MB"), "big");
  assert.equal(kind("Thunderbird not connected"), "tb");
  assert.equal(kind("another backup is running"), "busy");
  assert.equal(kind("sha256-mismatch: expected a, got b"), "hash");
  assert.equal(kind("runtime: llama-server not found in the archive"), "hash");
  assert.equal(kind("llama-server did not start in time"), "ai");
  assert.equal(kind("error sending request for url (https://api.github.com/)"), "net");
  assert.equal(kind("cancelled"), "cancel");
  assert.equal(kind("something odd happened in the kernel"), "other");
});

test("explainError: accepts Error objects, null and empty values", () => {
  assert.equal(explainError(new Error("Access is denied")).key, "denied");
  assert.equal(explainError(null).key, "other");
  assert.equal(explainError(undefined).raw, "");
  assert.equal(explainError("x".repeat(500)).raw.length, 218);
});

test("errText: an app-written sentence is kept, an unknown short code gets generic advice", () => {
  const sentence = "the new folder C:\\x is inside the current data folder – choose a separate folder";
  assert.equal(errText(sentence), sentence);
  assert.match(errText("zzz"), /\S+ \S+/);
  assert.notEqual(errText("zzz"), "zzz");
  assert.doesNotMatch(errText("Access is denied. (os error 5)"), /os error/);
});

test("aiErr: the raw error in the message is replaced by the explanation", async () => {
  await import("../src/core/clarity-i18n.js");
  const { t, setLang, addStrings } = await import("../src/core/i18n.js");
  addStrings({ sk: { aiErr: "AI neodpovedala: {msg}" } }); // the real string comes from the ai module
  setLang("sk");
  const m = t("aiErr", { msg: "llama-server did not start in time" });
  assert.doesNotMatch(m, /llama-server/);
  assert.match(m, /AI/);
  assert.equal(t("aiErr", { msg: "" }), "AI neodpovedala: ");
});
