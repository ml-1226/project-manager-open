// Minimal Markdown → React (read-only, no HTML): # headings, paragraphs, - / 1. lists, **bold**, *italic*,
// `code`, ``` blocks ```, | tables |, > notes, [links](https://…). Used by the in-app documentation.
import React from "react";

function inline(s, key = "") {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const x = m[0], k = key + "-" + i++;
    if (x.startsWith("**")) out.push(<b key={k}>{inline(x.slice(2, -2), k)}</b>);
    else if (x.startsWith("`")) out.push(<code key={k}>{x.slice(1, -1)}</code>);
    else if (x.startsWith("[")) {
      const [, txt, url] = x.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      out.push(/^https?:/.test(url)
        ? <a key={k} href={url} onClick={e => { e.preventDefault(); window.pm?.call?.("open_url", { url }).catch(() => window.open(url)); }}>{txt}</a>
        : /^#/.test(url) ? <a key={k} href={url}>{txt}</a> : <span key={k}>{txt}</span>); // no javascript: / file: links
    } else out.push(<i key={k}>{x.slice(1, -1)}</i>);
    last = m.index + x.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
export const slug = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function Markdown({ text, idPrefix = "" }) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  const out = [];
  let i = 0, k = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith("```")) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      out.push(<pre key={k++} className="md-code">{buf.join("\n")}</pre>);
      continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const Tag = "h" + Math.max(2, Math.min(5, h[1].length));
      out.push(<Tag key={k++} id={idPrefix + slug(h[2])}>{inline(h[2], "h" + k)}</Tag>);
      i++;
      continue;
    }
    if (/^\s*\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      const body = rows.filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map(cells);
      out.push(
        <div key={k++} className="md-tw"><table className="md-table">
          <thead><tr>{body[0].map((c, j) => <th key={j}>{inline(c, "th" + j)}</th>)}</tr></thead>
          <tbody>{body.slice(1).map((r, a) => <tr key={a}>{r.map((c, j) => <td key={j}>{inline(c, "td" + a + j)}</td>)}</tr>)}</tbody>
        </table></div>,
      );
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        let txt = lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, "");
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) txt += " " + lines[i++].trim();
        items.push(txt);
      }
      const L = ordered ? "ol" : "ul";
      out.push(<L key={k++}>{items.map((x, j) => <li key={j}>{inline(x, "li" + j)}</li>)}</L>);
      continue;
    }
    if (l.startsWith(">")) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith(">")) buf.push(lines[i++].replace(/^>\s?/, ""));
      out.push(<div key={k++} className="md-note">{inline(buf.join(" "), "q" + k)}</div>);
      continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\s*\||\s*([-*]|\d+\.)\s+|>)/.test(lines[i])) buf.push(lines[i++]);
    out.push(<p key={k++}>{inline(buf.join(" "), "p" + k)}</p>);
  }
  return <div className="md">{out}</div>;
}
