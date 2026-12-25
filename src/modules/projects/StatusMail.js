// Weekly status e-mail for the client: done last 7 days, next steps, upcoming milestones, open questions,
// extra work waiting for approval. Opens in Thunderbird (or goes to the clipboard).
import { t, loc } from "../../core/i18n.js";
import { todayIso, isoDay, dtf } from "../../core/util.js";
import { composeMail } from "../../core/mail.js";

const FD = { day: "numeric", month: "numeric" };
const fd = iso => dtf(FD).format(new Date(iso + "T12:00"));

export function statusMail(p, data) {
  const today = todayIso(), wk = Date.now() - 7 * 864e5, next = isoDay(Date.now() + 21 * 864e5);
  const tasks = (data.tasks || []).filter(x => x.projectId === p.id);
  const done = tasks.filter(x => x.status === "done" && (x.updated || 0) >= wk);
  const open = tasks.filter(x => x.status !== "done").sort((a, b) => (a.due || "9").localeCompare(b.due || "9")).slice(0, 8);
  const ms = (p.milestones || []).filter(m => m.date && m.date >= today && m.date <= next && !m.done && !m.submitted);
  const rfi = (data.rfi || []).filter(r => r.projectId === p.id && r.status !== "answered");
  const extra = (data.time || []).filter(x => x.projectId === p.id && x.kind === "extra" && ["none", "reported"].includes(x.crState || "none"));
  const sec = (h, lines) => (lines.length ? [h, ...lines.map(l => "• " + l), ""] : []);
  const body = [
    t("smHello"), "", t("smIntro", { p: p.name }), "",
    ...sec(t("smDone"), done.map(x => x.title)),
    ...sec(t("smNext"), open.map(x => x.title + (x.due ? ` (${fd(x.due)})` : ""))),
    ...sec(t("smMs"), ms.map(m => `${m.title} – ${fd(m.date)}`)),
    ...sec(t("smRfi"), rfi.map(r => r.question.split("\n")[0])),
    ...sec(t("smExtra"), extra.map(x => `${x.cr || t("hrExtra")}: ${x.hours} h${x.note ? " – " + x.note : ""}`)),
    t("smBye"),
  ].join("\n");
  return { subject: t("smSubject", { p: p.name, d: fd(today) }), body };
}

export function sendStatusMail(p, data, actions) {
  const to = (data.contacts || []).filter(c => (c.projectIds || []).includes(p.id) && /klient|client|customer|zákazník/i.test(c.role || "") && c.email).map(c => c.email);
  return composeMail(actions, { to, ...statusMail(p, data) });
}
