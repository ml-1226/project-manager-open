// Comment register (DNO / TSO comment sheet): paste the comments from their Excel, answer each one, link a task,
// export the sheet back with the responses (company colours).
import { findTable, writeCells } from "./sheet.js";

export default sdk => {
  const { html, useState, useMemo, api, t, ui, dialog, util } = sdk;
  const ST = ["open", "work", "answered", "closed"];
  const COLS = ["ref", "clause", "by", "comment"];

  // TSV from Excel (Ctrl+C on the comment sheet): columns ref · clause · by · comment (extra columns are ignored)
  const parse = txt => txt.replace(/\r/g, "").split("\n").filter(l => l.trim()).map(l => {
    const c = l.split("\t");
    if (c.length === 1) return { ref: "", clause: "", by: "", comment: c[0].trim() };
    if (c.length === 2) return { ref: c[0].trim(), clause: "", by: "", comment: c[1].trim() };
    return { ref: (c[0] || "").trim(), clause: (c[1] || "").trim(), by: c.length > 3 ? (c[2] || "").trim() : "", comment: (c.length > 3 ? c.slice(3).join(" ") : c[2] || "").trim() };
  });

  function Row({ x, data, actions, i }) {
    const save = o => api.save("comments", { ...x, ...o });
    const task = (data.tasks || []).find(y => y.id === x.taskId);
    return html`<div className=${"cm-row cms-" + (x.status || "open")}>
      <div className="cm-left">
        <b>${x.ref || "#" + (i + 1)}</b>${x.clause && html`<small className="muted">${x.clause}</small>`}${x.by && html`<small className="muted">${x.by}</small>`}
        <select value=${x.status || "open"} onChange=${e => save({ status: e.target.value })}>${ST.map(s => html`<option key=${s} value=${s}>${t("cmt_" + s)}</option>`)}</select>
      </div>
      <div className="cm-mid">
        <p className="cm-q">${x.comment}</p>
        <textarea rows="2" defaultValue=${x.response || ""} placeholder=${t("cmtResp")} onBlur=${e => e.target.value !== (x.response || "") && save({ response: e.target.value, status: x.status === "open" && e.target.value ? "answered" : x.status })}></textarea>
      </div>
      <div className="cm-right">
        ${task ? html`<button className="ghost sm" title=${task.title} onClick=${() => actions.editTask(task)}>☑ ${task.status === "done" ? "✓" : ""}</button>`
          : html`<button className="ghost sm" title=${t("cmtTask")} onClick=${async () => { const tk = await api.save("tasks", { title: (x.ref ? x.ref + ": " : "") + x.comment.slice(0, 80), notes: x.comment, status: "todo", priority: 1, projectId: x.projectId, order: Date.now() }); await save({ taskId: tk.id, status: "work" }); }}>＋☑</button>`}
        <button className="ghost sm danger" title=${t("delete")} onClick=${async () => { if (await dialog.ask(t("deleteConfirm"))) await api.remove("comments", x.id); }}>✕</button>
      </div>
    </div>`;
  }

  // their file for this round: open it, load the comments from it, put our answers back into a copy of it
  function FileBar({ data, actions, project, round, list }) {
    const file = (data.comfiles || []).find(f => f.projectId === project.id && (f.round || 1) === round);
    const [busy, setBusy] = useState(false);
    const name = file?.path.split(/[\\/]/).pop();
    const sheetFile = /\.xls[xm]$/i.test(file?.path || "");
    const fail = e => actions.toast("⚠ " + (e?.message || e));
    const attach = async path => {
      if (!path) return;
      await api.save("comfiles", { ...(file || {}), projectId: project.id, round, path });
      if (/\.xls[xm]$/i.test(path) && (await dialog.ask(t("cmtLoadQ")))) await load(path);
    };
    const pick = async () => attach(await window.pm.pickFile?.(project.folderPath || ""));
    const drop = sdk.useFileDrop(paths => attach(paths[0]));
    const open = (cmd, arg) => api.call(cmd, arg).catch(fail);
    const table = async path => {
      const { bytes } = await sdk.readBinary(path);
      const files = sdk.zip.unzipSync(bytes);
      const found = findTable(files, sdk.zip.strFromU8);
      if (!found) throw new Error(t("cmtNoTable"));
      return { files, found };
    };
    const load = async path => {
      setBusy(true);
      try {
        const { found } = await table(path);
        // rows already here keep our answer; only new ones are added
        const have = new Set(list.map(x => x.comment.trim()));
        let order = Date.now();
        const items = found.items.filter(x => !have.has(x.comment.trim())).map(({ row, ...x }) => ({ ...x, srcRow: row, projectId: project.id, round, status: x.response ? "answered" : "open", order: order++ }));
        if (items.length) await api.upsert("comments", items);
        actions.toast("✓ " + t("cmtLoaded", { n: items.length, s: found.sheet }));
      } catch (e) { fail(e); }
      setBusy(false);
    };
    const writeBack = async () => {
      setBusy(true);
      try {
        const { files, found } = await table(file.path);
        // match by the comment text (their rows may have moved since loading)
        const rowOf = new Map(found.items.map(x => [x.comment.trim(), x.row]));
        const changes = list.filter(x => x.response && rowOf.has(x.comment.trim())).map(x => ({ row: rowOf.get(x.comment.trim()), col: found.cols.response, text: x.response }));
        if (!changes.length) throw new Error(t("cmtNoAnswers"));
        const count = changes.length;
        if (found.added) changes.push({ row: found.header, col: found.cols.response, text: "Response" });
        const out = sdk.zip.zipSync(writeCells(files, found.path, changes, sdk.zip.strFromU8, sdk.zip.strToU8));
        const saved = await sdk.saveBinary(name.replace(/(\.xls[xm])$/i, `_response_R${round}$1`), name.split(".").pop().toLowerCase(), out);
        if (saved) actions.toast("✓ " + t("cmtWritten", { n: count }), { label: t("open"), fn: () => window.pm.openPath(saved) });
      } catch (e) { fail(e); }
      setBusy(false);
    };
    return html`<div ref=${drop} data-drop="1" className="cm-file">
      ${!file && html`<button className="ghost" onClick=${pick}>📎 ${t("cmtAttach")}</button><small className="muted">${t("cmtAttachHint")}</small>`}
      ${file && html`<${sdk.Fragment}>
        <b title=${file.path}>📄 ${name}</b><span className="sp"></span>
        ${sdk.services.officeKind?.(file.path) && html`<button className="sm" onClick=${() => sdk.services.officeEdit(actions, file.path)}>✏ ${t("ofEdit")}</button>`}
        ${window.pm.native && html`<button className="sm" title=${t("cmtOfficeHint")} onClick=${() => open("office_open", { path: file.path })}>✏ ONLYOFFICE</button>`}
        <button className="sm ghost" onClick=${() => window.pm.openPath(file.path)}>${t("open")}</button>
        ${sheetFile && html`<${sdk.Fragment}><button className="sm ghost" disabled=${busy} title=${t("cmtLoadHint")} onClick=${() => load(file.path)}>⤓ ${t("cmtLoad")}</button>
          <button className="sm primary" disabled=${busy} title=${t("cmtWriteHint")} onClick=${writeBack}>💾 ${t("cmtWrite")}</button><//>`}
        <button className="sm ghost" title=${t("cmtOther")} onClick=${pick}>…</button>
        <button className="sm ghost danger" title=${t("cmtDetach")} onClick=${() => api.remove("comfiles", file.id)}>✕</button>
      <//>`}
    </div>`;
  }

  function CommentsTab({ data, actions, project }) {
    const all = useMemo(() => (data.comments || []).filter(x => x.projectId === project.id).sort((a, b) => (a.round || 1) - (b.round || 1) || (a.order || 0) - (b.order || 0)), [data.comments, project.id]);
    const [round, setRound] = useState(() => Math.max(1, ...all.map(x => x.round || 1)));
    const rounds = [...new Set([1, ...all.map(x => x.round || 1), round])].sort((a, b) => a - b);
    const [sf, setSf] = useState("");
    const list = all.filter(x => (x.round || 1) === round && (!sf || (x.status || "open") === sf));
    const paste = async () => {
      let txt = "";
      try { txt = await navigator.clipboard.readText(); } catch { /* blocked */ }
      if (!txt.trim()) txt = (await dialog.askText(t("cmtPasteQ"), "")) || "";
      const items = parse(txt).filter(x => x.comment);
      if (!items.length) return actions.toast("⚠ " + t("cmtNone"));
      if (!(await dialog.ask(t("cmtAddQ", { n: items.length, r: round })))) return;
      let o = Date.now();
      await api.upsert("comments", items.map(x => ({ ...x, projectId: project.id, round, status: "open", order: o++ })));
      actions.toast("✓ " + t("cmtAdded", { n: items.length }));
    };
    const exportX = async () => {
      const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", align: "center", wrap: true }, c = { border: true, wrap: true, valign: "top" };
      const heads = [t("cmtRef"), t("cmtClause"), t("cmtBy"), t("cmtComment"), t("cmtResp"), t("status")];
      const cells = [{ r: 1, c: 1, v: `${project.name} – ${t("cmtTitle")} (${t("cmtRound")} ${round})`, fmt: { bold: true, size: 14 } }, ...heads.map((h, i) => ({ r: 3, c: i + 1, v: h, fmt: H }))];
      all.filter(x => (x.round || 1) === round).forEach((x, i) => [x.ref, x.clause, x.by, x.comment, x.response || "", t("cmt_" + (x.status || "open"))].forEach((v, j) => cells.push({ r: 4 + i, c: j + 1, v, fmt: c })));
      const p = await sdk.xlsx(`${project.name}_${t("cmtFile")}_R${round}`, [{ name: t("cmtTitle"), cols: [10, 14, 14, 60, 60, 14], cells, freeze: [3, 0] }]);
      if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
    };
    const cnt = s => all.filter(x => (x.round || 1) === round && (x.status || "open") === s).length;
    return html`<div className="cp">
      <div className="cp-head">
        <div className="seg">${rounds.map(r => html`<button key=${r} className=${r === round ? "on" : ""} onClick=${() => setRound(r)}>${t("cmtRound")} ${r}</button>`)}
          <button title=${t("cmtNewRound")} onClick=${() => setRound(Math.max(0, ...rounds) + 1)}>＋</button></div>
        <div className="seg"><button className=${!sf ? "on" : ""} onClick=${() => setSf("")}>${t("all")}</button>
          ${ST.map(s => html`<button key=${s} className=${sf === s ? "on" : ""} onClick=${() => setSf(sf === s ? "" : s)}>${t("cmt_" + s)} ${cnt(s) || ""}</button>`)}</div>
        <span className="sp"></span>
        <button className="ghost" onClick=${exportX}>⬇ Export</button>
        <button className="primary" title=${t("cmtPasteHint")} onClick=${paste}>📋 ${t("cmtPaste")}</button>
      </div>
      <${FileBar} data=${data} actions=${actions} project=${project} round=${round} list=${all.filter(x => (x.round || 1) === round)} />
      ${!all.length && html`<div className="empty big"><p>${t("cmtEmpty")}</p></div>`}
      <div className="cm-list">${list.map((x, i) => html`<${Row} key=${x.id} x=${x} i=${i} data=${data} actions=${actions} />`)}</div>
    </div>`;
  }

  return {
    id: "comments",
    order: 34,
    collections: ["comments", "comfiles"],
    i18n: {
      sk: { cmtTab: "Pripomienky", cmtTitle: "Pripomienky DNO / TSO", cmtRound: "Kolo", cmtNewRound: "Nové kolo pripomienok", cmt_open: "otvorené", cmt_work: "rieši sa", cmt_answered: "zodpovedané", cmt_closed: "uzavreté",
        cmtResp: "Naša odpoveď…", cmtTask: "Vytvoriť úlohu", cmtPaste: "Vložiť z Excelu", cmtPasteHint: "Skopíruj v Exceli stĺpce Číslo · Článok · Autor · Pripomienka (Ctrl+C) a klikni sem", cmtPasteQ: "Vlož riadky pripomienok (z Excelu, oddelené tabulátorom):",
        cmtNone: "Žiadne pripomienky v schránke", cmtAddQ: "Pridať {n} pripomienok do kola {r}?", cmtAdded: "Pridané pripomienky: {n}", cmtEmpty: "Skopíruj pripomienky DNO/TSO z ich Excelu a klikni „Vložiť z Excelu“. Ku každej napíšeš odpoveď, môžeš z nej urobiť úlohu a na konci vyexportuješ vyplnený sheet.",
        cmtAttach: "Priložiť súbor s pripomienkami", cmtAttachHint: "alebo ho sem pretiahni (Excel, Word, PDF)", cmtLoad: "Načítať pripomienky", cmtLoadQ: "Načítať pripomienky z tohto Excelu do appky?", cmtLoadHint: "Pridá pripomienky, ktoré tu ešte nie sú", cmtLoaded: "Načítané nové pripomienky: {n} (hárok {s})",
        cmtWrite: "Odpovede do ich súboru", cmtWriteHint: "Uloží kópiu ich Excelu s vyplnenými odpoveďami – formátovanie ostane", cmtWritten: "Zapísané odpovede: {n}", cmtNoAnswers: "Žiadne odpovede, ktoré by sedeli s pripomienkami v súbore", cmtNoTable: "V súbore som nenašiel stĺpec s pripomienkami (hlavička „Comment“ / „Pripomienka“)",
        cmtOfficeHint: "Otvoriť a upraviť v ONLYOFFICE", cmtOther: "Iný súbor", cmtDetach: "Odpojiť súbor (súbor ostane)",
        cmtRef: "Číslo", cmtClause: "Článok / str.", cmtBy: "Autor", cmtComment: "Pripomienka", cmtFile: "pripomienky", cmtMorning: "otvorené pripomienky DNO/TSO: {n}" },
      en: { cmtTab: "Comments", cmtTitle: "DNO / TSO comments", cmtRound: "Round", cmtNewRound: "New round of comments", cmt_open: "open", cmt_work: "in progress", cmt_answered: "answered", cmt_closed: "closed",
        cmtResp: "Our response…", cmtTask: "Create a task", cmtPaste: "Paste from Excel", cmtPasteHint: "Copy the columns No · Clause · Author · Comment in Excel (Ctrl+C) and click here", cmtPasteQ: "Paste the comment rows (from Excel, tab separated):",
        cmtNone: "No comments in the clipboard", cmtAddQ: "Add {n} comments to round {r}?", cmtAdded: "Comments added: {n}", cmtEmpty: "Copy the DNO/TSO comments from their Excel and click “Paste from Excel”. Write a response to each, turn it into a task if needed and export the filled sheet at the end.",
        cmtAttach: "Attach the comment file", cmtAttachHint: "or drop it here (Excel, Word, PDF)", cmtLoad: "Load comments", cmtLoadQ: "Load the comments from this Excel into the app?", cmtLoadHint: "Adds the comments that are not here yet", cmtLoaded: "New comments loaded: {n} (sheet {s})",
        cmtWrite: "Responses into their file", cmtWriteHint: "Saves a copy of their Excel with the responses filled in – formatting stays", cmtWritten: "Responses written: {n}", cmtNoAnswers: "No responses that match the comments in the file", cmtNoTable: "No comment column found in the file (header “Comment”)",
        cmtOfficeHint: "Open and edit in ONLYOFFICE", cmtOther: "Another file", cmtDetach: "Detach the file (the file stays)",
        cmtRef: "No.", cmtClause: "Clause / page", cmtBy: "Author", cmtComment: "Comment", cmtFile: "comments", cmtMorning: "open DNO/TSO comments: {n}" },
    },
    projectTab: { order: 47, more: true, label: (d, p) => { const o = (d.comments || []).filter(x => x.projectId === p.id && ["open", "work"].includes(x.status || "open")).length; return `${t("cmtTab")} ${o || ""}`; }, view: CommentsTab },
    morning: d => { const n = (d.comments || []).filter(x => (x.status || "open") === "open").length; return n ? [t("cmtMorning", { n })] : []; },
    search: (d, q) => (d.comments || []).filter(x => `${x.ref} ${x.comment} ${x.response || ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 15)
      .map(x => ({ key: "cm" + x.id, icon: "💬", title: (x.ref ? x.ref + ": " : "") + x.comment.slice(0, 80), projectId: x.projectId, route: { view: "project", projectId: x.projectId, tab: "comments" } })),
    onProjectDelete: async pid => { await api.where("comments", "projectId", pid); await api.where("comfiles", "projectId", pid); },
    css: `
.cm-file { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 12px; margin-bottom: 10px; border-radius: 10px; border: 1px dashed var(--border); } .cm-file .sp { flex: 1; } .cm-file b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 46ch; }
.cm-list { display: flex; flex-direction: column; gap: 6px; }
.cm-row { display: grid; grid-template-columns: 150px 1fr auto; gap: 10px; padding: 10px; border-radius: 10px; background: var(--card); border: 1px solid var(--border); border-left: 4px solid var(--sc); content-visibility: auto; contain-intrinsic-size: auto 110px; }
.cm-left { display: flex; flex-direction: column; gap: 4px; } .cm-left small { font-size: 11.5px; }
.cm-mid { display: flex; flex-direction: column; gap: 6px; min-width: 0; } .cm-q { margin: 0; white-space: pre-wrap; line-height: 1.45; }
.cm-right { display: flex; flex-direction: column; gap: 4px; }
.cms-open { --sc: #f59e0b; } .cms-work { --sc: #0ea5e9; } .cms-answered { --sc: var(--ok); } .cms-closed { --sc: var(--muted); }
.cms-closed .cm-q { color: var(--muted); }
@media (max-width: 760px) { .cm-row { grid-template-columns: 1fr; } .cm-right { flex-direction: row; } }`,
  };
};
