// "Task from an e-mail": ask Thunderbird for the text of one mail (a given hmid, or the mail selected in Thunderbird) and wait for the
// answer event "mail-text" (see bridge.rs /api/mail-text). Only the request id is remembered here – the text goes straight to the dialog.
import { t } from "../../core/i18n.js";

let wait = null; // { req, timer }

export async function askMailText(actions, hmid, mode = "") {
  if (wait) clearTimeout(wait.timer);
  try {
    const req = await window.pm.call("request_mail_text", { hmid: hmid || "" });
    actions.toast("⏳ " + t("mtWait"));
    wait = { req, mode, timer: setTimeout(() => { if (wait?.req === req) { wait = null; actions.toast("⚠ " + t("mtTimeout")); } }, 12000) };
  } catch (e) {
    actions.toast("⚠ " + (String(e).includes("not connected") ? t("mtNoTb") : String(e?.message || e)));
  }
}

/** is the answer for our request? (then the wait is over) → { mode } (""= task, "reply" = reply draft) or null */
export function takeMailText(p) {
  if (!wait || !p || p.req !== wait.req) return null;
  clearTimeout(wait.timer);
  const mode = wait.mode;
  wait = null;
  return { mode };
}
