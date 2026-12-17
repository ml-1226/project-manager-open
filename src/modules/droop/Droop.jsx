// Droop / LFSM calculator: expected response for frequency steps, tolerance band, real droop from measurement.
import React, { useMemo, useRef } from "react";
import Presets from "../../core/Presets.jsx";
import Boxes, { BoxesBar } from "../../core/Boxes.jsx";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { DEF, step } from "./calc.js";
import DroopChart from "./Chart.jsx";
import { exportSheets } from "../../core/exporter.jsx";
import { usePref as usePrefPt } from "../../core/ui.jsx";
import { RefLinesEditor } from "../../core/RefLines.jsx";
import { ask } from "../../core/dialog.jsx";

const f3 = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : "—");
const PRESETS = { lfsmo: { dbH: 50.2, dbL: "" }, lfsmu: { dbH: "", dbL: 49.8 }, fsm: { dbH: 50.2, dbL: 49.8 } };

export default function Droop({ data, actions }) {
  const [c0, setC] = usePref("droop", DEF);
  const c = useMemo(() => ({ ...DEF, ...c0 }), [c0]); // older saved inputs may miss newer fields
  const [ptLabels, setPtLabels] = usePrefPt("droop-ptlabels", false);
  const set = o => setC({ ...c, ...o });
  const setS = (i, o) => set({ steps: c.steps.map((s, k) => (k === i ? { ...s, ...o } : s)) });
  const rows = useMemo(() => c.steps.map(s => step(c, s)), [c]);
  const svg = useRef();
  const inp = (k, l, ph) => <label>{l}<input inputMode="decimal" value={c[k]} placeholder={ph} onChange={e => set({ [k]: e.target.value.replace(",", ".") })} /></label>;
  const seg = (k, opts) => <div className="seg">{opts.map(([v, l]) => <button key={v} className={c[k] === v ? "on" : ""} onClick={() => set({ [k]: v })}>{l}</button>)}</div>;

  const toExcel = async () => {
    const pOf = key => Number(c[key] === "pset" ? c.Pset : c.Pmax);
    const head = { bold: true, border: true, bg: "D9E1F2", align: "center", wrap: true }, b = { border: true }, nm = { border: true, num: "0.0000" }, inF = { border: true, bg: "FFF2CC" };
    const inputs = [["fn [Hz]", c.fn], ["f deadband high [Hz]", c.dbH], ["f deadband low [Hz]", c.dbL], ["droop s [%]", c.s], ["Pmax [MW]", c.Pmax], ["P setpoint [MW]", c.Pset],
      [`P base [MW] (${c.base === "pset" ? "P setpoint" : "Pmax"})`, null, c.base === "pset" ? "=C8" : "=C7", pOf("base")], ["tolerance [%]", c.tol],
      [`tolerance [MW] (of ${c.tolBase === "pset" ? "P setpoint" : "Pmax"})`, null, `=C10/100*${c.tolBase === "pset" ? "C8" : "C7"}`, (Number(c.tol) / 100) * pOf("tolBase")], ["Pmin limit [MW]", c.Pmin]];
    const cells = [{ r: 0, c: 1, v: `Droop / LFSM${c.name ? " – " + c.name : ""}`, fmt: { bold: true, size: 12 } }];
    inputs.forEach(([l, v, f, shown], i) => { cells.push({ r: 2 + i, c: 1, v: l, fmt: b }); cells.push(f ? { r: 2 + i, c: 2, f, v: shown, fmt: nm } : { r: 2 + i, c: 2, v: v === "" ? "" : Number(v), fmt: inF }); });
    // Excel rows: fn 3, dbH 4, dbL 5, s 6, Pmax 7, Pset 8, Pbase 9, tol% 10, tolMW 11, Pmin 12
    const H = ["f [Hz]", "Δf [Hz]", "Δf/fn [pu]", "ΔP exp [pu]", "ΔP exp [MW]", "P exp [MW]", "Y1 limit [MW]", "Y2 limit [MW]", "P meas [MW]", "ΔP real [MW]", "ΔP real [%]", "s real [%]", "Result"];
    H.forEach((h, k) => cells.push({ r: 13, c: 1 + k, v: h, fmt: head }));
    const lim = x => {
      let e = x;
      if (c.limit) { e = `MIN($C$7,${e})`; if (c.Pmin !== "") e = `MAX($C$12,${e})`; }
      return e;
    };
    rows.forEach((r, i) => {
      const R = 15 + i, rr = 14 + i;
      const F = [
        [null, r.f], [`=IF(AND($C$4<>"",B${R}>$C$4),B${R}-$C$4,IF(AND($C$5<>"",B${R}<$C$5),B${R}-$C$5,0))`, r.df], [`=C${R}/$C$3`, r.dfpu], [`=-D${R}/($C$6/100)`, r.dPpu],
        [`=E${R}*$C$9`, r.dPraw], [`=${lim(`$C$8+F${R}`)}`, r.P], [`=G${R}+$C$11`, r.Y1], [`=G${R}-$C$11`, r.Y2], [null, r.Pm ?? ""],
        [`=IF(J${R}="","",J${R}-$C$8)`, r.dPr], [`=IF(J${R}="","",K${R}/$C$9*100)`, r.dPrpct], [`=IF(OR(J${R}="",K${R}=0,D${R}=0),"",-D${R}/(K${R}/$C$9)*100)`, r.sReal],
        [`=IF(J${R}="","",IF(ABS(J${R}-G${R})<=$C$11,"OK","FAIL"))`, r.ok === undefined ? "" : r.ok ? "OK" : "FAIL"],
      ];
      F.forEach(([f, v], k) => cells.push(f ? { r: rr, c: 1 + k, f, v: typeof v === "string" || Number.isFinite(v) ? v : undefined, fmt: nm } : { r: rr, c: 1 + k, v: Number.isFinite(v) ? v : "", fmt: k === 8 ? { ...inF, num: "0.0000" } : nm }));
    });
    const p = await exportSheets(`droop${c.name ? "_" + c.name : ""}`, { sheets: [{ name: "Droop", cols: [2, 30, ...H.slice(1).map(() => 12)], cells, freeze: [14, 0] }] });
    if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
  };
  const copyPng = async () => {
    const s = new XMLSerializer().serializeToString(svg.current);
    const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
    await img.decode();
    const cv = document.createElement("canvas"); cv.width = 760 * 2; cv.height = 430 * 2;
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    cv.toBlob(async bl => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": bl })]); actions.toast("✓ PNG"); } catch { actions.toast("⚠ clipboard"); } });
  };
  return (
    <div className="page droop">
      <div className="page-head">
        <h1>〰 {t("droop")}</h1>
        <input value={c.name} placeholder={t("xgName")} onChange={e => set({ name: e.target.value })} />
        <span className="sp" />
        <Presets kind="droop" value={c} onLoad={x => setC({ ...DEF, ...x })} data={data} actions={actions} />
        <BoxesBar id="droop" />
        <button onClick={copyPng}>⧉ PNG</button>
        <button onClick={toExcel}>⬇ Export</button>
        <button className="ghost" onClick={async () => await ask(t("xgReset")) && setC(DEF)}>↺</button>
      </div>
      <Boxes id="droop" min={360} defaults={{ chart: 2, steps: 3 }}>
        <section key="setup" className="panel dr-setup">
          <h2>{t("drSetup")}</h2>
          <label>{t("drPreset")}<div className="seg">{[["lfsmo", "LFSM-O"], ["lfsmu", "LFSM-U"], ["fsm", "FSM"]].map(([k, l]) => <button key={k} onClick={() => set(PRESETS[k])}>{l}</button>)}</div></label>
          <div className="cb-two">{inp("fn", "fn [Hz]")}{inp("s", t("drS"))}{inp("dbH", t("drDbH"), "—")}{inp("dbL", t("drDbL"), "—")}</div>
          <div className="cb-two">{inp("Pmax", t("drPmax"))}{inp("Pset", t("drPset"))}</div>
          <label>{t("drBase")}{seg("base", [["pmax", "Pmax"], ["pset", "P setpoint"]])}</label>
          <small className="muted">{t("drBaseHint")}</small>
          <div className="cb-two">{inp("tol", t("drTol"))}<label>{t("drTolBase")}{seg("tolBase", [["pmax", "Pmax"], ["pset", "P setpoint"]])}</label></div>
          <label className="check"><input type="checkbox" checked={!!c.limit} onChange={e => set({ limit: e.target.checked })} /> {t("drLimit")}</label>
          {c.limit && inp("Pmin", t("drPmin"), "—")}
        </section>
        <section key="chart" className="panel dr-chart">
          <label className="check dr-lbl"><input type="checkbox" checked={!!ptLabels} onChange={e => setPtLabels(e.target.checked)} /> {t("drPtLabels")}</label>
          <DroopChart ref={svg} c={c} rows={rows} labels={!!ptLabels} refs={c.refs || []} />
          <RefLinesEditor refs={c.refs || []} onChange={refs => set({ refs })} /></section>
      <section key="steps" className="panel">
        <h2>{t("drSteps")}<span className="sp" /><button className="ghost sm" onClick={() => set({ steps: [...c.steps, { f: "", Pm: "" }] })}>＋ {t("drAddStep")}</button></h2>
        <div className="dr-tablewrap"><table className="cb-table dr-table">
          <thead><tr><th>f [Hz]</th><th>Δf [Hz]</th><th>ΔP exp [pu]</th><th>ΔP exp [MW]</th><th>ΔP exp [%]</th><th>P exp [MW]</th><th>Y1 / Y2 [MW]</th><th>{t("drPm")}</th><th>ΔP real [MW]</th><th>ΔP real [%]</th><th>s real [%]</th><th /><th /></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>
            <td><input inputMode="decimal" value={c.steps[i].f} onChange={e => setS(i, { f: e.target.value.replace(",", ".") })} /></td>
            <td className="num">{f3(r.df)}</td><td className="num">{f3(r.dPpu, 4)}</td><td className="num">{f3(r.dP)}{r.limited ? " ⤓" : ""}</td><td className="num">{f3(r.dPpct, 2)}</td>
            <td className="num"><b>{f3(r.P)}</b></td><td className="num">{f3(r.Y1)} / {f3(r.Y2)}</td>
            <td><input inputMode="decimal" value={c.steps[i].Pm} placeholder="—" onChange={e => setS(i, { Pm: e.target.value.replace(",", ".") })} /></td>
            <td className="num">{f3(r.dPr)}</td><td className="num">{f3(r.dPrpct, 2)}</td><td className="num">{f3(r.sReal, 2)}</td>
            <td>{r.ok === undefined ? "" : r.ok ? <span className="badge ok">OK</span> : <span className="badge late">FAIL</span>}</td>
            <td><button className="ghost sm" onClick={() => set({ steps: c.steps.filter((_, k) => k !== i) })}>✕</button></td>
          </tr>)}</tbody>
        </table></div>
        <small className="muted">{t("drFormula")}</small>
      </section>
      </Boxes>
    </div>
  );
}
