import { useCallback, useEffect, useState } from "react";
import { volunteerOfAnswer, type StudentVolunteer } from "./studentVolunteerView";

// TV6 — «تطوعي»: the ONE read of the student's own volunteering (GET /api/student-volunteer) and its actions (POST …/<action>). The
// request names nothing but the session: the server decides who the student is, whether the home class is in a center, and every
// number. PRESENTATION ONLY: the tab appears when the server answered with a center; every action is decided again by the server.
export type VolunteerActionResult = { ok: boolean; status: number; json: Record<string, unknown> | null; error: string; code: string };
export type StudentVolunteerState = {
  /** The volunteering of the CURRENT session, or null: no center, not read yet, or the read failed. */
  data: StudentVolunteer | null;
  /** true: the student has a center (the tab is offered); false: the server said none (or refused); null: not answered yet. */
  available: boolean | null;
  /** The last re-read failed: what is shown is the last one read. */
  stale: boolean;
  reload: () => void;
  /** One action; a success reads the volunteering again. */
  act: (action: string, body: Record<string, unknown>) => Promise<VolunteerActionResult>;
};

const headers = (token: string) => ({ "Content-Type": "application/json", "x-student-token": token, Authorization: "Bearer " + token });
const FAILED = "تعذّر الاتصال الآن. تحقّق من الإنترنت وحاول مجددًا.";

export function useStudentVolunteer(token: string): StudentVolunteerState {
  const [load, setLoad] = useState<{ token: string; data: StudentVolunteer | null; available: boolean | null; stale: boolean } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let data: StudentVolunteer | null | undefined;
      try {
        const r = await fetch("/api/student-volunteer", { headers: headers(token) });
        data = r.ok ? volunteerOfAnswer(await r.json()) : r.status === 404 || r.status === 401 || r.status === 403 ? null : undefined;
      } catch { data = undefined; }
      if (cancelled) return;
      // A failed read never erases what this session already read, and never invents a center.
      setLoad(prev => {
        const mine = prev && prev.token === token ? prev : null;
        if (data === undefined) return { token, data: mine ? mine.data : null, available: mine ? mine.available : false, stale: Boolean(mine && mine.data) };
        return { token, data, available: Boolean(data), stale: false };
      });
    })();
    return () => { cancelled = true; };
  }, [token, nonce]);
  const reload = useCallback(() => setNonce(n => n + 1), []);
  const act = useCallback(async (action: string, body: Record<string, unknown>): Promise<VolunteerActionResult> => {
    let status = 0, json: Record<string, unknown> | null = null;
    try {
      const r = await fetch("/api/student-volunteer/" + action, { method: "POST", headers: headers(token), body: JSON.stringify(body) });
      status = r.status;
      try { json = (await r.json()) as Record<string, unknown>; } catch { json = null; }
    } catch { return { ok: false, status: 0, json: null, error: FAILED, code: "" }; }
    const ok = status >= 200 && status < 300 && Boolean(json && json.ok === true);
    if (ok) setNonce(n => n + 1);
    const error = ok ? "" : json && typeof json.error === "string" ? json.error : FAILED;
    return { ok, status, json, error, code: json && typeof json.code === "string" ? json.code : "" };
  }, [token]);
  const mine = load && load.token === token ? load : null;
  return { data: mine ? mine.data : null, available: mine ? mine.available : null, stale: mine ? mine.stale : false, reload, act };
}
