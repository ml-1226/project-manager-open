// An Easter egg: now and then the mascot cat crosses the window – chases a ball, dances, or flies by in a red-and-gold
// suit. It never takes clicks (pointer-events: none), moves only with CSS transforms (no per-frame JavaScript) and
// is off with Settings → Application, with "Animations" off in Appearance, or with reduced motion in Windows.
export default sdk => {
  const { html, useState, useEffect, useRef, t } = sdk;
  const SCENES = ["chase", "dance", "hero"];
  const minutes = (a, b) => (a + Math.random() * (b - a)) * 60000;

  // the mascot (the same cat as the app icon), optionally in a suit
  const Cat = ({ suit }) => html`<svg viewBox="-6 -4 76 76" width="64" height="64" aria-hidden="true">
    ${suit && html`<path d="M22 36 Q2 50 4 68 L30 58 Z M42 36 Q62 50 60 68 L34 58 Z" fill="#b91c1c" stroke="#fbbf24" strokeWidth="1.2"/>`}
    <path d="M50 52c8-2 11-10 7-16" stroke="#e8902c" strokeWidth="5" fill="none" strokeLinecap="round"/>
    <ellipse cx="32" cy="46" rx="17" ry="14" fill="#f5a742"/>
    <path d="M14 20 L18 6 L27 16 Z" fill="#f5a742"/><path d="M50 20 L46 6 L37 16 Z" fill="#f5a742"/>
    <path d="M17 17 L19 10 L24 15 Z" fill="#f7c9a3"/><path d="M47 17 L45 10 L40 15 Z" fill="#f7c9a3"/>
    <circle cx="32" cy="26" r="16" fill="#f5a742"/>
    ${suit && html`<path d="M16 46 Q32 35 48 46 L46 59 Q32 63 18 59 Z" fill="#b91c1c"/><path d="M17 51 Q32 57 47 51" stroke="#fbbf24" strokeWidth="1.6" fill="none"/>
      <circle cx="32" cy="47" r="4.6" fill="#fbbf24" stroke="#f59e0b" strokeWidth="1"/><circle cx="32" cy="47" r="2.2" fill="#fffbe6"/>`}
    <path d="M24 13c2 3 4 4 8 4s6-1 8-4" stroke="#e8902c" strokeWidth="2" fill="none"/>
    ${suit && html`<path d="M17 21 Q32 9 47 21" stroke="#b91c1c" strokeWidth="3.4" fill="none"/><circle cx="32" cy="13.6" r="2.2" fill="#fbbf24"/>`}
    <ellipse cx="26" cy="25" rx="2.6" ry="3.4" fill="#2b2b2b"/><ellipse cx="38" cy="25" rx="2.6" ry="3.4" fill="#2b2b2b"/>
    <circle cx="27" cy="24" r="0.9" fill="#fff"/><circle cx="39" cy="24" r="0.9" fill="#fff"/>
    <path d="M30 31 L34 31 L32 33 Z" fill="#e06666"/>
    <path d="M32 33 q-2 3 -5 2 M32 33 q2 3 5 2" stroke="#2b2b2b" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
    <path d="M22 31 L12 29 M22 33 L12 34 M42 31 L52 29 M42 33 L52 34" stroke="#8a5a2b" strokeWidth="1" strokeLinecap="round"/>
    <ellipse cx="25" cy="58" rx="5" ry="3" fill=${suit ? "#fbbf24" : "#f7c9a3"}/><ellipse cx="39" cy="58" rx="5" ry="3" fill=${suit ? "#fbbf24" : "#f7c9a3"}/>
  </svg>`;

  function Stage({ scene, flip, y, x, done }) {
    const ref = useRef(null);
    useEffect(() => { const tm = setTimeout(done, scene === "dance" ? 5200 : scene === "hero" ? 6200 : 7400); return () => clearTimeout(tm); }, []); // eslint-disable-line
    return html`<div className=${"fr-stage" + (flip ? " flip" : "")} ref=${ref} aria-hidden="true">
      ${scene === "chase" && html`<div className="fr-actor fr-chase" style=${{ bottom: 12 + y * 20 }}>
        <div className="fr-hop"><${Cat} /></div><i className="fr-ball"><b></b></i></div>`}
      ${scene === "dance" && html`<div className="fr-actor fr-dance" style=${{ left: 12 + x * 70 + "%" }}>
        <div className="fr-sway"><${Cat} /></div><span className="fr-note n1">♪</span><span className="fr-note n2">♫</span><span className="fr-note n3">♬</span></div>`}
      ${scene === "hero" && html`<div className=${"fr-actor fr-fly v" + (y > 0.5 ? 2 : 1)}>
        <div className="fr-tilt"><${Cat} suit=${true} /><span className="fr-fire a"></span><span className="fr-fire b"></span></div></div>`}
    </div>`;
  }

  function Frolic({ data }) {
    const [show, setShow] = useState(null);
    const on = useRef(true);
    on.current = data.settings?.frolic !== false && data.settings?.anim !== false;
    const play = pick => { const scene = pick || SCENES[Math.floor(Math.random() * 3)]; setShow({ scene, flip: Math.random() < 0.5 && scene !== "dance", y: Math.random(), x: Math.random(), id: Date.now() }); };
    useEffect(() => {
      let tm;
      const calm = () => on.current && !document.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches && !document.querySelector(".overlay");
      const next = (m1, m2) => { tm = setTimeout(() => { if (calm()) { play(); next(6, 16); } else next(1, 2); }, minutes(m1, m2)); };
      next(1.5, 5);
      const go = e => play(e.detail);
      addEventListener("pm-frolic", go);
      return () => { clearTimeout(tm); removeEventListener("pm-frolic", go); };
    }, []);
    return show ? html`<${Stage} key=${show.id} ...${show} done=${() => setShow(null)} />` : null;
  }

  function Settings({ data, actions }) {
    const s = data.settings || {};
    const save = async o => { await window.pm.saveSettings(o); await actions.refresh(); };
    return html`<section className="panel"><h2>🐱 ${t("frTitle")}</h2>
      <label className="check"><input type="checkbox" checked=${s.frolic !== false} onChange=${e => save({ frolic: e.target.checked })} /> ${t("frOn")}</label>
      <div className="inline"><button disabled=${s.anim === false} onClick=${() => dispatchEvent(new CustomEvent("pm-frolic", { detail: "" }))}>▶ ${t("frNow")}</button>
        <small className="muted">${s.anim === false ? t("frNeedsAnim") : t("frHelp")}</small></div></section>`;
  }

  return {
    id: "frolic",
    order: 95,
    i18n: {
      sk: { frTitle: "Mačka na potulkách", frOn: "Raz za čas nechať mačku prebehnúť cez okno", frNow: "Ukázať hneď", frHelp: "Za loptou, tanec alebo let v červeno-zlatom obleku. Nezachytáva kliky.", frNeedsAnim: "Zapni Animácie vo Vzhľade." },
      en: { frTitle: "Cat on the loose", frOn: "Now and then let the cat cross the window", frNow: "Show now", frHelp: "Chasing a ball, dancing or flying in a red-and-gold suit. It never takes clicks.", frNeedsAnim: "Switch on Animations in Appearance." },
    },
    floating: [{ order: 95, view: Frolic }],
    settings: [{ order: 95, view: Settings }],
    css: `
.fr-stage { position: fixed; inset: 0; pointer-events: none; z-index: 45; overflow: hidden; }
.fr-stage.flip { transform: scaleX(-1); }
.fr-actor { position: absolute; left: 0; will-change: transform; }
.fr-chase { animation: fr-run 7s linear forwards; display: flex; align-items: flex-end; gap: 46px; }
.fr-hop { animation: fr-hop .42s ease-in-out infinite alternate; transform-origin: 50% 100%; }
.fr-ball { width: 22px; height: 22px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff 0 12%, #ef4444 14% 100%); box-shadow: inset -3px -3px 5px rgba(0,0,0,.25); animation: fr-bounce .42s cubic-bezier(.3,.6,.5,1) infinite alternate; position: relative; }
.fr-ball b { position: absolute; inset: 0; border-radius: 50%; border-top: 3px solid rgba(255,255,255,.7); animation: fr-spin .5s linear infinite; }
.fr-dance { bottom: 8px; opacity: 0; animation: fr-pop 5s ease-in-out forwards; transform-origin: 50% 100%; }
.fr-sway { animation: fr-sway .5s ease-in-out infinite alternate; transform-origin: 50% 100%; }
.fr-note { position: absolute; top: -4px; font-size: 18px; color: var(--accent-text, #6366f1); opacity: 0; animation: fr-note 2.2s ease-out infinite; }
.fr-note.n1 { left: -6px; } .fr-note.n2 { left: 24px; animation-delay: .7s; } .fr-note.n3 { left: 52px; animation-delay: 1.4s; }
.fr-fly { top: 0; animation: fr-fly1 6s cubic-bezier(.4,.1,.6,.9) forwards; } .fr-fly.v2 { animation-name: fr-fly2; }
.fr-tilt { position: relative; animation: fr-hover .5s ease-in-out infinite alternate; }
.fr-fire { position: absolute; bottom: -9px; width: 9px; height: 16px; border-radius: 50% 50% 50% 50% / 25% 25% 75% 75%; background: linear-gradient(#fde047, #f97316 60%, transparent); transform-origin: 50% 0; animation: fr-flame .12s ease-in-out infinite alternate; }
.fr-fire.a { left: 18px; } .fr-fire.b { left: 38px; animation-delay: .06s; }
@keyframes fr-run { from { transform: translateX(-160px); } to { transform: translateX(calc(100vw + 60px)); } }
@keyframes fr-hop { to { transform: translateY(-9px) rotate(5deg); } }
@keyframes fr-bounce { from { transform: translateY(0); } to { transform: translateY(-30px); } }
@keyframes fr-spin { to { transform: rotate(360deg); } }
@keyframes fr-pop { 0% { opacity: 0; transform: scale(.2); } 10%, 88% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(.2); } }
@keyframes fr-sway { from { transform: rotate(-9deg) translateY(0); } to { transform: rotate(9deg) translateY(-8px); } }
@keyframes fr-note { 0% { opacity: 0; transform: translateY(0); } 20% { opacity: .9; } 100% { opacity: 0; transform: translateY(-46px) rotate(14deg); } }
@keyframes fr-fly1 { 0% { transform: translate(-12vw, 70vh) rotate(60deg); } 35% { transform: translate(28vw, 22vh) rotate(80deg); } 65% { transform: translate(58vw, 52vh) rotate(100deg); } 100% { transform: translate(112vw, 12vh) rotate(75deg); } }
@keyframes fr-fly2 { 0% { transform: translate(-12vw, 18vh) rotate(100deg); } 40% { transform: translate(34vw, 64vh) rotate(70deg); } 70% { transform: translate(66vw, 30vh) rotate(105deg); } 100% { transform: translate(112vw, 58vh) rotate(85deg); } }
@keyframes fr-hover { to { transform: translateY(-5px); } }
@keyframes fr-flame { to { transform: scaleY(1.45); opacity: .85; } }
@media (prefers-reduced-motion: reduce) { .fr-stage { display: none; } }`,
  };
};
