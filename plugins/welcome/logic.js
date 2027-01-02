// First-launch guide – the pure parts (no DOM, tests/welcome.test.js).

/** colour themes offered in the guide: [id, accent] – the same ids and accents as core/themes.js (checked by the test) */
export const THEME_CHOICES = [["default", "#6366f1"], ["forest", "#0b7a5c"], ["ocean", "#0b6fb8"], ["sunset", "#c2410c"], ["plum", "#9333ea"], ["rose", "#be185d"], ["sand", "#b45309"], ["graphite", "#52607a"]];
export const LAYOUT_CHOICES = ["classic", "calm", "bench", "studio"];
export const STEPS = ["data", "look", "project", "done"];

/** what a folder path is: a synchronised folder (OneDrive, Dropbox, Google Drive, iCloud) or a plain local one */
export function folderKind(path) {
  const p = String(path || "").toLowerCase();
  if (/onedrive/.test(p)) return "onedrive";
  if (/dropbox|google ?drive|icloud|\bmega\b|nextcloud|syncthing/.test(p)) return "cloud";
  return "local";
}

export const cleanName = s => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
export const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(s));

/** the first project (and its first task) from the form; null when there is no name – the step is then skipped */
export function firstProject({ name, client, task, due }, count, colors) {
  const n = cleanName(name);
  if (!n) return null;
  const project = { name: n, color: colors[count % colors.length], status: "active", phase: "", client: cleanName(client), grid: "", framework: "", description: "", folderPath: "", milestones: [] };
  const title = cleanName(task);
  const tasks = title ? [{ title, notes: "", priority: 1, status: "todo", due: validDate(due) ? due : "", order: 1 }] : [];
  return { project, tasks };
}
