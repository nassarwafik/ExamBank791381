// BGR5 — «بجروتي+»: whether the signed-in teacher has anything in the module — a layer to coordinate or a homeroom class (the server's
// answer: GET /api/bagrut-scope). The teacher shell shows «بجروتي+» only then. PRESENTATION ONLY: the page and every route decide
// access again. One quiet request per teacher session; any refusal or failure means «not shown», never an error on screen.
// This file ships in the app's first bundle, so it imports nothing of the module.
import { useEffect, useState } from "react";

export function useBagrutEntry(token: string, enabled: boolean): boolean {
  // The answer is kept WITH the token it was given for: another session (or none) never inherits it.
  const [answer, setAnswer] = useState<{ token: string; shown: boolean } | null>(null);
  useEffect(() => {
    if (!enabled || !token) return;
    let live = true;
    fetch("/api/bagrut-scope", { headers: { "x-builder-token": token, Authorization: "Bearer " + token } })
      .then(r => (r.ok ? r.json() : null))
      .then((j: { cohorts?: unknown } | null) => { if (live) setAnswer({ token, shown: Boolean(j && Array.isArray(j.cohorts) && j.cohorts.length > 0) }); })
      .catch(() => { if (live) setAnswer({ token, shown: false }); });
    return () => { live = false; };
  }, [token, enabled]);
  return Boolean(enabled && token && answer && answer.token === token && answer.shown);
}
