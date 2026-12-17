// Write an e-mail: Thunderbird (add-on connected) opens a new message; otherwise the text goes to the clipboard.
import { t } from "./i18n.js";

export async function composeMail(actions, { to = [], cc = [], subject = "", body = "" }) {
  const r = await actions.tb?.({ type: "compose", to: [].concat(to).filter(Boolean), cc: [].concat(cc).filter(Boolean), subject, body }).catch(() => null);
  if (r?.connected) return true;
  try { await navigator.clipboard.writeText((to.length ? [].concat(to).join("; ") + "\n" : "") + (cc.length ? "Cc: " + [].concat(cc).join("; ") + "\n" : "") + subject + "\n\n" + body); } catch { /* clipboard blocked */ }
  actions.toast("📋 " + t("mailCopied"));
  return false;
}
