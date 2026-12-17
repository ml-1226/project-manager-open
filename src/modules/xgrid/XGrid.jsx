// PF External Grid calculator: DNO data (Ik, X/R for 3ph and 1ph faults, c) → values for the ElmXnet dialog
// and the equivalent impedances (for a voltage source). Cases as columns, editable names; Excel / copy.
import React, { useMemo } from "react";
import Presets from "../../core/Presets.jsx";
import Boxes, { BoxesBar } from "../../core/Boxes.jsx";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { DEF, calc } from "./calc.js";
import { exportSheets } from "../../core/exporter.jsx";
import { ask } from "../../core/dialog.jsx";

const fx = (v, d = 4) => (Number.isFinite(v) ? (Math.abs(v) >= 1000 ? v.toFixed(1) : v.toFixed(d)) : "—");
const PF = [["Sk", "Sk'' [MVA]", 2], ["Ik3", "Ik'' [kA]", 3], ["c", "c-factor", 2], ["RX", "R/X", 4], ["XR", "X/R", 3], ["z2", "Z2/Z1", 3], ["X0X1", "X0/X1", 4], ["R0X0", "R0/X0", 4]];
const IMP = [["Zk", "Zk = c·U²/Sk [Ω]"], ["R1", "R1 [Ω]"], ["X1", "X1 [Ω]"], ["R2", "R2 [Ω]"], ["X2", "X2 [Ω]"], ["R0", "R0 [Ω]"], ["X0", "X0 [Ω]"]];

export default function XGrid({ data, actions }) {
  const [g0, setG] = usePref("xgrid", DEF);
  const g = useMemo(() => ({ ...DEF, ...g0 }), [g0]); // older saved inputs may miss newer fields
  const set = o => setG({ ...g, ...o });
  const setC = (i, o) => set({ cases: g.cases.map((c, k) => (k === i ? { ...c, ...o } : c)) });
  const res = g.cases.map(c => calc(g, c));
  const num = (i, k, ph) => <input inputMode="decimal" value={g.cases[i][k]} placeholder={ph} onChange={e => setC(i, { [k]: e.target.value.replace(",", ".") })} />;
  const IN = [
    ...(g.input === "sk" ? [["Sk", "Sk'' (3ph) [MVA]"]] : [["Ik3", "Ik'' 3ph [kA]"]]),
    ["XR3", "X/R (3ph)"], ["Ik1", "Ik'' 1ph [kA]"], ["XR1", "X/R (1ph)" + (g.method === "exact" ? "" : " *")], ["c", "c-factor"],
  ];
  const rowsTxt = () => [["", ...g.cases.map(c => c.name)], ...PF.map(([k, l]) => [l, ...res.map(r => r[k])]), ...IMP.map(([k, l]) => [l, ...res.map(r => r[k])])];
  const copy = () => { navigator.clipboard?.writeText(rowsTxt().map(r => r.map(v => (typeof v === "number" ? v.toString().replace(".", ",") : v)).join("\t")).join("\n")); actions.toast("✓ " + t("cbCopied")); };
  const toExcel = async () => {
    const head = { bold: true, border: true, bg: "D9E1F2", align: "center" }, b = { border: true }, nm = { border: true, num: "0.0000" };
    const L = i => String.fromCharCode(67 + i); // column letter for case i (C, D, …)
    const cells = [{ r: 0, c: 1, v: `PF External Grid${g.name ? " – " + g.name : ""}`, fmt: { bold: true, size: 12 } },
      { r: 2, c: 1, v: "U [kV]", fmt: head }, { r: 2, c: 2, v: Number(g.U), fmt: b }, { r: 3, c: 1, v: "R0/X0 coef.", fmt: head }, { r: 3, c: 2, v: Number(g.coef), fmt: b },
      { r: 4, c: 1, v: "Z2/Z1", fmt: head }, { r: 4, c: 2, v: Number(g.z2z1), fmt: b },
      { r: 6, c: 1, v: "DNO data", fmt: head }];
    const inRows = [["Ik3", "Ik'' 3ph [kA]"], ["XR3", "X/R (3ph)"], ["Ik1", "Ik'' 1ph [kA]"], ["XR1", "X/R (1ph)"], ["c", "c-factor"]];
    g.cases.forEach((c, i) => {
      cells.push({ r: 6, c: 2 + i, v: c.name, fmt: head });
      inRows.forEach(([k], j) => cells.push({ r: 7 + j, c: 2 + i, v: k === "Ik3" ? res[i].Ik3 : Number(c[k]), fmt: nm }));
    });
    inRows.forEach(([, l], j) => cells.push({ r: 7 + j, c: 1, v: l, fmt: b }));
    // rows (Excel 1-based): Ik3 8, XR3 9, Ik1 10, XR1 11, c 12
    const out = [
      ["Sk'' [MVA]", x => `=$C$3*SQRT(3)*${x}8`, "Sk"], ["R/X", x => `=1/${x}9`, "RX"], ["Z2/Z1", () => "=$C$5", "z2"],
      ...(g.method === "exact"
        ? [["X0/X1", x => `=${x}26/${x}21`, "X0X1"], ["R0/X0", x => `=${x}25/${x}26`, "R0X0"]]
        : [["X0/X1", x => `=3*${x}8/${x}10-2`, "X0X1"], ["R0/X0", x => `=$C$4/${x}9`, "R0X0"]]),
      ["Zk [Ω]", x => `=${x}12*$C$3^2/${x}15`, "Zk"],
      ["X1 [Ω]", x => `=${x}20/SQRT(1+1/${x}9^2)`, "X1"], ["R1 [Ω]", x => `=${x}21/${x}9`, "R1"],
      ["X2 [Ω]", x => `=$C$5*${x}21`, "X2"], ["R2 [Ω]", x => `=$C$5*${x}22`, "R2"],
      ...(g.method === "exact"
        ? [["R0 [Ω]", x => `=(SQRT(3)*${x}12*$C$3/${x}10)/SQRT(1+1/${x}11^2)/${x}11-2*${x}22`, "R0"], ["X0 [Ω]", x => `=(SQRT(3)*${x}12*$C$3/${x}10)/SQRT(1+1/${x}11^2)-2*${x}21`, "X0"]]
        : [["R0 [Ω]", x => `=${x}19*${x}26`, "R0"], ["X0 [Ω]", x => `=${x}18*${x}21`, "X0"]]),
    ];
    // out rows start at Excel row 15 → Sk 15, R/X 16, Z2/Z1 17, X0/X1 18, R0/X0 19, Zk 20, X1 21, R1 22, X2 23, R2 24, R0 25, X0 26
    cells.push({ r: 13, c: 1, v: "PowerFactory / impedances", fmt: head });
    g.cases.forEach((c, i) => cells.push({ r: 13, c: 2 + i, v: c.name, fmt: head }));
    out.forEach(([l, f, k], j) => {
      cells.push({ r: 14 + j, c: 1, v: l, fmt: b });
      g.cases.forEach((_, i) => cells.push({ r: 14 + j, c: 2 + i, f: f(L(i)), v: res[i][k], fmt: nm }));
    });
    cells.push({ r: 28, c: 1, v: g.method === "exact" ? t("xgExact") : t("xgSheet"), fmt: { italic: true } });
    const p = await exportSheets(`PF_external_grid${g.name ? "_" + g.name : ""}`, { sheets: [{ name: "External Grid", cols: [2, 26, ...g.cases.map(() => 14)], cells }] });
    if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
  };
  return (
    <div className="page xg">
      <div className="page-head">
        <h1>🔋 {t("xgrid")}</h1>
        <input value={g.name} placeholder={t("xgName")} onChange={e => set({ name: e.target.value })} />
        <span className="sp" />
        <Presets kind="xgrid" value={g} onLoad={x => setG({ ...DEF, ...x })} data={data} actions={actions} />
        <BoxesBar id="xgrid" />
        <button onClick={copy}>⧉ {t("cbCopy")}</button>
        <button onClick={toExcel}>⬇ Export</button>
        <button className="ghost" onClick={async () => await ask(t("xgReset")) && setG(DEF)}>↺</button>
      </div>
      <Boxes id="xgrid" min={420}>
        <section key="dno" className="panel">
          <h2>{t("xgDno")}</h2>
          <div className="xg-common">
            <label>U [kV]<input inputMode="decimal" value={g.U} onChange={e => set({ U: e.target.value.replace(",", ".") })} /></label>
            <label>{t("xgInput")}<div className="seg">{[["ik", "Ik''"], ["sk", "Sk''"]].map(([k, l]) => <button key={k} className={g.input === k ? "on" : ""} onClick={() => set({ input: k })}>{l}</button>)}</div></label>
            <label>Z2/Z1<input inputMode="decimal" value={g.z2z1} onChange={e => set({ z2z1: e.target.value.replace(",", ".") })} /></label>
          </div>
          <label>{t("xgMethod")}<div className="seg">{[["sheet", t("xgMSheet")], ["exact", t("xgMExact")]].map(([k, l]) => <button key={k} className={g.method === k ? "on" : ""} onClick={() => set({ method: k })}>{l}</button>)}</div></label>
          {g.method === "sheet" && <label className="xg-coef">R0/X0 coef.<input inputMode="decimal" value={g.coef} onChange={e => set({ coef: e.target.value.replace(",", ".") })} /></label>}
          <small className="muted">{g.method === "exact" ? t("xgExact") : t("xgSheet")}</small>
          <table className="cb-table xg-in">
            <thead><tr><th />{g.cases.map((c, i) => <th key={i}><input className="xg-cn" value={c.name} onChange={e => setC(i, { name: e.target.value })} />
              {g.cases.length > 1 && <button className="ghost sm" onClick={() => set({ cases: g.cases.filter((_, k) => k !== i) })}>✕</button>}</th>)}
              <th><button className="ghost sm" title={t("xgAddCase")} onClick={() => set({ cases: [...g.cases, { ...g.cases[g.cases.length - 1], name: t("xgCase") + " " + (g.cases.length + 1) }] })}>＋</button></th></tr></thead>
            <tbody>{IN.map(([k, l]) => <tr key={k}><td>{l}</td>{g.cases.map((_, i) => <td key={i}>{num(i, k)}</td>)}<td /></tr>)}</tbody>
          </table>
        </section>
        <section key="pf" className="panel">
          <h2>{t("xgPF")}</h2>
          <table className="cb-table">
            <thead><tr><th>{t("cbParam")}</th>{g.cases.map((c, i) => <th key={i} className="num">{c.name}</th>)}</tr></thead>
            <tbody>
              {PF.map(([k, l, d]) => <tr key={k}><td>{l}</td>{res.map((r, i) => <td key={i} className="num">{fx(r[k], d)}</td>)}</tr>)}
            </tbody>
          </table>
          <h2 className="h2-gap">{t("xgImp")}</h2>
          <table className="cb-table">
            <tbody>{IMP.map(([k, l]) => <tr key={k}><td>{l}</td>{res.map((r, i) => <td key={i} className="num">{fx(r[k])}</td>)}</tr>)}</tbody>
          </table>
          {res.some(r => r.warn.length) && <p className="warn-note">⚠ {[...new Set(res.flatMap(r => r.warn))].map(w => t("xgW_" + w)).join(" ")}</p>}
          <small className="muted">{t("xgPfHint")}</small>
        </section>
      </Boxes>
    </div>
  );
}
