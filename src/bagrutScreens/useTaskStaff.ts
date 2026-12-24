// BGR52 — «بجروتي+»: who may be responsible for a task in a scope, and who the signed-in teacher is there (the server's answer). Asked for
// only where tasks are shown. `null` while it is read; a failure is said, and the tasks themselves are still shown.
// A retry goes through the page's second-factor dialog (`run`): the layer's factor may have run out while the page was open.
import { useCallback, useEffect, useState } from "react";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, bagrutApi, type BagrutScopeRef, type TaskStaff } from "./bagrutApi";

export type StaffAnswer = { me: string; staff: TaskStaff[] };
export type StaffRead = { answer: StaffAnswer | null; error: string; retry: () => void };
export function useTaskStaff(token: string, scopeRef: BagrutScopeRef, run: <T>(action: () => Promise<T>) => Promise<T>, wanted = true): StaffRead {
  const [read, setRead] = useState<{ ref: BagrutScopeRef; answer: StaffAnswer | null; error: string } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    bagrutApi.taskStaff(token, scopeRef).then(r => { if (live) setRead({ ref: scopeRef, answer: { me: r.me, staff: r.staff }, error: "" }); }, e => { if (live) setRead({ ref: scopeRef, answer: null, error: errorText(e, "تعذّر تحميل أسماء المسؤولين.") }); });
    return () => { live = false; };
  }, [token, scopeRef, wanted]);
  const retry = useCallback(() => {
    run(() => bagrutApi.taskStaff(token, scopeRef)).then(r => setRead({ ref: scopeRef, answer: { me: r.me, staff: r.staff }, error: "" }),
      e => { if (!(e instanceof SecondFactorCancelled)) setRead({ ref: scopeRef, answer: null, error: errorText(e, "تعذّر تحميل أسماء المسؤولين.") }); });
  }, [token, scopeRef, run]);
  const here = read && read.ref === scopeRef ? read : null;
  return { answer: here ? here.answer : null, error: here ? here.error : "", retry };
}
