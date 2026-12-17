// Grid quick calculator: base values, Ω ↔ p.u., Sk'' ↔ Ik'', SCR, X/R → R, X, transformer uk → Ω, cable % → Ω.
// Every card calculates live; values with a decimal comma work too.
import React from "react";
import { t, loc } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";

const n = v => { const x = Number(String(v ?? "").trim().replace(",", ".")); return Number.isFinite(x) ? x : NaN; };
const f = (v, d = 4) => (Number.isFinite(v) ? Number(v.toPrecision(d + 1)).toLocaleString(loc(), { maximumFractionDigits: 6 }) : "—");
const DEF = { u: "22", s: "100", ohm: "1.2", pu: "0.25", sk: "250", ik: "", pn: "50", xr: "10", c: "1.1", ukT: "8", srT: "40", uT: "22", rT: "0.6" };

function Field({ label, k, v, set, unit, hint }) {
  return (
    <label className="gc-f" title={hint}>
      <span>{label}</span>
      <input inputMode="decimal" value={v[k] ?? ""} onChange={e => set({ ...v, [k]: e.target.value })} />
      <em>{unit}</em>
    </label>
  );
}
const Out = ({ label, value, unit, strong }) => <div className={"gc-o" + (strong ? " strong" : "")}><span>{label}</span><b>{value}</b><em>{unit}</em></div>;

export default function GridCalc() {
  const [v0, setV] = usePref("gridcalc", DEF);
  const v = { ...DEF, ...v0 };
  const U = n(v.u), S = n(v.s);
  const Zb = (U * U) / S, Ib = S / (Math.sqrt(3) * U);
  const sk = n(v.sk), ikIn = n(v.ik);
  const Sk = Number.isFinite(ikIn) && v.ik !== "" ? Math.sqrt(3) * U * ikIn : sk;
  const Ik = Sk / (Math.sqrt(3) * U);
  const c = n(v.c), xr = n(v.xr);
  const Zk = (c * U * U) / Sk, Rk = Zk / Math.sqrt(1 + xr * xr), Xk = Rk * xr;
  const ukT = n(v.ukT), srT = n(v.srT), uT = n(v.uT), rT = n(v.rT);
  const Zt = (ukT / 100) * (uT * uT) / srT, Rt = (rT / 100) * (uT * uT) / srT, Xt = Math.sqrt(Math.max(0, Zt * Zt - Rt * Rt));
  return (
    <div className="page">
      <div className="page-head"><h1>🧮 {t("gridcalc")}</h1><span className="sp" /><button className="ghost" onClick={() => setV(DEF)} title={t("xgReset")}>↺</button></div>
      <p className="muted" style={{ marginTop: 0 }}>{t("gcHelp")}</p>
      <div className="gc-grid">
        <section className="panel">
          <h2>{t("gcBase")}</h2>
          <Field label="Un" k="u" v={v} set={setV} unit="kV" /><Field label="Sbase" k="s" v={v} set={setV} unit="MVA" />
          <Out label="Zbase = U² / S" value={f(Zb)} unit="Ω" strong /><Out label="Ibase = S / (√3·U)" value={f(Ib * 1000)} unit="A" />
          <hr />
          <Field label="Z" k="ohm" v={v} set={setV} unit="Ω" /><Out label="→ Z" value={f(n(v.ohm) / Zb)} unit="p.u." strong />
          <Field label="Z" k="pu" v={v} set={setV} unit="p.u." /><Out label="→ Z" value={f(n(v.pu) * Zb)} unit="Ω" strong />
        </section>
        <section className="panel">
          <h2>{t("gcSc")}</h2>
          <Field label="Sk''" k="sk" v={v} set={setV} unit="MVA" hint={t("gcSkHint")} /><Field label={t("gcOrIk")} k="ik" v={v} set={setV} unit="kA" />
          <Out label="Ik'' = Sk'' / (√3·U)" value={f(Ik)} unit="kA" strong /><Out label="Sk''" value={f(Sk)} unit="MVA" />
          <Field label="Pn (SCR)" k="pn" v={v} set={setV} unit="MW" /><Out label="SCR = Sk'' / Pn" value={f(Sk / n(v.pn), 3)} unit="" strong />
          <Field label="X/R" k="xr" v={v} set={setV} unit="" /><Field label="c" k="c" v={v} set={setV} unit="" hint={t("gcCHint")} />
          <Out label="Zk = c·U² / Sk''" value={f(Zk)} unit="Ω" /><Out label="Rk" value={f(Rk)} unit="Ω" /><Out label="Xk" value={f(Xk)} unit="Ω" />
          <Out label="φ = atan(X/R)" value={f((Math.atan(xr) * 180) / Math.PI, 3)} unit="°" /><Out label="Zk" value={f(Zk / Zb)} unit="p.u." />
        </section>
        <section className="panel">
          <h2>{t("gcTr")}</h2>
          <Field label="uk" k="ukT" v={v} set={setV} unit="%" /><Field label="ur (Pcu/Sr)" k="rT" v={v} set={setV} unit="%" /><Field label="Sr" k="srT" v={v} set={setV} unit="MVA" /><Field label="U" k="uT" v={v} set={setV} unit="kV" />
          <Out label="Zt = uk·U² / Sr" value={f(Zt)} unit="Ω" strong /><Out label="Rt" value={f(Rt)} unit="Ω" /><Out label="Xt" value={f(Xt)} unit="Ω" />
          <Out label="X/R" value={f(Xt / Rt, 3)} unit="" /><Out label={"Zt (" + f(S, 3) + " MVA)"} value={f(Zt / Zb)} unit="p.u." />
        </section>
      </div>
    </div>
  );
}
