import { useEffect, useRef } from "react";

/** WL — says ONCE that an exercise is done (the first time every goal holds): a status only, never what was typed. */
export function useDone(done: boolean, report: () => void) {
  const told = useRef(false);
  const latest = useRef(report);
  useEffect(() => { latest.current = report; });
  useEffect(() => { if (done && !told.current) { told.current = true; latest.current(); } }, [done]);
}
