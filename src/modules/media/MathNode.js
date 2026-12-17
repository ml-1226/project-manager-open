// Formulas in notes: inline $Z_k = c\,U^2 / S_k$ rendered with KaTeX (MIT). Stored in the Markdown as $…$, so the
// .md file stays readable. Click a formula to edit its LaTeX.
import { Node, mergeAttributes } from "@tiptap/core";
import katex from "katex";
import "katex/dist/katex.min.css";
import { askText } from "../../core/dialog.jsx";
import { t } from "../../core/i18n.js";

const render = (el, tex) => {
  try { katex.render(tex || "?", el, { throwOnError: false, displayMode: false }); } catch { el.textContent = "$" + tex + "$"; }
};

// markdown-it inline rule: $…$ (not $$, not "$ " – a price like "5 $" stays text)
function mathPlugin(md) {
  md.inline.ruler.after("escape", "math_inline", (state, silent) => {
    const s = state.src, p = state.pos;
    if (s[p] !== "$" || s[p + 1] === "$" || s[p + 1] === " " || !s[p + 1]) return false;
    const end = s.indexOf("$", p + 1);
    if (end < 0 || s[end - 1] === " " || s[end - 1] === "\\") return false;
    if (!silent) {
      const tok = state.push("math_inline", "span", 0);
      tok.content = s.slice(p + 1, end);
    }
    state.pos = end + 1;
    return true;
  });
  md.renderer.rules.math_inline = (tokens, i) => `<span data-math="${md.utils.escapeHtml(tokens[i].content)}"></span>`;
}

export const MathInline = Node.create({
  name: "mathInline",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { tex: { default: "", parseHTML: el => el.getAttribute("data-math") || "", renderHTML: a => ({ "data-math": a.tex }) } };
  },
  parseHTML() { return [{ tag: "span[data-math]" }]; },
  renderHTML({ HTMLAttributes }) { return ["span", mergeAttributes(HTMLAttributes, { class: "rt-math" })]; },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const el = document.createElement("span");
      el.className = "rt-math";
      el.title = t("rtMathEdit");
      render(el, node.attrs.tex);
      el.addEventListener("click", async () => {
        const v = await askText(t("rtMathQ"), node.attrs.tex);
        if (v == null) return;
        const pos = getPos();
        if (!v.trim()) editor.chain().focus().deleteRange({ from: pos, to: pos + 1 }).run();
        else editor.chain().focus().command(({ tr }) => { tr.setNodeMarkup(pos, undefined, { tex: v.trim() }); return true; }).run();
      });
      return { dom: el, update: n => n.type.name === "mathInline" && (render(el, n.attrs.tex), true) };
    };
  },
  addCommands() {
    return { insertMath: tex => ({ commands }) => commands.insertContent({ type: "mathInline", attrs: { tex } }) };
  },
  // tiptap-markdown: write back as $…$, read with the markdown-it rule above
  addStorage() {
    return {
      markdown: {
        serialize(state, node) { state.write("$" + node.attrs.tex + "$"); },
        parse: { setup(md) { md.use(mathPlugin); } },
      },
    };
  },
});
