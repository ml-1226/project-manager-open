// Dictation: speak a task or a note, the app writes it down – offline (whisper.cpp + a Whisper model, downloaded on a click).
// The microphone is recorded in the window, converted to 16 kHz mono WAV (logic.js) and handed to the Rust side (src-tauri/src/speech.rs),
// which runs whisper-cli once per recording. Nothing is sent anywhere. The text lands in an EDITABLE box first; tasks / a note are
// created only by a click. Spoken day / project / priority are read out of the sentence by rules (logic.js → the quick-add parser of
// the task form); the optional local AI (Settings → AI) only splits a long dictation into tasks and never adds words of its own.
import { toMono16k, trimSilence, wavOf, b64Of, peakOf, fmtSec, cleanText, hintPrompt, spokenTasks, noteOf, splitPrompt, groundedTasks } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, useMemo, api, t, util, dialog } = sdk;
  const L = () => (sdk.getLang() === "en" ? "en" : "sk");
  const native = () => !!(window.pm?.native || window.pm?.mockAi);
  const call = (cmd, a) => window.pm.call(cmd, a);
  const usePref = sdk.ui.usePref;
  const mb = n => Math.round((n || 0) / 1e6) + " MB";
  const errText = e => {
    const m = String(e?.message || e || "");
    if (/NotAllowed|Permission|denied/i.test(m)) return t("dcErrMicDenied");
    if (/NotFound|Requested device/i.test(m)) return t("dcErrNoMic");
    if (/^quiet$/.test(m)) return t("dcErrQuiet");
    if (/not-installed/.test(m)) return t("dcErrNotInstalled");
    if (/too-long/.test(m)) return t("dcErrLong");
    return m.slice(0, 300);
  };

  // ---------------------------------------------------------------- status of the download (shared by Settings and the window)
  function useSpeech() {
    const [st, setSt] = useState(null);
    const [prog, setProg] = useState(null); // { step, done, total } | { error }
    const alive = useRef(true);
    const load = () => (native() ? call("speech_status").catch(() => ({ supported: false, ready: false })) : Promise.resolve({ supported: false, ready: false })).then(s => alive.current && setSt(s));
    useEffect(() => {
      alive.current = true;
      load();
      const off = window.pm?.on?.("speech-progress", ev => {
        if (ev.step === "error") setProg({ error: ev.msg });
        else if (ev.step === "done") { setProg(null); load(); }
        else setProg(ev);
      });
      return () => { alive.current = false; if (typeof off === "function") off(); };
    }, []); // eslint-disable-line
    const install = async model => {
      setProg({ step: "runtime", done: 0, total: 1 });
      call("speech_install", { model }).catch(() => {});
    };
    return { st, prog, load, install, cancel: () => call("speech_cancel") };
  }

  function Setup({ sp }) {
    const { st, prog, install, cancel, load } = sp;
    const [pick, setPick] = usePref("dict-model", "accurate");
    if (st === null) return null;
    if (!st.supported) return html`<p className="muted">${native() ? t("dcNoPlatform") : t("dcDesktopOnly")}</p>`;
    const models = st.models || [];
    const have = models.filter(m => m.installed);
    const want = models.find(m => m.id === pick) || models[0];
    const rtBytes = st.runtime?.installed && !st.runtime?.update ? 0 : st.runtime?.size || 0;
    const busy = !!prog && !prog.error || st.installing;
    return html`<div className="dc-setup">
      ${!st.ready && html`<div className="dc-models">${models.map(m => html`<label key=${m.id} className=${"dc-model" + (want?.id === m.id ? " on" : "")}>
        <input type="radio" name="dcm" checked=${want?.id === m.id} onChange=${() => setPick(m.id)} />
        <span><b>${t("dcModel_" + m.id)}</b> <small className="muted">${mb(m.size)}</small><br /><small className="muted">${t("dcModelHelp_" + m.id)}</small></span></label>`)}</div>`}
      ${prog && !prog.error && html`<p className="muted">⏳ ${t("dcStep_" + prog.step)} ${prog.total > 1 ? Math.min(100, Math.round(100 * prog.done / prog.total)) + " %" : ""} <button className="ghost sm" onClick=${cancel}>✕</button></p>`}
      ${prog?.error && html`<p className="warn-note">⚠ ${prog.error}</p>`}
      <div className="inline">
        ${!st.ready && want && html`<button className="primary" disabled=${busy} onClick=${async () => { if (await dialog.ask(t("dcInstallQ", { size: mb(rtBytes + want.size) }))) install(want.id); }}>⬇ ${t("dcDownload", { size: mb(rtBytes + want.size) })}</button>`}
        ${st.ready && models.filter(m => !m.installed).map(m => html`<button key=${m.id} className="ghost" disabled=${busy} onClick=${async () => { if (await dialog.ask(t("dcInstallQ", { size: mb(m.size) }))) install(m.id); }}>＋ ${t("dcModel_" + m.id)} (${mb(m.size)})</button>`)}
        ${have.length > 0 && html`<button className="ghost danger" disabled=${busy} onClick=${async () => { if (await dialog.ask(t("dcRemoveQ"))) { await call("speech_remove", {}); load(); } }}>🗑 ${t("dcRemove")}</button>`}
      </div>
    </div>`;
  }

  function Settings() {
    const sp = useSpeech();
    const [lang, setLang] = usePref("dict-lang", L());
    const [auto, setAuto] = usePref("dict-auto", true);
    const [pick, setPick] = usePref("dict-model", "accurate");
    const { st } = sp;
    const have = (st?.models || []).filter(m => m.installed);
    return html`<section className="panel dc-set">
      <h2>🎙 ${t("dcTitle")}</h2>
      <p className="muted">${t("dcHelp")}</p>
      ${st?.ready && html`<p>✓ ${t("dcReady")}: ${have.map(m => t("dcModel_" + m.id)).join(", ")} <small className="muted">· whisper.cpp ${st.runtime?.tag || ""}</small></p>`}
      <${Setup} sp=${sp} />
      ${st?.ready && html`<div className="dc-opts">
        <label>${t("dcLang")}
          <select value=${lang} onChange=${e => setLang(e.target.value)}>
            <option value="sk">Slovenčina</option><option value="en">English</option><option value="cs">Čeština</option><option value="auto">${t("dcLangAuto")}</option></select></label>
        ${have.length > 1 && html`<label>${t("dcUse")}
          <select value=${pick} onChange=${e => setPick(e.target.value)}>${have.map(m => html`<option key=${m.id} value=${m.id}>${t("dcModel_" + m.id)}</option>`)}</select></label>`}
        <label className="dc-chk"><input type="checkbox" checked=${auto} onChange=${e => setAuto(e.target.checked)} /> ${t("dcAuto")}</label>
      </div>
      <small className="muted">${t("dcKeys")} · ${t("dcMicNote")}</small>`}
    </section>`;
  }

  // ---------------------------------------------------------------- recording
  async function decode(blob) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    try {
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      return toMono16k(Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), buf.sampleRate);
    } finally { ctx.close().catch(() => {}); }
  }
  /** opens the microphone; stop() → Float32Array (16 kHz mono), cancel() releases everything */
  async function record(onLevel) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error(t("dcErrNoMic"));
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find(m => MediaRecorder.isTypeSupported?.(m)) || "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const parts = [];
    rec.ondataavailable = e => e.data?.size && parts.push(e.data);
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const an = ac.createAnalyser();
    an.fftSize = 1024;
    ac.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    let raf = 0;
    const tick = () => { an.getByteTimeDomainData(buf); let p = 0; for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i] - 128)); onLevel(p / 128); raf = requestAnimationFrame(tick); };
    const end = () => { cancelAnimationFrame(raf); stream.getTracks().forEach(x => x.stop()); ac.close().catch(() => {}); };
    rec.start(250);
    tick();
    return {
      stop: () => new Promise((res, rej) => {
        rec.onstop = async () => { end(); try { res(await decode(new Blob(parts, { type: rec.mimeType || mime }))); } catch (e) { rej(e); } };
        if (rec.state !== "inactive") rec.stop(); else rec.onstop();
      }),
      cancel: () => { try { rec.onstop = null; if (rec.state !== "inactive") rec.stop(); } catch { /* already stopped */ } end(); },
    };
  }

  // ---------------------------------------------------------------- the window
  const PR = [0, 1, 2, 3];
  function Dictate({ data, actions, close, onText }) {
    const sp = useSpeech();
    const { st } = sp;
    const [lang, setLang] = usePref("dict-lang", L());
    const [pick] = usePref("dict-model", "accurate");
    const [auto] = usePref("dict-auto", true);
    const [target, setTarget] = usePref("dict-target", "tasks");
    const [phase, setPhase] = useState("idle"); // idle | rec | busy
    const [level, setLevel] = useState(0);
    const [secs, setSecs] = useState(0);
    const [text, setText] = useState("");
    const [err, setErr] = useState("");
    const [info, setInfo] = useState("");
    const [rows, setRows] = useState([]);
    const [nProject, setNProject] = useState("");
    const [nTitle, setNTitle] = useState("");
    const [ai, setAi] = useState(null); // { busy } | { err }
    const [aiOn, setAiOn] = useState(false);
    const recRef = useRef(null), timer = useRef(0), started = useRef(0), saved = useRef(false), autoDone = useRef(false);
    const projects = useMemo(() => (data.projects || []).filter(p => p.status !== "done"), [data.projects]);
    const max = st?.maxSeconds || 300;
    const mode = onText ? "insert" : target;

    useEffect(() => { Promise.resolve(sdk.services.aiReady ? sdk.services.aiReady() : false).then(v => setAiOn(!!v)).catch(() => {}); }, []);
    useEffect(() => () => { clearInterval(timer.current); recRef.current?.cancel(); }, []);

    const start = async () => {
      setErr(""); setInfo("");
      try {
        recRef.current = await record(setLevel);
      } catch (e) { setErr(errText(e)); return; }
      started.current = Date.now(); setSecs(0); setPhase("rec");
      timer.current = setInterval(() => { const s = (Date.now() - started.current) / 1000; setSecs(s); if (s >= max - 1) stop(); }, 200);
    };
    const stop = async () => {
      clearInterval(timer.current);
      const r = recRef.current; recRef.current = null;
      if (!r) return;
      setPhase("busy"); setLevel(0);
      try {
        const s = trimSilence(await r.stop());
        if (peakOf(s) < 0.01 || s.length < 16000 * 0.3) throw new Error("quiet");
        const res = await call("speech_transcribe", { wavB64: b64Of(wavOf(s)), lang, model: pick, prompt: hintPrompt(projects, L()) });
        const txt = cleanText(res.text);
        if (!txt) throw new Error("quiet");
        setText(p => (p.trim() ? p.trim() + (mode === "tasks" ? "\n" : " ") : "") + txt);
        setInfo(t("dcTook", { s: (res.ms / 1000).toFixed(1).replace(".", L() === "sk" ? "," : "."), a: String(res.seconds).replace(".", L() === "sk" ? "," : ".") }));
      } catch (e) { setErr(errText(e)); }
      setPhase("idle");
    };
    // start right away when the window opens (the setting can turn it off)
    useEffect(() => {
      if (st?.ready && auto && !autoDone.current) { autoDone.current = true; start(); }
    }, [st?.ready]); // eslint-disable-line

    const closeAsk = async () => {
      if (phase === "rec") { recRef.current?.cancel(); recRef.current = null; clearInterval(timer.current); }
      if (text.trim() && !saved.current && !(await dialog.ask(t("dcDiscard")))) return;
      close();
    };
    useEffect(() => {
      const k = e => {
        if (e.key === "Escape") { e.preventDefault(); closeAsk(); }
        else if (phase === "rec" && (e.key === "Enter" || (e.key === " " && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)))) { e.preventDefault(); stop(); }
      };
      addEventListener("keydown", k);
      return () => removeEventListener("keydown", k);
    });

    // tasks from the text (rules), re-read when the text changes; the fields stay editable
    const parse = sdk.services.parseQuick;
    useEffect(() => {
      if (mode !== "tasks" || !parse) return;
      setRows(spokenTasks(text, projects, parse, new Date()).map(x => ({ ...x, on: true })));
    }, [text, mode, projects]); // eslint-disable-line
    useEffect(() => { const n = noteOf(text, util.todayIso()); setNTitle(n.title); }, [text]);
    const setRow = (i, o) => setRows(r => r.map((x, k) => (k === i ? { ...x, ...o } : x)));

    const splitAi = async () => {
      setAi({ busy: true });
      try {
        const r = await sdk.services.aiJson({ ...splitPrompt(text, L()), maxTokens: 300 });
        const list = groundedTasks(r?.tasks, text);
        if (!list.length) setAi({ err: t("dcAiNone") });
        else { setText(list.join("\n")); setAi(null); }
      } catch (e) { setAi({ err: t("aiErr", { msg: String(e?.message || e) }) }); }
    };

    const saveTasks = async () => {
      const list = rows.filter(r => r.on && r.title.trim());
      for (const r of list) await actions.saveTask({ title: r.title.trim(), projectId: r.projectId || "", priority: r.priority, due: r.due || "", status: "todo", notes: "", tags: "", order: Date.now() });
      saved.current = true;
      actions.toast(`✓ ${t("dcSavedTasks", { n: list.length })}`);
      close();
    };
    const saveNote = async () => {
      const m = await api.save("notes", { projectId: nProject, title: nTitle.trim() || noteOf(text, util.todayIso()).title, updated: Date.now() });
      await api.writeFile("notes", m.id, "md", cleanText(text));
      await actions.refresh();
      saved.current = true;
      actions.toast(`✓ ${t("dcSavedNote")}`, { label: t("open"), fn: () => actions.go(nProject ? { view: "project", projectId: nProject, tab: "notes", noteId: m.id } : { view: "notes", noteId: m.id }) });
      close();
    };
    const copy = async () => { try { await navigator.clipboard.writeText(text); actions.toast("✓ " + t("dcCopied")); } catch { actions.toast("⚠ " + t("dcCopyFail")); } };

    const ready = st?.ready;
    const on = rows.filter(r => r.on && r.title.trim()).length;
    return html`<div className="overlay" onMouseDown=${closeAsk}>
      <div className="modal dc-modal" onMouseDown=${e => e.stopPropagation()}>
        <div className="inline"><h2 style=${{ margin: 0 }}>🎙 ${t("dcTitle")}</h2><span className="sp"></span>
          <select className="dc-lang" value=${lang} title=${t("dcLang")} onChange=${e => setLang(e.target.value)}>
            <option value="sk">SK</option><option value="en">EN</option><option value="cs">CS</option><option value="auto">Auto</option></select>
          <button className="ghost" onClick=${closeAsk}>✕</button></div>
        ${st === null && html`<p className="muted">…</p>`}
        ${st && !ready && html`<div className="dc-off"><p>${t("dcNotReady")}</p><${Setup} sp=${sp} /></div>`}
        ${ready && html`<div className="dc-rec">
          ${phase === "rec"
            ? html`<button className="dc-btn rec" onClick=${stop}>⏹ ${t("dcStop")}</button>`
            : html`<button className="dc-btn" disabled=${phase === "busy"} onClick=${start}>${phase === "busy" ? "⏳ " + t("dcWorking") : "🎙 " + (text.trim() ? t("dcMore") : t("dcRecord"))}</button>`}
          <div className="dc-meter" aria-hidden="true"><i style=${{ width: Math.min(100, Math.round(level * 140)) + "%" }}></i></div>
          <span className="dc-time">${phase === "rec" ? fmtSec(secs) + " / " + fmtSec(max) : ""}</span>
        </div>
        ${phase === "rec" && html`<small className="muted">${t("dcSpeakHint")}</small>`}
        ${err && html`<p className="warn-note">⚠ ${err}</p>`}
        <textarea className="dc-text" rows="4" value=${text} placeholder=${t("dcPh")} onChange=${e => setText(e.target.value)}></textarea>
        ${info && html`<small className="muted">${info}</small>`}

        ${text.trim() && !onText && html`<div className="dc-tabs">${[["tasks", "☑ " + t("dcTasks")], ["note", "📝 " + t("dcNote")], ["text", "⧉ " + t("dcPlain")]].map(([k, l]) => html`<button key=${k} className=${"chip" + (target === k ? " on" : "")} onClick=${() => setTarget(k)}>${l}</button>`)}</div>`}

        ${text.trim() && mode === "tasks" && html`<div className="dc-tasks">
          ${aiOn && text.split(/\s+/).length > 12 && html`<div className="inline"><button className="ghost sm" disabled=${!!ai?.busy} title=${t("dcAiT")} onClick=${splitAi}>${ai?.busy ? "…" : "✨ " + t("dcAiSplit")}</button>${ai?.err && html`<small className="late">${ai.err}</small>`}</div>`}
          ${!rows.length && html`<p className="muted">${t("dcNoTasks")}</p>`}
          ${rows.map((r, i) => html`<div key=${i} className=${"dc-row" + (r.on ? "" : " off")}>
            <input type="checkbox" checked=${r.on} onChange=${e => setRow(i, { on: e.target.checked })} />
            <input className="dc-title" value=${r.title} onChange=${e => setRow(i, { title: e.target.value })} />
            <div className="dc-meta">
              <select value=${r.projectId} title=${t("project")} onChange=${e => setRow(i, { projectId: e.target.value })}><option value="">${t("noProject")}</option>${projects.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>
              <input type="date" value=${r.due} title=${t("due")} onChange=${e => setRow(i, { due: e.target.value })} />
              <select value=${r.priority} title=${t("priority")} onChange=${e => setRow(i, { priority: Number(e.target.value) })}>${PR.map(p => html`<option key=${p} value=${p}>${t("p" + p)}</option>`)}</select>
            </div>
          </div>`)}
          <small className="muted">${t("dcTaskHelp")}</small>
          <div className="inline"><span className="sp"></span><button className="primary" disabled=${!on} onClick=${saveTasks}>＋ ${t("dcMakeTasks", { n: on })}</button></div>
        </div>`}

        ${text.trim() && mode === "note" && html`<div className="dc-note">
          <label>${t("dcNoteTitle")}<input value=${nTitle} onChange=${e => setNTitle(e.target.value)} /></label>
          <label>${t("project")}<select value=${nProject} onChange=${e => setNProject(e.target.value)}><option value="">${t("noProject")}</option>${projects.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select></label>
          <div className="inline"><span className="sp"></span><button className="primary" onClick=${saveNote}>📝 ${t("dcMakeNote")}</button></div>
        </div>`}

        ${text.trim() && (mode === "text" || mode === "insert") && html`<div className="inline">
          <button className="ghost" onClick=${copy}>⧉ ${t("dcCopy")}</button><span className="sp"></span>
          ${onText && html`<button className="primary" onClick=${() => { onText(cleanText(text)); saved.current = true; actions.toast("✓ " + t("dcInserted")); close(); }}>↧ ${t("dcInsert")}</button>`}
        </div>`}`}
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------- in a note: "dictate into this note"
  function NoteTool({ actions, append }) {
    if (!native() || !append) return null;
    return html`<div className="dc-tool"><button className="ghost sm" title=${t("dcNoteT")} onClick=${() => actions.open("dictate", { onText: append })}>🎙 ${t("dcNoteBtn")}</button></div>`;
  }

  return {
    id: "dictate",
    order: 58,
    overlays: { dictate: Dictate },
    settings: [{ order: 95, view: Settings }],
    textTools: [{ order: 5, slot: "note", view: NoteTool }],
    commands: a => [{ id: "dc-open", icon: "🎙", label: t("dcCmd"), keys: "dictate dictation voice speech diktovať diktovanie hlas nahrať úloha poznámka mikrofón", run: () => a.open("dictate") }],
    keys: [{ key: "d", ctrl: true, shift: true, label: "dcTitle", run: a => a.open("dictate") }],
    i18n: {
      sk: {
        dcTitle: "Diktovanie", dcCmd: "Diktovať úlohu alebo poznámku", dcHelp: "Nahovoríš úlohu alebo poznámku a appka ju prepíše do textu bez internetu (Whisper beží priamo v tomto PC). Stiahne sa až po tvojom kliku, nič sa nikam neodosiela. Po prepise text uvidíš a upravíš – úlohy alebo poznámka vzniknú až po tvojom kliku.",
        dcDesktopOnly: "Dostupné iba v desktopovej appke.", dcNoPlatform: "Offline diktovanie zatiaľ funguje iba vo Windows (pre Linux neexistuje hotový prepisovač).",
        dcModel_accurate: "Presný (odporúčaný)", dcModel_fast: "Rýchly (slabý na slovenčinu)",
        dcModelHelp_accurate: "Whisper large-v3-turbo: slovenčina a angličtina dobre, vrátane odborných slov. Prepis trvá niekoľko sekúnd.", dcModelHelp_fast: "Whisper small: rýchly, ale slovenčina má veľa chýb. Dá sa použiť na angličtinu.",
        dcStep_runtime: "Sťahujem prepisovač…", dcStep_unpack: "Rozbaľujem…", dcStep_model: "Sťahujem model…", dcStep_verify: "Overujem SHA-256…",
        dcDownload: "Stiahnuť ({size})", dcInstallQ: "Stiahnuť prepisovač a model ({size})? Sťahuje sa z github.com a huggingface.co, súbory sa overia kontrolným súčtom SHA-256. Potom diktovanie beží offline.",
        dcRemove: "Odstrániť diktovanie", dcRemoveQ: "Zmazať stiahnutý prepisovač a modely z disku? Môžeš ich znova stiahnuť.", dcReady: "Pripravené", dcUse: "Model", dcLang: "Jazyk diktovania", dcLangAuto: "Rozpoznať sám (pomalšie)", dcAuto: "Nahrávať hneď po otvorení okna",
        dcKeys: "Skratka: Ctrl+Shift+D (alebo Ctrl+K → Diktovať)", dcMicNote: "Pri prvom použití sa Windows / WebView2 spýta na povolenie mikrofónu.",
        dcNotReady: "Diktovanie ešte nie je nastavené. Stiahni prepisovač (jednorazovo, potom beží offline):", dcRecord: "Nahrávať", dcMore: "Nahrať ďalej", dcStop: "Hotovo", dcWorking: "Prepisujem…", dcSpeakHint: "Hovor, potom Enter alebo Hotovo.",
        dcPh: "Tu sa objaví prepis – môžeš ho upraviť alebo dopísať.", dcTook: "Prepis trval {s} s (nahrávka {a} s).",
        dcTasks: "Úlohy", dcNote: "Poznámka", dcPlain: "Len text", dcNoTasks: "V texte nie je nič na úlohu.",
        dcTaskHelp: "Projekt, termín a prioritu appka prečíta z vety („… projekt Alfa, do piatku, vysoká priorita“). Viac úloh: povedz „ďalšia úloha“. Všetko môžeš prepísať.",
        dcMakeTasks: "Vytvoriť úlohy ({n})", dcSavedTasks: "Vytvorených úloh: {n}", dcNoteTitle: "Názov poznámky", dcMakeNote: "Vytvoriť poznámku", dcSavedNote: "Poznámka vytvorená",
        dcCopy: "Kopírovať", dcCopied: "Skopírované", dcCopyFail: "Kopírovanie sa nepodarilo", dcInsert: "Vložiť do poznámky", dcInserted: "Vložené do poznámky",
        dcDiscard: "Zahodiť prepis, ktorý si ešte neuložil?", dcAiSplit: "Rozdeliť na úlohy (AI)", dcAiT: "Lokálna AI rozdelí dlhší text na samostatné úlohy, slová nepridáva", dcAiNone: "AI nenavrhla nič, čo by bolo v texte.",
        dcNoteBtn: "Diktovať", dcNoteT: "Nahovor text a vlož ho na koniec poznámky",
        dcErrMicDenied: "Mikrofón nie je povolený. Povoľ ho v okne, ktoré sa objaví, alebo vo Windows: Nastavenia → Súkromie a zabezpečenie → Mikrofón (aj pre aplikácie na ploche).", dcErrNoMic: "Nenašiel sa mikrofón.",
        dcErrQuiet: "Nezachytil som reč. Skús hovoriť bližšie k mikrofónu.", dcErrNotInstalled: "Diktovanie nie je stiahnuté – Nastavenia → Diktovanie.", dcErrLong: "Nahrávka je príliš dlhá, nahraj ju na dva razy.",
      },
      en: {
        dcTitle: "Dictation", dcCmd: "Dictate a task or a note", dcHelp: "Speak a task or a note and the app writes it down without internet (Whisper runs right on this PC). It is downloaded only after you click, nothing is sent anywhere. You see and edit the text first – tasks or a note are created only when you click.",
        dcDesktopOnly: "Available in the desktop app only.", dcNoPlatform: "Offline dictation works on Windows only for now (there is no ready-made transcriber for Linux).",
        dcModel_accurate: "Accurate (recommended)", dcModel_fast: "Fast (weak for Slovak)",
        dcModelHelp_accurate: "Whisper large-v3-turbo: Slovak and English well, including technical words. A recording takes a few seconds to transcribe.", dcModelHelp_fast: "Whisper small: fast, but Slovak has many errors. Fine for English.",
        dcStep_runtime: "Downloading the transcriber…", dcStep_unpack: "Unpacking…", dcStep_model: "Downloading the model…", dcStep_verify: "Verifying SHA-256…",
        dcDownload: "Download ({size})", dcInstallQ: "Download the transcriber and the model ({size})? They come from github.com and huggingface.co and are verified by SHA-256. After that dictation runs offline.",
        dcRemove: "Remove dictation", dcRemoveQ: "Delete the downloaded transcriber and models from the disk? You can download them again.", dcReady: "Ready", dcUse: "Model", dcLang: "Dictation language", dcLangAuto: "Detect by itself (slower)", dcAuto: "Start recording as soon as the window opens",
        dcKeys: "Shortcut: Ctrl+Shift+D (or Ctrl+K → Dictate)", dcMicNote: "The first time, Windows / WebView2 asks for permission to use the microphone.",
        dcNotReady: "Dictation is not set up yet. Download the transcriber (once, then it runs offline):", dcRecord: "Record", dcMore: "Record more", dcStop: "Done", dcWorking: "Transcribing…", dcSpeakHint: "Speak, then press Enter or Done.",
        dcPh: "The transcript appears here – you can edit it or type more.", dcTook: "Transcription took {s} s (recording {a} s).",
        dcTasks: "Tasks", dcNote: "Note", dcPlain: "Text only", dcNoTasks: "There is nothing for a task in the text.",
        dcTaskHelp: "The project, the day and the priority are read from the sentence (“… project Alpha, by Friday, high priority”). More tasks: say “next task”. You can rewrite everything.",
        dcMakeTasks: "Create tasks ({n})", dcSavedTasks: "Tasks created: {n}", dcNoteTitle: "Note title", dcMakeNote: "Create a note", dcSavedNote: "Note created",
        dcCopy: "Copy", dcCopied: "Copied", dcCopyFail: "Copy failed", dcInsert: "Insert into the note", dcInserted: "Inserted into the note",
        dcDiscard: "Discard the transcript you have not saved yet?", dcAiSplit: "Split into tasks (AI)", dcAiT: "The local AI splits a longer text into separate tasks, it adds no words", dcAiNone: "The AI proposed nothing that is in the text.",
        dcNoteBtn: "Dictate", dcNoteT: "Speak and add the text at the end of the note",
        dcErrMicDenied: "The microphone is not allowed. Allow it in the prompt that appears, or in Windows: Settings → Privacy & security → Microphone (also for desktop apps).", dcErrNoMic: "No microphone found.",
        dcErrQuiet: "No speech was picked up. Try speaking closer to the microphone.", dcErrNotInstalled: "Dictation is not downloaded – Settings → Dictation.", dcErrLong: "The recording is too long, record it in two parts.",
      },
    },
    css: `
.dc-modal { width: min(760px, 96vw); display: flex; flex-direction: column; gap: 10px; max-height: 92vh; overflow: auto; }
.dc-lang { width: auto; min-width: 64px; }
.dc-rec { display: flex; align-items: center; gap: 12px; }
.dc-btn { min-width: 150px; padding: 12px 18px; font-size: 15px; border-radius: 999px; border: 1px solid var(--border); background: var(--card-2); color: inherit; cursor: pointer; }
.dc-btn:hover:not(:disabled) { border-color: var(--accent); }
.dc-btn.rec { background: var(--late); border-color: var(--late); color: #fff; animation: dc-pulse 1.4s ease-in-out infinite; }
@keyframes dc-pulse { 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--late) 25%, transparent); } }
.dc-meter { flex: 1; height: 8px; border-radius: 4px; background: var(--card-2); overflow: hidden; } .dc-meter i { display: block; height: 100%; background: var(--accent); transition: width .08s linear; }
.dc-time { min-width: 86px; text-align: right; font-variant-numeric: tabular-nums; color: var(--muted); font-size: 12.5px; }
.dc-text { width: 100%; resize: vertical; min-height: 84px; font: inherit; }
.dc-tabs { display: flex; gap: 6px; flex-wrap: wrap; } .dc-tabs .chip { cursor: pointer; padding: 4px 12px; font-size: 12.5px; color: var(--muted); } .dc-tabs .chip.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.dc-tasks, .dc-note { display: flex; flex-direction: column; gap: 8px; }
.dc-row { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 8px; align-items: center; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; } .dc-row.off { opacity: .5; }
.dc-row { min-width: 0; box-sizing: border-box; } .dc-row input[type=checkbox] { width: auto; } .dc-row .dc-title { min-width: 0; width: 100%; box-sizing: border-box; }
.dc-meta { grid-column: 2; display: flex; gap: 6px; flex-wrap: wrap; } .dc-meta select, .dc-meta input { width: auto; flex: 0 1 auto; min-width: 0; } .dc-meta select { max-width: 200px; }
.dc-note label { display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; color: var(--muted); } .dc-note input, .dc-note select { color: var(--text, inherit); }
.dc-model { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; margin-bottom: 6px; } .dc-model.on { border-color: var(--accent); }
.dc-off { display: flex; flex-direction: column; gap: 8px; }
.dc-opts { display: flex; gap: 14px; flex-wrap: wrap; align-items: end; margin: 8px 0; } .dc-opts label { display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; color: var(--muted); } .dc-chk { flex-direction: row !important; align-items: center; gap: 6px !important; }
.dc-tool { padding: 4px 12px; }
`,
  };
};
