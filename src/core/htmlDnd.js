// HTML5 drag and drop does not work in the desktop app on Windows: Tauri takes over the webview's drop target (needed
// for files dragged from Explorer; Tauri: "disable it to use HTML5 drag and drop"). This replays the same events
// (dragstart, dragenter, dragover, dragleave, drop, dragend) from pointer events, so every `draggable` element and
// onDrop handler keeps working. Installed once per window (main.jsx); components need nothing special.
const SOURCE = '[draggable="true"]';
const TEXT = "input, textarea, select, [contenteditable=true]";

export function installHtmlDnd() {
  let src = null, from = null, dt = null, over = null, ghost = null, active = false, accepts = false;

  const fire = (type, el, e) => {
    const ev = new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt, clientX: e.clientX, clientY: e.clientY,
      ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  const reset = () => {
    ghost?.remove();
    document.body.classList.remove("dnd-active", "dnd-no");
    src = from = dt = over = ghost = null;
    active = accepts = false;
  };
  const begin = e => {
    dt = new DataTransfer();
    if (fire("dragstart", src, e)) return reset();
    active = true;
    const r = src.getBoundingClientRect();
    ghost = src.cloneNode(true);
    ghost.classList.add("dnd-ghost");
    ghost.style.width = r.width + "px";
    from.dx = from.x - r.left;
    from.dy = from.y - r.top;
    document.body.appendChild(ghost);
    document.body.classList.add("dnd-active");
    return undefined;
  };
  const finish = (e, drop) => {
    if (drop && accepts && over) fire("drop", over, e);
    else if (over) fire("dragleave", over, e);
    if (src) fire("dragend", src, e);
    // the click that follows the mouse button release must not open the dragged / target item
    const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
    addEventListener("click", stop, { capture: true, once: true });
    const unhook = () => setTimeout(() => removeEventListener("click", stop, true), 50);
    // cancelled with Esc: the button is still held, the click comes only when it is released
    if (e.type === "keydown") addEventListener("pointerup", unhook, { capture: true, once: true });
    else unhook();
    reset();
  };

  addEventListener("pointerdown", e => {
    if (e.button !== 0 || active) return;
    const el = e.target.closest?.(SOURCE);
    if (!el || e.target.closest(TEXT)) return;
    src = el;
    from = { x: e.clientX, y: e.clientY };
  }, true);

  addEventListener("pointermove", e => {
    if (!src) return;
    if (!active) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
      if (e.buttons !== 1) return reset();
      begin(e);
      if (!active) return;
    }
    ghost.style.transform = `translate(${e.clientX - from.dx}px, ${e.clientY - from.dy}px)`;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el !== over) {
      if (over) fire("dragleave", over, e);
      over = el;
      if (el) fire("dragenter", el, e);
    }
    accepts = !!el && fire("dragover", el, e);
    document.body.classList.toggle("dnd-no", !accepts);
    // scroll the list / page when the pointer is near its top or bottom edge
    const box = el?.closest(".col-list, .fm-body, .main");
    if (box) {
      const r = box.getBoundingClientRect();
      if (e.clientY < r.top + 40) box.scrollTop -= 14;
      else if (e.clientY > r.bottom - 40) box.scrollTop += 14;
    }
  }, true);

  addEventListener("pointerup", e => { if (active) finish(e, true); else reset(); }, true);
  addEventListener("pointercancel", e => { if (active) finish(e, false); else reset(); }, true);
  addEventListener("keydown", e => { if (active && e.key === "Escape") { e.stopPropagation(); finish(e, false); } }, true);
  // the browser's own drag of the same element would only show "not allowed" – stop it before React sees it
  addEventListener("dragstart", e => {
    if (e.isTrusted && e.target.closest?.(SOURCE) && !e.target.closest(TEXT)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
}
