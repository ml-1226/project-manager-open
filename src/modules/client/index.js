// Module "client": contacts (per project + page) and questions to the client (RFI) with waiting time and reminders
import MANUAL from "./manual.md?raw";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import ContactsPage, { ContactEdit, ProjectContacts, RfiEdit, ProjectRfi, TodayRfi, lateRfi } from "./Client.jsx";

export default {
  id: "client",
  manual: [{ order: 16, id: "client", title: "Kontakty a otázky", md: MANUAL }],
  pkg: "basic", title: { sk: "Kontakty a otázky", en: "Contacts and questions" }, desc: { sk: "Kontakty projektu, otázky na klienta (RFI) s pripomienkou", en: "Project contacts, questions to the client (RFI) with reminder" },
  order: 32,
  collections: ["contacts", "rfi"],
  i18n: {
    sk: { contacts: "Kontakty", ctTitle: "Kontakty", ctNew: "Kontakt", ctName: "Meno", ctCompany: "Firma", ctRole: "Rola", ctRolePh: "klient, TSO, DNO, výrobca meničov…", ctPhone: "Telefón", ctCopy: "Kopírovať: {v}", ctCopied: "Skopírované: {v}", ctCall: "Zavolať", ctMail: "Napísať e-mail", ctNote: "Poznámka", ctEmpty: "Zatiaľ žiadne kontakty.",
      rfiTitle: "Otázky na klienta", rfiNew: "Nová otázka", rfiEdit: "Otázka", rfiQ: "Na čo sa pýtaš / čo potrebuješ…", rfiTo: "Komu", rfiAsked: "Opýtané", rfiOpen: "čaká na odpoveď", rfiAnswered: "zodpovedané", rfiAnswer: "Odpoveď…",
      rfiMail: "Poslať e-mailom", rfiSubj: "otázka", rfiWait: "{n} d", rfiEmpty: "Žiadne otvorené otázky.", rfiDone: "Zodpovedané: {n}", rfiLateT: "Otázky bez odpovede", rfiMorning: "otázky bez odpovede ≥ {d} dní: {n}" },
    en: { contacts: "Contacts", ctTitle: "Contacts", ctNew: "Contact", ctName: "Name", ctCompany: "Company", ctRole: "Role", ctRolePh: "client, TSO, DNO, inverter maker…", ctPhone: "Phone", ctCopy: "Copy: {v}", ctCopied: "Copied: {v}", ctCall: "Call", ctMail: "Write an e-mail", ctNote: "Note", ctEmpty: "No contacts yet.",
      rfiTitle: "Questions to the client", rfiNew: "New question", rfiEdit: "Question", rfiQ: "What you ask / need…", rfiTo: "To", rfiAsked: "Asked", rfiOpen: "waiting for an answer", rfiAnswered: "answered", rfiAnswer: "Answer…",
      rfiMail: "Send by e-mail", rfiSubj: "question", rfiWait: "{n} d", rfiEmpty: "No open questions.", rfiDone: "Answered: {n}", rfiLateT: "Unanswered questions", rfiMorning: "questions unanswered ≥ {d} days: {n}" },
  },
  nav: { hub: "projects", order: 80, icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8", label: "contacts", view: ContactsPage },
  overlays: { contactEdit: ContactEdit, rfiEdit: RfiEdit },
  overview: [{ order: 28, view: ProjectRfi }, { order: 29, view: ProjectContacts }],
  today: [{ order: 35, view: TodayRfi }],
  commands: a => [
    { id: "rfi-new", icon: "❓", label: t("rfiNew"), keys: "rfi question otázka klient client ask", run: () => a.open("rfiEdit", { item: { projectId: a.route().view === "project" ? a.route().projectId : "" } }) },
    { id: "ct-new", icon: "👤", label: t("ctNew"), keys: "contact kontakt person osoba", run: () => a.open("contactEdit", { item: { projectIds: a.route().view === "project" ? [a.route().projectId] : [] } }) },
  ],
  morning: d => { const n = lateRfi(d).length; return n ? [t("rfiMorning", { n, d: Number(d.settings?.rfiDays) || 7 })] : []; },
  search: (d, q) => {
    const l = q.toLowerCase();
    return [
      ...(d.contacts || []).filter(c => `${c.name} ${c.company} ${c.email} ${c.role}`.toLowerCase().includes(l)).map(c => ({ key: "ct" + c.id, icon: "👤", title: c.name || c.email, snippet: [c.role, c.company, c.email].filter(Boolean).join(" · "), route: { view: "client" } })),
      ...(d.rfi || []).filter(r => `${r.question} ${r.answer || ""} ${r.to}`.toLowerCase().includes(l)).map(r => ({ key: "rf" + r.id, icon: "❓", title: r.question.split("\n")[0], projectId: r.projectId, route: r.projectId ? { view: "project", projectId: r.projectId } : { view: "today" } })),
    ];
  },

  onProjectDelete: async pid => { await api.where("rfi", "projectId", pid, { projectId: "" }); },
};
