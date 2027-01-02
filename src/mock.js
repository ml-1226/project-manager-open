// Browser-only mock of window.pm (used when the UI runs outside the desktop app, e.g. for previews)
const mockLib = {};
const demoImg = n => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><rect width="800" height="450" fill="#fff"/><path d="M60 400 L60 40 M60 400 L760 400" stroke="#333"/><path d="M60 300 C200 100 300 380 450 200 S700 120 760 160" fill="none" stroke="#1f77b4" stroke-width="3"/><text x="400" y="30" font-size="22" text-anchor="middle" font-family="Arial">${n}</text></svg>`);
const now = Date.now();
const D = 864e5;
const iso = t => new Date(t).toISOString().slice(0, 10);
const db = {
  pqcases: [{ id: "pqold1", created: Date.now() - 864e5, name: "Old POC Charging", title: "Charging", p: 20, pmax: 21.053, axes: {}, tables: [
    { id: "t1", kind: "req", norm: "pmax", name: "G99 req", color: "#1f3b73", marker: false, labels: {}, units: {}, rows: [{ u: 0.95, qn: 0 }, { u: 0.95, qn: 0.33 }, { u: 1.05, qn: 0.33 }, { u: 1.05, qn: -0.33 }] },
    { id: "t2", kind: "model", norm: "p", name: "Model", color: "#e46c0a", marker: true, labels: { qn: "Qmax/P mine" }, units: {}, rows: [{ u: 1, p: "", q: 15 }, { u: 1.05, p: 18, q: -16 }] }] }],
  version: (typeof localStorage !== "undefined" && localStorage.getItem("pm-mock-version")) || "0.4.0", dataDir: "C:\\Users\\me\\Documents\\Project Manager Data",
  settings: { theme: "auto", accent: "#6366f1", lang: "sk", userName: "Martin" },
  projects: [
    { id: "p1", name: "Hill Wind Farm", color: "#5b5fc7", icon: "⚡", status: "active", phase: "Grid code compliance study", client: "Acme Energy", grid: "DNO / TSO", framework: "G99", description: "PV + BESS, PPC model a RMS simulácie.", folderPath: "D:\\Projects\\Hill Wind Farm", milestones: [{ id: "m1", title: "PPC model rev 3", date: iso(now - 2 * D), done: true }, { id: "m2", title: "Compliance report draft", date: iso(now + 9 * D), done: false }], mailLinked: true , site: { name: "Elmya", lat: 57.4778, lon: -4.2247 } },
    { id: "p2", name: "Example BESS 50 MW", color: "#e8590c", icon: "🔋", status: "active", phase: "Model validation", client: "—", grid: "TSO 150 kV", framework: "NC RfG Type C / national grid code", description: "", folderPath: "", milestones: [], mailLinked: true , site: { name: "Cardiff", lat: 51.4816, lon: -3.1791 } },
    { id: "p3", name: "Harbour Solar", color: "#2f9e44", icon: "☀", status: "hold", phase: "Waiting for DNO", client: "", grid: "DNO", framework: "G99", description: "", folderPath: "", milestones: [], mailLinked: true },
    { id: "p4", name: "Strathruddie Windfarm", color: "#0ea5e9", icon: "🏗", status: "active", phase: "Connection study", client: "Acme Energy", grid: "DNO 33 kV", framework: "G99", description: "", folderPath: "", milestones: [{ id: "m9", title: "Study report", date: iso(now - 4 * D) }], site: { name: "Aberdeen", lat: 57.1497, lon: -2.0943 }, mailLinked: true },
    { id: "p5", name: "Plymouth BESS", color: "#a855f7", status: "hold", phase: "Waiting for DNO", client: "", grid: "DNO", framework: "G99", description: "", folderPath: "", milestones: [], site: { name: "Plymouth", lat: 50.3755, lon: -4.1427 }, mailLinked: true },
    { id: "p6", name: "Cork Solar Park", color: "#14b8a6", status: "active", phase: "Model validation", client: "Acme Energy", grid: "TSO 110 kV", framework: "NC RfG", description: "", folderPath: "", milestones: [], site: { name: "Cork", lat: 51.8985, lon: -8.4756 }, mailLinked: true },
  ],
  tasks: [
    { id: "t1", projectId: "p1", title: "Upraviť PPC Q-control podľa pripomienok", tags: "PPC", est: "2", status: "doing", priority: 2, due: iso(now), notes: "", mail: { hmid: "h1", subject: "RE: PPC model rev 3 – comments", from: "Alex Novak" }, order: 1 },
    { id: "t2", projectId: "p1", title: "Voltage response", est: "3", status: "doing", priority: 2, due: iso(now + 3 * D), notes: "Podľa G99 PGM type B\n- [x] Q(U) droop 4 %\n- [x] krokové zmeny U ±5 %\n- [ ] PF režim\n- [ ] Q setpoint\n- [ ] report – kapitola 5", order: 2 },
    { id: "t3", projectId: "p1", title: "Poslať SCR dáta", status: "waiting", priority: 1, due: iso(now - D), notes: "", order: 3 },
    { id: "t4", projectId: "p2", title: "FRT simulácie podľa grid code", tags: "FRT, grid code", est: "4", status: "todo", priority: 3, due: iso(now + D), notes: "", order: 4 },
    { id: "t5", projectId: "p1", title: "SLD rev C kontrola", status: "done", priority: 1, due: "", notes: "", order: 5 },
    { id: "hxp30", projectId: "p3", title: "Load flow / reactive capability", status: "done", priority: 1, due: iso(now - 120 * D), est: "3", notes: "", order: 50 },
    { id: "hxp31", projectId: "p3", title: "Voltage control Q(U), PF", status: "done", priority: 1, due: iso(now - 100 * D), est: "5", notes: "", order: 51 },
    { id: "hxp32", projectId: "p3", title: "FRT simulácie (LVRT / HVRT)", status: "done", priority: 1, due: iso(now - 80 * D), est: "8", notes: "", order: 52 },
    { id: "hxp33", projectId: "p3", title: "Harmonická štúdia", status: "done", priority: 1, due: iso(now - 60 * D), est: "6", notes: "", order: 53 },
    { id: "hxp34", projectId: "p3", title: "Compliance report", status: "done", priority: 1, due: iso(now - 30 * D), est: "12", notes: "", order: 54 },
    { id: "hxp40", projectId: "p4", title: "Load flow / reactive capability", status: "done", priority: 1, due: iso(now - 120 * D), est: "3", notes: "", order: 50 },
    { id: "hxp41", projectId: "p4", title: "Voltage control Q(U), PF", status: "done", priority: 1, due: iso(now - 100 * D), est: "5", notes: "", order: 51 },
    { id: "hxp42", projectId: "p4", title: "FRT simulácie (LVRT / HVRT)", status: "done", priority: 1, due: iso(now - 80 * D), est: "8", notes: "", order: 52 },
    { id: "hxp43", projectId: "p4", title: "Harmonická štúdia", status: "done", priority: 1, due: iso(now - 60 * D), est: "6", notes: "", order: 53 },
    { id: "hxp44", projectId: "p4", title: "Compliance report", status: "done", priority: 1, due: iso(now - 30 * D), est: "12", notes: "", order: 54 },
    { id: "hxp50", projectId: "p5", title: "Load flow / reactive capability", status: "done", priority: 1, due: iso(now - 120 * D), est: "3", notes: "", order: 50 },
    { id: "hxp51", projectId: "p5", title: "Voltage control Q(U), PF", status: "done", priority: 1, due: iso(now - 100 * D), est: "5", notes: "", order: 51 },
    { id: "hxp52", projectId: "p5", title: "FRT simulácie (LVRT / HVRT)", status: "done", priority: 1, due: iso(now - 80 * D), est: "8", notes: "", order: 52 },
    { id: "hxp53", projectId: "p5", title: "Harmonická štúdia", status: "done", priority: 1, due: iso(now - 60 * D), est: "6", notes: "", order: 53 },
    { id: "hxp54", projectId: "p5", title: "Compliance report", status: "done", priority: 1, due: iso(now - 30 * D), est: "12", notes: "", order: 54 },
    { id: "hxp1a", projectId: "p1", title: "Load flow / reactive capability", status: "done", priority: 1, due: iso(now - 40 * D), est: "3", notes: "", order: 60 },
  ],
  inputs: [
    { id: "i1", projectId: "p1", category: "Sieť / pripojenie", name: "Skratové pomery v PoC (min/max), X/R", provider: "DNO", status: "received", requested: iso(now - 20 * D), received: iso(now - 9 * D), revision: "A", order: 1,
      files: [{ path: "D:\\Projects\\Hill Wind Farm\\Inputs\\DNO fault level statement.pdf" }] },
    { id: "i2", projectId: "p1", category: "Sieť / pripojenie", name: "Harmonické pozadie a impedančné charakteristiky", provider: "DNO", status: "requested", requested: iso(now - 12 * D), due: iso(now - 2 * D), order: 2 },
    { id: "i3", projectId: "p1", category: "Elektráreň", name: "Jednopólová schéma (SLD)", provider: "Acme Energy", status: "received", received: iso(now - 30 * D), revision: "C", file: "D:\\Projects\\Hill Wind Farm\\SLD rev C.pdf", order: 3 },
    { id: "i6", projectId: "p1", category: "Zariadenia a modely", name: "Harmonická špecifikácia meniča", provider: "Inverter vendor", status: "received", received: iso(now - 5 * D), revision: "1.2", order: 6,
      files: [{ path: "D:\\Projects\\Hill Wind Farm\\Inputs\\Inverter_Harmonics.xlsx" }, { path: "D:\\Projects\\Hill Wind Farm\\Inputs\\Harmonic emission 2-50.pdf" },
        { path: "D:\\Projects\\Hill Wind Farm\\Inputs\\Impedance scan.csv" }, { path: "D:\\Projects\\Hill Wind Farm\\Inputs\\Test report.pdf" }] },
    { id: "i9", projectId: "p1", category: "Sieť / pripojenie", name: "Požiadavky na kompenzáciu jalového výkonu", description: "podľa G99 / lokálny kódex", provider: "dno@grid.example", status: "missing", due: iso(now - 8 * D), order: 9 },
    { id: "i4", projectId: "p1", category: "Elektráreň", name: "Káblová tabuľka", description: "typy, prierezy, dĺžky", provider: "Acme Energy", status: "partial", notes: "chýbajú MV káble medzi blokmi", order: 4 },
    { id: "i5", projectId: "p1", category: "Zariadenia a modely", name: "Model a nastavenia PPC", provider: "Acme Energy", status: "missing", due: iso(now + 5 * D), order: 5 },
  ],
  comments: [
    { id: "c1", projectId: "p1", round: 1, ref: "1.1", clause: "G99 §10.2", by: "DNO", comment: "Provide the Q(U) characteristic with the PPC settings and the voltage reference point.", status: "open", order: 1, created: now - 9 * D },
    { id: "c2", projectId: "p1", round: 1, ref: "1.2", clause: "§12", by: "DNO", comment: "FRT plots for 0 % residual voltage are missing for the 5 s case.", status: "answered", response: "Added in Annex C, figures 14–16.", order: 2, created: now - 9 * D },
    { id: "c3", projectId: "p1", round: 2, ref: "2.1", by: "DNO", comment: "Confirm the harmonic background used for the compliance assessment.", status: "work", order: 3, created: now - 2 * D },
  ],
  assumptions: [
    { id: "as1", projectId: "p1", kind: "assumption", text: "The voltage reference point of the PPC is the 33 kV PCC busbar.", status: "confirmed", by: "DNO", on: "2026-11-20", created: now - 30 * D, order: 1 },
    { id: "as2", projectId: "p1", kind: "decision", text: "The harmonic background is taken from the DNO measurement of 2026-11 (ref. H-12).", status: "confirmed", by: "DNO", on: "2026-11-24", created: now - 25 * D, order: 2 },
    { id: "as3", projectId: "p1", kind: "assumption", text: "Minimum short-circuit level is taken from the DNO data sheet.", status: "open", created: now - 20 * D, order: 3 },
  ],
  inputTemplates: [],
  events: [{ id: "e1", title: "Narodeniny – kolega", date: "1980-12-09", repeat: "yearly", emoji: "🎂", color: "#ec4899", showYears: true, remind: 1440 }, { id: "e2", title: "Lekár", date: "2026-12-05", time: "14:30", endTime: "15:00", place: "Mesto", emoji: "🏥", color: "#0ea5e9", repeat: "none", remind: 60, desc: "kontrola" }],
  leave: [{ id: "l1", from: "2026-12-21", to: "2026-12-31", type: "vacation", note: "Vianoce 🎄" }, { id: "l2", from: "2026-08-03", to: "2026-08-07", type: "vacation", note: "Dovolenka" },
    { id: "l3", from: "2026-11-16", to: "2026-11-16", type: "comp", note: "za víkend" }],
  stickies: [
    { id: "s1", projectId: "p1", text: "Zavolať Alexovi kvôli PPC rev 4\n→ Q(U) droop 4 % vs 5 %?", color: "yellow", pinned: true, created: now - 3600e3, updated: now - 3600e3 },
    { id: "s2", projectId: "p1", media: ["cat:deadline"], text: "SCR = 3.2 pri min. skrate – overiť v modeli", color: "blue", created: now - 7200e3, updated: now - 7200e3 },
    { id: "s3", projectId: "", text: "Kúpiť kávu ☕", color: "pink", created: now - 9000e3, updated: now - 9000e3 },
  ],
  standards: [
    { id: "std1", code: "IEC 61000-3-6", title: "Assessment of emission limits for distorting installations", edition: "Ed. 2.0", year: "2008", status: "current", projectIds: ["p1"], files: [{ path: "C:\\Normy\\IEC 61000-3-6 Ed2.0 2008.pdf", edition: "Ed. 2.0", year: "2008" }] },
    { id: "std2", code: "EREC G99", title: "Requirements for the connection of generation equipment", edition: "Issue 1 Amd 9", year: "2022", status: "current", projectIds: ["p1", "p3"], tags: "G99, grid code", files: [{ path: "C:\\Normy\\EREC G99 Issue 1 Amd 9.pdf" }], ft: { at: 1, sig: "v2|C:\\Normy\\EREC G99 Issue 1 Amd 9.pdf", chars: 900 } },
    { id: "std3", code: "National grid code", title: "Specific technical connection requirements", edition: "Ed. 2.2", year: "2023", status: "current", projectIds: ["p2"], tags: "FRT", files: [{ path: "C:\\Normy\\National grid code.pdf" }], ft: { at: 1, sig: "v2|C:\\Normy\\National grid code.pdf", chars: 900 } },
    { id: "std5", code: "NC RfG", title: "Requirements for grid connection of generators (EU 2016/631)", edition: "2016/631", year: "2016", status: "current", projectIds: ["p1"], tags: "RfG, grid code", files: [{ path: "C:\\Normy\\NC RfG 2016-631.pdf" }], ft: { at: 1, sig: "v2|C:\\Normy\\NC RfG 2016-631.pdf", chars: 1600 } },
    { id: "std4", code: "EN 50160", title: "Voltage characteristics", edition: "+A3:2019", year: "2010", status: "superseded", projectIds: [], files: [] },
    { id: "std5", code: "CIGRE TB 880", title: "Cable systems – installation and testing", edition: "2022", year: "2022", status: "current", projectIds: [], files: [] },
    { id: "std6", code: "CIGRE TB 903", title: "HV cable accessories (kábel, spojky)", year: "2023", status: "current", projectIds: [], files: [] },
    { id: "std7", code: "TAEV", title: "Austria – technical rules for generators", year: "2021", status: "current", projectIds: [], files: [] },
  ],
  compliance: [
    { id: "cs1", projectId: "p1", group: "Frekvencia", code: "F1", title: "Frekvenčné rozsahy a doba prevádzky", ref: "RfG Art. 13(1)", status: "open", order: 1 },
    { id: "cs2", projectId: "p1", group: "Frekvencia", code: "F3", title: "LFSM-O", ref: "G99 – PGM Type B–D", status: "sim", order: 2 },
    { id: "cs3", projectId: "p1", group: "FRT", code: "R1", title: "Fault ride through (LVRT)", ref: "G99 – PGM Type B–D", status: "open", order: 3 },
    { id: "cs4", projectId: "p1", group: "Napätie a jalový výkon", code: "V2", title: "Voltage control Q(U) / PF / Q setpoint", ref: "", status: "open", order: 4 },
    { id: "cs5", projectId: "p1", group: "Ostatné", code: "O1", title: "Harmonic emission limits at the point of connection", ref: "IEC 61000-3-6", status: "open", order: 5 },
    { id: "cs6", projectId: "p1", group: "Ostatné", code: "O2", title: "Protection settings (LoM, over/under V & f)", ref: "", status: "open", order: 6 },
  ],
  inbox: [
    { id: "ib1", at: Date.now() - 3 * 3600e3, text: "Ask DNO for the fault level data at the Hill Wind Farm connection point", projectId: "" },
    { id: "ib2", at: Date.now() - 2 * 3600e3, text: "Q(U) droop 4 % gives better damping in the harmonic scan, worth trying on Harbour Solar", projectId: "" },
  ],
  time: [{ id: "h1", projectId: "p1", date: iso(now - D), hours: 3.5, kind: "scope", note: "PPC model – Q(U) droop" }, { id: "h2", projectId: "p1", date: iso(now - 2 * D), hours: 2, kind: "extra", crState: "none", note: "FRT plots 5 s case" }, { id: "h3", projectId: "p2", date: iso(now - 3 * D), hours: 1.5, kind: "scope", note: "Grid code review" }, { id: "hx1", projectId: "p3", taskId: "hxp32", date: iso(now - 80 * D), hours: 7, kind: "scope", note: "" }, { id: "hx2", projectId: "p4", taskId: "hxp42", date: iso(now - 80 * D), hours: 9.5, kind: "scope", note: "" }, { id: "hx3", projectId: "p5", taskId: "hxp52", date: iso(now - 80 * D), hours: 8, kind: "scope", note: "" }, { id: "hx4", projectId: "p3", taskId: "hxp31", date: iso(now - 100 * D), hours: 5.5, kind: "scope", note: "" }, { id: "hx5", projectId: "p4", taskId: "hxp41", date: iso(now - 100 * D), hours: 4.5, kind: "scope", note: "" }],
  notes: [{ id: "n1", projectId: "p1", title: "Weekly sync 25.11.", updated: now - 7 * D }, { id: "n2", projectId: "p1", title: "Stretnutie s DNO – skratové pomery", updated: now - 2 * D }],
  boards: [{ id: "b1", projectId: "p1", title: "PPC architektúra", updated: now - D }],
  mirror: {
    received: now - 40000,
    deadlines: [{ key: "k1", date: iso(now + D), snippet: "Please send the G99 forms by Friday", subject: "RE: G99 application", project: "Harbour Solar", owner: "me", hmid: "h9" }],
    meetings: [{ uid: "u1", summary: "Hill Wind Farm – PPC model review", start: now + 2 * 3600e3, end: now + 3 * 3600e3, project: "Hill Wind Farm", url: "https://teams", organizer: "Alex Novak" }],
    pending: [{ hmid: "x", subject: "Data request – PPC settings", to: "alex@example.com", project: "Hill Wind Farm", sentAt: now - 6 * D }],
    docs: [{ name: "Hill Wind Farm PPC model Rev 3.pfd", rev: "3", date: now - D, from: "Alex Novak", project: "Hill Wind Farm", hmid: "h2", dir: "in" }],
    hours: null,
  },
  bridge: { port: 47321, token: "7KQ2-M9XA", lastSeen: now - 4000, error: "", pending: 0 },
};
const files = {
  notes: { n2: "# Stretnutie s DNO – skratové pomery\n\n**Účastníci:** Alex Novak (DNO), Martin, Peter Kováč (klient)\n\n## Dohodnuté\n- DNO dodá skratový výkon v bode pripojenia pre minimálny aj maximálny režim do 27.12.2026. Doteraz máme len hodnotu 250 MVA z roku 2023, ktorá už neplatí.\n- Martin pošle aktualizovaný PPC model (rev 3) a nastavenie Q(U) regulácie so strmosťou 4 % do piatku. Model je pripravený na simuláciu prechodu poruchou pri 0,95 pu a 1,05 pu napätia.\n- Peter Kováč potvrdí typ meničov a ich zaťažiteľnosť; zatiaľ sa počíta s 12 meničmi po 4,2 MVA pripojenými na 33 kV rozvodňu.\n- Káblová tabuľka (typy, prierezy, dĺžky) ostáva otvorená, chýbajú MV káble medzi blokmi.\n\n## Diskusia\nDNO upozornil, že pre G99 typ C bude potrebné preukázať regulácia jalového výkonu aj pri nízkom výkone elektrárne. Dohodli sme, že štúdia pokryje tri prevádzkové body (10 %, 50 % a 100 % výkonu) a pre každý bude vyhodnotená odozva napätia v bode pripojenia. Alex spomenul, že pri minulom projekte komisia odmietla report, v ktorom chýbali harmonické pozadia siete, preto o ne žiadame DNO samostatne. Klient chce mať prvú verziu reportu pred sviatkami, my však odhadujeme, že realistický termín je 15.1.2027, ak údaje o skratovom výkone prídu načas. Ak nedorazia do 27.12., posúva sa aj odovzdanie reportu.\n\n## Ďalšie kroky\n1. Martin: poslať PPC model a nastavenie Q(U) (piatok)\n2. DNO: skratový výkon min/max a harmonické pozadie (27.12.)\n3. Peter: potvrdiť typ meničov a zaťažiteľnosť\n4. Martin: pripraviť návrh reportu a poslať ho klientovi na pripomienky\n\nPoznámka: ďalšia porada je plánovaná na 8.1.2027 o 10:00, ak bude treba, presunieme ju podľa dodania údajov.", n1: "![LGTM](sticker:cat:lgtm) ![](sticker:om:1F525)\n\n# Weekly sync\n\n- **Agreed:** rev 3 by Friday\n- John sends SCR data\n\n## Next steps\n1. Update Q(U) droop\n2. Re-run FRT cases" },
  boards: {},
  // page-indexed PDF text (form feed between pages) of two standards – for "Ask your PDFs"
  standards: {
    std5: "=== NC RfG 2016-631.pdf ===\nCONTENTS\nArticle 13 General requirements for type B ........ 12\nArticle 14 General requirements for type C ........ 14\fArticle 13\nGeneral requirements for type B power-generating modules\n1. Type B power-generating modules shall be capable of staying connected to the network and operating within the frequency ranges and time periods specified in Annex II.\n2. The relevant system operator shall specify a frequency threshold between 50.2 Hz and 50.5 Hz and a droop between 2 % and 12 % for limited frequency sensitive mode – overfrequency (LFSM-O).\nArticle 14\nGeneral requirements for type C power-generating modules\n1. Type C power-generating modules shall fulfil the requirements of Article 13 and shall be capable of active power control.\fArticle 20\nRequirements for power park modules of type B\n1. Power park modules shall be capable of fault ride-through and shall provide fast fault current at the connection point.",
    std2: "=== EREC G99 Issue 1 Amd 9.pdf ===\nForeword. This Engineering Recommendation sets out the technical requirements for the connection of generation equipment. Contents and scope.\fDefinitions of Power Generating Module types A, B, C and D with the Maximum Capacity thresholds.\fVoltage limits at the point of connection: under steady state conditions the voltage at the Connection Point shall remain within +10% and -6% of the nominal voltage for systems at 230 V. Rapid voltage changes shall not exceed 3% for infrequent steps.\fFrequency response: Limited Frequency Sensitive Mode over-frequency. Fault ride through requirements for Type B and C modules, voltage against time curve.\fEarthing and protection settings. Loss of mains protection, RoCoF 1 Hz/s and vector shift.",
    std3: "=== National grid code.pdf ===\nGeneral conditions and definitions of the national grid code.\fFault ride through: the power park module shall stay connected for a voltage dip down to 0.15 pu for 150 ms. Reactive current injection during the fault.\fReactive power capability: the module shall provide Q(U) control with a droop of 2 to 7 percent and a voltage setpoint at the connection point.\fHarmonics and flicker: emission limits are assessed according to IEC 61000-3-6.",
  },
};
const docs = { "addon-settings": {"version": "5.20.0", "lang": "sk", "received": 0, "values": {"auto": true, "remindDays": 5, "workDays": [1, 2, 3, 4, 5], "weeklyEnabled": true, "weeklyDay": "1", "weeklyHour": 7, "catLang": "auto"}, "groups": [{"title": "Všeobecné", "fields": [{"key": "auto", "type": "bool", "label": "", "after": "Automaticky triediť nové a odoslané maily"}]}, {"title": "Pracovná doba", "hint": "Kedy pracuješ – mačka podľa toho mení náladu.", "fields": [{"key": "workDays", "type": "days", "label": "", "options": [{"value": 1, "label": "po"}, {"value": 2, "label": "ut"}, {"value": 3, "label": "st"}, {"value": 4, "label": "št"}, {"value": 5, "label": "pi"}, {"value": 6, "label": "so"}, {"value": 0, "label": "ne"}]}]}, {"title": "Pripomienky", "fields": [{"key": "remindDays", "type": "number", "label": "po", "after": "dňoch", "min": 1}]}, {"title": "Týždenný prehľad", "fields": [{"key": "weeklyEnabled+weeklyDay+weeklyHour", "type": "row", "parts": [{"field": {"key": "weeklyEnabled", "type": "bool", "label": ""}}, {"text": "Pripraviť prehľad každý"}, {"field": {"key": "weeklyDay", "type": "select", "label": "", "options": [{"value": "1", "label": "pondelok"}, {"value": "5", "label": "piatok"}]}}, {"text": "o"}, {"field": {"key": "weeklyHour", "type": "number", "label": ""}}, {"text": "h"}]}]}], "rules": [{"name": "Hill Wind Farm", "keywords": "hill", "senders": "@example.com"}]}, "input-templates": db.inputTemplates, "media-favs": ["cat:lgtm", "om:1F525", "dog:piatok"], "media-recent": ["cat:shipit"] };
// small fake file system for the Files module (browser previews)
const MFS = {};
const snapN = {};
MFS["c:\\pf_export\\data"] = { path: "C:\\PF_export\\data", dir: true, size: 0, modified: Date.now() };
const demoRun = n => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><rect width="800" height="450" fill="#fff"/><path d="M60 400 L60 40 M60 400 L760 400" stroke="#333"/><path d="M60 300 C200 100 300 380 450 200 S700 120 760 ${160 + (n % 2) * 70}" fill="none" stroke="${n % 2 ? "#1f77b4" : "#d62728"}" stroke-width="3"/><path d="M60 ${340 - (n % 2) * 20} L760 ${340 + (n % 2) * 30}" stroke="#2ca02c" stroke-width="2" stroke-dasharray="6 5"/><text x="400" y="30" font-size="22" text-anchor="middle" font-family="Arial">Voltage profile</text></svg>`);
const mfsAdd = (p, o = {}) => (MFS[p.toLowerCase()] = { path: p, dir: !!o.dir, size: o.size ?? (o.dir ? 0 : 20000 + p.length * 991), modified: o.modified ?? now - (p.length % 9) * D, text: o.text });
const mParent = p => p.replace(/[\\/][^\\/]*$/, "") || p;
const mName = p => p.split(/[\\/]/).pop();
const mEntry = x => ({ name: mName(x.path), path: x.path, dir: x.dir, ext: x.dir ? "" : (mName(x.path).includes(".") ? mName(x.path).split(".").pop().toLowerCase() : ""), size: x.size, modified: x.modified, hidden: false });
["C:\\", "C:\\Users", "C:\\Users\\me", "C:\\Users\\me\\Documents", "C:\\Users\\me\\Desktop", "C:\\Users\\me\\Downloads", "C:\\Users\\me\\Documents\\Project Manager Data",
  "C:\\Users\\me\\Documents\\Project Manager Data\\notes", "D:\\", "D:\\Projects", "D:\\Projects\\Hill Wind Farm", "D:\\Projects\\Hill Wind Farm\\Inputs", "D:\\Projects\\Hill Wind Farm\\PF_export",
  "D:\\Projects\\Hill Wind Farm\\Report"].forEach(p => mfsAdd(p, { dir: true }));
["D:\\Projects\\Hill Wind Farm\\SLD rev C.pdf", "D:\\Projects\\Hill Wind Farm\\Hill Wind Farm PPC model Rev 3.pfd", "D:\\Projects\\Hill Wind Farm\\Compliance matrix.xlsx",
  "D:\\Projects\\Hill Wind Farm\\Inputs\\Inverter_Harmonics.xlsx", "D:\\Projects\\Hill Wind Farm\\Inputs\\Harmonic emission 2-50.pdf", "D:\\Projects\\Hill Wind Farm\\Report\\Report draft v2.docx",
  "C:\\Users\\me\\Documents\\Project Manager Data\\projects.json", "C:\\Users\\me\\Downloads\\G99 Issue 1 Amendment 9.pdf"].forEach(p => mfsAdd(p));
mfsAdd("D:\\Projects\\Hill Wind Farm\\Inputs\\Impedance scan.csv", { text: "f_Hz;R_ohm;X_ohm\n50;0.81;4.20\n100;0.92;8.31\n150;1.10;12.6\n" });
mfsAdd("D:\\Projects\\Hill Wind Farm\\PF_export\\export_results.py", { text: "# @pm name: PF – export results and plots\nimport powerfactory\nOUT_DIR = r\"D:\\\\Projects\\\\Hill Wind Farm\\\\PF_export\"\n" });
mfsAdd("D:\\Projects\\Hill Wind Farm\\PF_export\\plot_1.png");
const mTrash = [];
try { Object.assign(db.settings, JSON.parse(sessionStorage.getItem("pm-mock-settings") || "{}")); } catch { /* ignore */ }
let seq = 10;
const blobs = {};
const col = c => (db[c] ||= []);
// test hook: extra records for a screenshot / test session, e.g. sessionStorage['pm-mock-extra'] = JSON.stringify({ tasks: [{ id: 'x', title: '…' }] })
try { for (const [c, l] of Object.entries(JSON.parse(sessionStorage.getItem("pm-mock-extra") || "{}"))) col(c).push(...l); } catch { /* ignore */ }
const upsert = (c, item) => {
  const arr = col(c);
  if (!item.id) item = { ...item, id: c[0] + ++seq, created: Date.now() };
  item = { ...item, updated: Date.now() };
  const i = arr.findIndex(x => x.id === item.id);
  if (i >= 0) arr[i] = { ...arr[i], ...item };
  else arr.push(item);
  return { ...arr.find(x => x.id === item.id) };
};
const clone = x => JSON.parse(JSON.stringify(x));
window.pm = {
  dataStale: async () => [],
  getData: async (collections, dn) => {
    // same name rule as the Rust store (lowercase, digits, "-") – a bad module manifest fails here too, not only in the exe
    for (const n of [...collections, ...(dn || [])]) if (!/^[a-z0-9-]{1,40}$/.test(n)) throw "bad name: " + n;
    const out = { version: db.version, dataDir: db.dataDir, settings: db.settings, mirror: db.mirror, bridge: db.bridge, docs: {} };
    for (const c of collections) out[c] = clone(col(c));
    for (const d of dn || []) out.docs[d] = clone(docs[d] ?? null);
    return out;
  },
  colSave: async (c, item) => upsert(c, item),
  colUpsert: async (c, items) => items.map(i => upsert(c, i)),
  colRemove: async (c, ids) => (db[c] = col(c).filter(x => ![].concat(ids).includes(x.id))),
  colReplace: async (c, items) => (db[c] = items),
  colWhere: async (c, field, value, set) => {
    const hit = col(c).filter(x => x[field] === value);
    db[c] = set ? col(c).map(x => (x[field] === value ? { ...x, ...set } : x)) : col(c).filter(x => x[field] !== value);
    return hit.map(x => x.id);
  },
  fileRead: async (c, id) => files[c]?.[id] ?? "",
  fileWrite: async (c, id, ext, text) => ((files[c] ||= {})[id] = text),
  fileRemove: async (c, id) => delete files[c]?.[id],
  fileSearch: async (c, ext, q) => Object.entries(files[c] || {}).filter(([, t]) => t.toLowerCase().includes(q.toLowerCase())).map(([id, t]) => ({ id, snippet: t.slice(0, 80) })),
  docRead: async n => clone(docs[n] ?? null),
  docWrite: async (n, v) => (docs[n] = v),
  // settings survive a reload of the preview (Settings → Modules reloads the window)
  saveSettings: async s => { Object.assign(db.settings, s); try { sessionStorage.setItem("pm-mock-settings", JSON.stringify(db.settings)); } catch { /* ignore */ } return db.settings; },
  mockAi: true,
  call: async (cmd, a) => {
    if (cmd === "ai_status") { const m = (window.__mockAi ||= { model: false, run: false }); return { supported: true, ready: m.model, runtime: { installed: m.model, update: !!m.upd, tag: "b0000", license: "MIT", size: 20e6 }, model: { installed: m.model, name: "Qwen3-1.7B (Q4_K_M)", file: "Qwen3-1.7B-Q4_K_M.gguf", license: "Apache-2.0", size: 1107409472 }, quality: { available: true, installed: !!m.q, name: "Qwen3.5-4B (Q4_K_M)", file: "Qwen3.5-4B-Q4_K_M.gguf", license: "Apache-2.0", size: 2740937888, using: false }, pinsError: null, running: m.run, installing: false, idleMin: 2, compute: { mode: "auto", using: m.run ? "gpu" : null, gpu: m.run ? { id: "Vulkan0", name: "AMD Radeon(TM) 780M Graphics", totalMib: 8192 } : null, devices: [{ id: "Vulkan0", name: "AMD Radeon(TM) 780M Graphics", totalMib: 8192, freeMib: 7900 }], fallback: null, probe: "I load_backend: loaded Vulkan backend from ggml-vulkan.dll\nI ggml_vulkan: Found 1 Vulkan devices:\nAvailable devices:\n  Vulkan0: AMD Radeon(TM) 780M Graphics (8192 MiB, 7900 MiB free)", tps: m.run ? 24.3 : null }, dir: "C:\\Users\\me\\AppData\\Local\\sk.lukacin.projectmanager\\ai" }; }
    if (cmd === "ai_install" && a?.quality) { const e = window.__mockEmit; [10, 60, 100].forEach((p, i) => setTimeout(() => e?.("ai-progress", { step: "model", done: p, total: 100 }), 200 * (i + 1))); setTimeout(() => { (window.__mockAi ||= {}).q = true; e?.("ai-progress", { step: "done" }); }, 900); return null; }
    if (cmd === "ai_remove_quality") { (window.__mockAi ||= {}).q = false; return null; }
    if (cmd === "ai_install") { const e = window.__mockEmit; [10, 60, 100].forEach((p, i) => setTimeout(() => e?.("ai-progress", { step: "model", done: p, total: 100 }), 200 * (i + 1))); setTimeout(() => { (window.__mockAi ||= {}).model = true; e?.("ai-progress", { step: "done" }); }, 900); return null; }
    // offline dictation (plugins/dictate): the mock "transcribes" a fixed sentence per language so the UI can be tried without a microphone model
    if (cmd === "speech_status") { const m = (window.__mockSp ||= { ready: false }); const mod = id => ({ id, name: id, size: id === "fast" ? 190085487 : 574041195, license: "MIT", installed: m.ready && (!m.only || m.only === id) }); return { supported: true, ready: m.ready, runtime: { installed: m.ready, update: false, tag: "v1.9.2", license: "MIT", size: 8194445 }, models: [mod("accurate"), mod("fast")], installing: false, maxSeconds: 300, dir: "C:\\Users\\me\\AppData\\Local\\sk.lukacin.projectmanager\\speech" }; }
    if (cmd === "speech_install") { const e = window.__mockEmit; [10, 60, 100].forEach((p, i) => setTimeout(() => e?.("speech-progress", { step: "model", done: p, total: 100 }), 200 * (i + 1))); setTimeout(() => { (window.__mockSp ||= {}).ready = true; (window.__mockSp).only = a.model; e?.("speech-progress", { step: "done" }); }, 900); return null; }
    if (cmd === "speech_remove") { (window.__mockSp ||= {}).ready = false; return null; }
    if (cmd === "speech_cancel") return null;
    if (cmd === "speech_transcribe") { await new Promise(r => setTimeout(r, 600)); const n = ((window.__mockSp ||= {}).n = ((window.__mockSp).n || 0) + 1); const sk = a.lang !== "en"; const say = sk ? ["Zavolať DNO kvôli modelu, projekt Hill Wind Farm, do piatku, vysoká priorita. Ďalšia úloha. Poslať report klientovi zajtra.", "Dohodnuté s klientom: termín odovzdania sa posúva o týždeň."] : ["Call the DNO about the model, project Hill Wind Farm, by Friday, high priority. Next task. Send the report to the client tomorrow.", "Agreed with the client: the delivery date moves by a week."]; return { text: say[(n - 1) % say.length], ms: 3400, seconds: 8.2, model: a.model || "accurate" }; }
    if (cmd === "ai_remove") { (window.__mockAi ||= {}).model = false; return null; }
    if (cmd === "ai_stop" || cmd === "ai_cancel") return null;
    if (cmd === "ai_ask" && a.schema?.properties?.issues) {   // "check before running": the model names a line that is in the script
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 500));
      const n = (String(a.user).match(/^(\d+)\| .*print\(/m) || [])[1];
      return JSON.stringify({ issues: n ? [{ line: Number(n), problem: "Premenná `name` je prázdna, ak sa nikto nezadá, a tlač nič neukáže.", fix: "Daj `name` pevnú hodnotu alebo vstup." }, { line: 999, problem: "Tento riadok neexistuje vôbec.", fix: "Nič." }] : [] });
    }
    if (cmd === "ai_ask" && a.schema?.properties?.folder) {
      // stand-in for the folder choice: a word in the item that matches a folder name → its number, cables / Austria etc. → a NEW folder, else 0
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 350));
      const nz = x => String(x || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
      const u = nz(a.user), fl = [...String(a.system).matchAll(/^(\d+)\. ([^\n]+?)(?: – e\.g\..*)?$/gm)].map(m => [m[1], nz(m[2])]);
      const hit = fl.find(([, n]) => n.length > 2 && u.includes(n));
      const NEW = [[/kabl|cable/, "Cables"], [/austria|rakusk|tor\b/, "Austria"], [/cigre|brochure/, "CIGRE"]].find(([re]) => re.test(u));
      const fresh = NEW && fl.find(([, n]) => nz(NEW[1]) === n);
      return JSON.stringify({ folder: hit ? hit[0] : fresh ? fresh[0] : "0", new: hit || fresh || !NEW ? "" : NEW[1], certainty: "medium" });
    }
    if (cmd === "ai_ask" && a.schema?.properties?.certainty) {
      // AI sorting (constrained choice from a numbered list): a crude stand-in – word overlap with a few synonyms, "0" when nothing fits
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 350));
      const SYN = { sld: "schema jednopol", "single-line": "schema jednopol", short: "skrat", scl: "skrat", harmonic: "harmonick", cable: "kabel", model: "model", ppc: "ppc", impedance: "impedan", transformer: "transformator" };
      const nz = x => String(x || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
      const bag = nz(a.user) + " " + Object.entries(SYN).filter(([k]) => nz(a.user).includes(k)).map(([, v]) => v).join(" ");
      const out = { certainty: "medium" };
      for (const key of Object.keys(a.schema.properties).filter(k => k !== "certainty")) {
        const sec = a.system.split(`Field "${key}"`)[1]?.split(/\nField "/)[0] || "";
        let best = 0, bs = 0;
        for (const m of sec.matchAll(/^(\d+)\. (.+)$/gm)) {
          const sc = nz(m[2]).split(/[^a-z0-9]+/).filter(w => w.length >= 5).reduce((n, w) => n + (bag.includes(w.slice(0, 6)) ? 1 : 0), 0);
          if (key === "kind") { const lab = /\bask\b|\?/.test(bag) ? "otazka|question" : /worth trying|gives|learned/.test(bag) ? "poznatok|finding" : "uloha|task"; if (new RegExp(lab).test(nz(m[2]))) { best = Number(m[1]); bs = 2; break; } continue; }
          if (sc > bs) { bs = sc; best = Number(m[1]); }
        }
        out[key] = String(best); if (bs >= 2) out.certainty = "high"; else if (!best) out.certainty = "low";
      }
      return JSON.stringify(out);
    }
    if (cmd === "ai_probe") return (await window.pm.call("ai_status")).compute;
    if (cmd === "request_mail_text") {
      const req = "mock" + Date.now();
      const d = n => { const x = new Date(Date.now() + n * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
      setTimeout(() => window.__mockEmit?.("mail-text", { req, hmid: "h-mock", subject: "RE: Hill Wind Farm – fault level data", from: "Alex Example <alex@example.test>", date: d(-2), project: "",
        text: "Hi, please send the updated fault level data for the Hill Wind Farm connection by Friday so we can finish the grid code study. The review meeting with the DNO is on the 30th.\n\nTo be clear about what we need: the maximum and minimum fault level at the point of connection (33 kV busbar), the X/R ratio for both cases and the harmonic background, if the DNO has already sent it. The values we have from 2023 (250 MVA) are out of date and the DNO has confirmed a network change since. Without the new numbers we cannot finish the voltage control and FRT chapters of the report.\n\nThe client would like to see a first draft of the report before the holidays. If the data arrives late we will have to move the draft to the second week of January, so please tell me as soon as you know. I will also send you the updated PPC model settings (Q(U) droop 4 %) so you can check them against the connection offer.\n\nThanks, Alex",
        dates: [{ date: d(3), snippet: "send the updated fault level data … by Friday" }, { date: d(13), snippet: "The review meeting with the DNO is on the 30th" }] }), 250);
      return req;
    }
    // stand-in model for the screenshots / UI tests of the AI helpers (answers are canned, shaped like the real schema)
    if (cmd === "ai_ask" && a.schema?.properties?.title) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900)); return JSON.stringify({ title: "Send updated fault level data", project: "1", due: "1", summary: "Alex asks for the updated fault level data of the Hill Wind Farm connection; the DNO review meeting is only mentioned.", certainty: "high" }); }
    if (cmd === "ai_ask" && a.schema?.properties?.reply) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900)); return JSON.stringify({ reply: "Dobrý deň, Alex,\n\nďakujem za správu. K projektu Hill Wind Farm nám stále chýbajú harmonické pozadie a impedančné charakteristiky siete (vyžiadané od DNO), model a nastavenia PPC a káblová tabuľka. Aktualizované skratové údaje ešte skontrolujem a pošlem ich, keď budú potvrdené.\n\nS pozdravom" }); }
    if (cmd === "ai_ask" && a.schema?.properties?.items?.items?.properties?.kind) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 700)); return JSON.stringify({ items: [
      { kind: "assumption", text: "Zatiaľ sa počíta s 12 meničmi po 4,2 MVA pripojenými na 33 kV rozvodňu", quote: "zatiaľ sa počíta s 12 meničmi po 4,2 MVA" },
      { kind: "assumption", text: "Regulácia Q(U) so strmosťou 4 %", quote: "" },
      { kind: "decision", text: "Štúdia pokrýva tri prevádzkové body (10 %, 50 % a 100 % výkonu)", quote: "štúdia pokrýva tri prevádzkové body" },
      { kind: "assumption", text: "Menovitý výkon meniča je 9,9 MVA", quote: "" } ] }); }
    if (cmd === "ai_ask" && a.schema?.properties?.items) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 700)); const KW = [[/maximum/i, 1], [/minimum/i, 2], [/x\/r/i, 4], [/impedance/i, 5], [/nominal voltage/i, 6], [/frequency/i, 7], [/clearing/i, 8]]; return JSON.stringify({ items: [...String(a.user).matchAll(/^(\d+)\. (.*)$/gm)].map(m => { const mk = m[2].match(/\[\[(.*?)\]\]/); const cut = mk ? m[2].slice(0, m[2].indexOf("[[")) : m[2]; const hit = KW.find(([re]) => re.test(cut.slice(-60))); return { n: m[1], q: String(hit ? hit[1] : 0) }; }) }); }
    if (cmd === "ai_ask" && /summarise the output/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 800)); return "Skript spracoval 4 uzly a zapísal tabuľku napätí. Najvyššie napätie je 1.12 pu (Wind 3), čo je nad limitom 1.1 pu. Ostatné uzly sú v limitoch."; }
    if (cmd === "ai_ask" && a.schema?.properties?.number) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 500)); const m = /Drawing No:\s*(\S+)/.exec(a.user); const ti = /Drawing title:\s*([^\n]+)/.exec(a.user); return JSON.stringify({ number: m?.[1] || "", title: ti?.[1] || "", certainty: "high" }); }
    // AI at work (plugins/aiwork): the stand-in model works from the lines it is given, so the screenshots show real data
    // DNO/TSO comment response draft (plugins/comments): the stand-in uses the confirmed assumption / decision it is given, the rest is a placeholder
    if (cmd === "ai_ask" && a.schema?.properties?.response) {
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 800));
      const sk = /Write in Slovak/.test(a.system || ""), lines = [...String(a.user).matchAll(/^(\d+)\. (.+)$/gm)];
      const f = lines.find(m => /^(assumption|decision) \[confirmed/.test(m[2]));
      const ph = sk ? "doplniť" : "to add";
      const text = f ? `${sk ? "Potvrdené s" : "As confirmed with"} DNO: ${f[2].replace(/^[^:]*:\s*/, "").replace(/\.$/, "")}. [${ph}: ${sk ? "odkaz na kapitolu a obrázok" : "reference to the chapter and figure"}]` : `[${ph}: ${sk ? "odpoveď" : "the response"}]`;
      return JSON.stringify({ response: text, sources: f ? [Number(f[1])] : [] });
    }
    if (cmd === "ai_ask" && a.schema?.properties?.found) {
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 700));
      const f = [...String(a.user).matchAll(/^(\d+)\. (.+)$/gm)].filter(m => /^(Vstup|Input) .*\[(chýba|vyžiadané|missing|requested)\]/.test(m[2]));
      return JSON.stringify(f.length ? { found: true, answer: f.map(m => "- " + m[2].replace(/^(Vstup|Input) /, "").replace(/ \[[^\]]+\]/, "")).join("\n"), sources: f.map(m => Number(m[1])) } : { found: false, answer: "Údaje to nehovoria.", sources: [] });
    }
    if (cmd === "ai_ask" && a.schema?.properties?.tasks) {
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900));
      const ls = String(a.user).split("\n").filter(l => /(pošle|upraví|pripraví)(?=\s|$)/i.test(l));
      return JSON.stringify({ tasks: ls.map((l, i) => ({ title: l.replace(/^\s*[-•]\s*/, "").replace(/^(\S+) (pošle|upraví|pripraví)\s*/i, (_, w, v) => ({ "pošle": "Poslať ", "upraví": "Upraviť ", "pripraví": "Pripraviť " }[v.toLowerCase()])).replace(/\s+do .*$/i, "").slice(0, 80), who: (l.match(/^\s*[-•]?\s*(\S+) (pošle|upraví|pripraví)/i) || [])[1] || "", due: (() => { const dm = (l.match(/do (\d+\.\d+)/) || [])[1]; const hit = [...String(a.system).matchAll(/^(\d+)\. \d{4}-\d{2}-\d{2} – “(.*)”$/gm)].find(m => dm && m[2].includes(dm)); return hit ? hit[1] : /piatk/.test(l) ? ([...String(a.system).matchAll(/^(\d+)\. (\d{4}-\d{2}-\d{2}) – “(.*)”$/gm)].find(m => /piatk/i.test(m[3])) || [])[1] || "0" : "0"; })(), quote: l.replace(/^\s*[-•]\s*/, "").slice(0, 120) })) });
    }
    if (cmd === "ai_ask" && !a.schema && /morning (assistant|briefing)/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900)); const l = String(a.user).split("\n").filter(x => x.startsWith("- ")).map(x => x.slice(2)); return `Najurgentnejšie: ${l[0] || "nič"}. Dnes treba ${l[1] || "pohlídať termíny"}. Čaká sa na ${l.find(x => /vstup|mail/i.test(x)) || "odpovede od DNO"}.`; }
    if (cmd === "ai_ask" && a.schema?.properties?.order && /plan the working day/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 800)); const ns = [...String(a.user).matchAll(/^(\d+)\. .*$/gm)]; const late = ns.filter(m => /OVERDUE/.test(m[0])).map(m => +m[1]), rest = ns.filter(m => !/OVERDUE/.test(m[0])).map(m => +m[1]); return JSON.stringify({ order: [...late, ...rest.reverse()], note: "Najprv veci po termíne, potom rozrobené a zvyšok podľa priority." }); }
    if (cmd === "ai_ask" && !a.schema && /handover of a power-system/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900)); const first = String(a.user).split("\n")[2] || ""; return `${first.split(":")[0] || "Projekt"} je v štúdiách. Najprv treba doriešiť úlohy po termíne a rozrobené veci. Čaká sa na vstupy od DNO a na odpovede na maily.`; }
    if (cmd === "ai_ask" && !a.schema && /weekly report/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900)); return "Tento týždeň sme pracovali hlavne na projekte Hill Wind Farm, zapísaných je 5,5 h. Dokončila sa kontrola SLD a dodal sa jednopólový plán. Otvorené ostáva zaslanie SCR údajov a odpoveď DNO na skratové pomery."; }
    if (cmd === "ai_ask" && !a.schema && /tidy up/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900)); const l = String(a.user).split("\n").slice(1, -1).flatMap(x => x.split(/[;.]\s+/)).map(x => x.trim()).filter(Boolean); return /Markdown table with a header/.test(a.system) ? "| Položka | Hodnota |\n|---|---|\n" + l.map(x => `| ${x} | |`).join("\n") : "## Poznámky\n" + l.map(x => "- " + x).join("\n"); }
    // AI at work, translate + summary (plugins/aiwork/text.js): the stand-in works from the text it is given (a word list instead of a model)
    if (cmd === "ai_ask" && !a.schema && /You are a translator/.test(a.system || "")) {
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 700));
      const sk2en = /from Slovak to English/.test(a.system);
      const W = [["Dobrý deň", "Hello"], ["posielam", "I am sending"], ["skratový výkon", "fault level"], ["skratovom výkone", "fault level"], ["bod pripojenia", "point of connection"], ["bode pripojenia", "point of connection"], ["Prosím o potvrdenie", "Please confirm"], ["do piatku", "by Friday"], ["Stretnutie s DNO", "Meeting with the DNO"], ["Účastníci", "Attendees"], ["Dohodnuté", "Agreed"], ["Ďalšie kroky", "Next steps"], ["Poznámky", "Notes"], ["dodá", "will deliver"], ["pošle", "will send"], ["upraví", "will update"], ["nastavenie", "settings"], ["menič", "inverter"], ["údaje", "data"], ["termín", "deadline"], ["model", "model"], ["regulácia", "control"], ["jalového výkonu", "reactive power"], ["napätia", "voltage"], ["a", "and"], ["je", "is"], ["do", "by"], ["pre", "for"], ["na", "on"]];
      const rev = W.map(([x, y]) => [y, x]);
      const LINES = [["Stretnutie s DNO – skratové pomery", "Meeting with the DNO – fault level"], ["Účastníci:", "Attendees:"], ["(klient)", "(client)"], ["## Dohodnuté", "## Agreed"], ["DNO dodá skratový výkon v bode pripojenia pre minimálny aj maximálny režim do 27.12.2026. Doteraz máme len hodnotu 250 MVA z roku 2023, ktorá už neplatí.", "The DNO will deliver the fault level at the point of connection for both the minimum and the maximum case by 27.12.2026. So far we only have the value of 250 MVA from 2023, which is no longer valid."], ["Martin pošle aktualizovaný PPC model (rev 3) a nastavenie Q(U) regulácie so strmosťou 4 % do piatku. Model je pripravený na simuláciu prechodu poruchou pri 0,95 pu a 1,05 pu napätia.", "Martin will send the updated PPC model (rev 3) and the Q(U) control settings with a droop of 4 % by Friday. The model is ready for the fault ride-through simulation at 0.95 pu and 1.05 pu voltage."], ["Peter Kováč potvrdí typ meničov a ich zaťažiteľnosť; zatiaľ sa počíta s 12 meničmi po 4,2 MVA pripojenými na 33 kV rozvodňu.", "Peter Kováč will confirm the inverter type and rating; for now 12 inverters of 4.2 MVA each connected to a 33 kV substation are assumed."], ["Káblová tabuľka (typy, prierezy, dĺžky) ostáva otvorená, chýbajú MV káble medzi blokmi.", "The cable table (types, cross-sections, lengths) stays open, the MV cables between the blocks are missing."], ["## Diskusia", "## Discussion"], ["DNO upozornil, že pre G99 typ C bude potrebné preukázať regulácia jalového výkonu aj pri nízkom výkone elektrárne.", "The DNO pointed out that for G99 type C the reactive power control has to be demonstrated also at low plant output."], ["Dohodli sme, že štúdia pokryje tri prevádzkové body (10 %, 50 % a 100 % výkonu) a pre každý bude vyhodnotená odozva napätia v bode pripojenia.", "We agreed that the study will cover three operating points (10 %, 50 % and 100 % output) and the voltage response at the point of connection will be evaluated for each."], ["Alex spomenul, že pri minulom projekte komisia odmietla report, v ktorom chýbali harmonické pozadia siete, preto o ne žiadame DNO samostatne.", "Alex mentioned that at the last project the committee rejected a report that lacked the harmonic background of the grid, so we ask the DNO for it separately."], ["Klient chce mať prvú verziu reportu pred sviatkami, my však odhadujeme, že realistický termín je 15.1.2027, ak údaje o skratovom výkone prídu načas.", "The client wants the first version of the report before the holidays, but we estimate that a realistic date is 15.1.2027 if the fault level data arrive in time."], ["Ak nedorazia do 27.12., posúva sa aj odovzdanie reportu.", "If they do not arrive by 27.12., the delivery of the report moves as well."], ["## Ďalšie kroky", "## Next steps"], ["Martin: poslať PPC model a nastavenie Q(U) (piatok)", "Martin: send the PPC model and the Q(U) settings (Friday)"], ["DNO: skratový výkon min/max a harmonické pozadie (27.12.)", "DNO: fault level min/max and harmonic background (27.12.)"], ["Peter: potvrdiť typ meničov a zaťažiteľnosť", "Peter: confirm inverter type and rating"], ["Martin: pripraviť návrh reportu a poslať ho klientovi na pripomienky", "Martin: prepare a draft of the report and send it to the client for comments"], ["Poznámka: ďalšia porada je plánovaná na 8.1.2027 o 10:00, ak bude treba, presunieme ju podľa dodania údajov.", "Note: the next meeting is planned for 8.1.2027 at 10:00; if needed we will move it according to the delivery of the data."], ["Ahoj, pošli mi prosím do piatku aktualizované údaje o skratovom výkone pre pripojenie Hill Wind Farm, aby sme mohli dokončiť štúdiu podľa sieťového kódexu.", "Hi, please send the updated fault level data for the Hill Wind Farm connection by Friday so we can finish the grid code study."], ["Previerkové stretnutie s DNO je 30. v mesiaci.", "The review meeting with the DNO is on the 30th."], ["Aby bolo jasné, čo potrebujeme: maximálny a minimálny skratový výkon v bode pripojenia (prípojnica 33 kV), pomer X/R pre oba prípady a harmonické pozadie, ak ho už DNO poslal.", "To be clear about what we need: the maximum and minimum fault level at the point of connection (33 kV busbar), the X/R ratio for both cases and the harmonic background, if the DNO has already sent it."], ["Hodnoty z roku 2023 (250 MVA) sú zastarané a DNO odvtedy potvrdil zmenu v sieti.", "The values we have from 2023 (250 MVA) are out of date and the DNO has confirmed a network change since."], ["Bez nových čísel nevieme dokončiť kapitoly o regulácii napätia a FRT v reporte.", "Without the new numbers we cannot finish the voltage control and FRT chapters of the report."], ["Klient by rád videl prvý návrh reportu pred sviatkami.", "The client would like to see a first draft of the report before the holidays."], ["Ak údaje prídu neskoro, budeme musieť návrh presunúť na druhý januárový týždeň, preto mi prosím daj vedieť hneď, ako to budeš vedieť.", "If the data arrives late we will have to move the draft to the second week of January, so please tell me as soon as you know."], ["Pošlem ti aj aktualizované nastavenie PPC modelu (strmosť Q(U) 4 %), aby si ho mohol skontrolovať voči ponuke pripojenia.", "I will also send you the updated PPC model settings (Q(U) droop 4 %) so you can check them against the connection offer."], ["Vďaka, Alex", "Thanks, Alex"]];
      let out = String(a.user).replace(/^<data[^>]*>\n?/, "").replace(/\n?<\/data>$/, "");
      for (const [x, y] of LINES.map(([p, q]) => (sk2en ? [p, q] : [q, p]))) out = out.split(x).join(y);
      for (const [x, y] of (sk2en ? W : rev).sort((p, q) => q[0].length - p[0].length)) out = out.replace(new RegExp("(?<![\\p{L}])" + x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}])", "gu"), y);
      return out;
    }
    if (cmd === "ai_ask" && !a.schema && /summarise ONE|summaries of the consecutive/.test(a.system || "")) {
      (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 900));
      const sk = /in Slovak/.test(a.system);
      const sent = String(a.user).replace(/^<data[^>]*>\n?/, "").replace(/\n?<\/data>$/, "").replace(/^#+\s*/gm, "").replace(/^[-*]\s+/gm, "").replace(/\*\*/g, "").split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).filter(x => x.length > 25);
      const pick = [0, 2, 4, sent.length - 1].filter((v, i, l) => v >= 0 && v < sent.length && l.indexOf(v) === i).map(i => sent[i]);
      return /summarise ONE part/.test(a.system) ? pick.slice(0, 2).join(" ") : pick.slice(0, sk ? 4 : 3).join(" ");
    }
    if (cmd === "ai_ask" && a.schema?.properties?.same) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 700)); const n = (String(a.user).match(/^\d+\. /gm) || []).length; return JSON.stringify({ same: Array.from({ length: Math.max(0, n - 1) }, (_, i) => i + 1) }); }
    if (cmd === "ai_ask" && a.schema?.properties?.ops) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 800)); const req = /Request: (.*)$/m.exec(a.user)?.[1] || ""; const n = (String(a.user).match(/^\d+\. /gm) || []).length; return JSON.stringify({ ops: /excel/i.test(req) ? [{ op: "add", type: "writexlsx", vals: { name: "vysledok.xlsx" } }] : /zostup|desc/i.test(req) ? [{ op: "set", step: +(/^(\d+)\. (sort|filter)/m.exec(a.user)?.[1] || 1), vals: { col: "P", desc: true, op: ">", val: "1.1" } }] : [{ op: "remove", step: n }] }); }
    if (cmd === "ai_ask" && a.schema?.properties?.pick && a.schema?.properties?.reason) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 800)); return JSON.stringify({ pick: [/waiting/.test(a.user) ? 1 : 1], reason: "Vstupy od DNO ešte chýbajú, preto sedí najlepšie krok, ktorý ich nepotrebuje." }); }
    if (cmd === "ai_ask" && a.schema?.properties?.terms) { await new Promise(r => setTimeout(r, 500)); return JSON.stringify({ terms: ["fault level", "scl", "short-circuit"] }); }
    if (cmd === "ai_ask" && a.schema?.properties?.new) { await new Promise(r => setTimeout(r, 600)); return JSON.stringify({ pick: [1], new: ["voltage control", "sld"] }); }
    if (cmd === "ai_ask" && a.schema?.properties?.relevant) { await new Promise(r => setTimeout(r, 500)); return JSON.stringify({ relevant: [1, 2, 3] }); }
    // explain a clause of a standard / a block of the script builder (stand-ins that only rephrase the text they are given)
    if (cmd === "ai_ask" && /ONLY the text between the data tags/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 800)); const body = String(a.user).split("\n").slice(2, -1).join(" ").replace(/\s+/g, " "); return /Article 13/.test(a.user) && !/staying connected/.test(a.user) ? "Prevádzkovateľ sústavy určí prah frekvencie medzi 50,2 Hz a 50,5 Hz a štatizmus 2 % až 12 % pre LFSM-O, teda obmedzenie výkonu pri nadfrekvencii. V štúdii treba ukázať, že sa model v tomto režime správa podľa týchto parametrov." : /Article 13/.test(a.user) ? "Moduly typu B musia zostať pripojené a pracovať v rozsahoch frekvencie a časoch podľa prílohy II. Prevádzkovateľ sústavy určí prah frekvencie medzi 50,2 Hz a 50,5 Hz a štatizmus 2 % až 12 % pre LFSM-O, teda obmedzenie výkonu pri nadfrekvencii. V štúdii treba ukázať, že model sa v tomto režime správa podľa týchto parametrov." : "Článok požaduje: " + body.slice(0, 160); }
    if (cmd === "ai_ask" && /UNSURE/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 700)); return /Art|čl|clause/i.test(a.user) ? "Tento článok sa všeobecne týka požiadaviek na pripojenie výrobných modulov do sústavy. Presné znenie treba overiť v norme." : "UNSURE"; }
    if (cmd === "ai_ask" && /ONE block of a no-code/.test(a.system || "")) { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 700)); const g = k => (String(a.user).match(new RegExp("^" + k + ": (.*)$", "m")) || [])[1] || ""; const set = [...String(a.user).matchAll(/^- (.+?): (.*)$/gm)].filter(m => m[2] && m[2] !== "—").map(m => `${m[1]} = ${m[2]}`); return `Blok „${g("Block")}“: ${g("Purpose")}.` + (set.length ? ` Nastavenia: ${set.join(", ")}.` : "") + (g("Creates") ? ` Výsledok sa uloží ako ${g("Creates")}, ďalšie bloky ho môžu použiť.` : ""); }
    if (cmd === "ai_ask") { (window.__mockAi ||= {}).run = true; await new Promise(r => setTimeout(r, 600)); return a.schema ? JSON.stringify({ name: "Filter CSV", steps: [{ type: "folder" }, { type: "find", vals: { pattern: "*.csv" } }, { type: "newtable" }, { type: "each", vals: { list: 2 } }, { type: "readcsv", vals: { file: 4 }, inside: 4 }, { type: "filter", vals: { table: 5, col: "U", op: ">", val: "1.1" }, inside: 4 }, { type: "extend", vals: { target: 3, rows: 6, src: 4 }, inside: 4 }, { type: "writecsv", vals: { table: 3, name: "filtered.csv" } }] }) : "Skript nenašiel súbor. Skontroluj cestu k priečinku vo vstupoch a či súbor naozaj existuje."; }
    if (cmd === "blob_write") return ((blobs[a.id] = a.b64), a.b64.length);
    if (cmd === "blob_read") return blobs[a.id] || "";
    if (cmd === "blob_remove") return delete blobs[a.id];
    if (cmd === "pick_files") return ["C:\\Projects\\Hill Wind Farm\\SLD rev C.pdf", "C:\\Projects\\Hill Wind Farm\\Layout A1.pdf"];
    if (cmd === "conv_info") return { found: true, kind: "engine", version: "1.0.0", path: "C:\\PM\\converter\\pm-converter-engine.exe", tools: ["extract", "word2pdf", "pdf2word", "ocr"], langs: { "sk": "slovenčina", "en-US": "English (US)" }, word: true, features: ["scan", "outs"] };
    if (cmd === "conv_exists") return [];
    if (cmd === "conv_scan") {
      // two files of the preview: an A1 drawing with a title block and a 12-page scan
      const tb = "Drawing title: Single line diagram 33 kV\nDrawing No: HWF-E-102 Rev C";
      return a.files.map((f, i) => (/layout/i.test(f) ? { file: i, pages: 3, sample: "", items: [1, 2, 3].map(p => ({ p, kind: "drawing", w: 2384, h: 1684, chars: 90, tb: `Drawing title: Layout plan sheet ${p}\nDrawing No: HWF-L-00${p} Rev A`, head: "Hill Wind Farm" })) }
        : { file: i, pages: 1, sample: "", items: [{ p: 1, kind: "drawing", w: 2384, h: 1684, chars: 83, tb, head: "Hill Wind Farm" }] }));
    }
    if (cmd === "script_python_info") return { version: "3.12.4", exe: "C:\\Python312\\python.exe", mods: { numpy: true, matplotlib: false } };
    if (cmd === "script_runner_file") { if (a?.content != null) { window.__pfRunner = { code: a.content, at: Date.now() }; window.__pfGo = false; window.__pfGo0 = 0; } return "C:\\Users\\me\\Documents\\Project Manager Data\\scripts\\pm_pf_run.py"; }
    if (cmd === "fs_read_text" && /pm_batch_results\.json$/.test(a.path) && window.__pfRunner) {   // the results file of a "several cases in PowerFactory" run: one case per 1.5 s after the script was "run" (window.__pfGo = true)
      const code = window.__pfRunner.code, tok = /_PM_TOKEN = "([^"]*)"/.exec(code)?.[1];
      let cases; try { cases = JSON.parse(JSON.parse(/_json\.loads\((".*")\)\n/.exec(code)[1])); } catch { throw "not found"; }
      if (!window.__pfGo) throw "not found";
      window.__pfGo0 = window.__pfGo0 || Date.now();
      const n = Math.min(cases.length, Math.floor((Date.now() - window.__pfGo0) / 1500));
      const rows = cases.slice(0, n).map((c, i) => { const p = +(/^P_MW\s*=\s*([-\d.]+)/m.exec(c.code)?.[1] ?? 10); return { i, name: c.name, ok: p !== 13, ms: 1400, err: p === 13 ? "Traceback...\nZeroDivisionError: division by zero" : "", lines: p === 13 ? ["U_poc = 1.02"] : ["U_poc = " + (1.05 - 0.004 * p).toFixed(3) + " pu", "Losses: " + (0.01 * p ** 1.3).toFixed(2) + " MW"] }; });
      const tx = JSON.stringify({ v: 1, token: tok, total: cases.length, done: n, at: Date.now(), finished: n >= cases.length, cases: rows });
      return { text: tx, truncated: false, size: tx.length };
    }
    if (cmd === "script_run" && /PMJSON/.test(a.code || "")) { const id = "sr" + Date.now(); const rows = [["Wind 1", 0.98, "ok"], ["Grid", 1.01, null], ["wind 2", 1.05, "x"], ["Wind 3", 1.12, ""]]; setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "out", line: "PMJSON" + JSON.stringify({ total: 4, cols: ["bus", "U", "note"], rows }) }), 150); setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "exit", code: 0 }), 200); return id; }
    if (cmd === "script_run" && a.interactive && /_pm_pause\(/.test(a.code || "")) {
      // step-by-step run: the "script" reports a block, stops (PMPAUSE) and goes on when script_input("next") comes
      const id = "sr" + Date.now(), uids = [...a.code.matchAll(/^_pm_pause\("([^"]+)"/gm)].map(m => m[1]);
      (window.__mockSteps ||= {})[id] = { uids, i: 0 };
      const emit = (t, line, code) => window.__mockEmit?.("script-event", t === "exit" ? { run: id, t, code } : { run: id, t, line });
      const report = () => {
        const st = window.__mockSteps[id], u = st.uids[st.i++];
        emit("out", "step " + st.i + " of " + st.uids.length);
        emit("out", "PMSTEP" + JSON.stringify({ u, n: 1, v: { table: { k: "table", n: 4 * st.i, cols: ["bus", "U [pu]"], rows: [["Wind 1", 0.98], ["Grid", 1.01], ["Wind 2", 1.05]] } } }));
        emit("out", "PMPAUSE" + u);
      };
      window.__mockStepNext = report;
      setTimeout(report, 250); return id;
    }
    if (cmd === "script_input") {
      const st = window.__mockSteps?.[a.id]; if (!st) throw new Error("the run is not waiting for input");
      const emit = (t, line, code) => window.__mockEmit?.("script-event", t === "exit" ? { run: a.id, t, code } : { run: a.id, t, line });
      setTimeout(() => {
        if (a.text === "next" && st.i < st.uids.length) window.__mockStepNext();
        else { emit("out", "done"); emit("exit", null, 0); delete window.__mockSteps[a.id]; }
      }, 200);
      return null;
    }
    // "check before running" probe (modules/scripts/check.js): the mock only knows a missing package "scipy" and paths under C:\\missing
    if (cmd === "script_run" && /PMCHK/.test(a.code || "")) {
      const id = "sr" + Date.now(), D = JSON.parse(decodeURIComponent(escape(atob((a.code.match(/b64decode\("([^"]+)"\)/) || [])[1] || "e30=")))), out = [];
      String(D.code || "").split("\n").forEach((l, i) => { if (/^\s*import\s+scipy\b/.test(l)) out.push({ id: "module", level: "error", line: i + 1, mod: "scipy" }); });
      (D.paths || []).forEach(p => { if (/^C:\\missing/i.test(p.path)) out.push({ id: "nopath", level: p.level || "error", line: p.line || 0, label: p.label, path: p.path }); });
      out.forEach((o, k) => setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "out", line: "PMCHK " + JSON.stringify(o) }), 40 + k));
      setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "exit", code: 0 }), 120); return id;
    }
    if (cmd === "script_run" && /_PM_CASES = _json\.loads/.test(a.code || "")) {   // engine-mode run of "several cases in PowerFactory": the same fake results file, the run ends after the last case
      const id = "sr" + Date.now(), n = (JSON.parse(JSON.parse(/_json\.loads\((".*")\)\n/.exec(a.code)[1])) || []).length;
      window.__pfRunner = { code: a.code, at: Date.now() }; window.__pfGo = true; window.__pfGo0 = Date.now();
      setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "exit", code: 0 }), n * 1500 + 400);
      return id;
    }
    if (cmd === "script_run") {
      const id = "sr" + Date.now(), n = (window.__mockRunN = (window.__mockRunN || 0) + 1); window.__lastScript = a.code;
      const sb = a.code && /^SBASE\s*=\s*([-\d.]+)/m.exec(a.code)?.[1];   // results depend on an input (tests of "several cases")
      if (a.cwd && a.code) {   // a script writes a results table into its output folder (for the limit check of CSV / Excel results)
        const u = sb != null ? 1.04 - 0.0012 * sb : 1.0 + 0.03 * (n % 3);
        mfsAdd(String(a.cwd).replace(/\\$/, "") + "\\results.csv", { text: `bus;U [pu];P [MW]\nWind 1;${(u - 0.02).toFixed(3).replace(".", ",")};10,0\nGrid;${u.toFixed(3).replace(".", ",")};5,0\nWind 2;${(u + 0.05).toFixed(3).replace(".", ",")};7,0`, modified: Date.now() });
      }
      if (a.code && sb != null) { setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "out", line: "U_poc = " + (1.04 - 0.0012 * sb).toFixed(3) + " pu, total losses: " + (0.004 * sb ** 1.4).toFixed(2) + " MW" }), 200); if (+sb > 40) setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "out", line: "WARNING loading " + (sb * 2.1).toFixed(0) + " %" }), 250); }
      else if (a.code) { setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "out", line: "buses: 14" }), 200); setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "out", line: "total losses: " + (1.52 + 0.09 * n).toFixed(2) + " MW" }), 250); }
      setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "out", line: "done, 0 files" }), 300); setTimeout(() => window.__mockEmit?.("script-event", { run: id, t: "exit", code: 0 }), 500); return id;
    }
    // run history: a fake copy of the results of the run (they change with every run so the comparison has something to show)
    if (cmd === "run_snapshot") {
      const n = window.__mockRunN || 1, dir = "C:\\Project Manager Data\\script-runs\\" + String(a.key).replace(/\W/g, "_") + "\\" + Date.now();
      const csv = n % 2 ? "bus;U [pu];P [MW];status\nWind 1;0,98;10,0;ok\nGrid;1,01;5,0;ok\nWind 2;1,05;7,0;ok" : "bus;U [pu];P [MW];status\nWind 1;0,98;10,0;ok\nGrid;1,03;5,4;ok\nWind 3;1,00;3,0;limit";
      const mk = (rel, text) => { const p = dir + "\\" + rel.replace(/\//g, "\\"); MFS[p.toLowerCase()] = { text, path: p, size: text.length, modified: Date.now(), dir: false }; snapN[p.toLowerCase()] = n; return { rel, size: text.length, ext: rel.split(".").pop(), path: p }; };
      return { dir, skipped: 0, files: [mk("voltage_profile.png", ""), mk("summary/results.csv", csv), mk("summary/settings.json", JSON.stringify({ model: "A", limit: 1.05 + n * 0.01, cases: [1, 2, n] })), mk("notes.txt", "run " + (n % 2 ? "one" : "two") + "\nbuses: 14\nchecked: yes")] };
    }
    if (cmd === "run_snapshot_delete") return null;
    if (cmd === "conv_run") {
      const id = "cv" + Date.now();
      a.job.files.forEach((f, i) => {
        setTimeout(() => window.__mockEmit?.("conv-event", { job: id, t: "start", file: i, name: f.in }), 200 + i * 900);
        setTimeout(() => window.__mockEmit?.("conv-event", { job: id, t: "progress", file: i, msg: "Page 1/2", p: 0.5 }), 500 + i * 900);
        setTimeout(() => window.__mockEmit?.("conv-event", i ? { job: id, t: "error", file: i, msg: "The PDF is password-protected." } : { job: id, t: "done", file: i, outputs: [f.out], seconds: 0.8 }), 900 + i * 900);
      });
      setTimeout(() => window.__mockEmit?.("conv-event", { job: id, t: "end", ok: 1, failed: a.job.files.length - 1 }), 1000 + a.job.files.length * 900);
      setTimeout(() => window.__mockEmit?.("conv-event", { job: id, t: "exit", code: 0 }), 1100 + a.job.files.length * 900);
      return id;
    }
    if (cmd === "pick_files") return [];
    if (cmd === "print_pdf") { window.__printed = { name: a.name, len: a.b64.length }; const u = URL.createObjectURL(new Blob([Uint8Array.from(atob(a.b64), c => c.charCodeAt(0))], { type: "application/pdf" })); window.__printUrl = u; return "C:\\tmp\\print\\" + a.name + ".pdf"; }
    if (cmd === "save_b64") { const b = new Blob([Uint8Array.from(atob(a.b64), c => c.charCodeAt(0))]); const u = URL.createObjectURL(b); const l = document.createElement("a"); l.href = u; l.download = a.name + "." + a.ext; l.click(); return a.name + "." + a.ext; }
    if (cmd === "save_text") { const b = new Blob([a.content], { type: "text/plain" }); const u = URL.createObjectURL(b); const l = document.createElement("a"); l.href = u; l.download = a.name + "." + a.ext; l.click(); return a.name + "." + a.ext; }
    if (cmd === "open_text") return await new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = a.exts.map(e => "." + e).join(","); i.onchange = async () => { const f = i.files[0]; res(f ? { name: f.name, path: f.name, text: (await f.text()).replace(/^\ufeff/, "") } : null); }; i.click(); });
    if (cmd === "backup_list") {
      const mk = (n, mb) => ({ name: n, path: "C:\\Data\\_backups\\" + n, size: mb * 1048576 });
      const items = [mk("2026-12-19-07-30", 41.2), mk("2026-12-18-07-32", 41.0), mk("2026-12-17-08-01 pred-obnovou", 40.8)];
      return { dir: "C:\\Data\\_backups", items, ...(a?.mirror ? { mirror: { dir: a.mirror, connected: !/offline/i.test(a.mirror), items: /offline/i.test(a.mirror) ? [] : [{ name: "2026-12-19-07-30", size: 41.2 * 1048576 }, { name: "2026-12-18-07-32", size: 41 * 1048576 }] } } : {}) };
    }
    if (cmd === "backup_auto" || cmd === "backup_now") return { made: null, mirrored: null };
    if (cmd === "backup_restore") return "C:\\Data\\_backups\\2026-12-19-09-00 pred-obnovou";
    if (cmd === "backup_delete") return null;
    if (cmd === "export_inputs") return "C:\\Users\\me\\Downloads\\vstupy.xlsx";
    if (cmd === "fs_places") return { known: ["home", "desktop", "documents", "downloads"].map(id => ({ id, path: "C:\\Users\\me" + (id === "home" ? "" : "\\" + { desktop: "Desktop", documents: "Documents", downloads: "Downloads" }[id]) })), drives: [{ id: "C:\\", path: "C:\\" }, { id: "D:\\", path: "D:\\" }] };
    if (cmd === "fs_list") {
      const norm = p => p.replace(/[\\/]+$/, "").toLowerCase();
      const d = Object.values(MFS).find(x => x.dir && norm(x.path) === norm(a.path));
      if (!d) throw "folder not found";
      const entries = Object.values(MFS).filter(x => norm(x.path) !== norm(d.path) && norm(mParent(x.path.replace(/[\\/]+$/, ""))) === norm(d.path)).map(mEntry);
      return { path: d.path, parent: mParent(d.path.replace(/[\\/]+$/, "")), entries, truncated: false };
    }
    if (cmd === "fs_mkdir") { let p = a.dir.replace(/\\$/, "") + "\\" + a.name, k = 2; while (MFS[p.toLowerCase()]) p = a.dir.replace(/\\$/, "") + "\\" + a.name + ` (${k++})`; mfsAdd(p, { dir: true, modified: Date.now() }); return p; }
    if (cmd === "fs_ensure_dirs") { const made = []; for (const r of a.rels) { let cur = a.base.replace(/[\\/]+$/, ""), fresh = false; for (const part of r.split(/[\\/]/).filter(Boolean)) { cur += "\\" + part; if (!MFS[cur.toLowerCase()]) { fresh = true; if (!a.dry) mfsAdd(cur, { dir: true, modified: Date.now() }); } } if (fresh) made.push(cur); } return made; }
    if (cmd === "fs_rename") { const x = MFS[a.path.toLowerCase()]; const to = mParent(a.path) + "\\" + a.name; if (MFS[to.toLowerCase()] && to.toLowerCase() !== a.path.toLowerCase()) throw "exists"; delete MFS[a.path.toLowerCase()]; for (const y of Object.values(MFS)) if (y.path.toLowerCase().startsWith(a.path.toLowerCase() + "\\")) { delete MFS[y.path.toLowerCase()]; y.path = to + y.path.slice(a.path.length); MFS[y.path.toLowerCase()] = y; } x.path = to; MFS[to.toLowerCase()] = x; return to; }
    if (cmd === "fs_paste") {
      const done = [];
      for (const src of a.paths) {
        const x = MFS[src.toLowerCase()]; if (!x) continue;
        let to = a.dir.replace(/\\$/, "") + "\\" + mName(src), k = 2; while (MFS[to.toLowerCase()]) to = a.dir.replace(/\\$/, "") + "\\" + mName(src).replace(/(\.[^.]+)?$/, ` (${k++})$1`);
        for (const y of Object.values(MFS)) if (y.path.toLowerCase() === src.toLowerCase() || y.path.toLowerCase().startsWith(src.toLowerCase() + "\\")) { const np = to + y.path.slice(src.length); mfsAdd(np, { ...y }); if (a.mode === "move") delete MFS[y.path.toLowerCase()]; }
        done.push({ from: src, to });
      }
      return { done, errors: [] };
    }
    if (cmd === "fs_trash") { for (const p of a.paths) for (const y of Object.values(MFS)) if (y.path.toLowerCase() === p.toLowerCase() || y.path.toLowerCase().startsWith(p.toLowerCase() + "\\")) { mTrash.push(y); delete MFS[y.path.toLowerCase()]; } return null; }
    if (cmd === "fs_untrash") { let n = 0; for (const y of mTrash.splice(0)) { MFS[y.path.toLowerCase()] = y; if (a.paths.some(p => p.toLowerCase() === y.path.toLowerCase())) n++; } return n; }
    if (cmd === "fs_read_b64") {
      // tiny 2-page PDF so the viewer can be tried in the browser preview
      const page = (n, txt) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${n} 0 R /Resources << /Font << /F1 7 0 R >> >> >>`;
      const dno = /fault level/i.test(a.path || "");   // a DNO statement for the "key values" dialog
      const dnoB = dno && /rev ?b/i.test(a.path || "");   // a newer revision with a fault level ×10 (the check of new inputs warns)
      const stream = txt => { const s = `BT /F1 20 Tf 72 760 Td (${txt}) Tj ET\n` + (dno
        ? ["Connection point: Hill 33 kV busbar. Maximum fault level 1,250 MVA (X/R ratio 8.5).", "Minimum fault level 620 MVA, X/R = 6.2. Nominal voltage 33 kV, frequency 50 Hz.", "Source impedance Z1 = 0.87 ohm. Fault clearing time 120 ms. Main transformer rated 40 MVA."].map(l => (dnoB ? l.replace("1,250 MVA", "12,500 MVA") : l)).map((l, i) => `BT /F1 10 Tf 72 ${730 - i * 18} Td (${l}) Tj ET`).join("\n")
        : "BT /F1 12 Tf 72 730 Td (Conductors of insulated cables - Class 2 stranded, 630 mm2: 0.0283 ohm/km) Tj ET"); return `<< /Length ${s.length} >>\nstream\n${s}\nendstream`; };
      const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>", page(5), page(6), stream("IEC 60228 - page 1"), stream("IEC 60228 - page 2"), "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
      let pdf = "%PDF-1.4\n"; const offs = [];
      objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const x = pdf.length; pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
      return { path: a.path.replace("%OneDriveCommercial%", "C:\\Users\\me\\OneDrive - Firma"), name: a.path.split("\\").pop(), size: pdf.length, b64: btoa(pdf) };
    }
    if (cmd === "fs_read_text" && /\.inputs\\/.test(a.path)) { const tx = /notes\.txt$/.test(a.path) ? "Reminder: call the client about parking and the site visit on Friday." : "frequency;harmonic order;impedance\n50;1;0.12\n150;3;0.31"; return { text: tx, truncated: false, size: tx.length }; }
    if (cmd === "fs_read_text" && /\.eml$/i.test(a.path)) { const tx = "From: Alex Example <alex@example.test>\nSubject: RE: Hill Wind Farm - fault level data\nDate: Tue, 29 Dec 2026 09:15:00 +0000\nContent-Type: text/plain; charset=utf-8\n\nHi, please send the updated fault level data by 2027-01-15. The DNO review follows.\n"; return { text: tx, truncated: false, size: tx.length }; }
    if (cmd === "fs_read_text") { const x = MFS[a.path.toLowerCase()]; if (!x?.text) throw "binary"; return { text: x.text, truncated: false, size: x.text.length }; }
    if (cmd === "file_stats" && a.paths.length === 1 && MFS[a.paths[0].toLowerCase()]) { const x = MFS[a.paths[0].toLowerCase()]; return [{ path: x.path, exists: true, dir: x.dir, size: x.size, modified: x.modified }]; }
    if (cmd === "file_stats" && a.paths.length === 1) return [{ path: a.paths[0], exists: false }];
    if (cmd === "file_stats") return a.paths.map((p, i) => ({ path: p, exists: i % 7 !== 6, dir: !/\.[A-Za-z0-9]{2,5}$/.test(p), size: 40000 + i * 91234, modified: now - i * D }));
    if (cmd === "script_lib_list") return { library: "C:\\Users\\me\\Documents\\Project Manager Data\\scripts\\library", scripts: [
      ...Object.entries(mockLib).map(([file, content]) => ({ file, content, source: "library", path: "C:\\lib\\" + file, modified: now })),
    ] };
    if (cmd === "script_lib_save") { const f = a.file.endsWith(".py") ? a.file : a.file + ".py"; mockLib[f] = a.content; return "C:\\lib\\" + f; }
    if (cmd === "script_lib_rename") { const to = a.to.endsWith(".py") ? a.to : a.to + ".py"; if (mockLib[to]) throw "exists"; mockLib[to] = mockLib[a.from]; delete mockLib[a.from]; return "C:\\lib\\" + to; }
    if (cmd === "script_lib_delete") { delete mockLib[a.file]; return null; }
    if (cmd === "image_data_url") return snapN[a.path.toLowerCase()] ? demoRun(snapN[a.path.toLowerCase()]) : demoImg(a.path.split("\\").pop());
    if (cmd === "scan_folder" && (a.exts || []).includes("png") && !/\.inputs$/.test(a.path)) return { truncated: false, files: ["run_1\\plot_1.png", "run_1\\plot_2.png", "run_2\\plot_1.png", "run_2\\plot_2.png", "summary.png"]
      .map(r => ({ path: "C:\\PF_export\\data\\" + r, rel: r, name: r.split("\\").pop(), ext: "png", size: 1e5, modified: now })) };
    if (cmd === "scan_folder" && /\.inputs$/.test(a.path)) return { truncated: false, files: [["", "SCL data PoC min max.pdf"], ["", "SLD_rev_C_signed.pdf"], ["Grid", "G99 Form A2-1 DNO response.pdf"], ["Grid", "Harmonic background DNO.csv"], ["", "Cable schedule MV rev2.xlsx"], ["Models", "PPC_model_v3.zip"], ["", "Transformer datasheet.pdf"], ["", "notes.txt"]]
      .map(([d, n]) => ({ path: a.path + "\\" + (d ? d + "\\" : "") + n, rel: (d ? d + "\\" : "") + n, name: n, ext: n.split(".").pop(), size: 2e5, modified: now })) };
    if (cmd === "scan_folder" && /Hill Wind Farm$/.test(a.path)) return { truncated: false, files: [{ path: a.path + "\\Archive\\Test report.pdf", name: "Test report.pdf", ext: "pdf", size: 2e5, modified: now }, { path: a.path + "\\Inputs\\other.pdf", name: "other.pdf", ext: "pdf", size: 1e5, modified: now }] };
    if (cmd === "scan_folder") return { truncated: false, files: ["IEC 61000-3-6 Ed2.0 2008.pdf", "IEC 61000-3-6 Ed. 3.0 2024 draft.pdf", "IEC_TR_61000-3-7_2008.pdf", "BS EN 50549-1-2019.pdf",
      "EN 50549-1 2019+A1 2023.pdf", "IEEE Std 519-2022.pdf", "G99 Issue 1 Amendment 9.pdf", "C10_11_ed2.2_EN.pdf", "Grid Code CC Issue 6 Rev 18.pdf", "Grid Code CC Issue 6 Rev 12.pdf"]
      .map(n => ({ path: "C:\\Normy\\" + n, name: n, size: 1e6, modified: now })) };
    return null;
  },
  bridgeStatus: async () => db.bridge,
  bridgeCommand: async () => ({ queued: true, connected: true }),
  newToken: async () => db.bridge,
  setPort: async () => db.bridge,
  openPath: async () => {},
  openUrl: async () => {},
  pickFolder: async () => "C:\\Normy",
  pickFile: async () => "",
  moveDataDir: async () => ({}),
  dataDirStats: async () => ({ dir: "C:\\Users\\me\\Documents\\Project Manager Data", files: 120, bytes: 2456789, tooBig: false }),
  backup: async () => "C:\\backup",
  on: (ch, fn) => {
    const l = (window.__mockL ||= {});
    (l[ch] ||= []).push(fn);
    window.__mockEmit = (c, p) => (l[c] || []).forEach(f => f(p));
    return () => (l[ch] = (l[ch] || []).filter(f => f !== fn));
  },
};
