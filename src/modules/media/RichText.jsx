// WYSIWYG editor (TipTap, MIT) that reads and writes Markdown – used for notes and project descriptions.
// Images / screenshots: Ctrl+V or 🖼 → stored like own stickers (data folder), in Markdown as ![name](sticker:u:ID).
import React, { useEffect, useRef } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "tiptap-markdown";
import { TableKit } from "@tiptap/extension-table";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight, common } from "lowlight";
import { MathInline } from "./MathNode.js";
import { askText } from "../../core/dialog.jsx";

const lowlight = createLowlight(common); // python, js, json, bash, sql, xml, … (highlight.js, BSD)
import { t } from "../../core/i18n.js";
import { mediaUrl, importBlob } from "./media.js";
import Floats, { newFloat } from "./Floats.jsx";

// inside the editor sticker images use a harmless "data:,sticker:<id>" src (no network request, allowed by the CSP);
// the Markdown on disk keeps the short "sticker:<id>" form
const PFX = "sticker:"; // (the CSP lists sticker: so a stray load attempt is silently ignored)
const toEd = md => String(md || "");
const fromEd = md => String(md || "");
// images whose src is "sticker:<id>" are resolved to the real file (built-in sticker or own blob)
const MediaImage = Image.extend({
  addNodeView() {
    return ({ node }) => {
      const img = document.createElement("img");
      img.className = "rt-img";
      img.alt = node.attrs.alt || "";
      const set = src => {
        img.classList.toggle("rt-sticker", String(src).startsWith(PFX) && !String(src).startsWith(PFX + "u:"));
        if (String(src).startsWith(PFX)) mediaUrl(src.slice(PFX.length), window.__pmData).then(u => (img.src = u));
        else img.src = src;
      };
      set(node.attrs.src);
      return { dom: img, update: n => n.type.name === node.type.name && (set(n.attrs.src), true) };
    };
  },
}).configure({ inline: false, allowBase64: true });

const Btn = ({ on, title, onClick, children }) => (
  <button type="button" className={"rt-b" + (on ? " on" : "")} title={title} onMouseDown={e => e.preventDefault()} onClick={onClick}>{children}</button>
);

// floats / onFloats: free stickers over the text (Floats.jsx) – without onFloats the editor keeps everything inline
export default function RichText({ value, onChange, data, actions, placeholder, compact, onGif, autofocus, editorRef, floats, onFloats }) {
  const last = useRef(value || "");
  const box = useRef(null);
  const canFloat = !!onFloats;
  const fl = floats || [];
  // a new free sticker appears near the top of what is visible right now
  const addFloat = src => {
    const el = box.current;
    onFloats([...fl, newFloat(src, { y: (el?.scrollTop || 0) + 24, x: 0.6 })]);
  };
  window.__pmData = data;
  const addImages = async files => {
    for (const f of files) {
      const m = await importBlob(f);
      if (m) editor?.chain().focus().setImage({ src: PFX + "u:" + m.id, alt: m.name }).run();
    }
    actions?.refresh?.();
  };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true }, codeBlock: false }),
      CodeBlockLowlight.configure({ lowlight, defaultLanguage: "python" }),
      TableKit.configure({ table: { resizable: false } }),
      MathInline,
      MediaImage,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: placeholder || t("rtPlaceholder") }),
      Markdown.configure({ html: false, tightLists: true, breaks: true, linkify: true, transformPastedText: true }),
    ],
    content: toEd(value),
    autofocus: autofocus ? "end" : false,
    shouldRerenderOnTransaction: true, // toolbar state (bold, selected image → "release") follows the cursor
    editorProps: {
      handlePaste: (view, e) => {
        const files = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith("image/")).map(i => i.getAsFile()).filter(Boolean);
        if (!files.length) return false;
        addImages(files);
        return true;
      },
      handleDrop: (view, e) => {
        const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith("image/"));
        if (!files.length) return false;
        e.preventDefault();
        addImages(files);
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const md = fromEd(ed.storage.markdown.getMarkdown());
      last.current = md;
      onChange(md);
    },
  });
  // value changed from outside (another window, Thunderbird) → load it, unless it is what we just wrote
  useEffect(() => {
    if (editor && (value || "") !== last.current && !editor.isFocused) {
      last.current = value || "";
      editor.commands.setContent(toEd(value), { emitUpdate: false });
    }
  }, [value, editor]);
  useEffect(() => {
    if (editorRef) editorRef.current = editor;
  }, [editor, editorRef]);
  if (!editor) return <div className="rt" />;
  const c = () => editor.chain().focus();
  // selected inline image → free sticker at the same place
  const selImg = canFloat && editor.state.selection.node?.type.name === "image" ? editor.state.selection : null;
  const release = () => {
    if (!selImg) return;
    const dom = editor.view.nodeDOM(selImg.from);
    const b = box.current.getBoundingClientRect(), r = dom?.getBoundingClientRect?.();
    const f = newFloat(selImg.node.attrs.src, r ? { x: (r.left - b.left) / b.width, y: r.top - b.top + box.current.scrollTop, w: Math.round(r.width) } : {});
    c().deleteSelection().run();
    onFloats([...fl, f]);
  };
  // back into the text after the cursor / selection (never replacing a selected image)
  const toInline = f => c().insertContentAt(editor.state.selection.to, { type: "image", attrs: { src: f.src, alt: "sticker" } }).run();
  const floor = fl.reduce((m, f) => Math.max(m, f.y + f.w * 1.2), 0); // the document is at least as tall as its stickers
  const pickImage = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "image/*";
    i.multiple = true;
    i.onchange = () => addImages([...i.files]);
    i.click();
  };
  return (
    <div className={"rt" + (compact ? " compact" : "")}>
      <div className="rt-bar">
        {!compact && <>
          <Btn title="H1" on={editor.isActive("heading", { level: 1 })} onClick={() => c().toggleHeading({ level: 1 }).run()}>H1</Btn>
          <Btn title="H2" on={editor.isActive("heading", { level: 2 })} onClick={() => c().toggleHeading({ level: 2 }).run()}>H2</Btn>
          <Btn title="H3" on={editor.isActive("heading", { level: 3 })} onClick={() => c().toggleHeading({ level: 3 }).run()}>H3</Btn>
          <i className="rt-sep" />
        </>}
        <Btn title={t("rtBold") + " (Ctrl+B)"} on={editor.isActive("bold")} onClick={() => c().toggleBold().run()}><b>B</b></Btn>
        <Btn title={t("rtItalic") + " (Ctrl+I)"} on={editor.isActive("italic")} onClick={() => c().toggleItalic().run()}><i>I</i></Btn>
        <Btn title={t("rtStrike")} on={editor.isActive("strike")} onClick={() => c().toggleStrike().run()}><s>S</s></Btn>
        <Btn title={t("rtCode")} on={editor.isActive("code")} onClick={() => c().toggleCode().run()}>{"</>"}</Btn>
        <i className="rt-sep" />
        <Btn title={t("ltBullets")} on={editor.isActive("bulletList")} onClick={() => c().toggleBulletList().run()}>•</Btn>
        <Btn title={t("ltNumbers")} on={editor.isActive("orderedList")} onClick={() => c().toggleOrderedList().run()}>1.</Btn>
        <Btn title={t("ltChecks")} on={editor.isActive("taskList")} onClick={() => c().toggleTaskList().run()}>☑</Btn>
        {!compact && <>
          <Btn title={t("rtQuote")} on={editor.isActive("blockquote")} onClick={() => c().toggleBlockquote().run()}>❝</Btn>
          <Btn title={t("rtCodeBlock")} on={editor.isActive("codeBlock")} onClick={() => c().toggleCodeBlock().run()}>{"{ }"}</Btn>
          <Btn title={t("rtRule")} onClick={() => c().setHorizontalRule().run()}>―</Btn>
          <Btn title={t("rtTable")} on={editor.isActive("table")} onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>▦</Btn>
          <Btn title={t("rtMath")} onClick={async () => { const v = await askText(t("rtMathQ"), "Z_k = \\frac{c \\cdot U^2}{S_k}"); if (v?.trim()) c().insertMath(v.trim()).run(); }}>∑</Btn>
        </>}
        {editor.isActive("table") && <>
          <i className="rt-sep" />
          <Btn title={t("rtRowAdd")} onClick={() => c().addRowAfter().run()}>+≡</Btn>
          <Btn title={t("rtColAdd")} onClick={() => c().addColumnAfter().run()}>+⫼</Btn>
          <Btn title={t("rtRowDel")} onClick={() => c().deleteRow().run()}>−≡</Btn>
          <Btn title={t("rtColDel")} onClick={() => c().deleteColumn().run()}>−⫼</Btn>
          <Btn title={t("rtTableDel")} onClick={() => c().deleteTable().run()}>✕▦</Btn>
        </>}
        <i className="rt-sep" />
        <Btn title={t("rtImage")} onClick={pickImage}>🖼</Btn>
        {onGif && <Btn title={canFloat ? t("rtGifFloat") : t("gif")} onClick={() => onGif(id => (canFloat ? addFloat(PFX + id) : c().setImage({ src: PFX + id, alt: "sticker" }).run()))}>🎞</Btn>}
        {selImg && <Btn title={t("rtRelease")} onClick={release}>✥ <span className="rt-b-tx">{t("rtReleaseShort")}</span></Btn>}
        <Btn title={t("rtUndo")} onClick={() => c().undo().run()}>↶</Btn>
        <Btn title={t("rtRedo")} onClick={() => c().redo().run()}>↷</Btn>
      </div>
      <div className="rt-body md" ref={box}>
        <EditorContent editor={editor} className="rt-doc" style={floor ? { minHeight: floor + 40 } : undefined} />
        {canFloat && fl.length > 0 && <Floats items={fl} onChange={onFloats} boxRef={box} data={data} toInline={toInline} />}
      </div>
    </div>
  );
}
