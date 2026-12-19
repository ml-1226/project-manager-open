// Module "mail": everything that comes from the Thunderbird add-on (meetings, mail deadlines, waiting mail, documents)
import MANUAL from "./manual.md?raw";
import { t } from "../../core/i18n.js";
import { byName, fmtTime, todayIso } from "../../core/util.js";
import { TodayMeetings, TodayWaiting, ProjectMeetings, ProjectMail, CardMail, OpenInTb, TbSettings, PairRequest, AddonInstall, SideStatus, TbConnect } from "./panels.jsx";
import { MailEdit, MailHidden } from "./Edit.jsx";
import { MailTask } from "./MailTask.jsx";
import { askMailText, takeMailText } from "./mailreq.js";
import { AddonSettings } from "./AddonSettings.jsx";
import { WaitingEdit } from "./Waiting.jsx";
import { ovMirror, DOC } from "./ov.js";
import { api } from "../../core/api.js";

function remindMeet(d, now) {
  const lead = (d.settings.remLead ?? 10) * 60000;
  return ((ovMirror(d) || {}).meetings || [])
    .filter(m => m.start > now && m.start - now <= lead)
    .map(m => ({ key: `meet|${m.uid}|${m.start}`, title: `📅 ${m.summary}`, body: `${fmtTime(m.start)}${m.project ? " · " + m.project : ""}` }));
}
const pid = (d, name) => byName(d.projects, name)?.id || "";

export default {
  id: "mail",
  // Settings → Modules
  pkg: "basic", title: { sk: "Thunderbird", en: "Thunderbird" }, desc: { sk: "Pošta, stretnutia a termíny z Thunderbirdu", en: "Mail, meetings and deadlines from Thunderbird" },
  manual: [{ order: 18, id: "mail", title: "Thunderbird a maily", md: MANUAL }],
  order: 80,
  i18n: {
    sk: { wtAdd: "Čakám na odpoveď", wtAddShort: "Pridať", wtEdit: "Upraviť čakanie", wtSubject: "Na čo čakám (napr. Fault level data od DNO)", wtWho: "Od koho", wtSent: "Poslané / požiadané", wtRemind: "Pripomenúť", wtNote: "Poznámka…", wtAnswered: "Odpovedali – hotovo", wtDays: "{n} dní",
      asTitle: "Nastavenia doplnku v Thunderbirde", asSent: "Odoslané do Thunderbirdu – uloží sa o pár sekúnd", asOffline: "Thunderbird nie je pripojený – zmeny sa nedajú odoslať.", asWaiting: "Čakám, kým Thunderbird pošle nastavenia…", asRules: "Projekty (pravidlá triedenia)", asRulesTb: "Upraviť projekty v Thunderbirde", asReceived: "Načítané z Thunderbirdu", asSaving: "ukladá sa…", asOpenTb: "Otvoriť v Thunderbirde", asReset: "Zahodiť zmeny", asSave: "Uložiť do Thunderbirdu", dlDone: "Hotovo – odkliknúť (aj v Thunderbirde)",
      docOpenHint: "Klik = otvoriť súbor (ak ešte nie je stiahnutý, stiahne sa z Thunderbirdu)", docDownloadQ: "„{n}“ ešte nie je uložený na disku. Stiahnuť ho z Thunderbirdu a vybrať priečinok?", docDownloading: "Thunderbird posiela „{n}“…", docSaved: "Uložené: {p}", docFailed: "Prílohu sa nepodarilo stiahnuť",
      meEdit_meet: "Upraviť meeting", meEdit_dl: "Upraviť termín z mailu", meEdit_pend: "Upraviť čakajúci mail", meFromTb: "zmeny sa ukladajú len v appke, Thunderbird sa nemení",
      meTitle: "Názov", meDate: "Dátum", meWhose: "Čí je to termín", meMine: "Môj", meOthers: "Niekoho iného", meUnknown: "Neviem",
      meMyMeeting: "Je to môj meeting (zobrazovať v Dnes a pripomínať)", meNotMineHint: "Nezobrazí sa v Dnes a nebude pripomínaný. V projekte ho nájdeš cez 🙈 Skryté.",
      meOthersHint: "Termín niekoho iného – nezobrazí sa v Dnes ani v časovej osi.", meHide: "Skryť (vybavené / nezaujíma ma)", meDonePend: "Už nečakám na odpoveď (skryť)",
      meNote: "Moja poznámka…", meReset: "Obnoviť pôvodné", meDbl: "Dvojklik = upraviť", meDblHint: "Dvojklik na položku – upraviť, označiť ako nie moju alebo skryť",
      meHiddenN: "Skryté ({n})", meHiddenTitle: "Skryté a nie moje položky", meNotMine: "nie môj", meRestore: "Vrátiť", meTask: "Úloha", meOpenMail: "Otvoriť mail v Thunderbirde",
      remMail: "termíny z mailov: {n}", pairTitle: "Thunderbird sa chce pripojiť", pairText: "Doplnok Project Manager v Thunderbirde žiada o prepojenie s touto aplikáciou. Všetko zostáva na tomto počítači (127.0.0.1).",
      pairAllow: "Povoliť", pairDeny: "Zamietnuť", pairOk: "Thunderbird je pripojený",
      addonTitle: "Doplnok do Thunderbirdu", addonHelp: "Aplikácia obsahuje doplnok Project Manager. Nainštaluj ho do svojho profilu Thunderbirdu jedným klikom.",
      addonNoTb: "Nenašiel som profil Thunderbirdu. Ulož .xpi a nainštaluj ho v Thunderbirde: Doplnky → ⚙ → Inštalovať doplnok zo súboru.",
      addonDefault: "predvolený", addonAddTb: "Pridať doplnok do Thunderbirdu", addonStep1: "Doplnok v Thunderbirde", addonStep2: "Spojenie",
      addonStep2Help: "Po reštarte Thunderbirdu sa doplnok ozve sám – tu v aplikácii klikneš Povoliť. Ak by to nešlo, v doplnku zadaj tento kód a port ručne.", addonPending: "skopírovaný – načíta sa po reštarte Thunderbirdu", addonInstalled: "nainštalovaný", addonInactive: "vypnutý", addonNotInstalled: "nenainštalovaný", addonRunning: "Thunderbird asi beží",
      addonInstall: "Inštalovať", addonUpdate: "Aktualizovať", addonReinstall: "Preinštalovať", addonDone: "Hotovo – reštartuj Thunderbird a potvrď povolenie doplnku",
      addonAfter: "Po inštalácii reštartuj Thunderbird. Pri prvom štarte sa Thunderbird spýta, či doplnok povoliť – potvrď. Doplnok sa potom s aplikáciou spáruje sám (stačí kliknúť Povoliť).",
      addonSave: "Uložiť .xpi…",
      mtTitle: "Úloha z e-mailu", mtCmd: "Úloha z vybraného e-mailu (Thunderbird)", mtWait: "Čakám na Thunderbird – vyber e-mail…", mtNoTb: "Thunderbird nie je pripojený.", mtTimeout: "Thunderbird neodpovedal – je otvorený a je v ňom vybraný e-mail?", mtNoMail: "V Thunderbirde nie je vybraný žiadny e-mail.",
      mtTask: "Úloha", mtSummary: "Poznámka (zhrnutie)", mtDates: "Dátumy v e-maile:", mtCreate: "Vytvoriť úlohu", mtLocal: "E-mail sa spracúva len v pamäti a nikam sa neposiela. Úloha vznikne až po tvojom kliknutí.",
      mtSrcRules: "pravidlá", mtSrcAi: "AI", mtSrcBoth: "AI = pravidlá", mtSrcYou: "upravené",
      mtAiBusy: "AI číta e-mail (pri prvom použití sa model načíta)…", mtAiDone: "Návrh od AI – skontroluj ho pred vytvorením.", mtAiOff: "Návrh z pravidiel (AI je vypnutá – Nastavenia → AI).", mtAiNone: "odpoveď sa nedala použiť", mtRulesOnly: "návrh z pravidiel", mtAiAlt: "AI navrhla projekt „{p}“.", mtUse: "Použiť", mtBtn: "Úloha z e-mailu",
      mrCmd: "Návrh odpovede na vybraný e-mail (Thunderbird)", mrBtn: "Navrhnúť odpoveď", mrTitle: "Návrh odpovede", mrBusy: "AI píše odpoveď zo stavu projektu…", mrDone: "Návrh od AI zo stavu projektu – prečítaj a uprav ho.", mrOff: "Návrh zo šablóny (AI je vypnutá – Nastavenia → AI).", mrTemplate: "návrh zo šablóny",
      mrToTask: "Vytvoriť z neho úlohu", mrCopy: "Kopírovať", mrCopied: "Skopírované", mrAgain: "Znova", mrAgainHint: "Napísať odpoveď znova podľa vybraného projektu", mrNotSent: "Nič sa neodosiela – skopíruj text do odpovede v Thunderbirde." },
    en: { wtAdd: "Waiting for a reply", wtAddShort: "Add", wtEdit: "Edit waiting item", wtSubject: "What I am waiting for (e.g. fault level data from the DNO)", wtWho: "From whom", wtSent: "Sent / requested", wtRemind: "Remind", wtNote: "Note…", wtAnswered: "Answered – done", wtDays: "{n} days",
      asTitle: "Thunderbird add-on settings", asSent: "Sent to Thunderbird – saved in a few seconds", asOffline: "Thunderbird is not connected – changes cannot be sent.", asWaiting: "Waiting for Thunderbird to send its settings…", asRules: "Projects (sorting rules)", asRulesTb: "Edit projects in Thunderbird", asReceived: "Loaded from Thunderbird", asSaving: "saving…", asOpenTb: "Open in Thunderbird", asReset: "Discard changes", asSave: "Save to Thunderbird", dlDone: "Done – tick off (also in Thunderbird)",
      docOpenHint: "Click = open the file (downloaded from Thunderbird first if needed)", docDownloadQ: "\"{n}\" is not saved on disk yet. Download it from Thunderbird and choose a folder?", docDownloading: "Thunderbird is sending \"{n}\"…", docSaved: "Saved: {p}", docFailed: "Could not download the attachment",
      meEdit_meet: "Edit meeting", meEdit_dl: "Edit mail deadline", meEdit_pend: "Edit waiting mail", meFromTb: "changes stay in the app, Thunderbird is not changed",
      meTitle: "Title", meDate: "Date", meWhose: "Whose deadline", meMine: "Mine", meOthers: "Someone else's", meUnknown: "Don't know",
      meMyMeeting: "It is my meeting (show in Today and remind)", meNotMineHint: "Won't show in Today and won't be reminded. Find it via 🙈 Hidden.",
      meOthersHint: "Someone else's deadline – hidden from Today and the timeline.", meHide: "Hide (done / not interested)", meDonePend: "No longer waiting for a reply (hide)",
      meNote: "My note…", meReset: "Restore original", meDbl: "Double-click = edit", meDblHint: "Double-click an item to edit it, mark it as not mine or hide it",
      meHiddenN: "Hidden ({n})", meHiddenTitle: "Hidden and not-mine items", meNotMine: "not mine", meRestore: "Restore", meTask: "Task", meOpenMail: "Open mail in Thunderbird",
      remMail: "mail deadlines: {n}", pairTitle: "Thunderbird wants to connect", pairText: "The Project Manager add-on in Thunderbird asks to connect to this app. Everything stays on this computer (127.0.0.1).",
      pairAllow: "Allow", pairDeny: "Deny", pairOk: "Thunderbird is connected",
      addonTitle: "Thunderbird add-on", addonHelp: "The app contains the Project Manager add-on. Install it into your Thunderbird profile with one click.",
      addonNoTb: "No Thunderbird profile found. Save the .xpi and install it in Thunderbird: Add-ons → ⚙ → Install Add-on From File.",
      addonDefault: "default", addonAddTb: "Add the add-on to Thunderbird", addonStep1: "Add-on in Thunderbird", addonStep2: "Connection",
      addonStep2Help: "After Thunderbird restarts, the add-on asks by itself – click Allow here in the app. If that fails, enter this code and port in the add-on manually.", addonPending: "copied – loads after Thunderbird restarts", addonInstalled: "installed", addonInactive: "disabled", addonNotInstalled: "not installed", addonRunning: "Thunderbird seems to be running",
      addonInstall: "Install", addonUpdate: "Update", addonReinstall: "Reinstall", addonDone: "Done – restart Thunderbird and confirm enabling the add-on",
      addonAfter: "Restart Thunderbird after installing. On the first start Thunderbird asks whether to enable the add-on – confirm it. The add-on then pairs with the app by itself (just click Allow).",
      addonSave: "Save .xpi…",
      mtTitle: "Task from an e-mail", mtCmd: "Task from the selected e-mail (Thunderbird)", mtWait: "Waiting for Thunderbird – select an e-mail…", mtNoTb: "Thunderbird is not connected.", mtTimeout: "Thunderbird did not answer – is it open with an e-mail selected?", mtNoMail: "No e-mail is selected in Thunderbird.",
      mtTask: "Task", mtSummary: "Note (summary)", mtDates: "Dates in the e-mail:", mtCreate: "Create task", mtLocal: "The e-mail is processed in memory only and sent nowhere. The task is created only when you click.",
      mtSrcRules: "rules", mtSrcAi: "AI", mtSrcBoth: "AI = rules", mtSrcYou: "edited",
      mtAiBusy: "The AI is reading the e-mail (the model loads on first use)…", mtAiDone: "Suggestion by the AI – check it before creating.", mtAiOff: "Suggestion from rules (AI is off – Settings → AI).", mtAiNone: "the answer could not be used", mtRulesOnly: "suggestion from rules", mtAiAlt: "The AI suggested the project “{p}”.", mtUse: "Use", mtBtn: "Task from e-mail",
      mrCmd: "Reply draft for the selected e-mail (Thunderbird)", mrBtn: "Draft a reply", mrTitle: "Reply draft", mrBusy: "The AI is writing a reply from the project state…", mrDone: "Draft by the AI from the project state – read and edit it.", mrOff: "Draft from a template (AI is off – Settings → AI).", mrTemplate: "template draft",
      mrToTask: "Create a task from it", mrCopy: "Copy", mrCopied: "Copied", mrAgain: "Again", mrAgainHint: "Write the reply again for the selected project", mrNotSent: "Nothing is sent – copy the text into your reply in Thunderbird." },
  },
  collections: ["waiting"],
  docs: [DOC, "attachment-paths", "addon-settings"],
  overlays: { pairRequest: PairRequest, tbConnect: TbConnect, mailEdit: MailEdit, mailHidden: MailHidden, addonSettings: AddonSettings, waitingEdit: WaitingEdit, mailTask: MailTask },
  sideFoot: [{ order: 10, view: SideStatus }],
  commands: a => [
    { id: "mail-task", icon: "✉️", label: t("mtCmd"), keys: "mail email e-mail úloha task thunderbird ai", run: () => askMailText(a, "") },
    { id: "mail-reply", icon: "✉️", label: t("mrCmd"), keys: "mail email e-mail odpoveď reply draft návrh thunderbird ai", run: () => askMailText(a, "", "reply") },
  ],
  events: {
    "pair-request": (a, p) => a.open("pairRequest", p || {}),
    // Thunderbird sent the text of one mail (asked for by "Task from e-mail") → proposal dialog; the text is not stored anywhere
    "mail-text": (a, p) => { const w = takeMailText(p); if (!w) return; if (p.error) a.toast("⚠ " + (p.error === "no mail" ? t("mtNoMail") : p.error)); else a.open("mailTask", { ...p, mode: w.mode }); },
    // Thunderbird delivered an attachment → remember where it is and open it
    "attachment-saved": async (a, p) => {
      if (!p?.path) return a.toast("⚠ " + t("docFailed") + (p?.error ? `: ${p.error}` : ""));
      if (p.key) {
        const all = (await api.readDoc("attachment-paths")) || {};
        await api.writeDoc("attachment-paths", { ...all, [p.key]: p.path });
        a.refresh();
      }
      window.pm.openPath(p.path);
      a.toast("✓ " + t("docSaved", { p: p.path }));
    },
  },
  today: [{ order: 20, view: TodayMeetings }, { order: 30, view: TodayWaiting }],
  overview: [{ order: 25, view: ProjectMeetings }, { order: 30, view: ProjectMail }],
  projectCard: [{ order: 90, view: CardMail }],
  projectHeader: [{ order: 10, view: OpenInTb }],
  settings: [{ order: 10, view: TbSettings }, { order: 12, view: AddonInstall }],
  timelineKinds: { dl: { sym: "⏰", label: "deadlinesMail", order: 40 }, meet: { sym: "📅", label: "meetings", order: 50 } },
  timeline: d => {
    const m = ovMirror(d) || {};
    return [
      ...(m.deadlines || []).filter(x => x.owner !== "others").map(x => ({ k: "dl", date: x.date, title: x.snippet || x.subject, projectId: pid(d, x.project),
        route: pid(d, x.project) ? { view: "project", projectId: pid(d, x.project) } : null })),
      ...(m.meetings || []).filter(x => pid(d, x.project)).map(x => ({ k: "meet", at: x.start, title: `${fmtTime(x.start)} ${x.summary}`, projectId: pid(d, x.project),
        route: { view: "project", projectId: pid(d, x.project) } })),
    ];
  },
  morning: d => {
    const n = ((ovMirror(d) || {}).deadlines || []).filter(x => x.date === todayIso() && x.owner !== "others").length;
    return n ? [t("remMail", { n })] : [];
  },
  // own waiting items on their reminder day + meetings a few minutes before the start
  remind: (d, now) => [
    ...(d.waiting || []).filter(w => !w.done && w.remind && w.remind <= todayIso() && new Date(now).getHours() >= 9)
      .map(w => ({ key: "wt|" + w.id + "|" + w.remind, title: "⏳ " + w.subject, body: w.who || "" })),
    ...remindMeet(d, now),
  ],
};
