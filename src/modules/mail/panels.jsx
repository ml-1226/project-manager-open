import { errText } from "../../core/errors.js";
import React, { useState } from "react";
import { t } from "../../core/i18n.js";
import { fmtDate, fmtTime, fmtDayTime, ago, isoDay, byName, mirrorFor, todayIso, DAY } from "../../core/util.js";
import { MirrorList } from "../../core/ui.jsx";
import { ovMirror, hiddenCount, DOC } from "./ov.js";
import { OwnWaitingRows } from "./Waiting.jsx";
import { api } from "../../core/api.js";
import { Cog } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";
import { askMailText } from "./mailreq.js";

// tick off a mail deadline: hidden here at once, removed in Thunderbird too (and never detected again there)
async function doneDeadline(d, data, actions) {
  const all = data.docs?.[DOC] || {};
  await api.writeDoc(DOC, { ...all, [d._k]: { ...(all[d._k] || {}), hidden: true, done: true } });
  if (d.key) actions.tb({ type: "dismissDeadline", key: d.key });
  actions.refresh();
  actions.toast("✓ " + d.snippet.slice(0, 60));
}
const DoneBox = ({ d, data, actions }) => (
  <input type="checkbox" className="dl-done" title={t("dlDone")} onClick={e => e.stopPropagation()} onChange={() => doneDeadline(d, data, actions)} />
);

// mail icon as an inline SVG (the ✉️ emoji renders as a plain white box on Windows)
export const MailIco = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>;
const edit = (actions, kind, item) => e => { e.preventDefault(); actions.open("mailEdit", { kind, item }); };

// the add-on can report the same sentence from several mails of one thread – show it once
const uniq = list => {
  const seen = new Set();
  return list.filter(d => {
    const k = d.date + "|" + String(d.snippet || "").replace(/^[>\s]+/, "").toLowerCase().slice(0, 60);
    return !seen.has(k) && seen.add(k);
  });
};
const color = (data, name) => byName(data.projects, name)?.color || "#94a3b8";
const taskFrom = (d, projectId) => ({ title: d.snippet, due: d.date, status: "todo", priority: 2, projectId,
  mail: d.hmid ? { hmid: d.hmid, subject: d.subject, from: "" } : null, order: Date.now() });

// ---------- Today ----------
export function TodayMeetings({ data, actions }) {
  const m = ovMirror(data) || {};
  const nh = hiddenCount(data);
  const week = isoDay(Date.now() + 7 * DAY);
  const eod = new Date();
  eod.setHours(23, 59, 59);
  const meetings = (m.meetings || []).filter(x => x.end > Date.now() && x.start < eod.getTime()).sort((a, b) => a.start - b.start);
  const deadlines = uniq((m.deadlines || []).filter(d => d.owner !== "others" && d.date <= week).sort((a, b) => a.date.localeCompare(b.date)));
  return (
    <section className="panel">
      <h2>📅 {t("meetingsToday")} <em>{meetings.length}</em></h2>
      <MirrorList items={meetings} empty={data.mirror ? t("nothing") : t("noMirror")} render={x => (
        <div className="row" key={x.uid + x.start} onDoubleClick={edit(actions, "meet", x)} title={t("meDbl")}>
          <span className="bar" style={{ background: color(data, x.project) }} />
          <div className="row-tx"><b>{x.summary}</b><small>{fmtTime(x.start)}–{fmtTime(x.end)}{x.project ? ` · ${x.project}` : ""}{x._ov?.note ? " · 📝 " + x._ov.note : ""}</small></div>
          {x.url && <button className="primary sm" onClick={() => actions.tb({ type: "joinMeeting", url: x.url })}>▶ {t("join")}</button>}
        </div>
      )} />
      <h2 className="h2-gap">⏰ {t("deadlinesMail")} <em>{deadlines.length}</em></h2>
      <MirrorList items={deadlines} render={d => (
        <div className="row" key={d._k} onDoubleClick={edit(actions, "dl", d)} title={t("meDbl")}>
          <span className="bar" style={{ background: color(data, d.project) }} />
          <DoneBox d={d} data={data} actions={actions} />
          <div className="row-tx"><b>{d.snippet}</b><small>{fmtDate(d.date)} · {d.project}{d.owner === "unknown" ? " · ❔" : ""}{d._ov?.note ? " · 📝 " + d._ov.note : ""}</small></div>
          {actions.saveTask && <button className="sm" title={t("taskFromDeadline")} onClick={() => actions.saveTask(taskFrom(d, byName(data.projects, d.project)?.id || ""))}>＋ {t("meTask")}</button>}
          {d.hmid && <button className="sm" title={t("mtBtn")} onClick={() => askMailText(actions, d.hmid)}>✨</button>}
          {d.hmid && <button className="sm" title={t("meOpenMail")} onClick={() => actions.tb({ type: "openMail", hmid: d.hmid })}><MailIco /></button>}
        </div>
      )} />
      <div className="panel-foot"><small className="muted">💡 {t("meDblHint")}</small>{nh > 0 && <button className="ghost sm" onClick={() => actions.open("mailHidden")}>🙈 {t("meHiddenN", { n: nh })}</button>}</div>
    </section>
  );
}

export function TodayWaiting({ data, actions }) {
  const pending = ((ovMirror(data) || {}).pending || []).slice().sort((a, b) => a.sentAt - b.sentAt);
  return (
    <section className="panel">
      <h2>⏳ {t("waiting")} <em>{pending.length + (data.waiting || []).filter(w => !w.done).length}</em><span className="sp" /><button className="ghost sm" onClick={() => actions.open("waitingEdit", {})}>＋ {t("wtAddShort")}</button></h2>
      <div className="rows"><OwnWaitingRows data={data} actions={actions} /></div>
      <MirrorList items={pending} empty={(data.waiting || []).some(w => !w.done) ? " " : undefined} render={p => (
        <div className="row" key={p._k} onDoubleClick={edit(actions, "pend", p)} title={t("meDbl")}>
          <span className="bar" style={{ background: color(data, p.project) }} />
          <div className="row-tx"><b>{p.subject}</b><small>{p.project} · {ago(p.sentAt)}{p._ov?.note ? " · 📝 " + p._ov.note : ""}</small></div>
          <button className="sm" title={t("meOpenMail")} onClick={() => actions.tb({ type: "openMail", hmid: p.headerMessageId || p.hmid })}><MailIco /></button>
        </div>
      )} />
    </section>
  );
}

// ---------- documents from mail: open the saved file, or let Thunderbird save it into a folder first ----------
export const docKey = d => d.key || `${d.hmid}|${d.name}`;
async function openDoc(d, project, data, actions) {
  const known = data.docs?.["attachment-paths"]?.[docKey(d)];
  if (known) {
    const [st] = await window.pm.call("file_stats", { paths: [known] });
    if (st?.exists) return window.pm.openPath(known);
  }
  const def = project?.folderPath || "";
  if (def) {
    const sep = def.includes("\\") ? "\\" : "/";
    const guess = def.replace(/[\\/]+$/, "") + sep + d.name;
    const [st] = await window.pm.call("file_stats", { paths: [guess] });
    if (st?.exists) return window.pm.openPath(guess);
  }
  if (!await ask(t("docDownloadQ", { n: d.name }))) return;
  const dir = await window.pm.pickFolder(def);
  if (!dir) return;
  try {
    await window.pm.call("request_attachment", { hmid: d.hmid, part: d.part || "", name: d.name, key: docKey(d), dir });
    actions.toast("⬇ " + t("docDownloading", { n: d.name }));
  } catch (e) {
    actions.toast("⚠ " + errText(e));
  }
}

// ---------- project overview ----------
export function ProjectMeetings({ data, actions, project }) {
  const mm = mirrorFor(ovMirror(data), project);
  const upcoming = mm.meetings.filter(m => m.end > Date.now()).sort((a, b) => a.start - b.start).slice(0, 6);
  return (
    <section className="panel">
      <h2>📅 {t("meetings")}</h2>
      <MirrorList items={upcoming} empty={data.mirror ? t("nothing") : t("noMirror")} render={x => (
        <div className="row" key={x.uid + x.start} onDoubleClick={edit(actions, "meet", x)} title={t("meDbl")}>
          <div className="row-tx"><b>{x.summary}</b><small>{fmtDayTime(x.start)}–{fmtTime(x.end)}</small></div>
          {x.url && <button className="sm primary" onClick={() => actions.tb({ type: "joinMeeting", url: x.url })}>▶</button>}
          <button className="sm" title="Prep" onClick={() => actions.tb({ type: "openPrep", uid: x.uid, start: x.start })}>📋</button>
        </div>
      )} />
    </section>
  );
}

export function ProjectMail({ data, actions, project }) {
  const mm = mirrorFor(ovMirror(data), project);
  return (
    <section className="panel">
      <h2>⏰ {t("deadlinesMail")}</h2>
      <MirrorList items={uniq(mm.deadlines)} render={d => (
        <div className="row" key={d._k} onDoubleClick={edit(actions, "dl", d)} title={t("meDbl")}>
          <DoneBox d={d} data={data} actions={actions} />
          {d.hmid && <button className="sm" title={t("meOpenMail")} onClick={() => actions.tb({ type: "openMail", hmid: d.hmid })}><MailIco /></button>}
          <div className="row-tx"><b>{d.snippet}</b><small>{fmtDate(d.date)}{d.owner === "others" ? " · 👥" : d.owner === "unknown" ? " · ❔" : ""}</small></div>
          {actions.saveTask && <button className="sm" title={t("taskFromDeadline")} onClick={() => actions.saveTask(taskFrom(d, project.id))}>＋☑️</button>}
        </div>
      )} />
      <h2 className="h2-gap">⏳ {t("waiting")}<span className="sp" /><button className="ghost sm" onClick={() => actions.open("waitingEdit", { projectId: project.id })}>＋ {t("wtAddShort")}</button></h2>
      <div className="rows"><OwnWaitingRows data={data} actions={actions} projectId={project.id} /></div>
      <MirrorList items={mm.pending} empty={(data.waiting || []).some(w => !w.done && w.projectId === project.id) ? " " : undefined} render={x => (
        <div className="row click" key={x._k} onClick={() => actions.tb({ type: "openMail", hmid: x.headerMessageId || x.hmid })} onDoubleClick={edit(actions, "pend", x)} title={t("meDbl")}>
          <div className="row-tx"><b>{x.subject}</b><small>{x.to} · {ago(x.sentAt)}</small></div>
        </div>
      )} />
      <h2 className="h2-gap">📎 {t("recentDocs")}</h2>
      <MirrorList items={mm.docs.slice(0, 8)} render={d => (
        <div className="row click" key={d.hmid + d.name} title={t("docOpenHint")} onClick={() => openDoc(d, project, data, actions)}>
          <div className="row-tx"><b>{d.name}</b><small>{d.rev ? `rev ${d.rev} · ` : ""}{String(d.from || "").replace(/\s*<.*$/, "")} · {fmtDate(isoDay(d.date))}{data.docs?.["attachment-paths"]?.[docKey(d)] ? " · 💾" : ""}</small></div>
          <button className="sm" title={t("meOpenMail")} onClick={e => { e.stopPropagation(); actions.tb({ type: "openMail", hmid: d.hmid }); }}><MailIco /></button>
        </div>
      )} />
    </section>
  );
}

// project card footer: next deadline / meeting / linked
export function CardMail({ data, project: p }) {
  const mm = mirrorFor(ovMirror(data), p);
  const nextMeet = mm.meetings.filter(m => m.end > Date.now()).sort((a, b) => a.start - b.start)[0];
  const dls = [...mm.deadlines.map(d => d.date), ...(data.tasks || []).filter(x => x.projectId === p.id && x.status !== "done" && x.due).map(x => x.due),
    ...(p.milestones || []).filter(x => !x.done && x.date).map(x => x.date)].filter(d => d >= todayIso()).sort();
  return (
    <div className="pcard-next">
      {dls[0] && <span>⏰ {t("nextDeadline")}: <b>{fmtDate(dls[0])}</b></span>}
      {nextMeet && <span>📅 {fmtDayTime(nextMeet.start)}</span>}
      {p.mailLinked && <span className="tb"><MailIco /> Thunderbird</span>}
    </div>
  );
}

// project header button
export function OpenInTb({ project: p, actions }) {
  if (!p.mailLinked) return null;
  return <button onClick={() => actions.tb({ type: "openFolder", project: p.name })}><MailIco /> <span className="hide-sm">{t("openInTb")}</span></button>;
}

// ---------- settings ----------
export function TbSettings({ data, actions }) {
  const b = data.bridge || {};
  const [port, setPort] = useState(b.port);
  const [msg, setMsg] = useState("");
  const connected = Date.now() - (b.lastSeen || 0) < 90000;
  return (
    <section className="panel">
      <h2>✉️ Thunderbird</h2>
      <div className={"tb-big" + (connected ? " ok" : "")}><i />{connected ? t("connected") : t("notConnected")}<small>{b.lastSeen ? `${t("lastSync")}: ${ago(b.lastSeen)}` : ""}</small></div>
      {b.error && <div className="warn">⚠ {b.error}</div>}
      <div className="pair">
        <div><small>{t("pairing")}</small><code>{b.token}</code></div>
        <div><small>{t("port")}</small><input type="number" value={port} onChange={e => setPort(e.target.value)} onBlur={async () => { await window.pm.setPort(port); actions.refresh(); }} /></div>
        <button onClick={async () => { navigator.clipboard.writeText(b.token); setMsg("✓"); setTimeout(() => setMsg(""), 1200); }}>📋 {msg || "Copy"}</button>
        <button onClick={async () => { await window.pm.newToken(); actions.refresh(); }}>{t("regen")}</button>
      </div>
      <p className="muted">{t("pairHelp")}</p>
    </section>
  );
}

// the add-on asks to connect – one click instead of copying the code
export function PairRequest({ id, client, version, actions, close }) {
  const answer = async ok => {
    await window.pm.call("pair_answer", { id, ok });
    close();
    if (ok) {
      actions.toast("✓ " + t("pairOk"));
      setTimeout(actions.refresh, 4000);
    }
  };
  return (
    <div className="overlay" onMouseDown={() => answer(false)}>
      <div className="modal pair-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="pair-cat"><img src="./cat.svg" alt="" /><span>🔗</span><b>✉️</b></div>
        <h2>{t("pairTitle")}</h2>
        <p className="muted">{client}{version ? ` · v${version}` : ""}</p>
        <p>{t("pairText")}</p>
        <div className="modal-foot">
          <span className="sp" />
          <button onClick={() => answer(false)}>{t("pairDeny")}</button>
          <button className="primary" autoFocus onClick={() => answer(true)}>{t("pairAllow")}</button>
        </div>
      </div>
    </div>
  );
}

// install / update the bundled Thunderbird add-on straight from the app
export function AddonInstall({ actions, bare }) {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState("");
  const load = () => window.pm.call("addon_info").then(setInfo).catch(() => setInfo({ error: true }));
  React.useEffect(() => {
    if (window.pm.native) load();
  }, []);
  if (!window.pm.native) return null;
  const install = async p => {
    setBusy(p.path);
    try {
      setInfo(await window.pm.call("addon_install", { path: p.path }));
      actions.toast("✓ " + t("addonDone"));
    } catch (e) {
      actions.toast("⚠ " + errText(e));
    }
    setBusy("");
  };
  const save = async () => {
    const f = await window.pm.call("addon_save");
    if (f) actions.toast("✓ " + f, { label: t("open"), fn: () => window.pm.call("reveal_path", { p: f }) });
  };
  const profiles = info?.profiles || [];
  const Wrap = bare ? "div" : "section";
  return (
    <Wrap className={bare ? "addon-bare" : "panel"}>
      {!bare && <h2>🧩 {t("addonTitle")} {info?.bundled && <em>v{info.bundled}</em>}</h2>}
      <p className="muted">{t("addonHelp")}</p>
      {info && !profiles.length && <div className="warn">{t("addonNoTb")}</div>}
      <div className="rows">
        {profiles.map(p => {
          const cur = p.installed && p.installed !== "?" ? p.installed : "";
          const same = cur === info.bundled || p.installed === "?";
          return (
            <div className="row" key={p.path}>
              <div className="row-tx">
                <b>{p.name || "Profile"} {p.default && <span className="chip">{t("addonDefault")}</span>}</b>
                <small title={p.path}>{p.installed === "?" ? t("addonPending") : p.installed ? `${t("addonInstalled")}: v${cur}${p.active ? "" : " · " + t("addonInactive")}` : t("addonNotInstalled")}{p.running ? " · " + t("addonRunning") : ""}</small>
              </div>
              <button className={same ? "" : "primary"} disabled={busy === p.path} onClick={() => install(p)}>
                {busy === p.path ? "…" : !p.installed ? t("addonInstall") : same ? t("addonReinstall") : t("addonUpdate")}
              </button>
            </div>
          );
        })}
      </div>
      <p className="muted">{t("addonAfter")}</p>
      <div className="inline">
        <button onClick={save}>💾 {t("addonSave")}</button>
        <button className="ghost" onClick={load}>↻</button>
      </div>
    </Wrap>
  );
}

// sidebar: Thunderbird status – click opens the connect dialog; when not connected, a button to add the add-on
export function SideStatus({ data, actions }) {
  const b = data.bridge || {};
  const connected = !!b.lastSeen && Date.now() - b.lastSeen < 90000;
  return (
    <>
      <div className="tb-status-row">
        <button className={"tb-status" + (connected ? " ok" : "")} title={b.lastSeen ? `${t("lastSync")}: ${ago(b.lastSeen)}` : t("notConnected")} onClick={() => actions.open("tbConnect")}>
          <i /><span>{connected ? t("connected") : t("notConnected")}</span>
        </button>
        {connected && <button className="tb-gear" title={t("asTitle")} onClick={() => actions.open("addonSettings")}><Cog /></button>}
      </div>
      {!connected && window.pm.native && (
        <button className="tb-add" title={t("addonAddTb")} onClick={() => actions.open("tbConnect")}>🧩 <span>{t("addonAddTb")}</span></button>
      )}
    </>
  );
}

// one dialog for everything Thunderbird: 1) add the bundled add-on, 2) pairing (automatic, code as fallback)
export function TbConnect({ data, actions, close }) {
  const b = data.bridge || {};
  const connected = !!b.lastSeen && Date.now() - b.lastSeen < 90000;
  React.useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal tb-connect" onMouseDown={e => e.stopPropagation()}>
        <div className="tbc-head">
          <img src="./cat.svg" alt="" />
          <div><h2>✉️ Thunderbird</h2><div className={"tb-big" + (connected ? " ok" : "")}><i />{connected ? t("connected") : t("notConnected")}<small>{b.lastSeen ? `${t("lastSync")}: ${ago(b.lastSeen)}` : ""}</small></div></div>
          <span className="sp" /><button className="ghost" onClick={close}>✕</button>
        </div>
        <div className="tbc-step">
          <b><span className="tbc-n">1</span> {t("addonStep1")}</b>
          {window.pm.native ? <AddonInstall actions={actions} bare /> : <p className="muted">{t("addonNoTb")}</p>}
        </div>
        <div className="tbc-step">
          <b><span className="tbc-n">2</span> {t("addonStep2")}</b>
          <p className="muted">{t("addonStep2Help")}</p>
          <div className="pair compact">
            <div><small>{t("pairing")}</small><code>{b.token}</code></div>
            <div><small>{t("port")}</small><code className="port">{b.port}</code></div>
          </div>
        </div>
      </div>
    </div>
  );
}
