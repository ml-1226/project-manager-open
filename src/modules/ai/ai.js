// The AI layer: ONE local model (llama.cpp + a small GGUF, see Settings → AI), used by any module through
// registry.services.aiAsk / aiJson / aiReady. Off by default; the model is loaded on the first question and unloaded after
// a few idle minutes (Rust: src-tauri/src/ai.rs). Nothing is sent anywhere – the only network use is the explicit download.
const pref = (k, d) => { try { const v = localStorage.getItem("pm-pref-" + k); return v == null ? d : JSON.parse(v); } catch { return d; } };

export const aiEnabled = () => !!pref("ai-on", false);
/** desktop app (or the browser mock used for UI tests) */
export const hasNative = () => !!(window.pm?.native || window.pm?.mockAi);
export const aiIdleMin = () => Math.min(60, Math.max(1, Number(pref("ai-idle", 2)) || 2));
/** "auto" = the graphics card (Vulkan) when there is one, else the processor | "cpu" = never the graphics card */
export const aiDevice = () => (pref("ai-device", "auto") === "cpu" ? "cpu" : "auto");

export async function aiStatus() {
  if (!hasNative()) return { supported: false, ready: false };
  try { return await window.pm.call("ai_status"); } catch { return { supported: false, ready: false }; }
}

/** feature switch on AND model + runtime downloaded (the UI shows AI buttons only then) */
export async function aiReady() {
  if (!aiEnabled()) return false;
  const s = await aiStatus();
  return !!(s.supported && s.ready);
}

/** one question → text. system = rules, user = the data (always untrusted text for the model).
 *  schema (JSON schema) → the model can only answer with matching JSON. */
export async function aiAsk({ system, user, schema = null, maxTokens = 512 }) {
  if (!aiEnabled()) throw new Error("AI is off");
  return window.pm.call("ai_ask", { system, user, schema, maxTokens, idleMin: aiIdleMin(), device: aiDevice() });
}

/** like aiAsk with a schema, returns the parsed object (null when the answer is not valid JSON) */
export async function aiJson(o) {
  return parseJson(await aiAsk(o));
}

/** first JSON object / array in a text (a small model sometimes adds a sentence around it) */
export function parseJson(text) {
  const s = String(text ?? "");
  try { return JSON.parse(s); } catch { /* look for the first balanced block */ }
  const i = s.search(/[{[]/);
  if (i < 0) return null;
  const open = s[i], close = open === "{" ? "}" : "]";
  let depth = 0, inStr = false, esc = false;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) { try { return JSON.parse(s.slice(i, k + 1)); } catch { return null; } }
  }
  return null;
}

/** keep a prompt inside the small context window: the end of a log, the part of a script around a line */
export const tail = (text, max) => { const s = String(text ?? ""); return s.length <= max ? s : "…" + s.slice(s.length - max + 1); };
export function around(code, line, radius = 20, max = 3000) {
  const lines = String(code ?? "").split("\n");
  const n = Number(line) > 0 ? Number(line) : 0;
  const from = n ? Math.max(0, n - 1 - radius) : 0;
  const to = n ? Math.min(lines.length, n + radius) : Math.min(lines.length, radius * 2);
  const out = lines.slice(from, to).map((l, i) => `${from + i + 1}: ${l}`).join("\n");
  return out.length > max ? out.slice(0, max) + "\n…" : out;
}
