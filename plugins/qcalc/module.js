// Quick calculator in Ctrl+K: arithmetic and grid quantities (S, P, Q, U, I, Z, cos φ, %, pu) answered in the search list, Enter copies.
// Nothing is stored and nothing is sent anywhere. Pure parts: logic.js (tests/qcalc.test.js).
import { quick } from "./logic.js";

export default sdk => {
  const { t, expr } = sdk;
  const loc = () => (sdk.getLang() === "en" ? "en-US" : "sk-SK");
  let toast = null;
  const ev = src => expr.evaluate(expr.parse(src), {});

  const copy = async text => {
    try { await navigator.clipboard.writeText(text); toast?.("📋 " + t("qcCopied", { v: text })); } catch { toast?.("⚠ " + t("qcNoCopy")); }
  };

  return {
    id: "qcalc",
    order: 0,
    init: ctx => { toast = ctx.toast; return () => { toast = null; }; },
    search: (data, q) => {
      let r;
      try { r = quick(q, { ev, loc: loc() }); } catch { return []; }
      return r.map(x => ({ key: "qc-" + x.key, icon: "🧮", title: x.title, snippet: (x.how ? x.how + " · " : "") + t("qcEnter"), run: () => copy(x.copy) }));
    },
    i18n: {
      sk: { qcEnter: "Enter = skopírovať výsledok", qcCopied: "Skopírované: {v}", qcNoCopy: "Schránka nie je dostupná" },
      en: { qcEnter: "Enter = copy the result", qcCopied: "Copied: {v}", qcNoCopy: "The clipboard is not available" },
    },
  };
};
