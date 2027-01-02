import React from "react";
import { t, loc } from "../i18n.js";
import { registry } from "../registry.js";
import Boxes, { BoxesBar } from "../Boxes.jsx";
import FocusCard from "../layouts/FocusCard.jsx";

// morning summary: one line per module (overdue tasks, inputs, unreported extra work, budgets …) – can be hidden for today
function Morning({ data }) {
  const [hid, setHid] = React.useState(() => { try { return localStorage.getItem("pm-morning-hid") === new Date().toDateString(); } catch { return false; } });
  // scans every module's data: once per data load (and day), not on every render of the page
  const day = new Date().toDateString();
  const lines = React.useMemo(() => registry.morning(data), [data, day]); // eslint-disable-line react-hooks/exhaustive-deps
  if (hid || !lines.length) return null;
  return (
    <div className="morning">
      <span className="mo-ic">🗞</span>
      <div className="mo-tx"><b>{t("morningT")}</b><span>{lines.join(" · ")}</span></div>
      <button className="ghost sm" title={t("morningHide")} onClick={() => { setHid(true); try { localStorage.setItem("pm-morning-hid", new Date().toDateString()); } catch { /* ignore */ } }}>✕</button>
    </div>
  );
}

// Today: greeting + widgets from modules (module.today)
export default function Today({ data, actions }) {
  const h = new Date().getHours();
  const sk = loc() === "sk-SK";
  const st = data.settings || {};
  const word = h < 10 ? (sk ? "Dobré ráno" : "Good morning") : h < 17 ? (sk ? "Ahoj" : "Hi") : sk ? "Dobrý večer" : "Good evening";
  const emoji = st.userEmoji || (h < 10 ? "☀️" : h < 17 ? "👋" : "🌙");
  const name = (st.userName || "").trim();
  const hello = `${word}${name ? ", " + name : ""} ${emoji}`;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{hello}</h1>
          <div className="sub">{new Date().toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" })}</div>
        </div>
        <span className="sp" />
        <BoxesBar id="today" />
      </div>
      {st.layout === "calm" && <FocusCard data={data} actions={actions} />}
      <Morning data={data} actions={actions} />
      <Boxes id="today" min={330} foldable tiles fold={["calendar"]}>
        {registry.today.map(w => <w.view key={w.module + w.order} data={data} actions={actions} />)}
      </Boxes>
    </div>
  );
}
