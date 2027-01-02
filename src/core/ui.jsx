// Small shared UI pieces used by the core and by modules
import React from "react";
import { t } from "./i18n.js";
import { coll } from "./util.js";
import "./clarity-i18n.js";
import { explainError } from "./errors.js";

const I = {
  today: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  projects: "M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z",
  tasks: "M4 5h16v14H4zM9 5v14M14 5v14",
  notes: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5",
  boards: "M4 4h16v12H4zM8 20l4-4 4 4M7 12l3-3 3 2 4-4",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2",
  timeline: "M3 6h18M3 12h18M3 18h18M7 4v4M14 10v4M10 16v4",
  inputs: "M4 4h16v16H4zM8 9l2 2 4-4M8 15h8",
  plus: "M12 5v14M5 12h14",
  library: "M5 4h4v16H5zM10 4h4v16h-4zM15.5 4.5l3.8 1 -3.6 15 -3.8-1z",
  // cog (settings everywhere) and pencil (edit / rename everywhere)
  settings: "M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  edit: "M16.9 3.1a2.8 2.8 0 1 1 4 4L7.5 20.5 2.5 21.5l1-5zM14.5 5.5l4 4",
  converter: "M4 7h11l-3-3M20 17H9l3 3M7 11v2M17 11v2",
  scripts: "M8 6l-5 6 5 6M16 6l5 6-5 6M13.5 4l-3 16",
  pq: "M4 20V4M4 20h16M7 15c3-1 4-8 8-9M8 9l4 4 6-6",
  cable: "M7 3v6M11 3v6M5 9h8v3a4 4 0 0 1-8 0zM9 16v2a3 3 0 0 0 3 3h3a3 3 0 0 0 3-3V8",
  xgrid: "M12 2v4M5 6h14M7 6l-3 16M17 6l3 16M6 13h12M9 6l-2 7M15 6l2 7",
  droop: "M3 6h6l6 12h6M3 18h18",
  manual: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7M8 11h5",
  register: "M6 3h9l4 4v14H6zM9 9h7M9 13h7M9 17h4M15 3v4h4",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3",
  files: "M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zM3 10.5h18",
  collapse: "M15 6l-6 6 6 6M4 4v16",
  expand: "M9 6l6 6-6 6M20 4v16",
};
/** shared action icons: <Cog /> for every settings button, <Pen /> for every edit / rename button */
export const Cog = ({ size = 14 }) => <Icon name="settings" size={size} />;
export const Pen = ({ size = 14 }) => <Icon name="edit" size={size} />;
// `name` = a key of I, a raw SVG path, or an emoji (modules may give an emoji as nav icon – it is drawn as text instead of an invalid <path>)
export const Icon = ({ name, size = 18 }) => (!I[name] && !/^[Mm]\s*[-\d.]/.test(String(name ?? ""))) ? (name ? <span className="ic ic-emoji" style={{ fontSize: size - 2, lineHeight: 1 }} aria-hidden="true">{name}</span> : null) : (
  <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={I[name] || name} />
  </svg>
);

/**
 * Empty state: says what is (not) here and what to click next.
 *   <Empty title={t("em_notes_t")} hint={t("em_notes_h")} actions={[{ label: "+ …", onClick, primary: true }]} />
 * `big` = centred card with the cat (whole page / panel), otherwise a compact note inside a list.
 */
export function Empty({ title, hint, actions, big = false, cat = false, className = "", children }) {
  return (
    <div className={"empty pm-empty" + (big ? " big" : " sm") + (className ? " " + className : "")} role="status">
      {cat && <img src="./cat.svg" alt="" />}
      {title && <b className="pe-t">{title}</b>}
      {hint && <p className="pe-h">{hint}</p>}
      {children}
      {actions?.length > 0 && (
        <div className="inline pe-a">
          {actions.filter(Boolean).map((a, i) => <button key={i} className={a.primary ? "primary" : a.ghost ? "ghost" : ""} onClick={a.onClick}>{a.label}</button>)}
        </div>
      )}
    </div>
  );
}

/** An error in words: what happened + what to do (from errors.js), raw text under "Details", optional retry */
export function ErrorNote({ error, onRetry, actions, className = "", title }) {
  const x = explainError(error);
  return (
    <div className={"empty pm-empty pm-err sm " + className} role="alert">
      <b className="pe-t">⚠ {title || x.what}</b>
      <p className="pe-h">{x.next}</p>
      {x.raw && <details className="pe-d"><summary>{t("er_details")}</summary><code>{x.raw}</code></details>}
      {(onRetry || actions?.length > 0) && (
        <div className="inline pe-a">
          {onRetry && <button onClick={onRetry}>↻ {t("er_retry")}</button>}
          {(actions || []).filter(Boolean).map((a, i) => <button key={i} className={a.primary ? "primary" : ""} onClick={a.onClick}>{a.label}</button>)}
        </div>
      )}
    </div>
  );
}

/** a crash inside one page / module shows a message instead of taking the whole app down */
export class SafeArea extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error("[module error]", err, info?.componentStack); }
  render() {
    if (!this.state.err) return this.props.children;
    const raw = String(this.state.err?.message || this.state.err);
    return (
      <div className="empty pm-empty pm-err big safe-err" role="alert">
        <b className="pe-t">⚠ {t("er_safe")}</b>
        <p className="pe-h">{t("er_safe_n")}</p>
        <details className="pe-d"><summary>{t("er_details")}</summary><code>{raw.slice(0, 300)}</code></details>
        <div className="inline pe-a">
          <button className="primary" onClick={() => this.setState({ err: null })}>↻ {t("er_retry")}</button>
          <button onClick={() => window.location.reload()}>{t("er_reload")}</button>
        </div>
      </div>
    );
  }
}

export function MirrorList({ items, render, empty }) {
  if (!items.length) return <div className="empty">{empty || t("nothing")}</div>;
  return <div className="rows">{items.map(render)}</div>;
}

export const Loading = () => <div className="boot"><img src="./cat.svg" alt="" /></div>;
// while a page chunk loads: the outline of a page (title + two panels) instead of a blank area
export const PageLoading = () => <div className="page skel-page" aria-busy="true"><div className="skel skel-h" /><div className="skel skel-p" /><div className="skel skel-p short" /></div>;

/**
 * Masonry: fills the whole width with as many columns as fit (min. width `min`, never more columns than items)
 * and packs panels of different heights without vertical holes. Items keep their DOM order and state
 * (CSS-grid row spans, no re-mounting), so typing inside a panel is never interrupted.
 */
export function Masonry({ min = 340, gap = 16, children, className = "" }) {
  const items = React.Children.toArray(children).filter(Boolean);
  const ref = React.useRef(null);
  const [w, setW] = React.useState(0);
  const [spans, setSpans] = React.useState({});
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // also watch the panel inside each wrapper (its height drives the span)
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const next = {};
      for (const c of el.children) {
        const h = c.firstElementChild ? c.firstElementChild.getBoundingClientRect().height : 0;
        next[c.dataset.k] = h > 0 ? Math.ceil((h + gap) / 4) : 0;
      }
      setSpans(s => (JSON.stringify(s) === JSON.stringify(next) ? s : next));
    });
    for (const c of el.children) if (c.firstElementChild) ro.observe(c.firstElementChild);
    return () => ro.disconnect();
  });
  const visible = items.filter(it => spans[it.key] !== 0).length || items.length;
  const cols = Math.max(1, Math.min(visible, Math.floor((w + gap) / (min + gap)) || 1));
  return (
    <div ref={ref} className={"masonry " + className} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, columnGap: gap }}>
      {items.map(it => (
        <div key={it.key} data-k={it.key} className="m-item" style={{ gridRowEnd: `span ${Math.max(1, spans[it.key] ?? 60)}`, display: spans[it.key] === 0 ? "contents" : undefined }}>
          {it}
        </div>
      ))}
    </div>
  );
}

/** state remembered in localStorage (view mode, sorting …) */
export function usePref(key, def) {
  const [v, setV] = React.useState(() => {
    try {
      const s = localStorage.getItem("pm-pref-" + key);
      return s == null ? def : JSON.parse(s);
    } catch {
      return def;
    }
  });
  const set = React.useCallback(x => {
    setV(x);
    try { localStorage.setItem("pm-pref-" + key, JSON.stringify(x)); } catch { /* ignore */ }
    dispatchEvent(new CustomEvent("pm-pref", { detail: { key, x } }));
  }, [key]);
  // every component using the same key stays in sync (e.g. a view switch in the header + the list it controls)
  React.useEffect(() => {
    const on = e => e.detail.key === key && setV(e.detail.x);
    addEventListener("pm-pref", on);
    return () => removeEventListener("pm-pref", on);
  }, [key]);
  return [v, set];
}

/** shared toolbar piece: view switch (grid / list …) + sort field + direction */
export function ViewSort({ views, view, setView, sorts, sort, setSort, dir, setDir }) {
  return (
    <div className="viewsort">
      {views && (
        <div className="seg vs-views">
          {views.map(v => <button key={v.id} className={view === v.id ? "on" : ""} title={v.label} onClick={() => setView(v.id)}>{v.icon} <span className="hide-sm">{v.label}</span></button>)}
        </div>
      )}
      {sorts && (
        <div className="vs-sort">
          <select value={sort} title={t("sortBy")} onChange={e => setSort(e.target.value)}>
            {sorts.map(s => <option key={s.id} value={s.id}>↕ {s.label}</option>)}
          </select>
          {setDir && <button className="sm vs-dir" title={dir === "desc" ? t("sortDesc") : t("sortAsc")} onClick={() => setDir(dir === "desc" ? "asc" : "desc")}>{dir === "desc" ? "↓" : "↑"}</button>}
        </div>
      )}
    </div>
  );
}
/** compare helper: numeric-aware text, empty values last */
const TXT = { numeric: true, sensitivity: "base" };
export const cmpText = (a, b) => (!a && b ? 1 : a && !b ? -1 : coll(TXT).compare(String(a || ""), String(b || "")));

const LIST_RE = /^(\s*)([-•*]|\d+[.)]|\[[ xX]\])\s+/;
/** multi-line text field that grows with its content and continues lists on Enter (-, •, 1., [ ]) */
export function ListText({ value, onChange, placeholder, toolbar = true, minRows = 2 }) {
  const ref = React.useRef(null);
  // edits go through insertText: native undo works and fast typing never races React state
  const insert = (el, a, b, text) => {
    el.focus();
    el.setSelectionRange(a, b);
    if (!document.execCommand("insertText", false, text)) {
      el.setRangeText(text, a, b, "end");
      onChange(el.value);
    }
  };
  const onKeyDown = e => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey) return;
    const el = e.target, v = el.value, pos = el.selectionStart;
    const ls = v.lastIndexOf("\n", pos - 1) + 1;
    const line = v.slice(ls, pos);
    const m = line.match(LIST_RE);
    if (!m) return;
    e.preventDefault();
    if (line.trim() === m[0].trim()) return insert(el, ls, pos, ""); // empty item → end the list
    let mark = m[2];
    if (/^\d+/.test(mark)) mark = parseInt(mark, 10) + 1 + mark.replace(/^\d+/, "");
    else if (/^\[/.test(mark)) mark = "[ ]";
    insert(el, pos, el.selectionEnd, "\n" + m[1] + mark + " ");
  };
  // toggle a list marker on the selected lines
  const toggle = kind => {
    const el = ref.current, v = el.value;
    const a = v.lastIndexOf("\n", el.selectionStart - 1) + 1;
    let b = v.indexOf("\n", el.selectionEnd);
    if (b < 0) b = v.length;
    const lines = v.slice(a, b).split("\n");
    const has = lines.every(l => LIST_RE.test(l));
    const out = lines.map((l, i) => {
      const bare = l.replace(LIST_RE, "$1");
      return has ? bare : (kind === "num" ? `${i + 1}. ` : kind === "check" ? "[ ] " : "- ") + bare.trimStart();
    }).join("\n");
    insert(el, a, b, out);
  };
  return (
    <div className="listtext">
      {toolbar && (
        <div className="lt-bar">
          <button type="button" title={t("ltBullets")} onClick={() => toggle("dash")}>• {t("ltList")}</button>
          <button type="button" title={t("ltNumbers")} onClick={() => toggle("num")}>1.</button>
          <button type="button" title={t("ltChecks")} onClick={() => toggle("check")}>☐</button>
        </div>
      )}
      <textarea ref={ref} rows={minRows} value={value || ""} placeholder={placeholder} onKeyDown={onKeyDown} onChange={e => onChange(e.target.value)} />
    </div>
  );
}
/** read-only rendering of such text (bullets, numbers, checkboxes) */
export function ListView({ text, className = "", onClick, max }) {
  if (!text) return null;
  let lines = String(text).split("\n").filter(l => !/^\s*([-•*]|\d+[.)]|\[[ xX]\])\s*$/.test(l));
  const more = max && lines.length > max ? lines.length - max : 0;
  if (more) lines = lines.slice(0, max);
  return (
    <div className={"listview " + className} onClick={onClick}>
      {lines.map((l, i) => {
        const m = l.match(LIST_RE);
        if (!m) return <div key={i} className="lv-p">{l || " "}</div>;
        const mk = m[2].startsWith("[") ? (/x/i.test(m[2]) ? "☑" : "☐") : /^\d/.test(m[2]) ? m[2] : "•";
        return <div key={i} className="lv-li" style={{ paddingLeft: 4 + m[1].length * 8 }}><span className="lv-mk">{mk}</span>{l.slice(m[0].length)}</div>;
      })}
      {more > 0 && <div className="lv-more">+{more}…</div>}
    </div>
  );
}
