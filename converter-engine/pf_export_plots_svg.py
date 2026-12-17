"""
PowerFactory: export vsetkych plotov (grafickych stranok) zo vsetkych study cases do SVG.

Pre kazdy study case v aktivnom projekte:
  - aktivuje study case
  - (volitelne) spusti simulaciu, aby ploty mali vysledky
  - prejde vsetky plot stranky v Graphics Boarde (GrpPage / SetVipage)
  - kazdu stranku zobrazi a vyexportuje do SVG
  - subory uklada do  OUTPUT_DIR/<folder>/<subfolder>/.../<study case>/<nazov stranky>.svg
    (struktura priecinkov kopiruje Study Cases v PowerFactory)

Spustenie: vloz ako ComPython skript do projektu a spusti z PowerFactory,
alebo spusti externe (vtedy nastav cestu k PF v PF_PYTHON_PATH).
"""

import os
import re
import sys

# ---------------------------------------------------------------- nastavenia
OUTPUT_DIR = r"C:\PF_export\plots"   # korenovy priecinok pre export
RUN_SIMULATION = False               # True = pred exportom spusti ComInc + ComSim
INCLUDE_SUBFOLDERS = True            # hladat study cases aj v podpriecinkoch
PF_PYTHON_PATH = r"C:\Program Files\DIgSILENT\PowerFactory 2024\Python\3.11"  # len pre externe spustenie
PROJECT_NAME = None                  # len pre externe spustenie, napr. r"\user\MojProjekt"
# ---------------------------------------------------------------------------


def get_app():
    try:
        import powerfactory  # noqa: F401  (pri spusteni z PF je dostupny)
    except ImportError:
        sys.path.append(PF_PYTHON_PATH)
        import powerfactory  # noqa: F401
    app = powerfactory.GetApplication()
    if app is None:
        raise RuntimeError("Nepodarilo sa pripojit k PowerFactory.")
    return app


def safe_name(name):
    """Odstrani znaky, ktore nie su povolene v nazvoch suborov/priecinkov vo Windows."""
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip().rstrip(".")
    return name or "unnamed"


def unique_path(folder, base, ext):
    path = os.path.join(folder, base + ext)
    i = 2
    while os.path.exists(path):
        path = os.path.join(folder, f"{base}_{i}{ext}")
        i += 1
    return path


def collect_cases(folder, rel_parts=()):
    """Rekurzivne prejde priecinok study cases v poradi ako v Data Manageri.
    Vrati zoznam (study case, relativna cesta priecinkov) - napr. ("Folder A", "Sub 1")."""
    result = []
    children = sorted(folder.GetContents() or [], key=lambda o: o.loc_name.lower())
    for obj in children:
        cls = obj.GetClassName()
        if cls == "IntCase":
            result.append((obj, rel_parts))
        elif cls == "IntFolder":
            result.extend(collect_cases(obj, rel_parts + (obj.loc_name,)))
    return result


def get_plot_pages(board):
    """Vrati vsetky plot stranky (novsie PF: GrpPage, starsie: SetVipage)."""
    pages = []
    for pattern in ("*.GrpPage", "*.SetVipage"):
        pages.extend(board.GetContents(pattern) or [])
    return pages


def run_simulation(app):
    inc = app.GetFromStudyCase("ComInc")
    sim = app.GetFromStudyCase("ComSim")
    if inc.Execute() != 0:
        app.PrintWarn("  Inicializacia (ComInc) zlyhala, ploty mozu byt prazdne.")
        return
    if sim.Execute() != 0:
        app.PrintWarn("  Simulacia (ComSim) zlyhala, ploty mozu byt neuplne.")


def export_page_svg(app, board, page, file_path):
    board.Show(page)  # export sa robi z aktualne zobrazenej stranky
    com_wr = app.GetFromStudyCase("ComWr")
    com_wr.iopt_rd = "svg"   # format
    com_wr.iopt_savas = 0    # neotvarat dialog "Ulozit ako"
    com_wr.f = file_path
    return com_wr.Execute()


def main():
    app = get_app()

    if PROJECT_NAME:
        app.ActivateProject(PROJECT_NAME)
    project = app.GetActiveProject()
    if project is None:
        app.PrintError("Ziadny aktivny projekt.")
        return

    app.Show()  # graficke okno musi byt aktivne, inak export nefunguje
    original_case = app.GetActiveStudyCase()

    study_folder = app.GetProjectFolder("study")
    cases = collect_cases(study_folder)
    if not INCLUDE_SUBFOLDERS:
        cases = [(c, p) for c, p in cases if not p]
    if not cases:
        app.PrintWarn("V projekte sa nenasli ziadne study cases.")
        return

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    app.PrintInfo(f"Najdenych study cases: {len(cases)}")
    total = 0
    skipped = []

    for idx, (case, rel_parts) in enumerate(cases, 1):
        case_name = case.loc_name
        rel_label = "/".join(rel_parts + (case_name,))
        app.PrintPlain(f"[{idx}/{len(cases)}] Study case: {rel_label}")
        if case.Activate() != 0:
            app.PrintWarn(f"  Nepodarilo sa aktivovat '{rel_label}', preskakujem.")
            skipped.append(rel_label)
            continue

        if RUN_SIMULATION:
            run_simulation(app)

        board = app.GetGraphicsBoard()
        if board is None:
            app.PrintWarn("  Study case nema Graphics Board, preskakujem.")
            skipped.append(rel_label)
            continue

        pages = get_plot_pages(board)
        if not pages:
            app.PrintPlain("  Ziadne ploty.")
            skipped.append(rel_label)
            continue

        # zachova strukturu priecinkov: OUTPUT_DIR/<folder>/<subfolder>/<study case>/
        case_dir = os.path.join(OUTPUT_DIR, *[safe_name(p) for p in rel_parts], safe_name(case_name))
        os.makedirs(case_dir, exist_ok=True)

        for page in pages:
            path = unique_path(case_dir, safe_name(page.loc_name), ".svg")
            err = export_page_svg(app, board, page, path)
            if err:
                app.PrintWarn(f"  Export '{page.loc_name}' zlyhal (kod {err}).")
            else:
                total += 1
                app.PrintPlain(f"  -> {path}")

    if original_case is not None:
        original_case.Activate()

    app.PrintInfo(f"Hotovo. Vyexportovanych plotov: {total}, priecinok: {OUTPUT_DIR}")
    if skipped:
        app.PrintWarn(f"Study cases bez exportu ({len(skipped)}):")
        for s in skipped:
            app.PrintWarn(f"  - {s}")


if __name__ == "__main__":
    main()
