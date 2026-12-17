// Project ↔ script: the values (folders, files, options) a script uses for a project are remembered, so a script can be
// run from the project card with one click. Stored in the doc "script-bind": { [projectId]: { [scriptId]: { vals, at, last } } }.
import { api } from "../../core/api.js";

export const BIND = "script-bind";
export const bindOf = (data, pid, sid) => data.docs?.[BIND]?.[pid]?.[sid] || null;

export async function saveBind(pid, sid, patch) {
  const all = (await api.readDoc(BIND).catch(() => null)) || {};
  const cur = all[pid]?.[sid] || {};
  const next = { ...all, [pid]: { ...(all[pid] || {}), [sid]: { ...cur, ...patch } } };
  await api.writeDoc(BIND, next);
}
export async function removeBind(pid, sid) {
  const all = (await api.readDoc(BIND).catch(() => null)) || {};
  if (!all[pid]?.[sid]) return;
  const { [sid]: _x, ...rest } = all[pid];
  await api.writeDoc(BIND, { ...all, [pid]: rest });
}

/** folder inputs of a script that obviously mean "the project folder" (not the output folder) */
export function projectDefaults(params, project, outKey = "") {
  const out = {};
  if (!project?.folderPath) return out;
  for (const p of params) if (p.type === "folder" && p.key !== outKey && !/out|vyst|result/i.test(p.key)) out[p.key] = project.folderPath;
  return out;
}
