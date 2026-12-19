// Tags of one item (task, standard, finding): chips you can remove, a field to add one, and SUGGESTIONS.
// Suggestions (core/tags.js): from the rules at once (tags you already use that fit the text, abbreviations like PPC / FRT) and,
// when the optional local AI is ready, on a click (✨): the model picks from your tags and may add a few new ones.
// A suggestion is only a dashed chip – it becomes a tag when you click it. Nothing is added by itself.
//   <TagField value={f.tags} onChange={v => set("tags", v)} data={data} text={title + " " + notes} getText={async () => more} />
// compact: no input, only the chosen tags and the suggestions (quick-add dialog).
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { t } from "./i18n.js";
import { registry } from "./registry.js";
import { tagsOf, addTags, removeTag, vocabulary, suggestByRules, mergeProposals } from "./tags.js";

export function TagField({ value, onChange, data, text = "", getText, kind = "task", compact = false, auto = true, label = true }) {
  const have = tagsOf(value);
  const listId = useId();
  const vocab = useMemo(() => vocabulary(data), [data.tasks, data.standards, data.kb]); // eslint-disable-line
  const [draft, setDraft] = useState("");
  const [dismissed, setDismissed] = useState([]);
  const [ai, setAi] = useState(null); // { busy } | { tags } | { err }
  const [aiOk, setAiOk] = useState(false);
  const [lazy, setLazy] = useState(text);
  useEffect(() => { let on = true; registry.services.aiSuggestTags && registry.services.aiReady?.().then(r => on && setAiOk(!!r)).catch(() => {}); return () => { on = false; }; }, []);
  useEffect(() => { const h = setTimeout(() => setLazy(text), 350); return () => clearTimeout(h); }, [text]); // rules run on the text after you stop typing
  const rules = useMemo(() => (auto ? suggestByRules({ text: lazy, vocab, have }) : []), [lazy, vocab, value, auto]); // eslint-disable-line
  const aiTags = ai?.tags || [];
  const shown = mergeProposals([aiTags.filter(x => !x.weak), rules, aiTags.filter(x => x.weak)], have, dismissed, 6);
  const add = tag => onChange(addTags(value, tag));
  const commit = () => { if (draft.trim()) { onChange(addTags(value, draft)); setDraft(""); } };
  const seq = useRef(0);
  const askAi = async () => {
    const n = ++seq.current;
    setAi({ busy: true });
    try {
      const more = getText ? await getText().catch(() => "") : "";
      const [title, ...rest] = String(text).split("\n");
      const tags = await registry.services.aiSuggestTags({ kind, title, text: [rest.join(" "), more].join(" "), vocab });
      if (n === seq.current) setAi(tags.length ? { tags } : { none: true });
    } catch (e) { if (n === seq.current) setAi({ err: String(e?.message || e) }); }
  };
  const why = p => (p.weak ? t("tgWhyWeak") : p.src === "ai" ? t("tgWhyAi") : p.why === "word" ? t("tgWhyWord") : p.why === "synonym" ? t("tgWhySyn") : t("tgWhyAbbr"));
  const input = (
    <>
      <input className="tagf-in" value={draft} list={listId} placeholder={t("tgPh")} aria-label={t("tgLabel")} onChange={e => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); commit(); } else if (e.key === "Backspace" && !draft && have.length) onChange(removeTag(value, have[have.length - 1])); }} />
      <datalist id={listId}>{vocab.filter(v => !have.some(h => h.toLowerCase() === v.tag.toLowerCase())).slice(0, 40).map(v => <option key={v.tag} value={v.tag} />)}</datalist>
    </>
  );
  const aiBtn = <button type="button" className="ghost sm tagf-ai" disabled={!!ai?.busy} title={t("tgWhyAi")} onClick={askAi}>✨ {ai?.busy ? t("tgAiBusy") : t("tgAi")}</button>;
  const body = (
    <div className={"tagf" + (compact ? " compact" : "")}>
      <div className="tagf-row">
        {have.map(g => <span key={g} className="tag"><span className="tag-h">#</span>{g}<button type="button" className="tag-x" title={t("tgRemove")} aria-label={t("tgRemove") + " " + g} onClick={() => onChange(removeTag(value, g))}>×</button></span>)}
        {!compact && input}
        {aiOk && !compact && aiBtn}
      </div>
      {(shown.length > 0 || ai?.none || ai?.err || (compact && aiOk)) && (
        <div className="tagf-sug" role="group" aria-label={t("tgSuggest")}>
          {shown.length > 0 && <span className="muted tagf-lab">{t("tgSuggest")}:</span>}
          {shown.map(p => (
            <span key={p.tag} className={"tag sug" + (p.weak ? " weak" : "")} title={why(p)}>
              <button type="button" className="tag-add" onClick={() => add(p.tag)}>＋ {p.tag}{p.src === "ai" ? (p.weak ? " ?" : " ✨") : ""}{p.fresh ? <em>{t("tgNew")}</em> : null}</button>
              <button type="button" className="tag-x" title={t("tgDismiss")} aria-label={t("tgDismiss") + " " + p.tag} onClick={() => setDismissed(d => [...d, p.tag])}>×</button>
            </span>
          ))}
          {compact && aiOk && aiBtn}
          {shown.filter(p => !p.weak).length > 1 && <button type="button" className="ghost sm" onClick={() => onChange(addTags(value, shown.filter(p => !p.weak).map(p => p.tag)))}>{t("tgAddAll")}</button>}
          {ai?.none && !shown.length && <span className="muted">{t("tgAiNone")}</span>}
          {ai?.err && <span className="late">{t("tgAiErr", { msg: ai.err })}</span>}
        </div>
      )}
    </div>
  );
  return label && !compact ? <div className="tagf-wrap"><span className="tagf-title">{t("tgLabel")}</span>{body}</div> : body;
}
