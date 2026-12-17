// Local editing state for one record that is saved in the background.
// Incoming data (refresh from disk, other windows, Thunderbird sync) never overwrites text you are typing:
// a refresh is applied only when there is no unsaved edit and nothing was typed in the last 2 s.
import { useEffect, useRef, useState } from "react";

export function useRecord(record, save, delay = 500) {
  const [v, setV] = useState(record);
  const seq = useRef(0); // number of local edits
  const saved = useRef(0); // edits already written
  const last = useRef(0);
  const timer = useRef(null);
  const cur = useRef(v);
  cur.current = v;
  useEffect(() => {
    if (seq.current === saved.current && Date.now() - last.current > 2000) setV(record);
  }, [record?.updated, record?.id]); // eslint-disable-line
  const flush = async () => {
    clearTimeout(timer.current);
    const n = seq.current;
    if (n === saved.current) return;
    await save(cur.current);
    if (n > saved.current) saved.current = n;
  };
  // save when the component goes away (window closed, note deleted from view)
  useEffect(() => () => {
    if (seq.current !== saved.current) save(cur.current);
  }, []); // eslint-disable-line
  const patch = (o, now) => {
    seq.current++;
    last.current = Date.now();
    setV(x => {
      const next = { ...x, ...(typeof o === "function" ? o(x) : o) };
      cur.current = next;
      return next;
    });
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, now ? 0 : delay);
  };
  return [v, patch, flush];
}
