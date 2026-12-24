// BGR52 — «بجروتي+»: who may be responsible for a task in a scope, and who the signed-in teacher is there (the server's answer). Asked for
// only where tasks are shown. `null` while it is read; a failure is said, and the tasks themselves are still shown.
import { useCallback, useEffect, useState } from "react";
import { bagrutApi, type BagrutScopeRef, type TaskStaff } from "./bagrutApi";

export type StaffAnswer = { me: string; staff: TaskStaff[] };
export function useTaskStaff(token: string, scopeRef: BagrutScopeRef, wanted = true): { answer: StaffAnswer | null; failed: boolean; retry: () => void } {
  const [read, setRead] = useState<{ ref: BagrutScopeRef; answer: StaffAnswer | null } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    bagrutApi.taskStaff(token, scopeRef).then(r => { if (live) setRead({ ref: scopeRef, answer: { me: r.me, staff: r.staff } }); }, () => { if (live) setRead({ ref: scopeRef, answer: null }); });
    return () => { live = false; };
  }, [token, scopeRef, wanted, nonce]);
  const here = read && read.ref === scopeRef ? read : null;
  return { answer: here ? here.answer : null, failed: Boolean(here && !here.answer), retry: useCallback(() => { setRead(null); setNonce(n => n + 1); }, []) };
}
