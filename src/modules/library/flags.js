// Folders ("flags") of the standards library + automatic suggestions from the designation
export const DEFAULT_FLAGS = [
  { id: "uk", name: "UK", short: "UK", color: "#1d4ed8" },
  { id: "be", name: "Belgicko", en: "Belgium", short: "BE", color: "#d97706" },
  { id: "eu", name: "EU / CENELEC", short: "EU", color: "#2563eb" },
  { id: "iec", name: "IEC", short: "IEC", color: "#0f766e" },
  { id: "ieee", name: "IEEE", short: "IEEE", color: "#7c3aed" },
  { id: "de", name: "Nemecko", en: "Germany", short: "DE", color: "#4b5563" },
  { id: "sk", name: "Slovensko", en: "Slovakia", short: "SK", color: "#dc2626" },
  { id: "int", name: "Interné", en: "Internal", short: "INT", color: "#db2777" },
];
const RULES = [
  ["uk", /\b(BS|ENA|EREC|ER|ETR|NGESO|NGET|SSEN|SPEN|UKPN|DNO|Ofgem)\b|^(G|P)\d|\bG\d{1,3}\b|\bP\d{1,3}\b|grid code|distribution code/i],
  ["be", /\b(Synergrid|Elia|CREG|FPS)\b|\bC\d{1,2}[-/]\d{1,2}\b/i],
  ["eu", /^(BS\s+)?(EN|CLC|CENELEC)\b|\bNC\s?(RfG|DCC|HVDC|ER)\b|\bRfG\b|2016[-/ ]?631|\bENTSO-?E\b/i],
  ["iec", /\bIEC\b/i],
  ["ieee", /\bIEEE\b/i],
  ["de", /\b(VDE|DIN|FNN|BDEW)\b/i],
  ["sk", /\b(STN|SEPS|VSD|ZSD|VSE|ÚRSO|URSO)\b/i],
];
export const suggestFlags = s => {
  const txt = `${s.code || ""} ${s.title || ""}`;
  return RULES.filter(([, re]) => re.test(txt)).map(([id]) => id);
};
