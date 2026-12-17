// Word report from your template: a .docx with {placeholders} filled for the project. Write the placeholders as plain
// text in Word: {project} {client} {grid} {framework} {phase} {today} {name} {hours} {budget} – and lists that repeat
// a paragraph: {#milestones}{title} – {date}{/milestones}, {#tasks}{title} ({due}){/tasks}, {#compliance}{code} {title}: {status}{/compliance},
// {#comments}{ref} {comment} → {response}{/comments}, {#rfi}{question}{/rfi}.
export default sdk => {
  const { html, t, zip, api, util } = sdk;
  const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const fd = iso => (iso ? new Date(iso + "T12:00").toLocaleDateString(sdk.loc()) : "");

  const values = (p, data) => {
    const hrs = sdk.services.projectHours?.(data, p.id);
    return {
      project: p.name, client: p.client || "", grid: p.grid || "", framework: p.framework || "", phase: p.phase || "", description: p.description || "",
      today: new Date().toLocaleDateString(sdk.loc()), name: data.settings?.userName || "", hours: hrs ? Math.round(hrs.scope * 10) / 10 : "", budget: p.hoursBudget || "",
      lists: {
        milestones: (p.milestones || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(m => ({ title: m.title, date: fd(m.date), state: m.submitted ? "✓ " + fd(m.submitted) : m.done ? "✓" : "" })),
        tasks: (data.tasks || []).filter(x => x.projectId === p.id && x.status !== "done").map(x => ({ title: x.title, due: fd(x.due), status: t("s_" + x.status) })),
        compliance: (data.compliance || []).filter(x => x.projectId === p.id).map(x => ({ code: x.code || "", title: x.title || "", ref: x.ref || "", status: t("cs_" + (x.status || "open")), note: x.note || "" })),
        comments: (data.comments || []).filter(x => x.projectId === p.id).map(x => ({ ref: x.ref || "", comment: x.comment, response: x.response || "", status: t("cmt_" + (x.status || "open")) })),
        rfi: (data.rfi || []).filter(x => x.projectId === p.id && x.status !== "answered").map(x => ({ question: x.question, to: x.to || "", asked: fd(x.asked) })),
      },
    };
  };

  // Word splits typed text into many runs – a paragraph that contains "{" gets its text joined into its first run
  const fillXml = (xml, v) => xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, para => {
    const texts = [...para.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => m[1]);
    const full = texts.join("");
    if (!full.includes("{")) return para;
    const one = txt => {
      let first = true;
      return para.replace(/<w:t(\s[^>]*)?>[\s\S]*?<\/w:t>/g, () => (first ? ((first = false), `<w:t xml:space="preserve">${txt}</w:t>`) : "<w:t></w:t>"));
    };
    const plain = s => s.replace(/\{(\w+)\}/g, (m, k) => (k in v && typeof v[k] !== "object" ? esc(v[k]) : m));
    const loop = full.match(/^([\s\S]*?)\{#(\w+)\}([\s\S]*?)\{\/\2\}([\s\S]*)$/);
    if (loop) {
      const items = v.lists[loop[2]] || [];
      return items.map(it => one(plain(loop[1]) + loop[3].replace(/\{(\w+)\}/g, (m, k) => (k in it ? esc(it[k]) : m)) + plain(loop[4]))).join("");
    }
    return one(plain(full));
  });

  async function make(project, data, actions) {
    const file = data.settings?.docreportTpl || (await window.pm.pickFile?.(""));
    if (!file) return;
    if (!/\.docx$/i.test(file)) return actions.toast("⚠ " + t("drOnlyDocx"));
    try {
      const { bytes } = await sdk.readBinary(file);
      const files = zip.unzipSync(bytes);
      const v = values(project, data);
      for (const k of Object.keys(files)) if (/^word\/(document|header\d*|footer\d*)\.xml$/.test(k)) files[k] = zip.strToU8(fillXml(zip.strFromU8(files[k]), v));
      const p = await sdk.saveBinary(`${project.name}_${t("drFile")}_${util.todayIso()}`, "docx", zip.zipSync(files));
      if (p) {
        if (!data.settings?.docreportTpl) await window.pm.saveSettings({ docreportTpl: file });
        actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
      }
    } catch (e) { actions.toast("⚠ " + (e.message || e)); }
  }


  function Settings({ data }) {
    const f = data.settings?.docreportTpl;
    return html`<section className="panel"><h2>📄 ${t("drTitle")}</h2>
      <p className="muted" style=${{ margin: 0 }}>${t("drHelp")}</p>
      <div className="inline"><code className="path">${f || "—"}</code>
        <button onClick=${async () => { const p = await window.pm.pickFile?.(f || ""); if (p) await window.pm.saveSettings({ docreportTpl: p }); }}>${t("change")}</button>
        ${f && html`<button className="ghost" onClick=${() => window.pm.saveSettings({ docreportTpl: "" })}>✕</button>`}</div>
      <pre className="dr-help">{project} {client} {grid} {framework} {phase} {today} {name} {hours} {budget}
{#milestones}{title} – {date} {state}{/milestones}
{#tasks}{title} ({due}) {status}{/tasks}
{#compliance}{code} {title}: {status} – {note}{/compliance}
{#comments}{ref}: {comment} → {response}{/comments}
{#rfi}{question} ({to}, {asked}){/rfi}</pre>
    </section>`;
  }

  return {
    id: "docreport",
    order: 81,
    i18n: {
      sk: { drTitle: "Report do Wordu", drHint: "Report do Wordu z tvojej šablóny (.docx s {premennými})", drHelp: "Šablóna .docx s premennými v texte. Zoznamy: celý odsek medzi {#zoznam} a {/zoznam} sa zopakuje pre každú položku.", drOnlyDocx: "Šablóna musí byť .docx", drFile: "report" },
      en: { drTitle: "Word report", drHint: "Word report from your template (.docx with {placeholders})", drHelp: "A .docx template with placeholders in the text. Lists: the whole paragraph between {#list} and {/list} repeats for every item.", drOnlyDocx: "The template must be a .docx", drFile: "report" },
    },
    projectExports: [{ order: 30, icon: "📄", label: "drTitle", hint: "drHint", run: make }],
    settings: [{ order: 15, view: Settings }],
    css: `.dr-help { font-size: 11.5px; background: var(--card-2); padding: 8px 10px; border-radius: 8px; white-space: pre-wrap; margin: 0; }`,
  };
};
