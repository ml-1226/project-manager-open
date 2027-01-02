// Scientific calculator (fractions, complex numbers, polar form …) with grid-code formulas (droop P(f) / Q(U),
// k-factor …). Floating widget, tool page and an always-on-top window of its own; results are kept per project
// (collection "calcs"). Math: engine.js · formulas: formulas.js
import { parse, compute, exact, exactTop, exactText, stops, text, valueParts, fmt } from "./engine.js";
import { FORMULAS, defaults, runFormula } from "./formulas.js";

const ICON = "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M8 7h8 M8 11.5h.01 M12 11.5h.01 M16 11.5h.01 M8 14.5h.01 M12 14.5h.01 M16 14.5h.01 M8 17.5h.01 M12 17.5h.01 M16 17.5h.01";
const DEF_KEY = "CommandOrControl+Alt+Shift+C";

export default sdk => {
  const { html, useState, useEffect, useLayoutEffect, useRef, t, api } = sdk;
  const STORE = "pm-calc";
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };
  const tr = s => (/^clc[A-Z]/.test(s) ? t(s) : s);
  const show = v => (typeof v === "number" ? fmt(v, 6) : tr(v));
  const copy = (value, actions) => navigator.clipboard?.writeText(value).then(() => actions.toast?.("📋 " + value)).catch(() => {});
  const nameOf = r => r.label || (r.kind === "sci" ? r.expr : t(FORMULAS[r.kind]?.name || "clcTitle"));
  const iconOf = r => (r.kind === "sci" ? "🔢" : FORMULAS[r.kind]?.icon);
  const summary = (r, n) => (r.kind === "sci" ? "= " + r.rows?.[0]?.[1] : (r.rows || []).slice(-n).map(([a, v, u]) => `${tr(a)} ${show(v)} ${u}`).join(" · "));

  let pending = null; // a saved record to put back into the calculator
  const openCalc = rec => { pending = rec || null; dispatchEvent(new Event("pm-calc-open")); };

  // ---------- natural ("textbook") display of the expression (with the cursor in it) and of the result ----------
  // sub-expressions whose parentheses are not drawn: numerator, denominator, exponent, under a root …
  const strips = n => (n.t === "bin" ? (n.o === "/" ? [n.a, n.b] : n.o === "^" ? [n.b] : []) : n.t === "fn" && ["√", "sqrt", "cbrt", "root", "abs", "logn"].includes(n.n) ? n.args : []);
  const bare = n => (n.t === "par" ? n.a : n);
  // which node holds the cursor at text position c
  const cursorAt = (tree, c) => {
    const all = [];
    const walk = (n, skip) => {
      if (!(skip && n.t === "par")) all.push(n);
      const st = strips(n);
      for (const k of [n.a, n.b, ...(n.args || [])]) if (k) walk(k, st.includes(k));
    };
    walk(tree, false);
    const inside = all.find(n => n.t === "num" && n.from < c && c < n.to);
    if (inside) return { node: inside, where: c - inside.from };
    const before = all.find(n => n.from === c);
    if (before) return { node: before, where: "before" };
    const after = all.find(n => n.to === c) || [...all].reverse().find(n => n.to < c) || tree;
    return { node: after, where: "after" };
  };
  const caretMark = html`<i className="m-cur"></i>`;
  const draw = (n, cur) => {
    const d = x => draw(x, cur), b = x => draw(bare(x), cur);
    const here = cur?.node === n ? cur.where : null;
    const body = () => {
      switch (n.t) {
        case "num": return typeof here === "number" ? html`<span>${n.src.slice(0, here)}${caretMark}${n.src.slice(here)}</span>` : n.src;
        case "const": return n.n === "j" ? html`<i>j</i>` : n.n === "ans" ? "Ans" : n.n;
        case "var": return html`<i>${n.n}</i>`;
        case "par": return html`<span>(${d(n.a)})</span>`;
        case "neg": return html`<span>−${d(n.a)}</span>`;
        case "post": return html`<span>${d(n.a)}${n.o}</span>`;
        case "fn": {
          const [x, y] = n.args;
          if (n.n === "√" || n.n === "sqrt") return html`<span className="m-sq">√<span>${b(x)}</span></span>`;
          if (n.n === "cbrt" || n.n === "root") return html`<span className="m-sq"><sup>${n.n === "cbrt" ? 3 : b(y)}</sup>√<span>${b(x)}</span></span>`;
          if (n.n === "abs") return html`<span>|${b(x)}|</span>`;
          if (n.n === "logn") return html`<span>log<sub>${b(y)}</sub>(${b(x)})</span>`;
          const name = { asin: "sin⁻¹", acos: "cos⁻¹", atan: "tan⁻¹", asinh: "sinh⁻¹", acosh: "cosh⁻¹", atanh: "tanh⁻¹", ncr: "nCr", npr: "nPr" }[n.n] || n.n;
          return html`<span>${name}(${n.args.map((a, i) => html`<span key=${i}>${i ? "; " : ""}${d(a)}</span>`)})</span>`;
        }
        case "bin": {
          if (n.o === "/") return html`<span className="m-frac"><span>${b(n.a)}</span><span>${b(n.b)}</span></span>`;
          if (n.o === "^") return html`<span>${d(n.a)}<sup>${b(n.b)}</sup></span>`;
          const sign = n.o === "*" ? (n.imp ? "" : "×") : n.o === "-" ? "−" : n.o;
          return html`<span>${d(n.a)}${sign}${d(n.b)}</span>`;
        }
        default: return html`<span className="m-box">${here != null && caretMark}</span>`;
      }
    };
    if (here === "before" && n.t !== "empty") return html`<span>${caretMark}${body()}</span>`;
    if (here === "after" && n.t !== "empty") return html`<span>${body()}${caretMark}</span>`;
    return body();
  };
  const stack = (top, bottom) => html`<span className="m-frac"><span>${top}</span><span>${bottom}</span></span>`;
  const drawValue = (value, root, view) => {
    if (root && !view.eng && value.im === 0 && (root.den > 1 || root.terms.some(x => x[0] !== 1))) return root.den === 1 ? exactTop(root) : stack(exactTop(root), root.den);
    return valueParts(value, view).map((x, i) => html`<span key=${i}>${x.sign || ""}${x.num.s !== undefined ? x.num.s
      : stack(x.num.pi ? (Math.abs(x.num.p) === 1 ? (x.num.p < 0 ? "−π" : "π") : x.num.p + "π") : x.num.p, x.num.q)}${x.suffix || ""}</span>`);
  };

  // ---------- keys: [label, action, SHIFT label, action, ALPHA label (variable)] ----------
  const TOP = [["Abs", "abs(", "arg", "arg(", ""], ["x³", "^3", "%", "%", ""], ["x⁻¹", "^(-1)", "x!", "!", ""], ["log▫", "logn(", "nCr", "ncr(", ""]];
  const MID = [
    ["▫/▫", "frac", "π", "π"], ["√▫", "√(", "∛", "cbrt("], ["x²", "^2", "e", "e"], ["x▫", "^(", "▫√", "root("], ["log", "log(", "10▫", "10^("], ["ln", "ln(", "e▫", "e^("],
    ["(−)", "-", "∠", "∠", "A"], ["j", "j", "conj", "conj(", "B"], ["hyp", "hyp", "Re", "re(", "C"], ["sin", "sin(", "sin⁻¹", "asin(", "D"], ["cos", "cos(", "cos⁻¹", "acos(", "x"], ["tan", "tan(", "tan⁻¹", "atan(", "y"],
    ["RCL", "rcl", "STO", "sto"], ["ENG", "eng", "r∠θ", "form", ""], ["(", "(", "Im", "im("], [")", ")", ";", ";"], ["S⇔D", "sd", "nPr", "npr("], ["M+", "mplus", "M−", "mminus", "M"],
  ];
  const NUMS = [
    ["7", "7"], ["8", "8"], ["9", "9"], ["DEL", "del"], ["AC", "clear"],
    ["4", "4"], ["5", "5"], ["6", "6"], ["×", "×"], ["÷", "÷"],
    ["1", "1"], ["2", "2"], ["3", "3"], ["+", "+"], ["−", "−"],
    ["0", "0", "▸|", "jump"], [".", "."], ["×10▫", "×10^(", "π", "π"], ["Ans", "ans"], ["=", "enter"],
  ];
  const PAIRS = { "root(": "root(;)", "logn(": "logn(;)", "ncr(": "ncr(;)", "npr(": "npr(;)" };

  function Calculator({ data, actions, wide }) {
    const [s, setS] = useState(() => ({ tab: "sci", formula: "droopf", inputs: {}, modes: {}, variants: {}, unit: "deg", form: "rect", frac: true, eng: false, expr: "", ans: 0, vars: {}, hist: [], project: "", ...load(STORE, {}) }));
    const set = o => setS(x => { const n = { ...x, ...(typeof o === "function" ? o(x) : o) }; keep(STORE, n); return n; });
    const [err, setErr] = useState("");
    const [done, setDone] = useState(false); // "=" was pressed: the next entry starts a new line (an operator continues with ans)
    const [shift, setShift] = useState(false);
    const [label, setLabel] = useState("");
    const [armed, setArmed] = useState("");
    const input = useRef(null);
    const route = actions.route?.() || {};
    // on a project page the calculator belongs to that project
    useEffect(() => { if (route.view === "project" && route.projectId) set({ project: route.projectId }); }, [route.projectId]); // eslint-disable-line
    const projects = data.projects || [];
    const pid = projects.some(p => p.id === s.project) ? s.project : "";

    const apply = r => {
      if (!r) return;
      set({ project: r.projectId });
      if (r.kind === "sci") set({ tab: "sci", expr: r.expr, unit: r.unit || "deg" });
      else if (FORMULAS[r.kind]) set(x => ({ tab: "forms", formula: r.kind, inputs: { ...x.inputs, [r.kind]: r.inputs }, modes: { ...x.modes, [r.kind]: r.mode }, variants: { ...x.variants, [r.kind]: r.variant } }));
      setDone(false);
      setLabel(r.label || "");
    };
    useEffect(() => {
      const take = () => { apply(pending); pending = null; };
      take();
      addEventListener("pm-calc-open", take);
      return () => removeEventListener("pm-calc-open", take);
    }, []); // eslint-disable-line

    const opt = { unit: s.unit, ans: s.ans, vars: s.vars };
    const view = { form: s.form, unit: s.unit, frac: s.frac, eng: s.eng };
    const [pos, setPos] = useState(s.expr.length);
    const at = Math.min(pos, s.expr.length);
    const [pend, setPend] = useState(""); // "sto" / "rcl": the next variable key stores / recalls
    const [alpha, setAlpha] = useState(false);
    const [hyp, setHyp] = useState(false);
    const [back, setBack] = useState(-1); // ▲▼ replay of earlier calculations
    let tree = null, value = null, root = null;
    try {
      tree = parse(s.expr);
      if (s.expr.trim()) { value = compute(tree, opt); root = s.frac ? exact(tree, opt) : null; }
    } catch { /* unfinished or wrong – the text stays visible */ }
    const shown = v => (root && !s.eng && v.im === 0 && (root.den > 1 || root.terms.some(x => x[0] !== 1)) ? exactText(root) : text(v, view));

    // the cursor goes where the key put it, right after the new text is in the field
    const next = useRef(null);
    const [, moved] = useState(0);
    const caret = c => { next.current = c; setPos(c); moved(n => n + 1); };
    useLayoutEffect(() => {
      if (next.current == null || !input.current) return;
      input.current.focus();
      input.current.setSelectionRange(next.current, next.current);
      next.current = null;
    });
    const put = (expr, c) => { set({ expr }); setErr(""); setDone(false); setBack(-1); caret(c); };

    const type = ins => {
      let expr = s.expr, a = at;
      if (done) { expr = /^[-+−×÷*/^!%∠]/.test(ins) ? "ans" : ""; a = expr.length; }
      const head = expr.slice(0, a), tail = expr.slice(a);
      if (ins === "frac") {
        // a number just typed becomes the numerator
        const n = head.match(/(\d+\.?\d*|\.\d+)$/)?.[0] || "";
        const pre = head.slice(0, head.length - n.length);
        return put(pre + "(" + n + ")/()" + tail, pre.length + (n ? n.length + 4 : 1));
      }
      const full = PAIRS[ins] || (ins.endsWith("(") && ins !== "(" ? ins + ")" : ins);
      return put(head + full + tail, a + ins.length);
    };
    const move = dir => {
      const all = stops(s.expr);
      const to = dir < 0 ? [...all].reverse().find(c => c < at) : all.find(c => c > at);
      setDone(false);
      caret(to ?? (dir < 0 ? s.expr.length : 0));
    };
    // ▲▼: between numerator and denominator, otherwise through the earlier calculations
    const vertical = dir => {
      let hit = null;
      const walk = n => {
        if (n.t === "bin" && n.o === "/" && n.from <= at && at <= n.to) hit = n;
        for (const k of [n.a, n.b, ...(n.args || [])]) if (k) walk(k);
      };
      if (tree && !done) walk(tree);
      const inner = n => (n.t === "par" ? n.to - 1 : n.to);
      if (hit && dir > 0 && at <= hit.a.to) return caret(inner(hit.b));
      if (hit && dir < 0 && at >= hit.b.from) return caret(inner(hit.a));
      const i = Math.max(-1, Math.min(s.hist.length - 1, back - dir));
      if (i < 0) return undefined;
      const h = s.hist[i];
      set({ expr: h.expr, unit: h.unit });
      setErr(""); setDone(false); setBack(i);
      return caret(h.expr.length);
    };
    const jump = () => {
      const i = s.expr.indexOf("()", at);
      caret(i >= 0 ? i + 1 : s.expr.indexOf(")", at) >= 0 ? s.expr.indexOf(")", at) + 1 : s.expr.length);
    };
    const del = () => {
      if (done) { setDone(false); return caret(s.expr.length); }
      const tpl = s.expr.indexOf("()/()", Math.max(0, at - 4));
      if (tpl >= 0 && tpl < at && at <= tpl + 5) return put(s.expr.slice(0, tpl) + s.expr.slice(tpl + 5), tpl);
      if (!at) return undefined;
      const from = [...stops(s.expr)].reverse().find(c => c < at);
      const cut = s.expr.slice(from, at);
      if (cut.endsWith("(") && s.expr[at] === ")") return put(s.expr.slice(0, from) + s.expr.slice(at + 1), from);
      if (cut.endsWith("(") && s.expr.slice(at).includes(")")) return move(-1); // never leave a lonely bracket
      if (cut === ")" || (cut === "/" && s.expr[from - 1] === ")")) return move(-1);
      return put(s.expr.slice(0, from) + s.expr.slice(at), from);
    };
    const enter = () => {
      if (!s.expr.trim()) return;
      try {
        const v = compute(parse(s.expr), opt);
        set(x => ({ ans: v, hist: [{ expr: x.expr, unit: x.unit, out: shown(v) }, ...x.hist.filter(h => h.expr !== x.expr)].slice(0, 30) }));
        setErr(""); setDone(true); setBack(-1);
      } catch (e) { setErr(t("clcError") + " " + e.message); }
    };
    const memory2 = sign => {
      try {
        const v = compute(parse(s.expr || "ans"), opt), m = s.vars.M || { re: 0, im: 0 };
        set(x => ({ ans: v, vars: { ...x.vars, M: { re: m.re + sign * v.re, im: m.im + sign * v.im } } }));
        setDone(true);
      } catch (e) { setErr(t("clcError") + " " + e.message); }
    };
    const act = ins => {
      switch (ins) {
        case "enter": return enter();
        case "clear": { put("", 0); return undefined; }
        case "del": return del();
        case "jump": return jump();
        case "sd": return set({ frac: !s.frac, eng: false });
        case "eng": return set({ eng: !s.eng, frac: false });
        case "form": return set({ form: s.form === "polar" ? "rect" : "polar" });
        case "mplus": return memory2(1);
        case "mminus": return memory2(-1);
        case "sto": case "rcl": return setPend(pend === ins ? "" : ins);
        case "hyp": return setHyp(!hyp);
        default: return type(hyp && /^a?(sin|cos|tan)\($/.test(ins) ? ins.replace("(", "h(") : ins);
      }
    };
    // one key of the keypad: SHIFT / ALPHA / STO / RCL pick what it does
    const press = ([, ins, , sIns, variable]) => {
      if (variable && (alpha || pend)) {
        if (pend === "sto") {
          try { const v = compute(parse(s.expr || "ans"), opt); set(x => ({ vars: { ...x.vars, [variable]: v }, ans: v })); setDone(true); } catch (e) { setErr(t("clcError") + " " + e.message); }
        } else type(variable);
        setPend(""); setAlpha(false); setShift(false);
        return;
      }
      const todo = shift && sIns ? sIns : ins;
      setShift(false); setAlpha(false);
      if (todo !== "hyp") setHyp(false);
      act(todo);
    };
    const onKey = e => {
      if (e.key === "Enter" || e.key === "=") { e.preventDefault(); return enter(); }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); return vertical(e.key === "ArrowUp" ? -1 : 1); }
      if (e.key === "Tab" && s.expr.includes("()")) { e.preventDefault(); return jump(); }
      if (done && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { e.preventDefault(); return type(e.key); }
      return undefined;
    };

    const save = async rec => {
      await api.save("calcs", { projectId: pid, label: label.trim(), at: Date.now(), ...rec });
      setLabel("");
      await actions.refresh?.();
      actions.toast?.("💾 " + (pid ? t("clcSavedTo", { p: projects.find(p => p.id === pid).name }) : t("clcSaved")));
    };
    const saveSci = () => {
      if (value) save({ kind: "sci", expr: s.expr, unit: s.unit, rows: [[s.expr, shown(value), ""]] });
    };

    const F = FORMULAS[s.formula] || FORMULAS.droopf, fk = FORMULAS[s.formula] ? s.formula : "droopf";
    const vals = { ...defaults(fk), ...s.inputs[fk] };
    const mode = s.modes[fk] || F.modes?.[0][0], variant = s.variants[fk] || F.variants?.[0][0];
    const rows = runFormula(fk, vals, mode, variant);
    const setIn = (k, v) => set(x => ({ inputs: { ...x.inputs, [fk]: { ...defaults(fk), ...x.inputs[fk], [k]: v } } }));

    const saved = (data.calcs || []).filter(r => !pid || r.projectId === pid).sort((a, b) => b.at - a.at);
    const remove = r => {
      if (!actions.main && armed !== r.id) return setArmed(r.id); // the small window has no Undo: ask by a second click
      return api.remove("calcs", r.id).then(() => actions.refresh?.());
    };
    const excel = () => {
      const cells = ["date", null, "name", "in", "out", "val", "unit"].map((k, c) => ({ r: 0, c, v: k ? t("clcCol_" + k) : t("project"), fmt: "header" }));
      let r = 1;
      for (const x of saved) {
        const inputs = x.kind === "sci" ? x.expr : FORMULAS[x.kind]?.fields.filter(f => x.inputs?.[f[0]] !== "" && x.inputs?.[f[0]] != null).map(f => `${tr(f[1])}=${x.inputs[f[0]]}`).join("; ");
        for (const [n, v, u] of x.rows || []) {
          [new Date(x.at).toLocaleDateString(sdk.loc()), projects.find(p => p.id === x.projectId)?.name || "", nameOf(x), inputs || "", tr(n), typeof v === "number" ? v : tr(v ?? ""), u]
            .forEach((val, c) => cells.push({ r, c, v: val ?? "" }));
          r++;
        }
      }
      sdk.xlsx(t("clcTitle"), [{ name: t("clcTitle").slice(0, 28), cols: [12, 24, 30, 60, 22, 18, 8], cells }]).catch(e => actions.toast?.("⚠ " + sdk.errText(e)));
    };

    const seg = (items, cur, put, title) => html`<div className="seg sm" title=${title || ""}>${items.map(([k, l]) => html`<button key=${String(k)} className=${cur === k ? "on" : ""} onMouseDown=${e => e.preventDefault()} onClick=${() => put(k)}>${l}</button>`)}</div>`;
    const hold = e => e.preventDefault(); // keys must not take the focus from the expression
    const key = (k, cls) => html`<div key=${k[0]} className="clc-k">
      <span className="clc-hint"><b>${k[2] || ""}</b><em>${k[4] || ""}</em></span>
      <button className=${cls + (pend && k[4] ? " ready" : "")} onMouseDown=${hold} onClick=${() => press(k)}>${k[0]}</button></div>`;
    const round = (label2, hint, on, fn) => html`<div className="clc-k"><span className="clc-hint"><b>${hint || ""}</b></span><button className=${"clc-round" + (on ? " on" : "")} onMouseDown=${hold} onClick=${fn}>${label2}</button></div>`;
    const cursor = done || !tree ? null : cursorAt(tree, at);

    const sci = html`<div className="clc-sci">
      <div className="clc-body">
        <div className="clc-brand"><b>PM fx</b><span>NATURAL DISPLAY</span><i></i><button title=${t("clcSaveHint")} onMouseDown=${hold} onClick=${saveSci} disabled=${!value}>💾</button></div>
        <div className="clc-lcd" onClick=${() => input.current?.focus()}>
          <div className="clc-ind"><span className=${shift ? "on" : ""}>S</span><span className=${alpha ? "on" : ""}>A</span><span className=${s.vars.M?.re || s.vars.M?.im ? "on" : ""}>M</span>
            <span className=${pend ? "on" : ""}>${(pend || "sto").toUpperCase()}</span><span className=${hyp ? "on" : ""}>hyp</span><i></i>
            <button title=${t("clcAngle")} onMouseDown=${hold} onClick=${() => set({ unit: s.unit === "deg" ? "rad" : s.unit === "rad" ? "grad" : "deg" })}>${s.unit === "deg" ? "D" : s.unit === "rad" ? "R" : "G"}</button>
            <button title=${t("clcForm")} onMouseDown=${hold} onClick=${() => act("form")}>${s.form === "polar" ? "r∠θ" : "a+bj"}</button>
            <button title=${t("clcFrac")} onMouseDown=${hold} onClick=${() => act("sd")}>${s.eng ? "ENG" : s.frac ? "Math" : "Dec"}</button>
            <span className=${s.hist.length ? "on" : ""}>▲</span></div>
          <div className="clc-math">${tree ? draw(tree, cursor) : html`<span>${s.expr.slice(0, at)}${caretMark}${s.expr.slice(at)}</span>`}</div>
          <button className=${"clc-result" + (err ? " bad" : done ? " done" : "")} title=${t("clcCopy")} onClick=${() => value && copy(shown(value), actions)}>
            ${err ? err : value ? drawValue(value, root, view) : " "}</button>
          <input ref=${input} className="clc-expr" value=${s.expr} spellCheck=${false} autoFocus=${!wide} aria-label=${t("clcTypeHere")}
            onChange=${e => { set({ expr: e.target.value }); setPos(e.target.selectionStart); setErr(""); setDone(false); }} onSelect=${e => setPos(e.target.selectionStart)} onKeyDown=${onKey} />
        </div>
        <div className="clc-top">
          ${round("SHIFT", "", shift, () => { setShift(!shift); setAlpha(false); })}
          ${round("ALPHA", "", alpha, () => { setAlpha(!alpha); setShift(false); })}
          <div className="clc-pad">
            <button className="u" title="▲" onMouseDown=${hold} onClick=${() => vertical(-1)}>▲</button>
            <button className="l" title="◀" onMouseDown=${hold} onClick=${() => move(-1)}>◀</button>
            <span>REPLAY</span>
            <button className="r" title="▶" onMouseDown=${hold} onClick=${() => move(1)}>▶</button>
            <button className="d" title="▼" onMouseDown=${hold} onClick=${() => vertical(1)}>▼</button>
          </div>
          ${round("MODE", "SETUP", false, () => { if (shift) { act("form"); setShift(false); } else set({ unit: s.unit === "deg" ? "rad" : s.unit === "rad" ? "grad" : "deg" }); })}
          ${round("ON", "", false, () => { put("", 0); setShift(false); setAlpha(false); setPend(""); setHyp(false); })}
          ${TOP.map(k => key(k, "clc-fn"))}
        </div>
        <div className="clc-mid">${MID.map(k => key(k, "clc-fn"))}</div>
        <div className="clc-num">${NUMS.map(k => key(k, "clc-n" + (k[1] === "del" || k[1] === "clear" ? " orange" : "")))}</div>
      </div>
    </div>`;

    const forms = html`<div className="clc-forms">
      <div className="clc-pick">${Object.entries(FORMULAS).map(([k, f]) => html`<button key=${k} className=${k === fk ? "on" : ""} onClick=${() => set({ formula: k })}>${f.icon} ${t(f.name)}</button>`)}</div>
      ${F.modes && html`<div className="clc-row"><span className="muted">${t(F.given ? "clcGiven" : "clcFind")}</span>
        ${seg(F.modes, mode, k => set(x => ({ modes: { ...x.modes, [fk]: k } })))}</div>`}
      ${F.variants && html`<div className="clc-row"><select value=${variant} onChange=${e => set(x => ({ variants: { ...x.variants, [fk]: e.target.value } }))}>${F.variants.map(([k, l]) => html`<option key=${k} value=${k}>${t(l)}</option>`)}</select></div>`}
      <div className="clc-fields">${F.fields.filter(f => !f[4] || f[4] === mode).map(([k, l, unit]) => html`<label key=${fk + k}><span>${tr(l)} <em>${unit}</em></span>
        <input value=${vals[k]} inputMode="decimal" onChange=${e => setIn(k, e.target.value)} onFocus=${e => e.target.select()} /></label>`)}</div>
      <div className="clc-out">${rows.map(([n, v, u], i) => html`<button key=${i} className="clc-res" title=${t("clcCopy")} onClick=${() => copy(show(v), actions)}><span>${tr(n)}</span><b>${show(v)}</b><em>${u}</em></button>`)}</div>
      <div className="clc-row"><input className="clc-label" value=${label} placeholder=${t("clcLabelPh")} onChange=${e => setLabel(e.target.value)} />
        <button className="primary sm" onClick=${() => save({ kind: fk, inputs: vals, mode, variant, rows: rows.map(([n, v, u]) => [n, typeof v === "number" && !Number.isFinite(v) ? "—" : v, u]) })}>💾 ${t("save")}</button></div>
      <p className="muted clc-eq">${F.eq}${F.note ? " · " + t(F.note) : ""}</p>
      <button className="ghost sm" onClick=${() => set(x => ({ inputs: { ...x.inputs, [fk]: defaults(fk) } }))}>↺ ${t("clcExample")}</button>
    </div>`;

    const memory = html`<div className="clc-mem">
      ${saved.length === 0 && html`<p className="muted">${t("clcEmpty")}</p>`}
      ${saved.map(r => html`<div key=${r.id} className="clc-item">
        <button className="clc-item-main" title=${t("clcUse")} onClick=${() => apply(r)}>
          <b>${iconOf(r)} ${nameOf(r)}</b>
          <small className="muted">${!pid && r.projectId ? (projects.find(p => p.id === r.projectId)?.name || "") + " · " : ""}${new Date(r.at).toLocaleString(sdk.loc(), { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</small>
          <span>${summary(r, 3)}</span>
        </button>
        <button className="ghost sm danger" title=${t("delete")} onClick=${() => remove(r)}>${armed === r.id ? "✕ ?" : "✕"}</button>
      </div>`)}
      ${saved.length > 0 && html`<button className="ghost sm" onClick=${excel}>📊 ${t("clcExcel")}</button>`}
    </div>`;

    const project = html`<select className="clc-proj" title=${t("project")} value=${pid} onChange=${e => set({ project: e.target.value })}>
      <option value="">${s.tab === "mem" ? t("clcAllProjects") : t("clcNoProject")}</option>
      ${projects.filter(p => p.status !== "done" || p.id === pid).map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>`;

    if (wide) return html`<div className="clc-wide">
      <section className="panel"><h2>🔢 ${t("clcSci")}</h2>${sci}</section>
      <section className="panel"><h2>ƒ ${t("clcForms")}</h2>${forms}</section>
      <section className="panel"><h2>🗂 ${t("clcMemory")} <span className="sp"></span>${project}</h2>${memory}</section>
    </div>`;
    return html`<div className="clc-box">
      <div className="clc-tabs">
        <div className="seg sm">${[["sci", "🔢"], ["forms", "ƒ " + t("clcForms")], ["mem", "🗂 " + (saved.length || "")]].map(([k, l]) => html`<button key=${k} className=${s.tab === k ? "on" : ""} title=${t(k === "sci" ? "clcSci" : k === "forms" ? "clcForms" : "clcMemory")} onClick=${() => set({ tab: k })}>${l}</button>`)}</div>
        ${project}
      </div>
      <div className="clc-scroll">${s.tab === "forms" ? forms : s.tab === "mem" ? memory : sci}</div>
    </div>`;
  }

  // floating button + panel (drag the button or the panel's header anywhere)
  function Float({ data, actions }) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(() => load("pm-calc-pos", { r: 24, b: 74 }));
    const [panel, setPanel] = useState(() => load("pm-calc-panel", { r: 90, b: 16 }));
    const [hidden, setHidden] = useState(() => load("pm-calc-hidden", false));
    const moved = useRef(false);
    useEffect(() => {
      const on = () => setOpen(true), toggle = () => setOpen(o => !o), pref = () => setHidden(load("pm-calc-hidden", false));
      addEventListener("pm-calc-open", on);
      addEventListener("pm-calc-toggle", toggle);
      addEventListener("pm-calc-pref", pref);
      return () => { removeEventListener("pm-calc-open", on); removeEventListener("pm-calc-toggle", toggle); removeEventListener("pm-calc-pref", pref); };
    }, []);
    const drag = (e, p0, put, store, w, h) => {
      if (e.button !== 0 || (store === "pm-calc-panel" && e.target.closest("button"))) return;
      const sx = e.clientX, sy = e.clientY;
      let last = p0;
      moved.current = false;
      const mv = ev => {
        if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) moved.current = true;
        if (!moved.current) return;
        last = { r: Math.max(6, Math.min(innerWidth - w, p0.r - (ev.clientX - sx))), b: Math.max(6, Math.min(innerHeight - h, p0.b - (ev.clientY - sy))) };
        put(last);
      };
      const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); keep(store, last); };
      addEventListener("pointermove", mv);
      addEventListener("pointerup", up);
    };
    const pop = () => { api.call("tool_window", { name: "calc" }).then(() => setOpen(false)).catch(e => actions.toast("⚠ " + sdk.errText(e))); };
    return html`<${sdk.Fragment}>
      ${!hidden && html`<button className=${"clc-fab" + (open ? " on" : "") + (pos.r === 24 && pos.b === 74 && load("pm-calc-pos", null) == null ? " docked" : "")} style=${{ right: pos.r, bottom: pos.b }} title=${t("clcTitle") + " (Ctrl+Shift+C)"}
        onPointerDown=${e => drag(e, pos, setPos, "pm-calc-pos", 40, 40)} onClick=${() => !moved.current && setOpen(o => !o)}>🧮</button>`}
      ${open && html`<div className="clc-pop" style=${{ right: Math.min(panel.r, Math.max(6, innerWidth - 400)), bottom: Math.min(panel.b, Math.max(6, innerHeight - 300)) }} onKeyDown=${e => e.key === "Escape" && setOpen(false)}>
        <div className="clc-head" onPointerDown=${e => drag(e, panel, setPanel, "pm-calc-panel", 120, 120)}>
          <b>🧮 ${t("clcTitle")}</b><span className="sp"></span>
          ${window.pm.native && html`<button className="ghost sm" title=${t("clcPopOut")} onClick=${pop}>⧉</button>`}
          <button className="ghost sm" title=${t("close")} onClick=${() => setOpen(false)}>✕</button>
        </div>
        <${Calculator} data=${data} actions=${{ ...actions, main: true }} />
      </div>`}
    <//>`;
  }

  const Page = ({ data, actions }) => html`<div className="page">
    <div className="page-head"><h1>${t("clcTitle")}</h1><span className="sp"></span>
      ${window.pm.native && html`<button className="ghost" onClick=${() => api.call("tool_window", { name: "calc" })}>⧉ ${t("clcPopOut")}</button>`}</div>
    <${Calculator} data=${data} actions=${{ ...actions, main: true }} wide=${true} />
  </div>`;

  // project overview: the project's saved results
  function Panel({ data, project }) {
    const list = (data.calcs || []).filter(r => r.projectId === project.id).sort((a, b) => b.at - a.at);
    if (!list.length) return null;
    return html`<section className="panel"><h2>🧮 ${t("clcMemory")} <em>${list.length}</em><span className="sp"></span><button className="ghost sm" onClick=${() => openCalc({ kind: "none", projectId: project.id })}>＋</button></h2>
      <div className="clc-mem">${list.slice(0, 6).map(r => html`<div key=${r.id} className="clc-item"><button className="clc-item-main" title=${t("clcUse")} onClick=${() => openCalc(r)}>
        <b>${iconOf(r)} ${nameOf(r)}</b><span>${summary(r, 2)}</span></button></div>`)}</div>
    </section>`;
  }

  function Settings() {
    const [hidden, setHidden] = useState(() => load("pm-calc-hidden", false));
    const [k, setK] = useState("");
    const [msg, setMsg] = useState("");
    useEffect(() => { window.pm.appOptions?.().then(o => setK(o.extraShortcuts?.["tool-calc"] ?? DEF_KEY)); }, []);
    const flip = () => { keep("pm-calc-hidden", !hidden); setHidden(!hidden); dispatchEvent(new Event("pm-calc-pref")); };
    const saveKey = async () => { try { await window.pm.setAppOptions({ extraShortcuts: { "tool-calc": k } }); setMsg("✓"); } catch (e) { setMsg("⚠ " + sdk.errText(e)); } setTimeout(() => setMsg(""), 2500); };
    return html`<section className="panel"><h2>🧮 ${t("clcTitle")} ${msg && html`<small className="ok-msg">${msg}</small>`}</h2>
      <label className="check"><input type="checkbox" checked=${!hidden} onChange=${flip} /> ${t("clcFloat")}</label>
      ${window.pm.native && html`<${sdk.Fragment}><div className="inline"><input className="sc-input" value=${k} onChange=${e => setK(e.target.value)} onKeyDown=${e => e.key === "Enter" && saveKey()} /><button onClick=${saveKey}>${t("save")}</button></div>
        <p className="muted">${t("clcKeyHelp")}</p><//>`}
    </section>`;
  }

  return {
    id: "calc",
    order: 66,
    collections: ["calcs"],
    i18n: {
      sk: { clcNavDesc: "Zlomky, komplexné čísla, droop, k-faktor – s pamäťou podľa projektu", clcTitle: "Kalkulačka", clcSci: "Kalkulačka", clcForms: "Vzorce", clcMemory: "Uložené výpočty", clcSaved: "Uložené", clcSavedTo: "Uložené do projektu {p}", clcNoProject: "— bez projektu —", clcAllProjects: "Všetky projekty",
        clcEmpty: "Zatiaľ nič. Vyber projekt a pri výpočte daj 💾.", clcUse: "Načítať späť do kalkulačky", clcCopy: "Kopírovať", clcSaveHint: "Uložiť výpočet do pamäte projektu", clcError: "Chyba vo výraze:",
        clcTypeHere: "píš sem alebo klikaj", clcAngle: "Jednotka uhla", clcForm: "Tvar komplexného čísla: algebraický / polárny", clcFrac: "Výsledok ako zlomok / desatinný", clcEng: "Inžiniersky zápis (exponent po troch)", 
        clcFind: "Počítať", clcGiven: "Zadané", clcLabelPh: "Názov (napr. G99 test 1)", clcExample: "Príklad", clcExcel: "Export do Excelu", clcPopOut: "Samostatné okno (vždy navrchu)", clcFloat: "Plávajúce tlačidlo 🧮 v appke",
        clcKeyHelp: "Globálna skratka – kalkulačka nad hociktorým programom (predvolene Ctrl+Alt+Shift+C). V appke Ctrl+Shift+C. Prázdne = vypnuté.",
        clcDroopF: "Droop P(f)", clcDroopU: "Droop Q(U)", clcK: "k-faktor", clcPower: "Výkony a prúd", clcGrid: "Sieť: SCR, ΔU", clcQuad: "Kvadratická rovnica",
        clcDeadband: "Pásmo necitlivosti", clcDroop: "Statika s", clcDpMeas: "Nameraná ΔP", clcDqMeas: "Nameraná ΔQ", clcDiqMeas: "Nameraná ΔIq", clcQlim: "Limit Q", clcQlimited: "Q (obmedzené)", clcIqLimited: "Iq (obmedzený I_max)",
        clcKfull: "ΔIq = k · ΔU (celá zmena, mimo pásma)", clcKminus: "ΔIq = k · (ΔU − pásmo)", clcActive: "Mimo pásma", clcYes: "áno", clcNo: "nie", clcDuUsed: "ΔU do výpočtu",
        clcSignQ: "Kladné Q = dodávka do siete (pri vyššom napätí sa odoberá)", clcKnote: "Kladný ΔIq = kapacitný prúd pri poklese napätia. Variant a pásmo over v grid code projektu.", clcGridNote: "ΔP, ΔQ kladné = dodávka do siete; ΔU je približný (malé zmeny)",
        clcCol_date: "Dátum", clcCol_name: "Výpočet", clcCol_in: "Vstupy", clcCol_out: "Veličina", clcCol_val: "Hodnota", clcCol_unit: "Jednotka" },
      en: { clcNavDesc: "Fractions, complex numbers, droop, k-factor – memory per project", clcTitle: "Calculator", clcSci: "Calculator", clcForms: "Formulas", clcMemory: "Saved calculations", clcSaved: "Saved", clcSavedTo: "Saved to project {p}", clcNoProject: "— no project —", clcAllProjects: "All projects",
        clcEmpty: "Nothing yet. Pick a project and press 💾 on a calculation.", clcUse: "Load back into the calculator", clcCopy: "Copy", clcSaveHint: "Save the calculation to the project's memory", clcError: "Error in the expression:",
        clcTypeHere: "type here or click", clcAngle: "Angle unit", clcForm: "Complex number form: rectangular / polar", clcFrac: "Result as fraction / decimal", clcEng: "Engineering notation (exponent in steps of 3)", 
        clcFind: "Find", clcGiven: "Given", clcLabelPh: "Name (e.g. G99 test 1)", clcExample: "Example", clcExcel: "Export to Excel", clcPopOut: "Own window (always on top)", clcFloat: "Floating 🧮 button in the app",
        clcKeyHelp: "Global shortcut – the calculator over any program (default Ctrl+Alt+Shift+C). In the app Ctrl+Shift+C. Empty = off.",
        clcDroopF: "Droop P(f)", clcDroopU: "Droop Q(U)", clcK: "k-factor", clcPower: "Power and current", clcGrid: "Grid: SCR, ΔU", clcQuad: "Quadratic equation",
        clcDeadband: "Deadband", clcDroop: "Droop s", clcDpMeas: "Measured ΔP", clcDqMeas: "Measured ΔQ", clcDiqMeas: "Measured ΔIq", clcQlim: "Q limit", clcQlimited: "Q (limited)", clcIqLimited: "Iq (limited by I_max)",
        clcKfull: "ΔIq = k · ΔU (whole change, outside deadband)", clcKminus: "ΔIq = k · (ΔU − deadband)", clcActive: "Outside deadband", clcYes: "yes", clcNo: "no", clcDuUsed: "ΔU used",
        clcSignQ: "Positive Q = export to the grid (absorbed when the voltage is high)", clcKnote: "Positive ΔIq = capacitive current in a voltage dip. Check the variant and deadband in the project's grid code.", clcGridNote: "ΔP, ΔQ positive = export to the grid; ΔU is approximate (small changes)",
        clcCol_date: "Date", clcCol_name: "Calculation", clcCol_in: "Inputs", clcCol_out: "Quantity", clcCol_val: "Value", clcCol_unit: "Unit" },
    },
    nav: { section: "tools", order: 90, icon: ICON, label: "clcTitle", desc: "clcNavDesc", view: Page },
    floating: [{ order: 20, view: Float }],
    windows: { calc: { title: "clcTitle", view: ({ data, actions }) => html`<${Calculator} data=${data} actions=${actions} />` } },
    overview: [{ order: 55, view: Panel }],
    settings: [{ order: 32, view: Settings }],
    keys: [{ key: "c", ctrl: true, shift: true, label: "clcTitle", run: () => dispatchEvent(new Event("pm-calc-toggle")) }],
    commands: () => [{ id: "calc", icon: "🧮", label: t("clcTitle"), keys: "calculator kalkulačka droop k-factor k-faktor vzorce formulas scr complex komplexné zlomok fraction polar", run: () => openCalc() }],
    onProjectDelete: pid => api.where("calcs", "projectId", pid),
    // first start: register the default global shortcut once
    init: () => { if (window.pm.native) window.pm.appOptions?.().then(o => { if (!o.extraShortcuts || !("tool-calc" in o.extraShortcuts)) window.pm.setAppOptions({ extraShortcuts: { "tool-calc": DEF_KEY } }).catch(() => {}); }); },
    css: `
.clc-fab { position: fixed; z-index: 59; width: 40px; height: 40px; border-radius: 50%; font-size: 19px; opacity: .6; transition: opacity .15s; background: var(--card); border: 1px solid var(--border); box-shadow: 0 8px 24px rgba(0,0,0,.25); cursor: grab; touch-action: none; padding: 0; }
.clc-fab:hover, .clc-fab.on { border-color: var(--accent); opacity: 1; }
.clc-pop { position: fixed; z-index: 62; width: min(390px, calc(100vw - 12px)); height: min(740px, calc(100vh - 60px)); display: flex; flex-direction: column; background: var(--card); border: 1px solid var(--border); border-radius: 16px; box-shadow: 0 24px 70px rgba(0,0,0,.35); overflow: hidden; }
.clc-head { display: flex; align-items: center; gap: 6px; padding: 8px 10px; border-bottom: 1px solid var(--border); cursor: move; user-select: none; touch-action: none; }
.clc-head .sp { flex: 1; }
.clc-box { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.clc-tabs { display: flex; gap: 6px; padding: 8px 10px 0; align-items: center; } .clc-tabs .clc-proj { flex: 1; min-width: 0; font-size: 12px; }
.clc-scroll { overflow-y: auto; padding: 10px; flex: 1; min-height: 0; }
.clc-wide { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; align-items: start; }
.clc-sci, .clc-forms, .clc-mem { display: flex; flex-direction: column; gap: 7px; }
.clc-body { background: linear-gradient(160deg, #3b3d46, #1f2025 60%); border-radius: 18px 18px 26px 26px; padding: 10px 12px 14px; color: #e8e9ee; box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 6px 18px rgba(0,0,0,.35); max-width: 380px; width: 100%; margin: 0 auto; display: flex; flex-direction: column; gap: 6px; flex: none; }
.clc-brand { display: flex; align-items: center; gap: 8px; } .clc-brand b { letter-spacing: .06em; font-size: 14px; } .clc-brand span { font: italic 700 10px "PM Inter", sans-serif; color: #e08a8a; letter-spacing: .08em; } .clc-brand i { flex: 1; }
.clc-body .clc-brand button { background: none; border: 0; padding: 0 4px; font-size: 14px; }
.clc-lcd { position: relative; background: linear-gradient(180deg, #bfcdb6, #cfdcc6); color: #17200f; border: 3px solid #14151a; border-radius: 8px; padding: 3px 8px 6px; min-height: 126px; display: flex; flex-direction: column; box-shadow: inset 0 2px 6px rgba(0,0,0,.25); }
.clc-ind { display: flex; gap: 6px; align-items: center; font: 700 9.5px/1.4 "PM Inter", sans-serif; } .clc-ind i { flex: 1; } .clc-ind span { opacity: .13; } .clc-ind span.on { opacity: 1; }
.clc-lcd .clc-ind button { background: none; border: 0; box-shadow: none; padding: 0 2px; font: inherit; color: inherit; min-height: 0; }
.clc-math { font: 20px/1.45 "Cambria Math", Cambria, serif; min-height: 54px; display: flex; align-items: center; overflow-x: auto; white-space: nowrap; flex: 1; scrollbar-width: none; }
.clc-math span, .clc-result span { white-space: nowrap; }
.clc-lcd input.clc-expr { position: absolute; left: 0; bottom: 0; width: 1px; height: 1px; opacity: 0; border: 0; padding: 0; box-shadow: none; }
.clc-lcd button.clc-result { width: 100%; display: flex; justify-content: flex-end; align-items: center; background: none; border: 0; box-shadow: none; padding: 0; min-height: 38px; font: 22px "Cambria Math", Cambria, serif; color: rgba(23,32,15,.45); overflow-x: auto; }
.clc-lcd button.clc-result.done { color: #17200f; font-size: 27px; font-weight: 600; } .clc-lcd button.clc-result.bad { color: #7a1010; font: 700 12px "PM Inter", sans-serif; }
.m-frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 3px; line-height: 1.15; font-size: .85em; }
.m-frac > span:first-child { border-bottom: 1.5px solid currentColor; padding: 0 3px; } .m-frac > span:last-child { padding: 0 3px; }
.m-sq > span { border-top: 1.5px solid currentColor; padding: 0 2px; } .m-sq sup { font-size: .6em; margin-right: -4px; }
.m-box { display: inline-block; min-width: .6em; height: .8em; border: 1px dashed currentColor; vertical-align: middle; margin: 0 1px; opacity: .75; }
.m-cur { display: inline-block; width: 2px; height: 1em; margin: 0 -1px; background: currentColor; vertical-align: text-bottom; animation: clcBlink 1s steps(1) infinite; }
@keyframes clcBlink { 50% { opacity: 0; } }
.clc-top, .clc-mid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 2px 7px; }
.clc-num { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3px 9px; margin-top: 2px; }
.clc-k { display: flex; flex-direction: column; min-width: 0; }
.clc-hint { display: flex; justify-content: space-between; gap: 2px; font: 700 9px/12px "PM Inter", sans-serif; height: 12px; white-space: nowrap; } .clc-hint b { color: #e9c46a; } .clc-hint em { color: #f08a9b; font-style: normal; margin-left: auto; }
.clc-body .clc-k button { width: 100%; justify-content: center; text-align: center; border: 0; color: #f2f3f7; border-radius: 7px 7px 11px 11px; box-shadow: 0 3px 0 #0f1013, inset 0 1px 0 rgba(255,255,255,.14); white-space: nowrap; }
.clc-body .clc-k button:active { transform: translateY(2px); box-shadow: 0 1px 0 #0f1013; }
.clc-body .clc-k button.clc-fn { height: 24px; padding: 0; background: #43454f; font-size: 12px; }
.clc-body .clc-k button.clc-fn.ready { background: #7d4450; }
.clc-body .clc-k button.clc-n { height: 36px; padding: 0; background: #d7d9df; color: #1b1c21; font-size: 17px; font-weight: 700; }
.clc-body .clc-k button.clc-n.orange { background: #e8862e; color: #fff; font-size: 13px; }
.clc-body .clc-k button.clc-round { height: 24px; padding: 0; background: #5b4d8a; font-size: 9.5px; font-weight: 800; border-radius: 99px; letter-spacing: .03em; }
.clc-body .clc-k button.clc-round.on { background: #e9c46a; color: #222; }
.clc-pad { grid-column: 3 / span 2; grid-row: 1 / span 2; display: grid; grid-template-columns: 1fr 1.4fr 1fr; grid-template-rows: 1fr 1fr 1fr; align-items: stretch; justify-items: stretch; background: #50525e; border-radius: 50% / 46%; box-shadow: 0 3px 0 #0f1013, inset 0 1px 0 rgba(255,255,255,.18); margin: 2px 0; padding: 2px; }
.clc-body .clc-pad button { background: none; border: 0; box-shadow: none; color: #fff; padding: 0; font-size: 10px; min-height: 0; justify-content: center; }
.clc-pad .u { grid-area: 1 / 2; } .clc-pad .l { grid-area: 2 / 1; } .clc-pad .r { grid-area: 2 / 3; } .clc-pad .d { grid-area: 3 / 2; }
.clc-pad span { grid-area: 2 / 2; align-self: center; justify-self: center; font: 700 7.5px "PM Inter", sans-serif; letter-spacing: .08em; opacity: .7; }
.clc-row { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; } .clc-row input.clc-label { flex: 1; min-width: 0; } .clc-row select { width: 100%; }
.clc-pick { display: flex; flex-wrap: wrap; gap: 4px; } .clc-pick button { font-size: 12px; padding: 4px 8px; border-radius: 99px; } .clc-pick button.on { background: var(--accent); color: #fff; border-color: var(--accent); }
.clc-fields { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
.clc-fields label { display: flex; flex-direction: column; gap: 2px; font-size: 12px; margin: 0; } .clc-fields em { color: var(--muted); font-style: normal; } .clc-fields input { width: 100%; min-width: 0; }
.clc-out { display: flex; flex-direction: column; gap: 2px; }
.clc-out button.clc-res { display: flex; gap: 8px; align-items: baseline; text-align: left; padding: 5px 10px; border-radius: 8px; background: var(--card-2); }
.clc-res span { flex: 1; color: var(--muted); font-size: 12.5px; } .clc-res b { font: 700 15px Consolas, monospace; } .clc-res em { font-style: normal; color: var(--muted); font-size: 12px; min-width: 34px; }
.clc-eq { font-size: 11.5px; margin: 0; }
.clc-item { display: flex; align-items: center; gap: 4px; }
.clc-item button.clc-item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; text-align: left; gap: 1px; padding: 6px 10px; border-radius: 10px; background: var(--card-2); }
.clc-item-main b, .clc-item-main span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .clc-item-main span { font: 12px Consolas, monospace; }
`,
  };
};
