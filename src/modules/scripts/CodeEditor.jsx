// Python editor (CodeMirror 6, MIT). Read-only while locked; colours follow the app theme.
import React, { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { EditorState, Compartment } from "@codemirror/state";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, syntaxHighlighting, indentUnit } from "@codemirror/language";
import { tags as tg } from "@lezer/highlight";
import { indentWithTab } from "@codemirror/commands";

const hl = HighlightStyle.define([
  { tag: [tg.keyword, tg.controlKeyword, tg.definitionKeyword, tg.moduleKeyword], color: "var(--cm-kw)" },
  { tag: [tg.string, tg.special(tg.string)], color: "var(--cm-str)" },
  { tag: [tg.number, tg.bool, tg.null], color: "var(--cm-num)" },
  { tag: [tg.comment, tg.lineComment], color: "var(--cm-com)", fontStyle: "italic" },
  { tag: [tg.function(tg.variableName), tg.function(tg.propertyName)], color: "var(--cm-fn)" },
  { tag: [tg.className, tg.definition(tg.variableName)], color: "var(--cm-def)" },
  { tag: tg.operator, color: "var(--cm-op)" },
]);
const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "12.5px", background: "var(--card-2)", color: "var(--text)", borderRadius: "10px" },
  ".cm-scroller": { fontFamily: 'ui-monospace, "Cascadia Code", Consolas, monospace', lineHeight: "1.5" },
  ".cm-gutters": { background: "transparent", color: "var(--muted)", border: "none" },
  ".cm-activeLine": { background: "color-mix(in srgb, var(--accent) 7%, transparent)" },
  ".cm-activeLineGutter": { background: "transparent", color: "var(--text)" },
  ".cm-cursor": { borderLeftColor: "var(--accent)" },
  "&.cm-focused": { outline: "1px solid color-mix(in srgb, var(--accent) 50%, transparent)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { background: "color-mix(in srgb, var(--accent) 28%, transparent) !important" },
  ".cm-line .pm-ann": { background: "color-mix(in srgb, var(--accent) 14%, transparent)", borderRadius: "3px" },
});

export default function CodeEditor({ value, onChange, readOnly, onSave }) {
  const host = useRef(null);
  const view = useRef(null);
  const ro = useRef(new Compartment());
  const cb = useRef({ onChange, onSave });
  cb.current = { onChange, onSave };
  useEffect(() => {
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value || "",
        extensions: [
          basicSetup, python(), indentUnit.of("    "), keymap.of([indentWithTab, { key: "Mod-s", run: () => { cb.current.onSave?.(); return true; } }]),
          syntaxHighlighting(hl), theme, ro.current.of([EditorState.readOnly.of(!!readOnly), EditorView.editable.of(!readOnly)]),
          EditorView.updateListener.of(u => { if (u.docChanged) cb.current.onChange?.(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
  }, []); // eslint-disable-line
  // external value changes (other script, reset, annotate)
  useEffect(() => {
    const v = view.current;
    if (v && value !== v.state.doc.toString()) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value || "" } });
  }, [value]);
  useEffect(() => {
    view.current?.dispatch({ effects: ro.current.reconfigure([EditorState.readOnly.of(!!readOnly), EditorView.editable.of(!readOnly)]) });
  }, [readOnly]);
  return <div className={"cm-host" + (readOnly ? " ro" : "")} ref={host} />;
}
