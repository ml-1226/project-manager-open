// Esc closes ONLY the top layer (dialog, panel, picker …): every layer registers with useEsc, the newest one is on top.
// Before, each dialog had its own window listener and one Esc closed all dialogs stacked on each other.
import { useEffect, useRef } from "react";

const stack = [];
let on = false;
function onKey(e) {
  if (e.key !== "Escape" || e.defaultPrevented || !stack.length) return;
  const top = stack[stack.length - 1];
  e.preventDefault();
  top.current();
}
function add(ref) {
  stack.push(ref);
  if (!on) { addEventListener("keydown", onKey); on = true; }
  return () => {
    const i = stack.indexOf(ref);
    if (i >= 0) stack.splice(i, 1);
    if (!stack.length && on) { removeEventListener("keydown", onKey); on = false; }
  };
}

/** useEsc(close) – Esc calls close() when this layer is the top one; `enabled = false` = the layer does not take Esc (e.g. while busy) */
export function useEsc(close, enabled = true) {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => (enabled ? add(ref) : undefined), [enabled]);
}
export const escDepth = () => stack.length;
