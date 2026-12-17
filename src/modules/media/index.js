// Module "media": stickers & GIFs (built-in packs + own uploads, favourites, recent). Used by notes and sticky notes.
export default {
  id: "media",
  // Settings → Modules
  pkg: "basic", title: { sk: "Médiá a text", en: "Media and text" }, desc: { sk: "Nálepky, GIF, obrázky a formátovaný text", en: "Stickers, GIFs, images and rich text" }, core: true,
  order: 90,
  collections: ["media"],
  docs: ["media-favs", "media-recent"],
  i18n: {
    sk: { gif: "GIF / nálepka", gifSearch: "Hľadať nálepky a GIFy… (mačka, deadline, lgtm)", gifFav: "Obľúbené", gifFavs: "Obľúbené", gifRecent: "Nedávne", gifOwn: "Moje",
      gifAdd: "Pridať GIF / obrázok…", gifPaste: "Ctrl+V vloží obrázok zo schránky", gifNoFav: "Zatiaľ žiadne obľúbené – klikni na ★ pri nálepke.",
      gifNoOwn: "Pridaj vlastné GIFy a memes zo súborov alebo cez Ctrl+V. Uložia sa do priečinka s dátami.",
      rtGifFloat: "Nálepka – položí sa voľne, potiahni ju kam chceš", rtRelease: "Uvoľniť obrázok z textu – potom ho posunieš hocikam", rtReleaseShort: "Uvoľniť",
      rtFloatHint: "Ťahaj = presunúť · roh = veľkosť · bodka hore = otočiť (Shift = po 15°) · Del = odstrániť", rtFloatRot: "Otočiť (Shift = po 15°)", rtFloatSize: "Zmeniť veľkosť",
      rtToInline: "Vložiť späť do textu (na miesto kurzora)", rtFloatReset: "Zrušiť otočenie", rtFloatDup: "Duplikovať", rtFloatDel: "Odstrániť (Del)" },
    en: { gif: "GIF / sticker", gifSearch: "Search stickers and GIFs… (cat, deadline, lgtm)", gifFav: "Favourite", gifFavs: "Favourites", gifRecent: "Recent", gifOwn: "Mine",
      gifAdd: "Add GIF / image…", gifPaste: "Ctrl+V pastes an image from the clipboard", gifNoFav: "No favourites yet – click ★ on a sticker.",
      gifNoOwn: "Add your own GIFs and memes from files or with Ctrl+V. They are stored in the data folder.",
      rtGifFloat: "Sticker – placed freely, drag it anywhere", rtRelease: "Release the image from the text – then move it anywhere", rtReleaseShort: "Release",
      rtFloatHint: "Drag = move · corner = size · top dot = rotate (Shift = 15° steps) · Del = remove", rtFloatRot: "Rotate (Shift = 15° steps)", rtFloatSize: "Resize",
      rtToInline: "Put back into the text (at the cursor)", rtFloatReset: "Reset rotation", rtFloatDup: "Duplicate", rtFloatDel: "Remove (Del)" },
  },
};
