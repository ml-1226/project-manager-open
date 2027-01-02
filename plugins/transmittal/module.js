// Transmittal: pick the documents (Document control) you hand over → "Document transmittal" form (company logo and
// colours, recipients, deliverables with their online links) as Excel or PDF, with a live preview of either. What
// repeats for a company (name, logo, recipients, category …) can be saved as a template and picked in any project.
// "Save" only writes the file; "Save and e-mail"
// also opens the e-mail in Thunderbird and marks the revisions as sent. Everything typed is remembered per project.
import { buildSheet, fileName } from "./sheet.js";

export default sdk => {
  const { html, useState, useEffect, useMemo, Suspense, t, api, util, composeMail, pickLogo } = sdk;
  const { PdfPages, SheetView } = sdk.ui;
  // what a template keeps (not the number, project code, dates or notes)
  const TEMPLATE = ["company", "logo", "logoW", "logoH", "to", "cc", "from", "pm", "reference", "category", "purpose", "type", "format"];
  const extId = d => d.idExternal || d.docNo || "";
  const lastRev = d => (d.revs || [])[(d.revs || []).length - 1];
  const base = p => String(p || "").split(/[\\/]/).pop();
  const stem = n => String(n || "").replace(/\.\w{1,5}$/, "");
  const revName = (d, r) => r?.label || (extId(d) ? (d.extTpl || "{id}_REV-{rev}").replace("{id}", extId(d)).replace("{rev}", r?.rev ?? "") : d.title || "");
  // one line per file / link of the latest revision; a document without files is one line
  const linesOf = d => {
    const r = lastRev(d);
    const files = r?.files || [];
    if (!files.length) return [{ docId: d.id, title: revName(d, r), rev: r?.rev ?? "", name: "", url: "" }];
    return files.map(f => {
      const name = f.path ? base(f.path) : f.name || "";
      return { docId: d.id, key: f.path || f.url, title: stem(name) || revName(d, r), rev: r.rev ?? "", name, url: f.url || "" };
    });
  };
  const dmy = iso => (iso ? iso.split("-").reverse().join(".") : "");
  const mails = s => String(s || "").split(/[;,\n]+/).map(x => x.trim()).filter(Boolean);

  function Transmittal({ project, data, actions, close }) {
    const docs = (data.docctl || []).filter(d => d.projectId === project.id);
    const history = (data.docs?.["transmittals"] || []).filter(x => x.projectId === project.id);
    const saved = data.docs?.["transmittal-prefs"]?.[project.id] || {};
    const company = data.settings?.company || {};
    const people = (data.contacts || []).filter(c => (c.projectIds || []).includes(project.id) && c.email);
    const clients = people.filter(c => /klient|client|dno|tso/i.test(c.role || ""));
    const unsent = docs.filter(d => lastRev(d) && !lastRev(d).sent);

    const [v, setV] = useState(() => ({
      number: String(1 + Math.max(0, ...history.map(x => Number(String(x.no).match(/\d+(?!.*\d)/)?.[0] || 0)))),
      reference: "", category: "", purpose: "Review", type: "Report", pm: "", code: "",
      to: clients.map(c => c.email).join(", "), cc: "", from: company.email || "",
      company: "", logo: "", logoW: 0, logoH: 0, format: "pdf",
      ...saved,
      response: false, due: "", comments: "",
    }));
    const set = o => setV(x => ({ ...x, ...o }));
    const [sel, setSel] = useState(() => new Set(unsent.map(d => d.id)));
    const [lines, setLines] = useState(() => unsent.flatMap(linesOf));
    useEffect(() => { const k = e => e.key === "Escape" && !document.querySelector(".fp-modal") && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);

    const toggle = (d, on) => {
      const n = new Set(sel);
      on ? n.add(d.id) : n.delete(d.id);
      setSel(n);
      setLines(l => (on ? [...l, ...linesOf(d)] : l.filter(x => x.docId !== d.id)));
    };
    const setLine = (i, o) => setLines(l => l.map((x, k) => (k === i ? { ...x, ...o } : x)));
    const logo = v.logo || company.logo || "";
    const today = util.todayIso();
    const filled = lines.filter(x => x.title || x.name || x.url);

    // the form as a sheet – the same one for the preview, Excel and PDF
    const templates = data.docs?.["transmittal-templates"] || [];
    const saveTemplates = async list => { await api.writeDoc("transmittal-templates", list); await actions.refresh(); };
    const saveTemplate = async () => {
      const name = (await sdk.dialog.askText(t("trmTplQ"), v.template || v.company || ""))?.trim();
      if (!name) return;
      const fields = Object.fromEntries(TEMPLATE.map(k => [k, v[k]]));
      await saveTemplates([...templates.filter(x => x.name !== name), { name, ...fields }].sort((a, b) => a.name.localeCompare(b.name)));
      set({ template: name });
      actions.toast("✓ " + t("trmTplSaved", { n: name }));
    };
    const useTemplate = name => {
      const x = templates.find(y => y.name === name);
      set({ ...(x ? Object.fromEntries(TEMPLATE.map(k => [k, x[k] ?? ""])) : {}), template: name });
    };
    const deleteTemplate = async () => {
      if (!(await sdk.dialog.ask(t("trmTplDelQ", { n: v.template })))) return;
      await saveTemplates(templates.filter(x => x.name !== v.template));
      set({ template: "" });
    };

    // the form as a sheet – the same one for the preview, Excel and PDF
    const sheetNow = () => {
      const info = {
        ...v, date: today, dateText: dmy(today), dueText: dmy(v.due), project: project.name,
        company: v.company || company.name || "", short: company.short || "",
        logo, logoW: v.logo ? v.logoW : company.logoW, logoH: v.logo ? v.logoH : company.logoH,
        rows: filled,
      };
      const L = Object.fromEntries(["title", "project", "date", "reference", "category", "pm", "number", "purpose", "type", "sentTo", "to", "cc", "sentFrom", "no", "deliverable", "rev", "location", "response", "due", "yes", "no_", "contractor", "signature", "comments", "approval", "approvalDate"].map(k => [k, t("trmX_" + k)]));
      return { name: fileName(info), sheet: buildSheet(info, L) };
    };
    const [preview, setPreview] = useState(null);
    const key = useMemo(() => JSON.stringify([v, filled, logo]), [v, filled, logo]);
    useEffect(() => {
      if (v.format !== "pdf") return;
      let dead = false;
      const timer = setTimeout(() => sdk.sheetPdf(sheetNow().sheet, data.settings).then(b => !dead && setPreview(b)).catch(e => !dead && actions.toast("⚠ " + sdk.errText(e))), preview ? 350 : 0);
      return () => { dead = true; clearTimeout(timer); };
    }, [key]);

    const go = async mail => {
      const { name, sheet } = sheetNow();
      let p;
      try {
        p = v.format === "pdf" ? await sdk.saveBinary(name, "pdf", await sdk.sheetPdf(sheet, data.settings)) : await api.call("xlsx_save", { name, spec: { sheets: [sheet] } });
      } catch (e) { return actions.toast("⚠ " + sdk.errText(e)); }
      if (!p) return;
      // remember the form of this project and the transmittal (saving the same number again replaces it)
      const { response, due, comments, number, ...keep } = v;
      await api.writeDoc("transmittal-prefs", { ...(data.docs?.["transmittal-prefs"] || {}), [project.id]: keep });
      const older = (data.docs?.["transmittals"] || []).filter(x => x.projectId !== project.id || x.no !== v.number);
      const chosen = docs.filter(d => sel.has(d.id));
      await api.writeDoc("transmittals", [...older, { projectId: project.id, no: v.number, date: today, to: v.to, docs: chosen.map(d => ({ id: d.id, rev: lastRev(d)?.rev })), file: p }]);
      // links typed here stay with the files of the revision; e-mailed revisions are marked as sent
      const changes = chosen.filter(d => lastRev(d)).map(d => {
        const r = lastRev(d);
        const files = (r.files || []).map(f => {
          const line = filled.find(x => x.docId === d.id && x.key === (f.path || f.url));
          return line && line.url && line.url !== f.url ? { ...f, url: line.url } : f;
        });
        const next = { ...r, ...(r.files ? { files } : {}), ...(mail ? { sent: today, transmittal: "T" + v.number } : {}) };
        return { id: d.id, revs: d.revs.map((x, i) => (i === d.revs.length - 1 ? next : x)) };
      });
      if (changes.length) await api.upsert("docctl", changes);
      if (mail) {
        const body = [t("smHello"), "", t("trmBody", { p: project.name }), "", ...filled.map(x => `• ${x.title}${x.rev !== "" ? ` (rev ${x.rev})` : ""}${x.url ? "\n  " + x.url : ""}`), "", v.comments, t("smBye")].join("\n");
        await composeMail(actions, { to: mails(v.to), cc: mails(v.cc), subject: `${project.name} – T${v.number}`, body });
      }
      await actions.refresh();
      actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
      close();
    };

    const field = (k, label, ph, list) => html`<label key=${k}>${label}<input value=${v[k] || ""} placeholder=${ph || ""} list=${list} onChange=${e => set({ [k]: e.target.value })} /></label>`;
    const area = (k, label) => html`<label key=${k} className="trm-wide">${label}<textarea rows="1" value=${v[k] || ""} placeholder="name@company.com, …" onChange=${e => set({ [k]: e.target.value })}></textarea></label>`;
    return html`<div className="overlay" onMouseDown=${close}>
      <div className="modal trm-modal" onMouseDown=${e => e.stopPropagation()}>
        <div className="inline"><h2 style=${{ margin: 0 }}>📮 ${t("trmTitle")}</h2><span className="sp"></span><button className="ghost" onClick=${close}>✕</button></div>
        <div className="trm-cols">
        <div className="trm-body">
          <div className="inline trm-tpl">
            <label>${t("trmTpl")}<select value=${v.template || ""} onChange=${e => useTemplate(e.target.value)}>
              <option value="">—</option>${templates.map(x => html`<option key=${x.name} value=${x.name}>${x.name}</option>`)}</select></label>
            <button className="ghost sm" onClick=${saveTemplate}>💾 ${t("trmTplSave")}</button>
            ${templates.some(x => x.name === v.template) && html`<button className="ghost sm" onClick=${deleteTemplate}>🗑 ${t("trmTplDel")}</button>`}
          </div>
          <div className="inline trm-brand">
            ${logo ? html`<img src=${logo} alt="" />` : html`<span className="muted">${t("trmNoLogo")}</span>`}
            <button className="ghost sm" onClick=${() => pickLogo().then(l => l && set(l)).catch(() => {})}>🖼 ${t("trmLogo")}</button>
            ${v.logo && html`<button className="ghost sm" onClick=${() => set({ logo: "", logoW: 0, logoH: 0 })}>↺ ${t("trmLogoCompany")}</button>`}
            <span className="sp"></span>
            <label>${t("trmCompany")}<input value=${v.company} placeholder=${company.name || t("trmCompanyPh")} onChange=${e => set({ company: e.target.value })} /></label>
          </div>
          <div className="trm-grid">
            ${field("number", t("trmNo"))}${field("code", t("trmCode"), "PLY")}${field("reference", t("trmRef"))}${field("pm", t("trmPm"), "", "trm-people")}
            ${field("category", t("trmCategory"), "Power System Study")}${field("purpose", t("trmPurpose"))}${field("type", t("trmType"))}
          </div>
          <datalist id="trm-people">${people.map(c => html`<option key=${c.id} value=${c.name} />`)}</datalist>
          <div className="trm-grid">${area("to", t("trmTo"))}${area("cc", "Cc")}${area("from", t("trmFrom"))}</div>
          ${people.length > 0 && html`<div className="inline trm-people">${people.filter(c => !mails(v.to + "," + v.cc).includes(c.email)).map(c => html`<span key=${c.id} className="chip">${c.name || c.email}
            <button className="ghost sm" onClick=${() => set({ to: [...mails(v.to), c.email].join(", ") })}>+${t("trmTo")}</button>
            <button className="ghost sm" onClick=${() => set({ cc: [...mails(v.cc), c.email].join(", ") })}>+Cc</button></span>`)}</div>`}
          <div className="trm-list">${docs.map(d => html`<label key=${d.id} className="check">
            <input type="checkbox" checked=${sel.has(d.id)} onChange=${e => toggle(d, e.target.checked)} />
            <b>${extId(d) || d.idInternal || "—"}</b> ${d.title} <small className="muted">rev ${lastRev(d)?.rev ?? "—"}${lastRev(d)?.sent ? " · " + t("trmSent") + " " + util.fmtDate(lastRev(d).sent) : ""}</small></label>`)}
            ${!docs.length && html`<p className="muted">${t("trmNoDocs")}</p>`}</div>
          <div className="trm-lines">
            <div className="trm-line trm-line-h"><span>${t("trmLineTitle")}</span><span>Rev.</span><span>${t("trmLineFile")}</span><span>${t("trmLineUrl")}</span><span></span></div>
            ${lines.map((x, i) => html`<div className="trm-line" key=${i}>
              <input value=${x.title} onChange=${e => setLine(i, { title: e.target.value })} />
              <input value=${x.rev} onChange=${e => setLine(i, { rev: e.target.value })} />
              <input value=${x.name} onChange=${e => setLine(i, { name: e.target.value })} />
              <input value=${x.url} placeholder="https://…" onChange=${e => setLine(i, { url: e.target.value.trim() })} />
              <button className="ghost sm" title=${t("delete")} onClick=${() => setLines(l => l.filter((_, k) => k !== i))}>✕</button></div>`)}
            <button className="ghost sm" onClick=${() => setLines(l => [...l, { title: "", rev: "", name: "", url: "" }])}>＋ ${t("trmAddLine")}</button>
          </div>
          <div className="inline">
            <label className="check"><input type="checkbox" checked=${v.response} onChange=${e => set({ response: e.target.checked })} /> ${t("trmResponse")}</label>
            ${v.response && html`<label className="check">${t("trmDue")} <input type="date" value=${v.due} onChange=${e => set({ due: e.target.value })} /></label>`}
          </div>
          <textarea rows="2" placeholder=${t("trmNote")} value=${v.comments} onChange=${e => set({ comments: e.target.value })}></textarea>
        </div>
        <div className="trm-preview">${v.format === "pdf"
          ? html`<${Suspense} fallback=${null}><${PdfPages} bytes=${preview} /></${Suspense}>`
          : html`<${SheetView} sheet=${sheetNow().sheet} settings=${data.settings} />`}</div>
        </div>
        <div className="modal-foot"><small className="muted">${t("trmSel", { n: filled.length })}</small><span className="sp"></span><button onClick=${close}>${t("cancel")}</button>
          <div className="seg">${["pdf", "xlsx"].map(f => html`<button key=${f} className=${v.format === f ? "on" : ""} onClick=${() => set({ format: f })}>${f === "pdf" ? "PDF" : "Excel"}</button>`)}</div>
          <button disabled=${!filled.length} title=${t("trmMailHint")} onClick=${() => go(true)}>📮 ${t("trmGo")}</button>
          <button className="primary" disabled=${!filled.length} onClick=${() => go(false)}>⬇ ${t("trmSave")}</button></div>
      </div>
    </div>`;
  }

  const Btn = ({ actions, project, data }) => (data.docctl || []).some(d => d.projectId === project.id)
    ? html`<button className="ghost" title=${t("trmHint")} onClick=${() => actions.open("transmittal", { project })}>📮</button>` : null;

  // labels of the sheet itself
  const X = {
    sk: { title: "ODOVZDÁVACÍ LIST DOKUMENTOV", project: "NÁZOV PROJEKTU", date: "DÁTUM ODOVZDANIA", reference: "REFERENCIA", category: "KATEGÓRIA DOKUMENTU", pm: "PROJEKTOVÝ MANAŽÉR", number: "ČÍSLO TRANSMITTALU", purpose: "ÚČEL", type: "TYP DOKUMENTU", sentTo: "ODOVZDANÉ (MENO / ADRESA)", to: "KOMU:", cc: "Cc:", sentFrom: "ODOVZDÁVA (MENO / ADRESA)", no: "ČÍSLO POLOŽKY", deliverable: "NÁZOV POLOŽKY", rev: "REVÍZIA", location: "UMIESTNENIE (SHAREPOINT)", response: "Vyžaduje sa odpoveď:", due: "Termín odpovede:", yes: "ÁNO", no_: "NIE", contractor: "NÁZOV DODÁVATEĽA", signature: "PODPIS", comments: "KOMENTÁRE KU SCHVÁLENIU", approval: "PODPIS OPRÁVNENEJ OSOBY (SCHVÁLENIE)", approvalDate: "DÁTUM" },
    en: { title: "DOCUMENT TRANSMITTAL", project: "PROJECT NAME", date: "DATE OF SUBMISSION", reference: "TRANSMITTAL REFERENCE", category: "DOCUMENT CATEGORY", pm: "PROJECT MANAGER", number: "TRANSMITTAL NUMBER", purpose: "PURPOSE", type: "DOCUMENT TYPE", sentTo: "TRANSMITTED (NAME / ADDRESS)", to: "TO:", cc: "Cc:", sentFrom: "TRANSMITTED FROM (NAME / ADDRESS)", no: "DELIVERABLE NUMBER", deliverable: "DELIVERABLE TITLE", rev: "REVISION NUMBER", location: "SHAREPOINT LOCATION", response: "Response Required:", due: "Response Due Date:", yes: "YES", no_: "NO", contractor: "CONTRACTOR NAME", signature: "SIGNATURE", comments: "APPROVAL COMMENTS", approval: "AUTHORIZED SIGNATURE OF APPROVAL", approvalDate: "DATE" },
  };
  const UI = {
    sk: { trmTpl: "Šablóna", trmTplSave: "Uložiť ako šablónu", trmTplDel: "Zmazať šablónu", trmTplQ: "Názov šablóny (napr. firma klienta):", trmTplSaved: "Šablóna „{n}“ uložená", trmTplDelQ: "Zmazať šablónu „{n}“?", trmTitle: "Transmittal (odovzdávací list)", trmHint: "Odovzdať dokumenty – transmittal v PDF alebo Exceli (voliteľne aj e-mail)", trmNo: "Číslo", trmCode: "Kód projektu (do názvu súboru)", trmRef: "Referencia", trmPm: "Projektový manažér", trmCategory: "Kategória", trmPurpose: "Účel", trmType: "Typ dokumentu", trmTo: "Komu", trmFrom: "Odosielateľ", trmCompany: "Názov firmy", trmCompanyPh: "Nastavenia → Exporty", trmLogo: "Iné logo pre tento projekt", trmLogoCompany: "Firemné logo", trmNoLogo: "bez loga (Nastavenia → Exporty)", trmLineTitle: "Názov položky", trmLineFile: "Súbor", trmLineUrl: "Online odkaz (SharePoint…)", trmAddLine: "Položka", trmResponse: "Vyžaduje sa odpoveď", trmDue: "do", trmNote: "Poznámka (do Approval comments a e-mailu)…", trmGo: "Uložiť a poslať e-mailom", trmSave: "Uložiť", trmMailHint: "Uloží list, otvorí e-mail v Thunderbirde a označí revízie ako odoslané", trmSel: "Položiek: {n}", trmSent: "odoslané", trmNoDocs: "Projekt nemá dokumenty v Document control.", trmBody: "v prílohe posielam dokumenty projektu {p}:" },
    en: { trmTpl: "Template", trmTplSave: "Save as template", trmTplDel: "Delete template", trmTplQ: "Template name (e.g. the client company):", trmTplSaved: "Template \"{n}\" saved", trmTplDelQ: "Delete the template \"{n}\"?", trmTitle: "Transmittal", trmHint: "Hand over documents – transmittal as PDF or Excel (e-mail optional)", trmNo: "Number", trmCode: "Project code (in file name)", trmRef: "Reference", trmPm: "Project manager", trmCategory: "Category", trmPurpose: "Purpose", trmType: "Document type", trmTo: "To", trmFrom: "From", trmCompany: "Company name", trmCompanyPh: "Settings → Exports", trmLogo: "Other logo for this project", trmLogoCompany: "Company logo", trmNoLogo: "no logo (Settings → Exports)", trmLineTitle: "Deliverable title", trmLineFile: "File", trmLineUrl: "Online link (SharePoint …)", trmAddLine: "Line", trmResponse: "Response required", trmDue: "by", trmNote: "Note (into Approval comments and the e-mail)…", trmGo: "Save and e-mail", trmSave: "Save", trmMailHint: "Saves the sheet, opens the e-mail in Thunderbird and marks the revisions as sent", trmSel: "Lines: {n}", trmSent: "sent", trmNoDocs: "The project has no documents in Document control.", trmBody: "please find attached the documents of {p}:" },
  };
  const strings = lang => ({ ...UI[lang], ...Object.fromEntries(Object.entries(X[lang]).map(([k, s]) => ["trmX_" + k, s])) });

  return {
    id: "transmittal",
    order: 41,
    requires: ["doccontrol"],
    docs: ["transmittals", "transmittal-prefs", "transmittal-templates"],
    i18n: { sk: strings("sk"), en: strings("en") },
    overlays: { transmittal: Transmittal },
    projectHeader: [{ order: 8, view: Btn }],
    css: `.trm-modal { width: min(1500px, 97vw); height: 92vh; display: flex; flex-direction: column; }
.trm-cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 14px; }
.trm-preview { overflow: auto; min-height: 0; padding: 10px; border-radius: 10px; background: var(--card-2); }
@media (max-width: 1100px) { .trm-cols { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1.4fr) minmax(0, 1fr); } }
.trm-body { overflow: auto; display: flex; flex-direction: column; gap: 10px; min-height: 0; padding-right: 4px; }
.trm-body > * { flex-shrink: 0; }
.trm-tpl label, .trm-brand label { flex-direction: row; align-items: center; gap: 8px; }
.trm-tpl select { min-width: 220px; }
.trm-brand img { max-height: 42px; max-width: 180px; background: #fff; border-radius: 6px; padding: 3px 6px; }
.trm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 8px; align-items: end; }
.trm-grid input { width: 100%; }
.trm-grid .trm-wide { grid-column: 1 / -1; }
.trm-grid .trm-wide textarea { field-sizing: content; resize: none; min-height: 34px; }
.trm-people { flex-wrap: wrap; gap: 6px; }
.trm-list { max-height: 130px; overflow: auto; display: flex; flex-direction: column; gap: 4px; padding: 6px; border: 1px solid var(--border); border-radius: 10px; }
.trm-lines { display: flex; flex-direction: column; gap: 4px; }
.trm-lines > button { align-self: flex-start; }
.trm-line { display: grid; grid-template-columns: 2fr 56px 1.4fr 1.6fr 28px; gap: 6px; }
.trm-line input { min-width: 0; width: 100%; }
.trm-line-h { font-size: 11px; font-weight: 600; color: var(--muted); }`,
  };
};
