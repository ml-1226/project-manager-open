// PowerFactory data sheet: every calculation saved to the project (cables, external grid, droop …) with its results
// in one Excel – one sheet per calculation, ready as the input document for the PF model.
export default sdk => {
  const { t, registry } = sdk;

  async function sheet(project, data, actions) {
    const list = (data.presets || []).filter(p => p.projectId === project.id);
    const sheets = [], skipped = [];
    const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF" }, c = { border: true }, num = { border: true, num: "0.000000" };
    for (const p of list) {
      const fn = registry.presetRows[p.kind];
      if (!fn) { skipped.push(p.name); continue; }
      let rows;
      try { rows = fn(p.value || {}); } catch (e) { skipped.push(`${p.name} (${e.message || e})`); continue; }
      const cells = [{ r: 1, c: 1, v: p.name, fmt: { bold: true, size: 14 } }, { r: 2, c: 1, v: `${project.name} · ${t(p.kind === "cable-geo" ? "cable" : p.kind)}`, fmt: { italic: true } },
        ...[t("cbParam"), t("cbValue"), t("cbUnit")].map((h, i) => ({ r: 4, c: i + 1, v: h, fmt: H }))];
      rows.forEach(([l, v, u], i) => {
        const r = 5 + i;
        if (!l && typeof v === "string") cells.push({ r, c: 1, v, fmt: { bold: true } });
        else cells.push({ r, c: 1, v: l, fmt: c }, { r, c: 2, v: typeof v === "number" && Number.isFinite(v) ? v : String(v ?? ""), fmt: typeof v === "number" ? num : c }, { r, c: 3, v: u || "", fmt: c });
      });
      sheets.push({ name: p.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || p.kind, cols: [30, 16, 10], cells });
    }
    if (!sheets.length) return actions.toast("⚠ " + t("pfsNone"));
    // unique sheet names (Excel)
    const seen = {};
    for (const s of sheets) { const b = s.name; let n = 1; while (seen[s.name]) s.name = (b.slice(0, 28) + " " + ++n); seen[s.name] = 1; }
    const p = await sdk.xlsx(`${project.name}_PF_data`, sheets);
    if (p) actions.toast("✓ " + p + (skipped.length ? " · ⚠ " + skipped.join(", ") : ""), { label: t("open"), fn: () => window.pm.openPath(p) });
  }


  return {
    id: "pfsheet",
    order: 80,
    i18n: {
      sk: { pfsLabel: "Podklady pre PowerFactory", pfsHint: "Podklady pre PowerFactory – všetky výpočty projektu s výsledkami v jednom Exceli", pfsNone: "Projekt nemá uložené výpočty (Káble, External Grid, Droop → 📁 → Patrí k projektu)." },
      en: { pfsLabel: "PowerFactory data sheet", pfsHint: "PowerFactory data – all calculations of the project with results in one Excel", pfsNone: "The project has no saved calculations (Cable, External Grid, Droop → 📁 → Belongs to project)." },
    },
    projectExports: [{ order: 20, icon: "⚡", label: "pfsLabel", hint: "pfsHint", run: sheet }],
  };
};
