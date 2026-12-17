// Module "licenses": license of the app + third-party notices (Settings → Licenses)
import MANUAL from "./manual.md?raw";
import { LicenseSettings } from "./Licenses.jsx";

export default {
  id: "licenses",
  pkg: "basic", title: { sk: "Licencie", en: "Licenses" }, desc: { sk: "Licencia programu a súčastí tretích strán", en: "License of the app and third-party components" }, core: true,
  order: 99,
  manual: [{ order: 95, id: "licenses", title: "Licencie", md: MANUAL }],
  settings: [{ order: 99, view: LicenseSettings }],
  i18n: {
    sk: { licTitle: "Licencie", licHelp: "Project Manager je open source pod Apache License 2.0. Tu je text licencie a licencie všetkých súčastí tretích strán (písma, knižnice, nálepky).",
      licApp: "Apache-2.0 (LICENSE)", licNotice: "NOTICE", licThird: "Súčasti tretích strán", licAgpl: "AGPL-3.0 (konvertor)" },
    en: { licTitle: "Licenses", licHelp: "Project Manager is open source under the Apache License 2.0. Here are the license text and the licenses of all third-party components (fonts, libraries, stickers).",
      licApp: "Apache-2.0 (LICENSE)", licNotice: "NOTICE", licThird: "Third-party components", licAgpl: "AGPL-3.0 (converter)" },
  },
};
