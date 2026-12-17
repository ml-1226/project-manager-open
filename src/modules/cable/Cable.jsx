// Cable parameters for PowerFactory: R′, X′, C′, zero sequence, neutral and coupling impedance.
import React, { useMemo } from "react";
import Presets from "../../core/Presets.jsx";
import Boxes, { BoxesBar } from "../../core/Boxes.jsx";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { DB, cableCalc } from "./calc.js";
import ToolDocs from "../../core/ToolDocs.jsx";

import Geo, { GeoHead } from "./Geo.jsx";
import { exportSheets } from "../../core/exporter.jsx";

// sources behind both methods (company SharePoint, same path on every colleague's PC)
const SOURCES = [
  // shipped with the program in docs\ next to the exe (not in git / GitHub – the documents are copyrighted);
  // alt = where to look when the program folder has no copy
  { path: "%APPDIR%\\docs\\IEC60228_ENG.pdf", name: "IEC 60228", alt: ["%OneDriveCommercial%\\Projects\\Projects\\00_Internal\\Standards\\General\\Conductors\\IEC60228_ENG.pdf"] },
  { path: "%APPDIR%\\docs\\TechRef_CableSystem.pdf", name: "PF TechRef – Cable System", alt: ["%OneDriveCommercial%\\Projects\\Projects\\00_Internal\\Documents\\PF files\\Help\\TechRef\\TechRef_CableSystem.pdf"] },
  { path: "%APPDIR%\\docs\\Calculation parameter 4 wire system.pdf", name: "DIgSILENT FAQ – 4-wire cables", alt: ["%USERPROFILE%\\Downloads\\Calculation parameter 4 wire system-1.pdf"] },
];

const ROWS = [
  ["basic", [["R", "R′ (phase)", "Ω/km"], ["X", "X′ (phase)", "Ω/km"], ["C", "C′", "µF/km"], ["R0", "R0′ (zero seq.)", "Ω/km"], ["X0", "X0′ (zero seq.)", "Ω/km"]]],
  ["detail", [["Rn", "Rn′ (neutral = Z_NE)", "Ω/km"], ["Xn", "Xn′ (neutral = Z_NE)", "Ω/km"], ["Rpn", "Rpn′ (coupling = Z_earth)", "Ω/km"], ["Xpn", "Xpn′ (coupling = Z_earth)", "Ω/km"]]],
];

export default function Cable({ data, actions }) {
  const [mode, setMode] = usePref("cable-mode", "table");
  const [v, setV] = usePref("cable-in", { material: "Cu", s: 630, R: "", X: "", k: 3, n: "", len: "" });
  const set = o => setV({ ...v, ...o });
  const res = useMemo(() => { try { return cableCalc(v); } catch (e) { return { error: e.message }; } }, [v]);
  const len = Number(v.len) || 0;
  const copy = () => {
    if (res.error) return;
    const lines = ROWS.flatMap(([, rows]) => rows.map(([k, l, u]) => `${l}\t${res[k].toFixed(6)}\t${u}`));
    navigator.clipboard?.writeText(lines.join("\n"));
    actions.toast("✓ " + t("cbCopied"));
  };
  const toExcel = async () => {
    if (res.error) return;
    const head = { bold: true, border: true, bg: "D9E1F2" }, c = { border: true }, n6 = { border: true, num: "0.000000" };
    const cells = [{ r: 0, c: 0, v: `${t("cable")} – ${res.material} ${res.s} mm², k = ${res.k}, n = ${res.nRatio}`, fmt: { bold: true, size: 12 } },
      { r: 2, c: 0, v: t("cbParam"), fmt: head }, { r: 2, c: 1, v: t("cbValue"), fmt: head }, { r: 2, c: 2, v: t("cbUnit"), fmt: head }];
    let r = 3;
    for (const [, rows] of ROWS) for (const [k, l, u] of rows) { cells.push({ r, c: 0, v: l, fmt: c }, { r, c: 1, v: res[k], fmt: n6 }, { r, c: 2, v: u, fmt: c }); r++; }
    const p = await exportSheets(`cable_${res.material}_${res.s}`, { sheets: [{ name: "Cable", cols: [30, 16, 10], cells }] });
    if (p) actions.toast("✓ " + p);
  };
  const docs = <ToolDocs key="docs" id="cable" data={data} actions={actions} defaults={SOURCES} />;
  const head = (
    <div className="page-head"><h1>🔌 {t("cable")}</h1><span className="sp" />
      {mode === "geo" ? <GeoHead data={data} actions={actions} /> : <Presets kind="cable" value={v} onLoad={setV} data={data} actions={actions} />}
      <BoxesBar id={mode === "geo" ? "cable-geo" : "cable"} /></div>
  );
  // calculation methods, switched like the Converter tools
  const modes = (
    <div className="seg conv-tools cb-modes">
      {[["table", "📋", "cbTable"], ["geo", "📐", "cbGeo"]].map(([k, ic, l]) => <button key={k} className={mode === k ? "on" : ""} title={t(l + "Hint")} onClick={() => setMode(k)}>{ic} {t(l)}</button>)}
    </div>
  );
  if (mode === "geo") return <div className="page cable">{head}{modes}<Geo actions={actions}>{docs}</Geo></div>;
  return (
    <div className="page cable">
      {head}{modes}
      <Boxes id="cable" min={340} defaults={{ docs: 3 }}>
        <section key="in" className="panel">
          <h2>{t("cbInputs")}</h2>
          <div className="seg">{["Cu", "Al"].map(m => <button key={m} className={v.material === m ? "on" : ""} onClick={() => set({ material: m, s: DB[m].some(r => r[3] === Number(v.s)) ? v.s : DB[m][DB[m].length - 1][3] })}>{m}</button>)}</div>
          <label>{t("cbSection")}
            <select value={v.s} onChange={e => set({ s: Number(e.target.value) })}>
              {DB[v.material].map(r => <option key={r[3]} value={r[3]}>{r[3]} mm²</option>)}
            </select>
          </label>
          <div className="cb-two">
            <label>R′ [Ω/km]<input inputMode="decimal" value={v.R} placeholder={t("cbFromTable")} onChange={e => set({ R: e.target.value.replace(",", ".") })} /></label>
            <label>X′ [Ω/km]<input inputMode="decimal" value={v.X} placeholder={t("cbFromTable")} onChange={e => set({ X: e.target.value.replace(",", ".") })} /></label>
          </div>
          <small className="muted">{t("cbRXHint")}</small>
          <h3>{t("cbZ0E")}</h3>
          <div className="seg">{[["k", t("cbZ0k")], ["iec", "IEC 60909-2 (32)"]].map(([k, l]) => <button key={k} className={(v.z0mode || "k") === k ? "on" : ""} onClick={() => set({ z0mode: k })}>{l}</button>)}</div>
          {(v.z0mode || "k") === "k" ? (
            <label>k = Z0E/Z1<input inputMode="decimal" value={v.k} onChange={e => set({ k: e.target.value.replace(",", ".") })} /></label>
          ) : <>
            <div className="cb-two">
              <label title={t("cbRLHint")}>rL [mm]<input inputMode="decimal" value={v.rL ?? ""} onChange={e => set({ rL: e.target.value.replace(",", ".") })} /></label>
              <label title={t("cbDHint")}>d [mm]<input inputMode="decimal" value={v.d ?? ""} onChange={e => set({ d: e.target.value.replace(",", ".") })} /></label>
            </div>
            <div className="cb-two">
              <label title={t("cbRsmHint")}>rsm [mm]<input inputMode="decimal" value={v.rsm ?? ""} onChange={e => set({ rsm: e.target.value.replace(",", ".") })} /></label>
              <label title={t("cbRsHint")}>RS [Ω/km]<input inputMode="decimal" value={v.Rs ?? ""} onChange={e => set({ Rs: e.target.value.replace(",", ".") })} /></label>
            </div>
            <div className="cb-two">
              <label>{t("cbRhoE")} [Ω·m]<input inputMode="decimal" value={v.rhoE ?? 100} onChange={e => set({ rhoE: e.target.value.replace(",", ".") })} /></label>
              <label>f [Hz]<input inputMode="decimal" value={v.f ?? 50} onChange={e => set({ f: e.target.value.replace(",", ".") })} /></label>
            </div>
            <small className="muted">{t("cbIecHint")}</small>
          </>}
          <h3>{t("cbNeutral")}</h3>
          <div className="seg">{[["ratio", t("cbNRatio")], ["z0n", "Z0N/Z1"]].map(([k, l]) => <button key={k} className={(v.nmode || "ratio") === k ? "on" : ""} onClick={() => set({ nmode: k })}>{l}</button>)}</div>
          {(v.nmode || "ratio") === "ratio"
            ? <><label>{t("cbN")}<input inputMode="decimal" value={v.n} placeholder={t("cbAuto")} onChange={e => set({ n: e.target.value.replace(",", ".") })} /></label><small className="muted">{t("cbNHint")}</small></>
            : <><label>Z0N/Z1<input inputMode="decimal" value={v.kN ?? 4} onChange={e => set({ kN: e.target.value.replace(",", ".") })} /></label><small className="muted">{t("cbKNHint")}</small></>}
          <label>{t("cbLen")}<input inputMode="decimal" value={v.len} placeholder="km" onChange={e => set({ len: e.target.value.replace(",", ".") })} /></label>
        </section>
        <section key="out" className="panel">
          <h2>{t("cbResult")}</h2>
          {res.error ? <p className="warn-note">⚠ {res.error}</p> : <>
            <div className="cb-id">
              <b>{res.material} {res.s} mm²</b>
              <span className="chip">Z0E/Z1 = {res.k}</span><span className="chip">Z0N/Z1 = {Math.round(res.kN * 100) / 100}</span>
              {res.delta && <span className="chip" title={t("cbDelta")}>δ = {Math.round(res.delta)} m</span>}
              <span className={"chip " + (res.match ? "ok" : "warn")}>{res.match ? "✓ Z0 = Z1 + 3·Zpn" : "✗ Z0 check"}</span>
            </div>
            {!res.fromTable && <small className="muted">{t("cbNearest")}</small>}
            {res.interpolated && <small className="warn">⚠ {t("cbInterp")}</small>}
            {ROWS.map(([g, rows]) => (
              <table key={g} className="cb-table">
                <caption>{t("cb_" + g)}</caption>
                <tbody>
                  {rows.map(([k, l, u]) => (
                    <tr key={k}><td>{l}</td><td className="num">{res[k].toFixed(6)}</td><td className="muted">{u}</td>
                      {len > 0 && <td className="num muted">{(res[k] * len).toFixed(5)} {u.replace("/km", "")}</td>}</tr>
                  ))}
                </tbody>
              </table>
            ))}
            <div className="inline"><button onClick={copy}>⧉ {t("cbCopy")}</button><button onClick={toExcel}>⬇ Export</button></div>
          </>}
        </section>
        {docs}
      </Boxes>
    </div>
  );
}
