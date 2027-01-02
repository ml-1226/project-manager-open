// Turns a raw error (Rust message, Windows OS error, network failure …) into two short sentences:
// what happened + what to do next. The raw text is kept as `raw` for the "details" line.
// Used by toasts (errText), inline notes (<ErrorNote>) and the save-failed message.
import { t } from "./i18n.js";

// first match wins; key = i18n key `er_<key>` (what) + `er_<key>_n` (next)
const RULES = [
  ["locked", /os error (32|33)\b|being used by another process|locked by another|used by another program/i],
  ["space", /os error 112\b|no space left|disk full|not enough space/i],
  ["denied", /os error 5\b|access is denied|permission denied|operation not permitted|read-only file system/i],
  ["hash", /sha-?256|checksum|truncated chunk|download too small|unpacking failed|unpack:|^runtime:/i],
  ["ai", /llama|whisper|unknown model|pins?-/i],
  ["python", /python.*(not found|missing|bundled|no such)|no python/i],
  ["missing", /os error (2|3)\b|no such file|cannot find the (file|path)|not found|does not exist|not in the library|no release\b/i],
  ["exists", /\bexists\b|already exists/i],
  ["name", /bad name|invalid name|empty name|bad id|id: a-z|bad extension|reserved/i],
  ["big", /too large|larger than|too long|prompt too long|too many/i],
  ["tb", /not connected|thunderbird/i],
  ["busy", /another backup is running|already installing|installing|in progress/i],
  ["blocked", /^blocked|not opened from the app|only github\.com/i],
  ["windows", /windows only|only available on windows|not supported/i],
  ["timeout", /timed? ?out|timeout|did not start in time/i],
  ["net", /os error (10060|10061|10051|10065)|connection (refused|reset|closed)|dns|network|error sending request|offline|tcp connect|unreachable|rate limit|403\b|429\b/i],
  ["cancel", /cancel/i],
];

/** { what, next, raw } – `what` and `next` are translated, `raw` is the original text (short) */
export function explainError(e) {
  const raw = String(e?.message ?? e ?? "").replace(/^Error:\s*/, "").trim();
  const hit = RULES.find(([, re]) => re.test(raw));
  const k = hit ? hit[0] : "other";
  return { key: k, what: t("er_" + k), next: t("er_" + k + "_n"), raw: raw.length > 220 ? raw.slice(0, 217) + "…" : raw };
}

/**
 * One line for a toast (after "⚠ "): what happened + what to do.
 * A message the app wrote itself (a full sentence, e.g. "the new folder … is inside the data folder") is kept as it is.
 */
export function errText(e) {
  const x = explainError(e);
  if (x.key === "other" && /\s/.test(x.raw) && x.raw.length > 12) return x.raw;
  return `${x.what} ${x.next}`;
}
