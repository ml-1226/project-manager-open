// Dictation – the pure parts (tests/dictate.test.js): microphone samples → 16 kHz mono WAV for the offline transcriber, and the
// spoken sentence → task fields ("Zavolať DNO kvôli modelu, projekt Alfa, do piatku, vysoká priorita").
// Nothing here guesses silently: the result is shown in an editable list and the user decides what is saved.

export const RATE = 16000;

// ---------------------------------------------------------------------------------------------------- audio
/** several channels (Float32Array each) at `from` Hz → one Float32Array at `to` Hz (channels averaged, box filter when lowering the rate) */
export function toMono16k(channels, from, to = RATE) {
  const n = channels.length ? Math.min(...channels.map(c => c.length)) : 0;
  const mono = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) mono[i] += c[i] / channels.length;
  if (!n || from === to) return mono;
  const ratio = from / to, m = Math.max(1, Math.floor(n / ratio));
  const out = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const a = i * ratio, b = Math.min(n, (i + 1) * ratio);
    if (ratio > 1) {
      let s = 0, w = 0;
      for (let k = Math.floor(a); k < b; k++) { const wk = Math.min(k + 1, b) - Math.max(k, a); s += mono[k] * wk; w += wk; }
      out[i] = w ? s / w : 0;
    } else {
      const k = Math.floor(a), f = a - k; // upsampling: linear
      out[i] = mono[k] * (1 - f) + (mono[Math.min(n - 1, k + 1)] || 0) * f;
    }
  }
  return out;
}

export const peakOf = s => { let p = 0; for (let i = 0; i < s.length; i++) { const a = Math.abs(s[i]); if (a > p) p = a; } return p; };

/** cut the silence at the start and at the end (keeps `pad` seconds), so the recognizer gets speech and not a noise floor */
export function trimSilence(s, rate = RATE, { pad = 0.25, frame = 0.03 } = {}) {
  const fr = Math.max(1, Math.round(rate * frame)), nf = Math.floor(s.length / fr);
  if (nf < 3) return s;
  const e = [];
  for (let f = 0; f < nf; f++) { let x = 0; for (let i = f * fr; i < (f + 1) * fr; i++) x += s[i] * s[i]; e.push(Math.sqrt(x / fr)); }
  const top = [...e].sort((a, b) => a - b)[Math.floor(nf * 0.95)] || 0;
  const thr = Math.max(0.004, top * 0.08);
  let a = e.findIndex(x => x > thr), b = nf - 1 - [...e].reverse().findIndex(x => x > thr);
  if (a < 0) return s;
  const p = Math.round(pad * rate);
  return s.subarray(Math.max(0, a * fr - p), Math.min(s.length, (b + 1) * fr + p));
}

/** Float32 samples (-1…1) → a 16-bit PCM WAV (Uint8Array) */
export function wavOf(samples, rate = RATE) {
  const n = samples.length, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return b;
}

export function b64Of(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export const fmtSec = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// ---------------------------------------------------------------------------------------------------- text
export const norm = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const bare = w => norm(w).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const capital = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** the recognizer adds a full stop and a capital to everything; keep the text, only tidy the spaces */
export function cleanText(s) {
  return String(s || "").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
}

/** short vocabulary hint for the recognizer (project names and the field's words); only a hint, never shown as text */
export function hintPrompt(projects, lang) {
  const names = (projects || []).filter(p => p.status !== "done").map(p => String(p.name || "").trim()).filter(Boolean).slice(0, 12);
  const terms = "PowerFactory, G99, RfG, DNO, TSO, BESS, PPM, PCC, LVRT, FRT";
  return ((names.length ? (lang === "en" ? "Projects: " : "Projekty: ") + names.join(", ") + ". " : "") + terms + ".").slice(0, 280);
}

const SEP = /^(?:dalsia|dalsiu|nova|novu|another|next|new)\s+(?:uloha|ulohu|task)$/;

/** the spoken text → separate items: a new line or an explicit "ďalšia úloha" / "next task" starts a new one */
export function splitItems(text) {
  const out = [];
  for (const para of String(text || "").split(/\n+/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let cur = [];
    for (let i = 0; i < words.length; i++) {
      if (i + 1 < words.length && SEP.test(bare(words[i]) + " " + bare(words[i + 1]))) {
        if (cur.length) out.push(cur.join(" "));
        cur = [];
        i++; // the two words of the separator are not part of any task
        continue;
      }
      cur.push(words[i]);
    }
    if (cur.length) out.push(cur.join(" "));
  }
  return out.map(cleanText).filter(x => /[\p{L}\p{N}]/u.test(x));
}

const WD = { po: ["pondelok", "pondelka", "pondelku", "monday"], ut: ["utorok", "utorka", "utorku", "tuesday"], st: ["streda", "stredu", "stredy", "wednesday"], stv: ["stvrtok", "stvrtka", "stvrtku", "thursday"], pi: ["piatok", "piatku", "piatka", "friday"], so: ["sobota", "sobotu", "soboty", "saturday"], ne: ["nedela", "nedelu", "nedele", "sunday"] };
const MONTHS = ["januara", "februara", "marca", "aprila", "maja", "juna", "jula", "augusta", "septembra", "oktobra", "novembra", "decembra"];
const MONTHS_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const PREP = new Set(["do", "v", "vo", "na", "by", "on", "until", "till", "before", "pred", "buduci", "buduce", "buduceho", "next", "this", "tento", "tuto"]);
const NUM = { jeden: 1, jednu: 1, dva: 2, dve: 2, tri: 3, styri: 4, pat: 5, one: 1, two: 2, three: 3, four: 4, five: 5 };
const LEAD = [["nova", "uloha"], ["novu", "ulohu"], ["uloha"], ["ulohu"], ["task"], ["new", "task"], ["to", "do"], ["pripomen", "mi"], ["remind", "me", "to"], ["remind", "me"]];

/** One spoken item → the text of the quick-add line the task form already understands: "Zavolať DNO #alfa !2 @pi". The words of the
 *  title stay as they were said; only the recognised parts (project, day, priority) are taken out of them and written as tokens. */
export function toQuick(item, projects = []) {
  let words = String(item || "").split(/\s+/).filter(Boolean);
  let nw = words.map(bare);
  const drop = new Set(), tokens = [];
  const mark = (i, n) => { for (let k = i; k < i + n; k++) drop.add(k); };
  // leading "úloha:", "pripomeň mi" …
  for (const lead of LEAD) if (lead.every((x, k) => nw[k] === x)) { mark(0, lead.length); break; }
  // project: its whole name as said (the longest name first), with "projekt" / "pre projekt" before it
  const pn = (projects || []).filter(p => p.status !== "done" && norm(p.name).replace(/[^\p{L}\p{N}]+/gu, "").length >= 3)
    .map(p => ({ p, w: norm(p.name).split(/[^\p{L}\p{N}]+/u).filter(Boolean) })).sort((a, b) => b.w.length - a.w.length || b.p.name.length - a.p.name.length);
  projects: for (const { p, w } of pn) {
    for (let i = 0; i + w.length <= nw.length; i++) {
      if (drop.has(i) || !w.every((x, k) => nw[i + k] === x && !drop.has(i + k))) continue;
      let from = i;
      if (/^(projekt|projektu|projekte|project)$/.test(nw[i - 1] || "") && !drop.has(i - 1)) { from = i - 1; if (/^(pre|k|v|for|to|in)$/.test(nw[i - 2] || "") && !drop.has(i - 2)) from = i - 2; }
      mark(from, i + w.length - from);
      tokens.push("#" + p.name.replace(/\s+/g, ""));
      break projects;
    }
  }
  // priority
  for (let i = 0; i < nw.length; i++) {
    if (drop.has(i)) continue;
    const w = nw[i], nx = nw[i + 1];
    if (/^(vysoka|vysokej|vysoku|high|dolezita|dolezite|important)$/.test(w) && /^(priorita|priority|prioritu|priority)$/.test(nx || "")) { mark(i, 2); tokens.push("!2"); }
    else if (/^(nizka|nizkej|nizku|low)$/.test(w) && /^(priorita|priority|prioritu)$/.test(nx || "")) { mark(i, 2); tokens.push("!0"); }
    else if (/^(urgentne|urgentna|urgentny|naliehave|naliehava|kriticke|kriticka|urgent|critical|asap)$/.test(w)) { mark(i, 1); tokens.push("!3"); }
    else if (/^(normalna|bezna|normal)$/.test(w) && /^(priorita|priority)$/.test(nx || "")) mark(i, 2);
    else if (/^(priorita|priority|priorite)$/.test(w) && (/^(vysoka|vysoku|high)$/.test(nx || "") || /^(nizka|nizku|low)$/.test(nx || ""))) { mark(i, 2); tokens.push(/^(nizka|nizku|low)$/.test(nx) ? "!0" : "!2"); }
  }
  // the day: the first one said
  let due = "";
  const setDue = (i, n, tok) => { if (due) return; let from = i; if (PREP.has(nw[i - 1] || "") && !drop.has(i - 1)) from = i - 1; mark(from, i + n - from); due = tok; };
  for (let i = 0; i < nw.length && !due; i++) {
    if (drop.has(i)) continue;
    const w = nw[i];
    const wd = Object.entries(WD).find(([, a]) => a.includes(w));
    if (wd) { setDue(i, 1, "@" + wd[0]); continue; }
    const mi = MONTHS.indexOf(nw[i + 1]) >= 0 ? MONTHS.indexOf(nw[i + 1]) : MONTHS_EN.indexOf(nw[i + 1]);
    if (/^\d{1,2}$/.test(w) && mi >= 0) { setDue(i, 2, `${Number(w)}.${mi + 1}.`); continue; }
    if (MONTHS_EN.includes(w) && /^\d{1,2}$/.test(nw[i + 1] || "")) { setDue(i, 2, `${Number(nw[i + 1])}.${MONTHS_EN.indexOf(w) + 1}.`); continue; }
    if (/^\d{1,2}\.\d{1,2}$/.test(w)) { setDue(i, 1, w + "."); continue; }
    if (/^(o|in)$/.test(w) && nw[i + 1] in NUM && /^(tyzden|tyzdne|tyzdnov|week|weeks)$/.test(nw[i + 2] || "")) { setDue(i, 3, `+${NUM[nw[i + 1]]}t`); continue; }
    if (/^(o|in)$/.test(w) && /^\d{1,3}$/.test(nw[i + 1] || "") && /^(den|dni|dnoch|day|days)$/.test(nw[i + 2] || "")) { setDue(i, 3, `+${Number(nw[i + 1])}d`); continue; }
    if (/^(o|in)$/.test(w) && nw[i + 1] in NUM && /^(den|dni|dnoch|day|days)$/.test(nw[i + 2] || "")) { setDue(i, 3, `+${NUM[nw[i + 1]]}d`); continue; }
    if (/^(o|in)$/.test(w) && /^(tyzden|week)$/.test(nw[i + 1] || "")) { setDue(i, 2, "+1t"); continue; }
    if (/^(next|buduci|buduceho)$/.test(w) && /^(tyzden|tyzdna|week)$/.test(nw[i + 1] || "")) { setDue(i, 2, "+1t"); continue; }
  }
  if (due) tokens.push(due);
  const title = words.filter((_, i) => !drop.has(i)).join(" ").replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, "").replace(/\s+,/g, ",").replace(/[.]+$/, "");
  return { line: [title, ...tokens].join(" ").trim(), title };
}

/** items → tasks, using the quick-add parser of the task form (`parse` = services.parseQuick) */
export function spokenTasks(text, projects, parse, now) {
  return splitItems(text).map(item => {
    const { line } = toQuick(item, projects);
    const q = parse(line, (projects || []).filter(p => p.status !== "done"), now);
    const title = capital(cleanText(q.title));
    return { title, projectId: q.projectId || "", priority: q.priority ?? 1, due: q.due || "", said: item };
  }).filter(x => x.title);
}

/** a note from the dictation: title = the first words */
export function noteOf(text, dateIso) {
  const t = cleanText(text);
  const first = t.split(/\s+/).slice(0, 7).join(" ").replace(/[.,;:!?…]+$/, "");
  return { title: first ? `${first}${t.split(/\s+/).length > 7 ? "…" : ""}` : `Diktát ${dateIso}`, body: t };
}

// ---------------------------------------------------------------------------------------------------- optional AI split
export const splitPrompt = (text, lang) => ({
  system: lang === "en"
    ? "Split a dictated text into separate tasks. Reply as JSON {\"tasks\": [\"…\"]}. Each task is a short imperative sentence made of the speaker's own words. Keep dates, project names and priorities in the task. Do not invent tasks, names or numbers. If it is one task, return one."
    : "Rozdeľ nadiktovaný text na samostatné úlohy. Odpovedz ako JSON {\"tasks\": [\"…\"]}. Každá úloha je krátka veta v slovách hovoriaceho. Dátumy, názvy projektov a priority nechaj v úlohe. Nevymýšľaj úlohy, mená ani čísla. Ak je to jedna úloha, vráť jednu.",
  user: String(text || "").slice(0, 2000),
  schema: { type: "object", properties: { tasks: { type: "array", items: { type: "string" }, maxItems: 8 } }, required: ["tasks"] },
});

const words = s => norm(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
/** only what the speaker really said: a task whose words are not mostly in the text is dropped (the small model may invent) */
export function groundedTasks(list, text) {
  const said = new Set(words(text));
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const s = cleanText(x);
    const w = words(s);
    if (s.length < 3 || s.length > 200 || !w.length) continue;
    if (w.filter(k => said.has(k)).length / w.length < 0.7) continue;
    if (!out.some(o => norm(o) === norm(s))) out.push(s);
  }
  return out;
}
