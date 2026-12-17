// The app's own confirm / prompt dialogs (instead of the Windows ones), in the app design.
//   if (!(await ask(t("deleteConfirm")))) return;          → true / false
//   const name = await askText(t("psNameQ"), "default");   → text or null
// <DialogHost /> is mounted once by the app shell; windows without it fall back to the browser dialogs.
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "./i18n.js";

let cur = null, hosts = 0;
const subs = new Set();
const emit = () => subs.forEach(f => f());
const open = d => new Promise(res => {
  if (!hosts) return res(d.text ? window.prompt(d.msg, d.def ?? "") : window.confirm(d.msg));
  cur?.resolve(cur.text ? null : false); // a newer dialog cancels the open one (with ITS kind of "cancel")
  cur = { ...d, resolve: v => { cur = null; emit(); res(v); } };
  emit();
});
const isDelete = msg => /delete|vymaz|zmaz|odstr|remove|zrušiť \(vymazať\)/i.test(msg);
const danger = msg => isDelete(msg) || /zahodi|discard|reset|vrátiť|restore|prepísa|overwrite/i.test(msg);
// o.safe: for the really destructive ones – Cancel has the focus, so Enter does not confirm
export const ask = (msg, o = {}) => open({ msg: String(msg), safe: o.safe, danger: o.danger ?? danger(String(msg)), ok: o.ok ?? (isDelete(String(msg)) ? t("delete") : null) });
export const askText = (msg, def = "", o = {}) => open({ msg: String(msg), def: def ?? "", text: true, ok: o.ok });

export function DialogHost() {
  const d = useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => cur);
  useEffect(() => { hosts++; return () => { hosts--; }; }, []);
  return d ? <Dialog key={d.msg + (d.def ?? "")} d={d} /> : null;
}

function Dialog({ d }) {
  const [val, setVal] = useState(d.def ?? "");
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) { el.focus(); el.select?.(); } }, []);
  const ok = () => d.resolve(d.text ? val : true);
  const cancel = () => d.resolve(d.text ? null : false);
  return (
    <div className="overlay dlg-overlay" onMouseDown={cancel}>
      <div className="modal dlg" role="dialog" onMouseDown={e => e.stopPropagation()}
        onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); cancel(); } if (e.key === "Enter" && !e.shiftKey && !d.safe) { e.preventDefault(); ok(); } }}>
        <p className="dlg-msg">{d.msg}</p>
        {d.text && <input ref={ref} value={val} onChange={e => setVal(e.target.value)} />}
        <div className="modal-foot">
          <span className="sp" />
          <button ref={d.safe ? ref : null} onClick={cancel}>{t("cancel")}</button>
          <button ref={d.text || d.safe ? null : ref} className={d.danger ? "primary danger-bg" : "primary"} onClick={ok}>{d.ok || "OK"}</button>
        </div>
      </div>
    </div>
  );
}
