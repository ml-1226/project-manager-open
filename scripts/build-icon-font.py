"""Builds src/fonts/pm-icons.woff2: the Lucide icon font (ISC) re-mapped so that the emoji / symbols listed in
scripts/icon-map.json draw as line icons. Used by the Workbench layout (font "PM Icons" in front of "PM Emoji").
Usage: python3 scripts/build-icon-font.py <lucide-static>/font   (needs: pip install fonttools brotli)"""
import json, sys, pathlib
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
from fontTools import subset

src = pathlib.Path(sys.argv[1])
root = pathlib.Path(__file__).resolve().parent.parent
emap = json.loads((root / "scripts/icon-map.json").read_text())["map"]
cp = json.loads((src / "codepoints.json").read_text())
font = TTFont(src / "lucide.ttf")
best = font.getBestCmap()
new = {}
for hexcp, name in emap.items():
    if name not in cp: sys.exit(f"unknown Lucide icon: {name}")
    new[int(hexcp, 16)] = best[cp[name]]
cmap = newTable("cmap"); cmap.tableVersion = 0; cmap.tables = []
for plat, enc, fmt in ((3, 10, 12), (3, 1, 4)):
    st = CmapSubtable.newSubtable(fmt); st.platformID, st.platEncID, st.language = plat, enc, 0
    st.cmap = {k: v for k, v in new.items() if fmt == 12 or k <= 0xFFFF}
    cmap.tables.append(st)
font["cmap"] = cmap
for t in ("GSUB", "GPOS", "GDEF"):  # Lucide ligatures (icon names as text) are not needed and do not decompile cleanly
    if t in font: del font[t]
opts = subset.Options(); opts.flavor = "woff2"; opts.layout_features = []; opts.name_IDs = [1, 2]; opts.notdef_outline = True
sub = subset.Subsetter(opts); sub.populate(unicodes=list(new)); sub.subset(font)
out = root / "src/fonts/pm-icons.woff2"; font.flavor = "woff2"; font.save(out)
print(out, out.stat().st_size, "bytes,", len(new), "code points")
