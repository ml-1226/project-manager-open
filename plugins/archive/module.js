// Archive a finished project: everything that belongs to it (records of every module + note texts) into one zip file,
// then the project is closed and hidden. "Restore archive" brings a zip back.
export default sdk => {
  const { html, t, api, registry, zip, dialog } = sdk;

  const collect = async (pid, data) => {
    const out = { kind: "pm-project-archive", version: 1, at: new Date().toISOString(), project: data.projects.find(p => p.id === pid), records: {}, files: {} };
    for (const c of registry.collections) {
      if (["projects", "trash", "history"].includes(c)) continue;
      const l = (data[c] || []).filter(r => r.projectId === pid || (r.projectIds || []).includes(pid));
      if (l.length) out.records[c] = l;
    }
    for (const n of out.records.notes || []) out.files[`notes/${n.id}.md`] = await api.readFile("notes", n.id, "md").catch(() => "");
    return out;
  };

  async function archive(project, data, actions) {
    const a = await collect(project.id, data);
    const n = Object.values(a.records).reduce((s, l) => s + l.length, 0);
    if (!(await dialog.ask(t("arQ", { p: project.name, n })))) return;
    const files = { "project.json": zip.strToU8(JSON.stringify(a, null, 1)) };
    for (const [k, v] of Object.entries(a.files)) files[k] = zip.strToU8(v || "");
    const p = await sdk.saveBinary(`${project.name}_archive_${new Date().toISOString().slice(0, 10)}`, "zip", zip.zipSync(files, { level: 6 }));
    if (!p) return;
    await api.save("projects", { id: project.id, status: "done", archived: p });
    actions.toast("📦 " + t("arDone", { n }), { label: t("open"), fn: () => window.pm.call("reveal_path", { p }) });
  }

  async function restore(actions) {
    const f = await window.pm.pickFile?.("");
    if (!f) return;
    try {
      const { bytes } = await sdk.readBinary(f);
      const files = zip.unzipSync(bytes);
      const a = JSON.parse(zip.strFromU8(files["project.json"]));
      if (a.kind !== "pm-project-archive") throw new Error("not a project archive");
      await api.save("projects", { ...a.project, status: "active", archived: "" });
      for (const [c, l] of Object.entries(a.records)) await api.upsert(c, l);
      for (const [k, v] of Object.entries(files)) { const m = k.match(/^notes\/(.+)\.md$/); if (m) await api.writeFile("notes", m[1], "md", zip.strFromU8(v)); }
      await actions.refresh();
      actions.toast("✓ " + t("arRestored", { p: a.project.name }));
      actions.go({ view: "project", projectId: a.project.id });
    } catch (e) { actions.toast("⚠ " + (e.message || e)); }
  }

  const Btn = ({ project, data, actions }) => project.status === "done" && !project.archived
    ? html`<button className="ghost" title=${t("arHint")} onClick=${() => archive(project, data, actions)}>📦</button>` : null;

  return {
    id: "archive",
    order: 90,
    i18n: {
      sk: { arHint: "Archivovať projekt do zipu (všetky záznamy a poznámky)", arQ: "Archivovať „{p}“? Všetkých {n} záznamov projektu sa uloží do jedného zipu; projekt zostane uzavretý v aplikácii.", arDone: "Projekt archivovaný ({n} záznamov)", arRestore: "Obnoviť projekt z archívu", arRestored: "Projekt obnovený: {p}" },
      en: { arHint: "Archive the project to a zip (all records and notes)", arQ: "Archive “{p}”? All {n} records of the project go into one zip; the project stays closed in the app.", arDone: "Project archived ({n} records)", arRestore: "Restore a project from an archive", arRestored: "Project restored: {p}" },
    },
    projectHeader: [{ order: 9, view: Btn }],
    commands: a => [{ id: "ar-restore", icon: "📦", label: t("arRestore"), keys: "archive archív restore obnoviť zip project", run: () => restore(a) }],
  };
};
