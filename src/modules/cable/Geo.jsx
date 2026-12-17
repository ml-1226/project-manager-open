// Cable calculation – mode "from geometry": datasheet dimensions → TypLne parameters (R′, X′, C′, R0′, X0′, C0′).
import React, { useMemo } from "react";
import Presets from "../../core/Presets.jsx";
import Boxes from "../../core/Boxes.jsx";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { geoCalc, GEO_DEFAULT, INSUL } from "./geo.js";
import { DB } from "./calc.js";
import { exportSheets } from "../../core/exporter.jsx";

const f6 = (x, d = 5) => (Number.isFinite(x) ? x.toFixed(d) : "—");
const Num = ({ label, unit, value, onChange, ph, hint }) => (
  <label title={hint}>{label}{unit && <small className="muted"> [{unit}]</small>}
    <input inputMode="decimal" value={value ?? ""} placeholder={ph} onChange={e => onChange(e.target.value.replace(",", "."))} />
  </label>
);
const Seg = ({ value, options, onChange }) => (
  <div className="seg">{options.map(([k, l]) => <button key={k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}</div>
);

export function GeoHead({ data, actions }) {
  const [v, setV] = usePref("cable-geo", GEO_DEFAULT);
  return <Presets kind="cable-geo" value={v} onLoad={x => setV({ ...GEO_DEFAULT, ...x })} data={data} actions={actions} />;
}

export default function Geo({ actions, children }) {
  const [v0, setV] = usePref("cable-geo", GEO_DEFAULT);
  const v = { ...GEO_DEFAULT, ...v0 };
  const set = o => setV({ ...v, ...o });
  const res = useMemo(() => { try { return geoCalc({ ...v, iecTable: DB }); } catch (e) { return { error: e.message }; } }, [JSON.stringify(v)]); // eslint-disable-line
  const ROWS = [["R1", "R′ (AC, " + v.T + " °C)", "Ω/km", 6], ["X1", "X′", "Ω/km", 6], ["C", "C′", "µF/km", 4], ["B", "B′", "µS/km", 3], ["R0", "R0′", "Ω/km", 6], ["X0", "X0′", "Ω/km", 6], ["C0", "C0′", "µF/km", 4]];
  const copy = () => {
    if (res.error) return;
    navigator.clipboard?.writeText(ROWS.map(([k, l, u, d]) => `${l}\t${res[k].toFixed(d)}\t${u}`).join("\n") + `\nR′ (20 °C)\t${res.R20.toFixed(6)}\tΩ/km`);
    actions.toast("✓ " + t("cbCopied"));
  };
  const toExcel = async () => {
    if (res.error) return;
    const head = { bold: true, border: true, bg: "D9E1F2" }, c = { border: true }, n6 = { border: true, num: "0.000000" };
    const cells = [{ r: 0, c: 0, v: `${t("cable")} – ${t("cbGeo")}`, fmt: { bold: true, size: 12 } },
      { r: 2, c: 0, v: t("cbParam"), fmt: head }, { r: 2, c: 1, v: t("cbValue"), fmt: head }, { r: 2, c: 2, v: t("cbUnit"), fmt: head }];
    let r = 3;
    for (const [k, l, u] of [...ROWS, ["R20", "R′ (20 °C)", "Ω/km"], ["GMR", "GMR", "mm"], ["GMD", "GMD", "mm"], ["dc", "dc", "mm"], ["A", "A", "mm²"]]) { cells.push({ r, c: 0, v: l, fmt: c }, { r, c: 1, v: res[k], fmt: n6 }, { r, c: 2, v: u, fmt: c }); r++; }
    r++;
    for (const [k, val] of Object.entries(v)) { cells.push({ r, c: 0, v: k, fmt: c }, { r, c: 1, v: String(val), fmt: c }); r++; }
    const p = await exportSheets(`cable_geometry`, { sheets: [{ name: "Cable", cols: [30, 16, 10], cells }] });
    if (p) actions.toast("✓ " + p);
  };
  return (
    <Boxes id="cable-geo" min={340} defaults={{ docs: 3 }}>
      <section key="cond" className="panel">
        <h2>{t("cbgConductor")}</h2>
        <Seg value={v.material} options={[["Cu", "Cu"], ["Al", "Al"]]} onChange={material => set({ material })} />
        <Seg value={v.by} options={[["strands", t("cbgByStrands")], ["area", t("cbgByArea")]]} onChange={by => set({ by })} />
        {v.by === "strands" ? (
          <div className="cb-two">
            <Num label={t("cbgStrands")} value={v.strands} onChange={x => set({ strands: x })} hint={t("cbgStrandsHint")} />
            <Num label={t("cbgWire")} unit="mm" value={v.wire} onChange={x => set({ wire: x })} />
          </div>
        ) : <Num label={t("cbSection")} unit="mm²" value={v.area} onChange={x => set({ area: x })} />}
        <div className="cb-two">
          <Num label={t("cbgDc")} unit="mm" value={v.dc} ph={res.dc ? res.dc.toFixed(1) + " (" + t("cbAuto") + ")" : t("cbAuto")} onChange={x => set({ dc: x })} hint={t("cbgDcHint")} />
          <Num label={t("cbgKlay")} value={v.klay} onChange={x => set({ klay: x })} hint={t("cbgKlayHint")} />
        </div>
        <div className="cb-two">
          <Num label={t("cbgR20")} unit="Ω/km" value={v.R20} ph={res.R20calc ? res.R20calc.toFixed(5) : ""} onChange={x => set({ R20: x })} hint={t("cbgR20Hint")} />
          <Num label={t("cbgT")} unit="°C" value={v.T} onChange={x => set({ T: x })} />
        </div>
        {v.by === "area" && <label className="check"><input type="checkbox" checked={!!v.useIec} onChange={e => set({ useIec: e.target.checked })} /> {t("cbgUseIec")}</label>}
      </section>
      <section key="ins" className="panel">
        <h2>{t("cbgInsulation")}</h2>
        <Seg value={v.ins} options={Object.keys(INSUL).map(k => [k, `${k} (εr ${INSUL[k]})`])} onChange={ins => set({ ins, eps: "" })} />
        <div className="cb-two">
          <Num label={t("cbgTIns")} unit="mm" value={v.tIns} onChange={x => set({ tIns: x })} />
          <Num label={t("cbgTScr")} unit="mm" value={v.tScr} onChange={x => set({ tScr: x })} hint={t("cbgTScrHint")} />
        </div>
        <Num label="εr" value={v.eps} ph={String(INSUL[v.ins])} onChange={x => set({ eps: x })} />
        <h2 style={{ marginTop: 6 }}>{t("cbgLayout")}</h2>
        <Seg value={v.layout} options={[["trefoil", t("cbgTrefoil")], ["flat", t("cbgFlat")]]} onChange={layout => set({ layout })} />
        <div className="cb-two">
          <Num label={t("cbgOd")} unit="mm" value={v.od} onChange={x => set({ od: x })} />
          <Num label={t("cbgSpacing")} unit="mm" value={v.spacing} ph={t("cbgSpacingPh")} onChange={x => set({ spacing: x })} hint={t("cbgSpacingHint")} />
        </div>
        <Num label={t("cbgF")} unit="Hz" value={v.f} onChange={x => set({ f: x })} />
      </section>
      <section key="sheath" className="panel">
        <h2>{t("cbgSheath")}</h2>
        <Seg value={v.shMat} options={[["Cu", "Cu"], ["Al", "Al"], ["Pb", "Pb"]]} onChange={shMat => set({ shMat })} />
        <div className="cb-two">
          <Num label={t("cbgShArea")} unit="mm²" value={v.shArea} onChange={x => set({ shArea: x })} />
          <Num label={t("cbgShDia")} unit="mm" value={v.shDia} ph={t("cbAuto")} onChange={x => set({ shDia: x })} hint={t("cbgShDiaHint")} />
        </div>
        <h3>{t("cbgBonding")}</h3>
        <Seg value={v.bonding} options={[["both", t("cbgBoth")], ["cross", t("cbgCross")], ["single", t("cbgSingle")]]} onChange={bonding => set({ bonding })} />
        <small className="muted">{t("cbgBond_" + v.bonding)}</small>
        <Num label={t("cbgRhoE")} unit="Ω·m" value={v.rhoE} onChange={x => set({ rhoE: x })} />
      </section>
      <section key="res" className="panel">
        <h2>{t("cbResult")} – TypLne</h2>
        {res.error ? <p className="warn-note">⚠ {t("cbgMissing")}: {res.error}</p> : <>
          <table className="cb-table">
            <tbody>
              {ROWS.map(([k, l, u, d]) => <tr key={k}><td>{l}</td><td className="num"><b>{f6(res[k], d)}</b></td><td className="muted">{u}</td></tr>)}
            </tbody>
          </table>
          <div className="cb-id">
            <span className="chip">R′20 = {f6(res.R20)} Ω/km</span><span className="chip">Z0/Z1 = {res.k.toFixed(2)}</span>
            {res.lambda > 0 && <span className="chip warn" title={t("cbgLambdaHint")}>λ1 = {(res.lambda * 100).toFixed(1)} %</span>}
          </div>
          <details className="cbg-det">
            <summary>{t("cbgDetails")}</summary>
            <table className="cb-table"><tbody>
              {[["A", res.A, "mm²", 2], ["dc", res.dc, "mm", 2], ["R DC (20 °C)", res.R20, "Ω/km", 6], ["R DC (" + v.T + " °C)", res.RT, "Ω/km", 6], ["ys / yp", null, `${res.ys.toFixed(4)} / ${res.yp.toFixed(4)}`],
                ["R AC (" + v.T + " °C)", res.Rac, "Ω/km", 6], ["GMR", res.GMR, "mm", 2], ["GMD", res.GMD, "mm", 1], ["X′ " + t("cbgNoSheath"), res.X1core, "Ω/km", 6],
                ["Xm (" + t("cbgSheathMutual") + ")", res.Xm, "Ω/km", 6], ["Rs (" + t("cbgSheathR") + ")", res.Rs, "Ω/km", 5], ["De", res.De, "m", 0]].map(([l, x, u, d]) => (
                <tr key={l}><td>{l}</td><td className="num">{x == null ? "" : f6(x, d)}</td><td className="muted">{u}</td></tr>
              ))}
            </tbody></table>
          </details>
          {res.notes.map(nn => <small key={nn} className="muted">ⓘ {t("cbgNote_" + nn)}</small>)}
          <small className="muted">{t("cbgDisclaimer")}</small>
          <div className="inline"><button onClick={copy}>⧉ {t("cbCopy")}</button><button onClick={toExcel}>⬇ Export</button></div>
        </>}
      </section>
      {children}
    </Boxes>
  );
}
