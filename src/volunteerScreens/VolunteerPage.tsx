import { useEffect, useMemo, useState } from "react";
import { errorText } from "../userFacingErrors";
import Tabs, { type TabItem } from "../ui/Tabs";
import { needsSecondFactor, notInModule, volunteerApi, type ScopeRoster, type VolunteerEntry, type VolunteerScopeRef } from "./volunteerApi";
import { SecondFactorGate } from "./VolunteerSecondFactor";
import { useSecondFactorRetry } from "./useSecondFactorRetry";
import VolunteerApplications from "./VolunteerApplications";
import VolunteerEvaluations from "./VolunteerEvaluations";
import VolunteerPlaces from "./VolunteerPlaces";
import VolunteerPolicy from "./VolunteerPolicy";
import VolunteerProjects from "./VolunteerProjects";
import VolunteerReports from "./VolunteerReports";
import VolunteerSessions from "./VolunteerSessions";
import "../ui/ui.css";
import "../ui/kit.css";
import "./volunteer.css";

/**
 * TV9 — «تطوعي+»: the teacher's page of the module («التطوع»; design record docs/enterprise-volunteer-tv-plan.md §6). What the account may
 * open is the server's answer (/api/volunteer-scope):
 *   the volunteer officer      the whole center — after the second factor (owner decision: the same teacher factor as «بجروتي+»);
 *   the homeroom teacher       each class of theirs that is in a center;
 *   the project's supervisor   each group project they supervise (no supervisor ACCOUNT exists for a PLACE: owner decision ق1).
 * Nothing here grants anything: every request is decided again on the server, and a refusal is shown as it is.
 */
type Door = VolunteerScopeRef & { id: string; label: string; needsFactor: boolean };
const doorsOf = (entries: VolunteerEntry[]): Door[] => entries.flatMap(e => [
  ...(e.officer ? [{ id: e.centerId + "|center", centerId: e.centerId, scope: "center" as const, label: e.label + " — المركز كله (مسؤول التطوع)", needsFactor: !e.officer.steppedUp }] : []),
  ...e.classes.map(c => ({ id: e.centerId + "|class|" + c.classId, centerId: e.centerId, scope: "class" as const, classId: c.classId, label: c.name + " — صفي (" + e.label + ")", needsFactor: false })),
  ...e.projects.map(p => ({ id: e.centerId + "|project|" + p.projectId, centerId: e.centerId, scope: "project" as const, projectId: p.projectId, label: p.title + " — مشروع أشرف عليه" + (p.status === "closed" ? " (مغلق)" : ""), needsFactor: false }))
]);

export default function VolunteerPage({ token }: { token: string }) {
  const [entries, setEntries] = useState<VolunteerEntry[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [entriesNonce, setEntriesNonce] = useState(0);
  const [doorId, setDoorId] = useState("");
  const [roster, setRoster] = useState<ScopeRoster | null>(null);
  const [rosterNonce, setRosterNonce] = useState(0);
  const [factorNeeded, setFactorNeeded] = useState(false);
  const [tab, setTab] = useState("");
  const { run, prompt } = useSecondFactorRetry(token);

  useEffect(() => {
    let live = true;
    volunteerApi.entries(token).then(r => { if (live) { setEntries(r.centers); setError(""); } }, e => { if (!live) return; if (notInModule(e)) setUnavailable(true); else setError(errorText(e, "تعذّر تحميل «التطوع».")); });
    return () => { live = false; };
  }, [token, entriesNonce]);

  const doors = useMemo(() => doorsOf(entries || []), [entries]);
  const door = doors.find(d => d.id === doorId) || doors[0] || null;
  const centerId = door ? door.centerId : "", scope = door ? door.scope : "center", classId = door && door.classId ? door.classId : "", projectId = door && door.projectId ? door.projectId : "";
  // The reference every request of this scope carries. Memoised by its values: the screens re-read only when the scope changes.
  const scopeRef = useMemo<VolunteerScopeRef>(() => ({ centerId, scope, ...(classId ? { classId } : {}), ...(projectId ? { projectId } : {}) }), [centerId, scope, classId, projectId]);
  const gated = Boolean(door && (door.needsFactor || factorNeeded));

  useEffect(() => {
    if (!centerId || gated) return;
    let live = true;
    volunteerApi.roster(token, scopeRef).then(r => { if (live) { setRoster(r); setError(""); } }, e => {
      if (!live) return;
      if (needsSecondFactor(e)) setFactorNeeded(true);   // the four hours ran out while the page was open
      else setError(errorText(e, "تعذّر تحميل الطلاب."));
    });
    return () => { live = false; };
  }, [token, scopeRef, centerId, gated, rosterNonce]);

  function chooseDoor(next: string) {
    if (next === doorId) return;
    setRoster(null); setTab(""); setFactorNeeded(false); setError(""); setDoorId(next);
  }

  if (unavailable || (entries && doors.length === 0)) {
    return <div className="eb-vt-state" role="status"><h2>«تطوعي+» غير مفعَّل لحسابك</h2><p>يفتحه مالك المنصة لمسؤول التطوع في المدرسة، ولمربّي صف في مركز تطوع، ولمشرف مشروع جماعي. إن كنت أحدهم فتواصل مع إدارة المنصة.</p></div>;
  }
  if (error && !roster) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => { setError(""); setEntriesNonce(n => n + 1); setRosterNonce(n => n + 1); }}>إعادة المحاولة</button></div>;
  if (!entries || !door) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;

  const picker = doors.length > 1 ? (
    <label className="eb-vt-field is-inline eb-vt-door"><span>النطاق</span>
      <select value={door.id} onChange={e => chooseDoor(e.target.value)}>{doors.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select>
    </label>
  ) : <p className="eb-vt-door"><strong><bdi>{door.label}</bdi></strong></p>;

  if (gated) {
    return <div className="eb-vt-page">{picker}<SecondFactorGate token={token} onPassed={() => { setFactorNeeded(false); setEntriesNonce(n => n + 1); setRosterNonce(n => n + 1); }} /></div>;
  }
  if (!roster) return <div className="eb-vt-page">{picker}<p className="eb-muted" role="status">جارٍ التحميل...</p></div>;

  const reports = <VolunteerReports token={token} scopeRef={scopeRef} scopeLabel={door.label} run={run} />;
  const sessions = <VolunteerSessions token={token} scopeRef={scopeRef} run={run} />;
  const evaluations = <VolunteerEvaluations token={token} scopeRef={scopeRef} />;
  const policy = <VolunteerPolicy token={token} scopeRef={scopeRef} run={run} />;
  const tabs: TabItem[] = door.scope === "center"
    ? [{ id: "sessions", label: "اعتماد الساعات", content: sessions },
       { id: "applications", label: "الطلبات والتنسيبات", content: <VolunteerApplications token={token} centerId={centerId} run={run} /> },
       { id: "places", label: "الأماكن والجهات", content: <VolunteerPlaces token={token} centerId={centerId} run={run} /> },
       { id: "projects", label: "المشاريع الجماعية", content: <VolunteerProjects token={token} scopeRef={scopeRef} run={run} /> },
       { id: "reports", label: "التقارير", content: reports },
       { id: "evaluations", label: "التقييمات", content: evaluations },
       { id: "policy", label: "السياسة والنماذج", content: policy }]
    : door.scope === "class"
      ? [{ id: "reports", label: "تقرير الصف", content: reports }, { id: "sessions", label: "ساعات الصف", content: sessions },
         { id: "evaluations", label: "التأملات والتقييمات", content: evaluations }, { id: "policy", label: "السياسة والنماذج", content: policy }]
      : [{ id: "sessions", label: "ساعات المشروع", content: sessions }, { id: "project", label: "المشروع", content: <VolunteerProjects token={token} scopeRef={scopeRef} run={run} /> },
         { id: "evaluations", label: "التقييم الذاتي", content: evaluations }];
  const selected = tabs.some(t => t.id === tab) ? tab : tabs[0].id;
  const students = roster.classes.reduce((n, c) => n + c.students.length, 0);

  return (
    <div className="eb-vt-page">
      {picker}
      <p className="eb-vt-hint">السنة الدراسية <bdi dir="ltr">{roster.center.year.label}</bdi> — {students} طالبًا في هذا النطاق.</p>
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      <Tabs label="أقسام التطوع" tabs={tabs} selectedId={selected} onSelect={setTab} />
      {prompt}
    </div>
  );
}
