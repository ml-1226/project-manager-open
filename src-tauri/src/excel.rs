// Inputs register → .xlsx (rust_xlsxwriter). One sheet per project + summary sheet. Vibecoded by Martin Lukacin
use crate::store::str_of;
use rust_xlsxwriter::{
    Color, ConditionalFormatFormula, ConditionalFormatText, ConditionalFormatTextRule, DataValidation, ExcelDateTime, Format, FormatAlign,
    FormatBorder, Table, TableColumn, TableStyle, Url, Workbook, Worksheet, XlsxError,
};
use serde_json::Value;
use std::collections::HashSet;
use std::sync::Arc;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
use serde_json::json;
use crate::App;

pub const STATUSES: [&str; 5] = ["missing", "requested", "partial", "received", "na"];

fn status_label(s: &str, sk: bool) -> &'static str {
    match (s, sk) {
        ("requested", true) => "Vyžiadané",
        ("partial", true) => "Čiastočne",
        ("received", true) => "Prijaté",
        ("na", _) => "N/A",
        ("requested", false) => "Requested",
        ("partial", false) => "Partial",
        ("received", false) => "Received",
        (_, true) => "Chýba",
        (_, false) => "Missing",
    }
}

fn counts(items: &[&Value]) -> [usize; 5] {
    let mut c = [0usize; 5];
    for i in items {
        let s = str_of(i, "status");
        let k = STATUSES.iter().position(|x| *x == s).unwrap_or(0);
        c[k] += 1;
    }
    c
}

fn sheet_name(name: &str, used: &mut HashSet<String>) -> String {
    let clean: String = name.chars().map(|c| if "[]:*?/\\'".contains(c) { ' ' } else { c }).collect();
    let base: String = clean.trim().chars().take(28).collect();
    let base = if base.is_empty() { "Project".to_string() } else { base };
    let mut n = base.clone();
    let mut i = 2;
    while used.contains(&n.to_lowercase()) {
        n = format!("{base} {i}");
        i += 1;
    }
    used.insert(n.to_lowercase());
    n
}

fn date_cell(ws: &mut Worksheet, row: u32, col: u16, iso: &str, f: &Format) -> Result<(), XlsxError> {
    if iso.len() >= 10 {
        if let Ok(d) = ExcelDateTime::parse_from_str(&iso[..10]) {
            ws.write_with_format(row, col, &d, f)?;
            return Ok(());
        }
    }
    ws.write_blank(row, col, f)?;
    Ok(())
}

fn file_name(p: &str) -> String {
    p.rsplit(['\\', '/']).next().unwrap_or(p).to_string()
}

fn file_url(p: &str) -> String {
    let s = p.replace('\\', "/");
    if s.starts_with("//") { format!("file:{s}") } else if s.starts_with('/') { format!("file://{s}") } else { format!("file:///{s}") }
}

/// projects: the projects to export (in order); inputs: all inputs; today: "YYYY-MM-DD"
/// brand = (header background, header text) – the company colours from Settings → Exports
pub fn export(path: &str, projects: &[Value], inputs: &[Value], sk: bool, today: &str, brand: (u32, u32)) -> Result<(), XlsxError> {
    let mut wb = Workbook::new();
    let title = Format::new().set_bold().set_font_size(15).set_font_color(Color::RGB(brand.0));
    let sub = Format::new().set_font_color(Color::RGB(0x666666));
    let date = Format::new().set_num_format("dd.mm.yyyy").set_align(FormatAlign::Center).set_align(FormatAlign::VerticalCenter);
    let wrap = Format::new().set_text_wrap().set_align(FormatAlign::VerticalCenter);
    let center = Format::new().set_align(FormatAlign::Center).set_align(FormatAlign::VerticalCenter);
    let bold = Format::new().set_bold().set_align(FormatAlign::VerticalCenter);
    let pct = Format::new().set_num_format("0%");
    let hdr = Format::new().set_bold().set_background_color(Color::RGB(brand.0)).set_font_color(Color::RGB(brand.1)).set_border(FormatBorder::Thin);

    let l = |a: &'static str, b: &'static str| if sk { a } else { b };
    let heads = [
        l("#", "#"), l("Kategória", "Category"), l("Vstup", "Input"), l("Popis", "Description"), l("Poskytuje", "Provided by"),
        l("Stav", "Status"), l("Vyžiadané", "Requested"), l("Prijaté", "Received"), l("Termín", "Due"), l("Revízia", "Revision"),
        l("Súbory", "Files"), l("Mail", "Mail"), l("Poznámka", "Notes"),
    ];
    let widths = [5.0, 18.0, 36.0, 40.0, 20.0, 12.0, 12.0, 12.0, 12.0, 9.0, 28.0, 30.0, 40.0];
    let labels: Vec<&str> = STATUSES.iter().map(|s| status_label(s, sk)).collect();
    let fills = [(0xFDE2E1u32, 0x9F1D1D), (0xFEF3C7, 0x92400E), (0xFEF9C3, 0x854D0E), (0xDCFCE7, 0x166534), (0xEEEEEE, 0x6B7280)];

    let mut used = HashSet::new();
    let multi = projects.len() > 1;
    if multi {
        used.insert(l("Prehľad", "Summary").to_lowercase());
        // summary sheet goes first; it is filled in after the project sheets
        wb.add_worksheet().set_name(l("Prehľad", "Summary"))?;
    }
    let mut summary: Vec<(String, String, [usize; 5])> = vec![];

    for p in projects {
        let pid = str_of(p, "id");
        let mut items: Vec<&Value> = inputs.iter().filter(|i| str_of(i, "projectId") == pid).collect();
        // same order as in the app: categories by their first item, items by their order
        let o = |v: &Value| v.get("order").and_then(|x| x.as_f64()).unwrap_or(0.0);
        let mut first: std::collections::HashMap<String, f64> = std::collections::HashMap::new();
        for it in &items {
            let e = first.entry(str_of(it, "category")).or_insert(f64::MAX);
            *e = e.min(o(it));
        }
        items.sort_by(|a, b| {
            let (ca, cb) = (first[&str_of(a, "category")], first[&str_of(b, "category")]);
            ca.total_cmp(&cb).then(str_of(a, "category").cmp(&str_of(b, "category"))).then(o(a).total_cmp(&o(b)))
        });
        let c = counts(&items);
        let name = sheet_name(&str_of(p, "name"), &mut used);
        summary.push((str_of(p, "name"), name.clone(), c));

        let ws = wb.add_worksheet();
        ws.set_name(&name)?;
        ws.set_landscape().set_paper_size(9).set_print_fit_to_pages(1, 0);
        for (i, w) in widths.iter().enumerate() {
            ws.set_column_width(i as u16, *w)?;
        }
        ws.write_with_format(0, 0, format!("{} – {}", str_of(p, "name"), l("vstupy", "inputs")), &title)?;
        let meta: Vec<String> = [("client", l("Klient", "Client")), ("grid", l("Sieť", "Grid")), ("framework", l("Rámec", "Framework")), ("phase", l("Fáza", "Phase"))]
            .iter()
            .filter_map(|(k, l)| {
                let v = str_of(p, k);
                (!v.trim().is_empty()).then(|| format!("{l}: {v}"))
            })
            .collect();
        ws.write_with_format(1, 0, meta.join("  ·  "), &sub)?;
        let total = items.len() - c[4];
        let done = c[3];
        ws.write_with_format(
            2,
            0,
            format!("{}: {today}   ·   {}: {done} / {total}   ·   {}: {}   ·   {}: {}", l("Export", "Exported"), l("Prijaté", "Received"),
                l("Chýba", "Missing"), c[0], l("Vyžiadané", "Requested"), c[1]),
            &sub,
        )?;

        let first = 4u32;
        let n = items.len().max(1) as u32;
        let last = first + n;
        for (r, it) in items.iter().enumerate() {
            let row = first + 1 + r as u32;
            ws.write_with_format(row, 0, (r + 1) as f64, &center)?;
            ws.write(row, 1, str_of(it, "category"))?;
            ws.write_with_format(row, 2, str_of(it, "name"), &bold)?;
            ws.write_with_format(row, 3, str_of(it, "description"), &wrap)?;
            ws.write(row, 4, str_of(it, "provider"))?;
            ws.write_with_format(row, 5, status_label(&str_of(it, "status"), sk), &center)?;
            date_cell(ws, row, 6, &str_of(it, "requested"), &date)?;
            date_cell(ws, row, 7, &str_of(it, "received"), &date)?;
            date_cell(ws, row, 8, &str_of(it, "due"), &date)?;
            ws.write_with_format(row, 9, str_of(it, "revision"), &center)?;
            // one or more files per input
            let mut files: Vec<String> = it.get("files").and_then(|x| x.as_array()).map(|a| a.iter().map(|f| str_of(f, "path")).filter(|p| !p.is_empty()).collect()).unwrap_or_default();
            if files.is_empty() && !str_of(it, "file").is_empty() {
                files.push(str_of(it, "file"));
            }
            match files.len() {
                0 => {
                    ws.write(row, 10, "")?;
                }
                1 => {
                    ws.write_url_with_text(row, 10, Url::new(file_url(&files[0])), file_name(&files[0]))?;
                }
                _ => {
                    ws.write_with_format(row, 10, files.iter().map(|f| file_name(f)).collect::<Vec<_>>().join("\n"), &wrap)?;
                }
            }
            ws.write(row, 11, it.get("mail").map(|m| str_of(m, "subject")).unwrap_or_default())?;
            ws.write_with_format(row, 12, str_of(it, "notes"), &wrap)?;
        }
        if items.is_empty() {
            ws.write(first + 1, 2, l("(zatiaľ žiadne vstupy)", "(no inputs yet)"))?;
        }
        let cols: Vec<TableColumn> = heads.iter().map(|h| TableColumn::new().set_header(*h).set_header_format(&hdr)).collect();
        let table = Table::new().set_columns(&cols).set_style(TableStyle::Light9);
        ws.add_table(first, 0, last, 12, &table)?;
        ws.set_freeze_panes(first + 1, 3)?;

        // status: dropdown + colours, overdue due-date in red
        let dv = DataValidation::new().allow_list_strings(&labels)?;
        ws.add_data_validation(first + 1, 5, last, 5, &dv)?;
        for (i, (bg, fg)) in fills.iter().enumerate() {
            let cf = ConditionalFormatText::new()
                .set_rule(ConditionalFormatTextRule::BeginsWith(labels[i].to_string()))
                .set_format(Format::new().set_background_color(Color::RGB(*bg)).set_font_color(Color::RGB(*fg)).set_bold());
            ws.add_conditional_format(first + 1, 5, last, 5, &cf)?;
        }
        let late = ConditionalFormatFormula::new()
            .set_rule(format!("=AND($I{r}<>\"\",$I{r}<TODAY(),$F{r}<>\"{}\",$F{r}<>\"N/A\")", labels[3], r = first + 2).as_str())
            .set_format(Format::new().set_font_color(Color::RGB(0xC62828)).set_bold());
        ws.add_conditional_format(first + 1, 8, last, 8, &late)?;
    }

    if multi {
        let ws = wb.worksheet_from_index(0)?;
        ws.set_landscape().set_paper_size(9).set_print_fit_to_pages(1, 0);
        ws.write_with_format(0, 0, l("Vstupy – prehľad projektov", "Inputs – project overview"), &title)?;
        ws.write_with_format(1, 0, format!("{}: {today}", l("Export", "Exported")), &sub)?;
        let h = [l("Projekt", "Project"), labels[3], labels[2], labels[1], labels[0], "N/A", l("Spolu", "Total"), l("Hotovo", "Done")];
        let cols: Vec<TableColumn> = h.iter().map(|x| TableColumn::new().set_header(*x).set_header_format(&hdr)).collect();
        for (i, w) in [32.0, 11.0, 11.0, 11.0, 11.0, 8.0, 9.0, 10.0].iter().enumerate() {
            ws.set_column_width(i as u16, *w)?;
        }
        for (r, (pname, sname, c)) in summary.iter().enumerate() {
            let row = 4 + r as u32;
            ws.write_url_with_text(row, 0, Url::new(format!("internal:'{sname}'!A1")), pname.as_str())?;
            for (j, k) in [3usize, 2, 1, 0, 4].iter().enumerate() {
                ws.write_with_format(row, 1 + j as u16, c[*k] as f64, &center)?;
            }
            let tot = c.iter().sum::<usize>() - c[4];
            ws.write_with_format(row, 6, tot as f64, &center)?;
            ws.write_with_format(row, 7, if tot > 0 { c[3] as f64 / tot as f64 } else { 0.0 }, &pct)?;
        }
        let last = 3 + summary.len().max(1) as u32;
        ws.add_table(3, 0, last, 7, &Table::new().set_columns(&cols).set_style(TableStyle::Light9))?;
    }
    wb.save(path)
}

// ---------------------------------------------------------------------
// command used by the "inputs" UI module
/// Save dialog → .xlsx with one sheet per project (+ summary when more projects)
#[tauri::command]
pub async fn export_inputs(app: tauri::AppHandle, project_ids: Vec<String>, file_name: String, path: Option<String>) -> Result<String, String> {
    let a = app.state::<Arc<App>>().inner().clone();
    let (projects, inputs, sk, brand) = {
        let mut st = a.store.lock().unwrap_or_else(|e| e.into_inner());
        let all = st.list("projects");
        let ps: Vec<Value> = project_ids.iter().filter_map(|id| all.iter().find(|p| str_of(p, "id") == *id).cloned()).collect();
        let set = st.read_json("settings.json", json!({}));
        let sk = set.get("lang").and_then(|v| v.as_str()) != Some("en");
        // company colours (Settings → Exports), hex "1F3B73"
        let hex = |k: &str, d: u32| set.pointer(&format!("/exportBrand/{k}")).and_then(|v| v.as_str()).and_then(|s| u32::from_str_radix(s.trim_start_matches('#'), 16).ok()).unwrap_or(d);
        (ps, st.list("inputs"), sk, (hex("primary", 0x1F3B73), hex("text", 0xFFFFFF)))
    };
    if projects.is_empty() {
        return Err("no project".into());
    }
    let mut path = match path.filter(|p| !p.trim().is_empty()) {
        Some(p) => p,
        None => {
            let safe: String = file_name.chars().map(|c| if "<>:\"/\\|?*".contains(c) { '_' } else { c }).collect();
            let dir = app.path().download_dir().or_else(|_| app.path().document_dir()).ok();
            let mut d = app.dialog().file().add_filter("Excel", &["xlsx"]).set_file_name(format!("{safe}.xlsx"));
            if let Some(dir) = dir {
                d = d.set_directory(dir);
            }
            let Some(p) = d.blocking_save_file().and_then(|f| f.into_path().ok()) else {
                return Ok(String::new());
            };
            p.to_string_lossy().to_string()
        }
    };
    if !path.to_lowercase().ends_with(".xlsx") {
        path.push_str(".xlsx");
    }
    let today = crate::stamp(crate::store::now_ms())[..10].to_string();
    export(&path, &projects, &inputs, sk, &today, brand).map_err(|e| e.to_string())?;
    Ok(path)
}

