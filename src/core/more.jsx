// Long lists: show the first rows and a "Show more" button instead of building hundreds of cards at once
// (a page with 3000 task cards took seconds to open). Used by the boards and Today.
import React, { useEffect, useState } from "react";
import { t } from "./i18n.js";

/** [rows to render, "show more" button or null]. The limit starts again when `reset` changes (filter, project …). */
export function useLimit(list, first = 40, reset = "") {
  const [n, setN] = useState(first);
  useEffect(() => setN(first), [reset, first]);
  if (list.length <= n) return [list, null];
  const rest = list.length - n;
  return [list.slice(0, n), <button key="more" className="add-btn show-more" onClick={() => setN(n + Math.max(first, 80))}>{t("showMore", { n: rest })}</button>];
}
