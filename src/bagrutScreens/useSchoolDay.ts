// BGR47/BGR49 — «بجروتي+»: the school's calendar day of a page that may stay open: read again every minute and when the page is shown
// again, so nothing on it keeps yesterday past midnight or after the computer slept.
import { useLayoutEffect, useState } from "react";
import { schoolDay } from "./bagrutInterventions";

export function useSchoolDay(): string {
  const [today, setToday] = useState(() => schoolDay(Date.now()));
  useLayoutEffect(() => {   // BGR60: listens from the moment the page is drawn, with no gap after it
    const read = () => setToday(schoolDay(Date.now()));
    const timer = window.setInterval(read, 60_000);
    document.addEventListener("visibilitychange", read);
    read();   // BGR56: a day that turned between the first drawing and now is not missed
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", read); };
  }, []);
  return today;
}
