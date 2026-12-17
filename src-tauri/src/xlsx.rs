// Generic Excel writer for UI modules: the module describes sheets (cells, formulas, merged ranges, column
// widths, scatter charts) as JSON and this writes a native .xlsx (rust_xlsxwriter). No feature-specific code.
// Vibecoded by Martin Lukacin
use rust_xlsxwriter::{
    Chart, ChartFormat, ChartLegendPosition, ChartLine, ChartLineDashType, ChartMarker, ChartMarkerType, ChartType, Color, Format,
    FormatAlign, FormatBorder, FormatUnderline, Formula, Image, Url, Workbook, Worksheet, XlsxError,
};
use serde_json::Value;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

fn s(v: &Value, k: &str) -> String {
    v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string()
}
fn n(v: &Value, k: &str) -> Option<f64> {
    v.get(k).and_then(|x| x.as_f64())
}
fn b(v: &Value, k: &str) -> bool {
    v.get(k).and_then(|x| x.as_bool()).unwrap_or(false)
}
fn color(hex: &str) -> Option<Color> {
    let h = hex.trim_start_matches('#');
    u32::from_str_radix(h, 16).ok().filter(|_| h.len() == 6).map(Color::RGB)
}

fn format(f: &Value) -> Format {
    let mut fm = Format::new();
    if f.is_null() {
        return fm;
    }
    if b(f, "bold") { fm = fm.set_bold(); }
    if b(f, "italic") { fm = fm.set_italic(); }
    if b(f, "wrap") { fm = fm.set_text_wrap(); }
    if b(f, "border") { fm = fm.set_border(FormatBorder::Thin); }
    match s(f, "align").as_str() {
        "center" => fm = fm.set_align(FormatAlign::Center),
        "right" => fm = fm.set_align(FormatAlign::Right),
        "left" => fm = fm.set_align(FormatAlign::Left),
        _ => {}
    }
    match s(f, "valign").as_str() {
        "center" => fm = fm.set_align(FormatAlign::VerticalCenter),
        "top" => fm = fm.set_align(FormatAlign::Top),
        _ => {}
    }
    let num = s(f, "num");
    if !num.is_empty() { fm = fm.set_num_format(num); }
    if let Some(c) = color(&s(f, "bg")) { fm = fm.set_background_color(c); }
    if let Some(c) = color(&s(f, "color")) { fm = fm.set_font_color(c); }
    if let Some(z) = n(f, "size") { fm = fm.set_font_size(z); }
    if !s(f, "font").is_empty() { fm = fm.set_font_name(s(f, "font")); }
    if b(f, "underline") { fm = fm.set_underline(FormatUnderline::Single); }
    fm
}

fn range(sheet: &str, r: &Value) -> Option<(String, u32, u16, u32, u16)> {
    let a = r.as_array()?;
    let g = |i: usize| a.get(i).and_then(|x| x.as_u64());
    Some((sheet.to_string(), g(0)? as u32, g(1)? as u16, g(2)? as u32, g(3)? as u16))
}

/// picture from a data URL (logos), fitted into w × h pixels; a broken picture is skipped, not an error
fn picture(ws: &mut Worksheet, p: &Value) -> Result<(), XlsxError> {
    use base64::Engine;
    let data = s(p, "data");
    let b64 = data.split_once(',').map(|x| x.1).unwrap_or(&data);
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b64.trim()) else { return Ok(()) };
    let Ok(mut img) = Image::new_from_buffer(&bytes) else { return Ok(()) };
    if let (Some(w), Some(h)) = (n(p, "w"), n(p, "h")) {
        img = img.set_scale_to_size(w as u32, h as u32, true);
    }
    let at = |k: &str| n(p, k).unwrap_or(0.0) as u32;
    ws.insert_image_with_offset(at("r"), at("c") as u16, &img, at("dx"), at("dy"))?;
    Ok(())
}

fn write(path: &str, spec: &Value) -> Result<(), XlsxError> {
    let mut wb = Workbook::new();
    for sh in spec.get("sheets").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
        let name: String = s(&sh, "name").chars().filter(|c| !"[]:*?/\\".contains(*c)).take(31).collect();
        let name = if name.trim().is_empty() { "Sheet".to_string() } else { name };
        let ws = wb.add_worksheet();
        ws.set_name(&name)?;
        for (i, w) in sh.get("cols").and_then(|x| x.as_array()).cloned().unwrap_or_default().iter().enumerate() {
            if let Some(w) = w.as_f64() {
                ws.set_column_width(i as u16, w)?;
            }
        }
        if let Some(a) = sh.get("autofilter").and_then(|x| x.as_array()) {
            let g = |i: usize| a.get(i).and_then(|x| x.as_u64()).unwrap_or(0);
            if a.len() == 4 {
                ws.autofilter(g(0) as u32, g(1) as u16, g(2) as u32, g(3) as u16)?;
            }
        }
        if let Some(f) = sh.get("freeze").and_then(|x| x.as_array()) {
            let r = f.first().and_then(|x| x.as_u64()).unwrap_or(0) as u32;
            let c = f.get(1).and_then(|x| x.as_u64()).unwrap_or(0) as u16;
            ws.set_freeze_panes(r, c)?;
        }
        // rows: [[row, height], …]
        for rh in sh.get("rows").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
            let g = |i: usize| rh.get(i).and_then(|x| x.as_f64());
            if let (Some(r), Some(h)) = (g(0), g(1)) {
                ws.set_row_height(r as u32, h)?;
            }
        }
        if let Some(pg) = sh.get("page") {
            if b(pg, "fitWidth") { ws.set_print_fit_to_pages(1, 0); }
            if b(pg, "a4") { ws.set_paper_size(9); }
            if b(pg, "noGrid") { ws.set_screen_gridlines(false); }
        }
        for m in sh.get("merges").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
            let g = |k: &str| m.get(k).and_then(|x| x.as_u64()).unwrap_or(0);
            let fm = format(m.get("fmt").unwrap_or(&Value::Null));
            ws.merge_range(g("r1") as u32, g("c1") as u16, g("r2") as u32, g("c2") as u16, &s(&m, "v"), &fm)?;
        }
        for c in sh.get("cells").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
            let r = c.get("r").and_then(|x| x.as_u64()).unwrap_or(0) as u32;
            let col = c.get("c").and_then(|x| x.as_u64()).unwrap_or(0) as u16;
            let fm = format(c.get("fmt").unwrap_or(&Value::Null));
            let f = s(&c, "f");
            let link = s(&c, "url");
            // Excel takes web and mail links up to 2080 characters
            if link.len() <= 2080 && ["https://", "http://", "mailto:"].iter().any(|p| link.starts_with(p)) {
                let text = s(&c, "v");
                let url = Url::new(&link).set_text(if text.is_empty() { &link } else { &text });
                ws.write_url_with_format(r, col, url, &fm)?;
                continue;
            }
            match c.get("v") {
                _ if !f.is_empty() => {
                    let mut fo = Formula::new(f);
                    if let Some(v) = c.get("v").and_then(|x| x.as_f64()) {
                        fo = fo.set_result(v.to_string());
                    }
                    ws.write_formula_with_format(r, col, fo, &fm)?;
                }
                Some(Value::Number(x)) => {
                    ws.write_number_with_format(r, col, x.as_f64().unwrap_or(0.0), &fm)?;
                }
                Some(Value::String(t)) => {
                    ws.write_string_with_format(r, col, t, &fm)?;
                }
                _ => {
                    ws.write_blank(r, col, &fm)?;
                }
            }
        }
        for ch in sh.get("charts").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
            let mut chart = Chart::new(ChartType::ScatterStraightWithMarkers);
            let t = s(&ch, "title");
            if !t.is_empty() { chart.title().set_name(&t); }
            let xa = ch.get("x").cloned().unwrap_or(Value::Null);
            let ya = ch.get("y").cloned().unwrap_or(Value::Null);
            chart.x_axis().set_name(s(&xa, "name").as_str()).set_major_gridlines(true);
            chart.y_axis().set_name(s(&ya, "name").as_str()).set_major_gridlines(true);
            if let Some(v) = n(&xa, "min") { chart.x_axis().set_min(v); }
            if let Some(v) = n(&xa, "max") { chart.x_axis().set_max(v); }
            if let Some(v) = n(&ya, "min") { chart.y_axis().set_min(v); }
            if let Some(v) = n(&ya, "max") { chart.y_axis().set_max(v); }
            if let Some(v) = n(&xa, "step").filter(|v| *v > 0.0) { chart.x_axis().set_major_unit(v); }
            if let Some(v) = n(&ya, "step").filter(|v| *v > 0.0) { chart.y_axis().set_major_unit(v); }
            chart.legend().set_position(ChartLegendPosition::Bottom);
            for se in ch.get("series").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
                let (Some(xr), Some(yr)) = (range(&name, se.get("x").unwrap_or(&Value::Null)), range(&name, se.get("y").unwrap_or(&Value::Null))) else { continue };
                let mut line = ChartLine::new();
                line.set_width(n(&se, "width").unwrap_or(2.25));
                if let Some(c) = color(&s(&se, "color")) { line.set_color(c); }
                if b(&se, "dash") { line.set_dash_type(ChartLineDashType::Dash); }
                let mut mk = ChartMarker::new();
                if b(&se, "marker") { mk.set_type(ChartMarkerType::Circle); } else { mk.set_none(); }
                let sn = s(&se, "name");
                chart.add_series()
                    .set_name(sn.as_str())
                    .set_categories((xr.0.as_str(), xr.1, xr.2, xr.3, xr.4))
                    .set_values((yr.0.as_str(), yr.1, yr.2, yr.3, yr.4))
                    .set_format(ChartFormat::new().set_line(&line))
                    .set_marker(&mk);
            }
            chart.set_width(n(&ch, "w").unwrap_or(720.0) as u32);
            chart.set_height(n(&ch, "h").unwrap_or(460.0) as u32);
            let at = ch.get("at").and_then(|x| x.as_array()).cloned().unwrap_or_default();
            let ar = at.first().and_then(|x| x.as_u64()).unwrap_or(0) as u32;
            let ac = at.get(1).and_then(|x| x.as_u64()).unwrap_or(0) as u16;
            ws.insert_chart(ar, ac, &chart)?;
        }
        for p in sh.get("images").and_then(|x| x.as_array()).cloned().unwrap_or_default() {
            picture(ws, &p)?;
        }
    }
    wb.save(path)
}

/// .xlsx built from the JSON spec, saved to `path` (chosen in the app's own file picker) or via the Windows
/// save dialog when no path is given. Returns the path ("" when cancelled).
#[tauri::command]
pub async fn xlsx_save(app: tauri::AppHandle, name: String, spec: Value, path: Option<String>) -> Result<String, String> {
    let mut path = match path.filter(|p| !p.trim().is_empty()) {
        Some(p) => p,
        None => {
            let safe: String = name.chars().map(|c| if "<>:\"/\\|?*".contains(c) { '_' } else { c }).collect();
            let mut d = app.dialog().file().add_filter("Excel", &["xlsx"]).set_file_name(format!("{safe}.xlsx"));
            if let Ok(dir) = app.path().document_dir() {
                d = d.set_directory(dir);
            }
            let Some(p) = d.blocking_save_file().and_then(|f| f.into_path().ok()) else { return Ok(String::new()) };
            p.to_string_lossy().to_string()
        }
    };
    if !path.to_lowercase().ends_with(".xlsx") {
        path.push_str(".xlsx");
    }
    write(&path, &spec).map_err(|e| e.to_string())?;
    Ok(path)
}
