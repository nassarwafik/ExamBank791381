// BGR5 — «بجروتي+»: whether the signed-in teacher has anything in the module — a layer to coordinate or a homeroom class (the server's
// answer: GET /api/bagrut-scope). The teacher shell shows «بجروتي+» only then. PRESENTATION ONLY: the page and every route decide
// access again. One quiet request per teacher session; any refusal or failure means «not shown», never an error on screen.
// This file ships in the app's first bundle, so it imports nothing of the module.
import { useCallback, useEffect, useState } from "react";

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

// BGR52 (§64) — the number on the «بجروتي+» button: the teacher's own due tasks, the students' open review requests (BGR57) and the exams of the next days (GET /api/bagrut-tasks).
// Numbers only: the server names nobody in this answer. A failure keeps the last answer of this session, and never shows an error.
export type BagrutNumbers = { due: number; reviews?: number; exams: number };
export type BagrutAlerts = BagrutNumbers & { days: number; scopes: ({ cohortId: string; scope: string; classId?: string } & BagrutNumbers)[] };
/** The one number of the button. */
export const alertsTotal = (a: BagrutNumbers): number => a.due + (a.reviews || 0) + a.exams;
const num = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);
const plural = (n: number, one: string, two: string, few: string, many: string): string => (n === 1 ? one : n === 2 ? two : n + " " + (n % 100 >= 3 && n % 100 <= 10 ? few : many));
/** «3 مهام حان موعدها، وطلب مراجعة واحد، وامتحان واحد خلال 7 أيام»; "" when there is nothing. */
export function alertsText(a: BagrutNumbers, days: number): string {
  return [a.due > 0 ? plural(a.due, "مهمة واحدة", "مهمتان", "مهام", "مهمة") + (a.due === 2 ? " حان موعدهما" : " حان موعدها") : "",
    a.reviews ? plural(a.reviews, "طلب مراجعة واحد", "طلبا مراجعة", "طلبات مراجعة", "طلب مراجعة") : "",
    a.exams > 0 ? plural(a.exams, "امتحان واحد", "امتحانان", "امتحانات", "امتحانًا") + " خلال " + days + " أيام" : ""].filter(Boolean).join("، و");
}
/** The number is asked for again after this long, while the page is looked at or when it is shown again. */
export const ALERTS_STALE_MS = 30 * 60_000;

export function useBagrutAlerts(token: string, enabled: boolean): { alerts: BagrutAlerts | null; refresh: () => void } {
  const [answer, setAnswer] = useState<{ token: string; alerts: BagrutAlerts } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!enabled || !token) return;
    let live = true;
    const asked = Date.now();
    fetch("/api/bagrut-tasks", { headers: { "x-builder-token": token, Authorization: "Bearer " + token } })
      .then(r => (r.ok ? r.json() : null))
      .then((j: Partial<BagrutAlerts> | null) => { if (live && j && Array.isArray(j.scopes)) setAnswer({ token, alerts: { due: num(j.due), reviews: num(j.reviews), exams: num(j.exams), days: num(j.days), scopes: j.scopes } }); })
      .catch(() => undefined);
    const again = () => { if (document.visibilityState === "visible" && Date.now() - asked > ALERTS_STALE_MS) setNonce(n => n + 1); };
    document.addEventListener("visibilitychange", again);
    const timer = setInterval(again, 60_000);
    return () => { live = false; clearInterval(timer); document.removeEventListener("visibilitychange", again); };
  }, [token, enabled, nonce]);
  const refresh = useCallback(() => setNonce(n => n + 1), []);
  return { alerts: enabled && token && answer && answer.token === token ? answer.alerts : null, refresh };
}
