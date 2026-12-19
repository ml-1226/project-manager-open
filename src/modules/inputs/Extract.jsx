// "Key values from a PDF" (a report of the network operator in an input): the numbers with a unit that stand in the document, which quantity
// each one is (rules, then the optional local AI), the page and the sentence. Nothing is saved until the user ticks rows and clicks Save.
import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { api } from "../../core/api.js";
import { QUANTITIES, keyLabel, findCandidates, aiPicks, combinePicks, toFacts } from "./extract.js";

const PdfView = lazy(() => import("../../core/PdfView.jsx"));
const SRC = { rules: "exSrcRules", ai: "exSrcAi", both: "exSrcBoth" };

function Quote({ r }) {
  return <small className="ex-quote">{r.quote.slice(0, r.qs)}<mark>{r.quote.slice(r.qs, r.qe)}</mark>{r.quote.slice(r.qe)}</small>;
}

export function InputExtract({ path, inputId, data, actions, close }) {
  const lang = getLang() === "en" ? "en" : "sk";
  const [st, setSt] = useState({ step: "read", page: 0, of: 0 });   // read | ai | done | none | error
  const [rows, setRows] = useState([]);
  const [ai, setAi] = useState("check");                            // check | busy | done | off | err
  const [aiMsg, setAiMsg] = useState("");
  const [view, setView] = useState(null);                       // page shown under the list
  const name = path.split(/[\\/]/).pop();

  useEffect(() => {
    const f = e => e.key === "Escape" && close();
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [close]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { pdfPages } = await import("../../core/PdfView.jsx");
        const pages = await pdfPages(path, (p, n) => live && setSt({ step: "read", page: p, of: n }));
        if (!live) return;
        if (!pages.some(p => p.text.trim().length > 30)) return setSt({ step: "none", msg: t("exScan") });
        const cands = findCandidates(pages);
        setRows(combinePicks(cands, null));
        setSt({ step: "done", pages: pages.length });
        const ready = await registry.services.aiReady?.().catch(() => false);
        if (!live) return;
        if (!ready || !cands.length) return setAi("off");
        setAi("busy");
        try {
          const picks = await aiPicks(registry.services.aiAsk, cands);
          if (!live) return;
          if (!picks) { setAi("err"); setAiMsg(t("exAiNone")); return; }
          setRows(r => { const mine = new Map(r.map(x => [x.id, x])); return combinePicks(cands, picks).map(x => (mine.get(x.id)?.touched ? mine.get(x.id) : x)); });
          setAi("done");
        } catch (e) { if (live) { setAi("err"); setAiMsg(String(e?.message || e)); } }
      } catch (e) { if (live) setSt({ step: "error", msg: String(e?.message || e) }); }
    })();
    return () => { live = false; };
  }, [path]);

  const upd = (id, o) => setRows(r => r.map(x => (x.id === id ? { ...x, ...o, touched: true } : x)));
  const picked = rows.filter(r => r.on && r.key);
  const save = async () => {
    const input = (data.inputs || []).find(i => i.id === inputId);
    if (!input) return;
    const facts = toFacts(picked, path, input.facts || []);
    await api.save("inputs", { ...input, facts });
    await actions.refresh();
    actions.toast("✓ " + t("exSaved", { n: facts.length - (input.facts || []).length }));
    close();
  };
  const showPage = r => setView({ page: r.page, n: Date.now() });
  const byKey = useMemo(() => QUANTITIES.map(q => ({ q, list: rows.filter(r => r.key === q.k) })).filter(g => g.list.length), [rows]);

  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal ex-modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>🔎 {t("exTitle")}</h2>
        <small className="muted mt-from">{name}</small>
        {st.step === "read" && <div className="mt-ai busy">⏳ {t("exReading", { p: st.page, n: st.of })}</div>}
        {(st.step === "none" || st.step === "error") && <div className="mt-ai err">⚠ {st.msg}</div>}
        {st.step === "done" && <div className={"mt-ai " + (ai === "done" ? "done" : ai === "err" ? "err" : "")}>
          {ai === "busy" && <>⏳ {t("exAiBusy")}</>}
          {ai === "done" && <>✨ {t("exAiDone")}</>}
          {ai === "off" && <>{t("exAiOff")}</>}
          {ai === "err" && <>⚠ {t("aiErr", { msg: aiMsg })} · {t("exRulesOnly")}</>}
        </div>}
        {st.step === "done" && !rows.length && <p className="muted">{t("exNone")}</p>}
        <div className="ex-list">
          {byKey.map(({ q, list }) => (
            <div key={q.k} className="ex-group">
              <h4>{keyLabel(q.k, lang)}</h4>
              {list.map(r => (
                <div key={r.id} className={"ex-row" + (r.on ? " on" : "")}>
                  <input type="checkbox" checked={!!r.on} onChange={e => upd(r.id, { on: e.target.checked })} />
                  <div className="ex-val"><b>{r.value} {r.unit}</b>
                    <small className={"mt-src " + r.src}>{r.src === "ai" ? "✨ " : r.src === "both" ? "✓ " : ""}{t(SRC[r.src])}</small>
                    {r.alt && <small className="muted" title={keyLabel(r.alt, lang)}> · {t("exAiAlt", { q: keyLabel(r.alt, lang) })} <button className="ghost sm" onClick={() => upd(r.id, { key: r.alt, alt: r.key, src: "ai" })}>{t("exUse")}</button></small>}
                  </div>
                  <select value={r.key} onChange={e => upd(r.id, { key: e.target.value })} title={t("exQuantity")}>
                    {QUANTITIES.map(x => <option key={x.k} value={x.k}>{keyLabel(x.k, lang)}</option>)}
                  </select>
                  <button className="ghost sm" title={t("exShow")} onClick={() => showPage(r)}>📄 {t("exPage", { p: r.page })}</button>
                  <Quote r={r} />
                </div>
              ))}
            </div>
          ))}
        </div>
        {view && (
          <div className="ex-pdf">
            <div className="inline"><small className="muted">{t("exPage", { p: view.page })}</small><span className="sp" /><button className="ghost sm" onClick={() => setView(null)}>✕</button></div>
            <Suspense fallback={null}><PdfView key={view.n} path={path} page={view.page} height={420} /></Suspense>
          </div>
        )}
        <small className="muted">{t("exNote")}</small>
        <div className="modal-foot">
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!picked.length} onClick={save}>＋ {t("exSave", { n: picked.length })}</button>
        </div>
      </div>
    </div>
  );
}
