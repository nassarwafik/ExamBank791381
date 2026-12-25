import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorText } from "../userFacingErrors";
import Tabs, { type TabItem } from "../ui/Tabs";
import { useConfirm } from "../ui/useConfirm";
import { compileRuleSet, type CompiledRules } from "../bagrut/engine";
import { bagrutApi, needsSecondFactor, notInModule, type BagrutEntry, type BagrutRoster, type BagrutRulesView, type BagrutScopeRef } from "./bagrutApi";
import BagrutChanges from "./BagrutChanges";
import BagrutClassTable from "./BagrutClassTable";
import BagrutDashboard from "./BagrutDashboard";
import { NO_FILTER, type DashboardFilter } from "./bagrutDashboardView";
import BagrutImport from "./BagrutImport";
import BagrutNoBuild from "./BagrutNoBuild";
import { OpenLists } from "./openLists";
import BagrutReports from "./BagrutReports";
import BagrutRules from "./BagrutRules";
import { SecondFactorGate } from "./BagrutSecondFactor";
import BagrutStudentCard from "./BagrutStudentCard";
import BagrutSubjectSheet from "./BagrutSubjectSheet";
import BagrutSummary from "./BagrutSummary";
import BagrutTasks, { type TaskFilter } from "./BagrutTasks";
import { alertsText, type BagrutAlerts } from "./bagrutEntry";
import BagrutWarnings from "./BagrutWarnings";
import { NO_WARNING_FILTER, type WarningFilter } from "./bagrutWarnings";
import type { StudentTwice } from "./BagrutBuildMissing";
import type { Drafts } from "./bagrutView";
import { clearBagrutRoute, readBagrutRoute, writeBagrutRoute, type BagrutRoute } from "./bagrutRoute";
import { ONCE_SHOWN_LEAVE } from "./onceShown";
import { lazyWithRetry } from "../lazyWithRetry";
import "../ui/ui.css";
import "../ui/kit.css";
import { changedSince, readSeen, revsOf, seenKey, writeSeen } from "./bagrutSeen";
import "./bagrut.css";

/**
 * BGR5 — «بجروتي+»: the teacher's page of the module (design record §8, §19): the layer coordinator's layer and the homeroom teacher's
 * class, on the same components. What the account may open is the server's answer (/api/bagrut-scope): a layer for its coordinator —
 * after the second factor — and each homeroom class for the teacher who owns it. Nothing here grants anything: every request is
 * decided again on the server, and a refusal is shown as it is.
 *
 *   the coordinator        لوحة الطبقة · المهام والمواعيد (BGR52) · الإنذار المبكر (BGR49) · الصفوف والعلامات · التقارير · آخر التغييرات · القواعد والمواعيد · الاستيراد من Excel
 *                          and «بناء الطبقة» (BGR44, BagrutBuild.tsx, its own lazy chunk), or why he cannot build yet (BGR61)
 *   the homeroom teacher   جدول الصف · متابعة الصف · المهام والمواعيد · الإنذار المبكر · تقارير الصف · آخر التغييرات · القواعد والمواعيد (قراءة)
 *   the principal (BGR35)  ملخّص الطبقة — counts only, after his second factor; no student, no grade, no tab (BagrutSummary.tsx)
 *   a subject teacher (BGR36) علامات موادي — his subjects' grades of every student, after his second factor (BagrutSubjectSheet.tsx)
 * (BGR7: «التقارير» — the report, its print and its Excel file, the students' own cards for print; BagrutReports.tsx.)
 *
 * The records are read once per scope and again after every save; results come from the server, and the tables compute what they
 * show with the SAME engine (src/bagrut/engine) from the cohort's active rule set.
 */
const BagrutBuild = lazy(lazyWithRetry(() => import("./BagrutBuild"), "bagrut-build"));
type Door = BagrutScopeRef & { id: string; label: string; needsFactor: boolean; archived: boolean; build?: boolean; missing?: { id: string; label: string }[] };
const doorsOf = (entries: BagrutEntry[]): Door[] => entries.flatMap(e => [
  ...(e.layer ? [{ id: e.cohortId + "|layer", cohortId: e.cohortId, scope: "layer" as const, label: e.label + " — الطبقة كلها" + (e.archived ? " (مؤرشفة)" : ""), needsFactor: !e.layer.steppedUp, archived: Boolean(e.archived), missing: e.layer.missing, build: e.layer.build === true }] : []),
  ...(e.principal ? [{ id: e.cohortId + "|summary", cohortId: e.cohortId, scope: "principal" as const, label: e.label + " — ملخّص الطبقة (أعداد فقط)" + (e.archived ? " (مؤرشفة)" : ""), needsFactor: !e.principal.steppedUp, archived: Boolean(e.archived) }] : []),
  ...(e.subjects ? [{ id: e.cohortId + "|subject", cohortId: e.cohortId, scope: "subject" as const, label: e.label + " — علامات موادي" + (e.archived ? " (مؤرشفة)" : ""), needsFactor: !e.subjects.steppedUp, archived: Boolean(e.archived) }] : []),
  ...e.homerooms.map(h => ({ id: e.cohortId + "|" + h.classId, cohortId: e.cohortId, scope: "homeroom" as const, classId: h.classId, label: h.name + " — صفي التربوي (" + e.label + ")" + (e.archived ? " (مؤرشفة)" : ""), needsFactor: false, archived: Boolean(e.archived) }))
]);

/** The door a route names (`cohortId|layer` or `cohortId|classId`), or "" — only ever matched against the doors the server listed. */
const routeDoor = (r: BagrutRoute | null) => (r && !("module" in r) ? r.cohortId + "|" + (r.scope === "layer" ? "layer" : r.scope === "principal" ? "summary" : r.scope === "subject" ? "subject" : r.classId || "") : "");
const routeTab = (r: BagrutRoute | null) => (r && !("module" in r) && r.tab ? r.tab : "");
const routeStudent = (r: BagrutRoute | null) => (r && !("module" in r) && r.studentId ? r.studentId : "");

export default function BagrutPage({ token, onSecretsPending, alerts = null, onTasksChanged }: {
  token: string; onSecretsPending?: (pending: boolean) => void; alerts?: BagrutAlerts | null; onTasksChanged?: () => void;
}) {
  // BGR26 (§40): where the URL says to open — read once. It names a door, a tab and a card; the server's answers decide each.
  const [initialRoute] = useState(() => readBagrutRoute());
  const [entries, setEntries] = useState<BagrutEntry[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [entriesNonce, setEntriesNonce] = useState(0);
  const [doorId, setDoorId] = useState("");
  const [roster, setRoster] = useState<BagrutRoster | null>(null);
  const [rules, setRules] = useState<BagrutRulesView | null>(null);
  const [dataNonce, setDataNonce] = useState(0);
  const [factorNeeded, setFactorNeeded] = useState(false);
  const [tab, setTab] = useState(() => routeTab(initialRoute));
  const [cardStudent, setCardStudent] = useState(() => routeStudent(initialRoute));
  const [shown, setShown] = useState<DashboardFilter>(NO_FILTER);   // BGR47: what the dashboard shows, kept while a card is open
  const openLists = useMemo(() => ({ doorId, names: new Set<string>() }).names, [doorId]);   // BGR56: … and the long lists that were opened, in this scope
  const [warned, setWarned] = useState<WarningFilter>(NO_WARNING_FILTER);   // BGR49: … and what the early warning shows
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("mine");   // BGR52: … and whose tasks are listed
  const [drafts, setDrafts] = useState<Drafts>({});
  // BGR33 (§47): the students whose records moved since this device last showed the scope — counted once per visit of a scope.
  const [fresh, setFresh] = useState<{ scopeKey: string; students: string[] } | null>(null);
  const counted = useRef("");
  const { confirm, confirmDialog } = useConfirm();
  // BGR23 (§37): grades typed and not saved are not lost silently — closing or reloading the tab asks first (the browser's own question).
  const unsaved = Object.keys(drafts).length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  useEffect(() => {
    let live = true;
    bagrutApi.entries(token).then(r => { if (live) { setEntries(r.cohorts); setError(""); } }, e => { if (!live) return; if (notInModule(e)) setUnavailable(true); else setError(errorText(e, "تعذّر تحميل «بجروتي+».")); });
    return () => { live = false; };
  }, [token, entriesNonce]);

  const doors = useMemo(() => doorsOf(entries || []), [entries]);
  const door = doors.find(d => d.id === doorId) || (doorId ? null : doors.find(d => d.id === routeDoor(initialRoute))) || doors[0] || null;
  // The reference every request of this scope carries. Memoised by its values: the screens re-read only when the scope changes.
  const cohortId = door ? door.cohortId : "", scope = door ? door.scope : "layer", classId = door && door.classId ? door.classId : "";
  const scopeRef = useMemo<BagrutScopeRef>(() => ({ cohortId, scope, ...(classId ? { classId } : {}) }), [cohortId, scope, classId]);
  const gated = Boolean(door && (door.needsFactor || factorNeeded));

  /** BGR33: the first reading of a scope in this visit is compared with what the device saw last; every reading is then remembered. */
  const noteSeen = useCallback((r: BagrutRoster) => {
    const now = revsOf(r.homerooms), key = seenKey(scopeRef);
    if (counted.current !== key) {
      counted.current = key;
      const before = readSeen(scopeRef);
      setFresh(before ? { scopeKey: key, students: changedSince(before, now) } : null);
    }
    writeSeen(scopeRef, now);
  }, [scopeRef]);

  // Who waits for the next reading of the scope (a table that has just saved): told when it arrived — or failed, or is not asked.
  const waiting = useRef<Array<() => void>>([]);
  useEffect(() => {
    const arrived = () => { const told = waiting.current; waiting.current = []; told.forEach(tell => tell()); };
    if (!cohortId || gated || scope === "principal" || scope === "subject") { arrived(); return; }   // BGR35/36: their own screens read their own answers
    let live = true;
    Promise.all([bagrutApi.roster(token, scopeRef), bagrutApi.rules(token, scopeRef)]).then(([r, v]) => { if (live) { noteSeen(r); setRoster(r); setRules(v); setError(""); arrived(); } }, e => {
      if (!live) return;
      if (needsSecondFactor(e)) setFactorNeeded(true);   // the four hours ran out while the page was open
      else setError(errorText(e, "تعذّر تحميل سجلات الطلاب."));
      arrived();
    });
    return () => { live = false; };
  }, [token, scopeRef, cohortId, scope, gated, dataNonce, noteSeen]);

  const compiled = useMemo<CompiledRules | null>(() => {
    if (!rules || !rules.active) return null;
    try { return compileRuleSet(rules.active.rules); } catch { return null; }
  }, [rules]);
  /** Reads the scope again; resolves when that reading arrived (or failed). A reading replaced by a newer one resolves with the newer. */
  const reload = useCallback(() => new Promise<void>(resolve => { waiting.current.push(resolve); setDataNonce(n => n + 1); }), []);
  // BGR44/BGR45: passwords, a link or a code of «بناء الطبقة» are shown once — leaving them, or the request that will show them, asks first.
  const secretsShown = useRef(false);
  const noteSecrets = useCallback((shown: boolean) => { secretsShown.current = shown; onSecretsPending?.(shown); }, [onSecretsPending]);
  const place = useRef<Parameters<typeof writeBagrutRoute>[0] | null>(null);
  const shownCard = useRef(cardStudent);
  const pushedCard = useRef(false);   // the card's entry is ours: closing it is the browser's Back, so no duplicate entry is left
  const openStudent = useCallback((studentId: string) => setCardStudent(studentId), []);
  const factorRanOut = useCallback(() => setFactorNeeded(true), []);
  const closeCard = useCallback(() => {
    if (pushedCard.current) { pushedCard.current = false; try { history.back(); return; } catch { /* no history: close it here */ } }
    setCardStudent("");
  }, []);

  // BGR26: the URL follows the page — the scope and the tab replace the current entry; opening a card is a new entry, so Back closes
  // it. Back and Forward are read back into the page (the tab and the card; the scope is changed only from the picker).
  useEffect(() => {
    if (!door) return;
    const opened = cardStudent !== "" && cardStudent !== shownCard.current;
    shownCard.current = cardStudent;
    pushedCard.current = opened || (pushedCard.current && cardStudent !== "");
    place.current = { cohortId: door.cohortId, scope: door.scope, classId: door.classId, tab: tab || undefined, studentId: cardStudent || undefined };
    writeBagrutRoute(place.current, opened ? "push" : "replace");
  }, [door, tab, cardStudent]);
  useEffect(() => {
    const back = () => {
      const r = readBagrutRoute();
      if (!r) return;
      const go = () => { shownCard.current = routeStudent(r); pushedCard.current = false; setTab(routeTab(r)); setCardStudent(routeStudent(r)); };
      if (!secretsShown.current) { go(); return; }
      if (place.current) writeBagrutRoute(place.current, "push");   // BGR45: the browser already moved — the URL comes back to what is on screen
      void confirm(ONCE_SHOWN_LEAVE).then(ok => { if (ok) go(); });
    };
    window.addEventListener("popstate", back);
    return () => { window.removeEventListener("popstate", back); clearBagrutRoute(); };
  }, [confirm]);

  const leaveSecrets = () => confirm(ONCE_SHOWN_LEAVE);
  async function selectTab(t: string) {
    if (secretsShown.current && (t === selected || !(await leaveSecrets()))) return;   // nothing shown: the tab changes at once
    setTab(t);
    if (t === "changes") setFresh(null);
  }
  async function chooseDoor(next: string) {
    if (next === doorId || (secretsShown.current && !(await leaveSecrets()))) return;
    if (Object.keys(drafts).length && !(await confirm({ title: "علامات غير محفوظة", message: "في الجدول علامات كتبتها ولم تحفظها. الانتقال يتجاهلها.", confirmLabel: "انتقال وتجاهلها", cancelLabel: "البقاء" }))) return;
    setDrafts({}); setShown(NO_FILTER); setWarned(NO_WARNING_FILTER); setTaskFilter("mine"); setRoster(null); setRules(null); setCardStudent(""); setTab(""); setFactorNeeded(false); setDoorId(next);
  }

  if (unavailable || (entries && doors.length === 0)) {
    return <div className="eb-bg-state" role="status"><h2>«بجروتي+» غير مفعَّل لحسابك</h2><p>يفتحه مالك المنصة لمركّز الطبقة ولمربّي الصف التربوي ولمدير الطبقة ولمعلّم المادة. إن كنت أحدهم فتواصل مع إدارة المنصة.</p></div>;
  }
  if (error && !roster) return <div className="eb-bg-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => { setError(""); setEntriesNonce(n => n + 1); void reload(); }}>إعادة المحاولة</button></div>;
  if (!entries || !door) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;

  // BGR52: the numbers of the «بجروتي+» button, said where they belong — beside the scope in the list, and on its tab.
  const alertsOf = (d: Door) => (alerts?.scopes || []).find(s => s.cohortId === d.cohortId && s.scope === d.scope && (s.classId || "") === (d.classId || "")) || null;
  const doorText = (d: Door) => { const a = alertsOf(d), said = a ? alertsText(a, alerts!.days) : ""; return d.label + (said ? " — " + said : ""); };
  // The scope is the page's own heading: the sections under it are third-level headings.
  const picker = doors.length > 1 ? (
    <><h2 className="eb-visually-hidden"><bdi>{door.label}</bdi></h2><label className="eb-bg-field is-inline eb-bg-door"><span>النطاق</span>
      <select value={door.id} onChange={e => void chooseDoor(e.target.value)}>{doors.map(d => <option key={d.id} value={d.id}>{doorText(d)}</option>)}</select>
    </label></>
  ) : <h2 className="eb-bg-door"><bdi>{door.label}</bdi></h2>;

  if (gated) {
    return <div className="eb-bg-page">{picker}<SecondFactorGate token={token} onPassed={() => { setFactorNeeded(false); setEntriesNonce(n => n + 1); void reload(); }} />{confirmDialog}</div>;
  }
  if (door.scope === "principal") {
    return (
      <div className="eb-bg-page">
        {picker}
        {door.archived && <p className="eb-bg-warning" role="status">هذه الطبقة مؤرشفة.</p>}
        <BagrutSummary key={door.cohortId} token={token} cohortId={door.cohortId} archived={door.archived} onFactorNeeded={factorRanOut} />
        {confirmDialog}
      </div>
    );
  }
  if (door.scope === "subject") {
    return (
      <div className="eb-bg-page">
        {picker}
        {door.archived && <p className="eb-bg-warning" role="status">هذه الطبقة مؤرشفة: لا تُحفظ فيها علامات.</p>}
        <BagrutSubjectSheet key={door.cohortId} token={token} cohortId={door.cohortId} archived={door.archived} onFactorNeeded={factorRanOut} />
        {confirmDialog}
      </div>
    );
  }
  if (!roster || !rules) return <div className="eb-bg-page">{picker}<p className="eb-muted" role="status">جارٍ التحميل...</p>{confirmDialog}</div>;

  const layer = door.scope === "layer";
  const saidHere = alertsOf(door), alertLine = saidHere ? alertsText(saidHere, alerts!.days) : "";
  const cardClasses = roster.homerooms.filter(h => h.students.some(s => s.userId === cardStudent)).map(h => h.classId);
  // BGR52: a task or an exam's day changed — the number on the button is asked for again.
  const tasksSaved = async () => { await reload(); onTasksChanged?.(); };
  // BGR45: the classes whose students take no subject yet («ما ينقص الطبقة»).
  const withoutSubjects = roster.homerooms.filter(h => h.students.length > 0 && h.students.every(s => s.record.plan.subjects.length === 0)).map(h => h.classId);
  // … and the students counted in two of its classes (an account that joined one, whose own class came in later).
  const classesOf = new Map<string, StudentTwice>();
  for (const h of roster.homerooms) for (const s of h.students) { const seen = classesOf.get(s.userId) || { name: s.displayName, classes: [] }; seen.classes.push({ classId: h.classId, name: h.name }); classesOf.set(s.userId, seen); }
  const twice = [...classesOf.values()].filter(x => x.classes.length > 1);
  const table = <BagrutClassTable token={token} scopeRef={scopeRef} compiled={compiled} homerooms={roster.homerooms} drafts={drafts} onDrafts={setDrafts} onSaved={reload} onOpenStudent={openStudent} />;
  const dashboard = <BagrutDashboard compiled={compiled} homerooms={roster.homerooms} onOpenStudent={openStudent} filter={shown} onFilter={setShown} />;
  const warnings: TabItem = { id: "warnings", label: "الإنذار المبكر", content: <BagrutWarnings compiled={compiled} homerooms={roster.homerooms} sessions={rules.settings.sessions} filter={warned} onFilter={setWarned} onOpenStudent={openStudent} /> };
  const tasks: TabItem = { id: "tasks", label: "المهام والمواعيد", content: <BagrutTasks token={token} scopeRef={scopeRef} homerooms={roster.homerooms} archived={door.archived} filter={taskFilter} onFilter={setTaskFilter} onOpenStudent={openStudent} onSaved={tasksSaved} onAnswered={onTasksChanged} /> };
  const changes = <BagrutChanges token={token} scopeRef={scopeRef} compiled={compiled} homerooms={roster.homerooms} canRevert={layer} onChanged={reload} onOpenStudent={openStudent} />;
  const reports = <BagrutReports token={token} scopeRef={scopeRef} scopeLabel={door.label} classes={roster.homerooms.map(h => ({ classId: h.classId, name: h.name }))} onOpenStudent={openStudent} archived={door.archived} />;
  const rulesTab = <BagrutRules token={token} scopeRef={scopeRef} view={rules} canManage={layer} onChanged={tasksSaved} />;
  // BGR61 (§68): the tab is there for every coordinator of an active layer; when he cannot build, it says why and who opens it.
  const missing = door.missing || [], lacksBuild = missing.find(m => m.id === "bagrut.rules.manage")?.label || "", noBuild = !door.build || lacksBuild !== "";
  const tabs: TabItem[] = layer
    ? [{ id: "dashboard", label: "لوحة الطبقة", content: dashboard }, tasks, warnings, { id: "table", label: "الصفوف والعلامات", content: table }, { id: "reports", label: "التقارير", content: reports }, { id: "changes", label: "آخر التغييرات", content: changes },
       { id: "rules", label: "القواعد والمواعيد", content: rulesTab }, { id: "import", label: "الاستيراد من Excel", content: <BagrutImport token={token} cohortId={door.cohortId} compiled={compiled} onChanged={reload} /> },
       ...(door.archived ? [] : [{ id: "build", label: "بناء الطبقة", content: noBuild ? <BagrutNoBuild switchedOff={!door.build} missing={lacksBuild} /> : <Suspense fallback={<p className="eb-muted" role="status">جارٍ التحميل...</p>}><BagrutBuild key={door.cohortId} token={token} cohortId={door.cohortId} withoutSubjects={withoutSubjects} twice={twice} onChanged={here => { if (here) setTab("build"); void reload(); }} onOpenTab={t => void selectTab(t)} onSecrets={noteSecrets} /></Suspense> }])]
    : [{ id: "table", label: "جدول الصف", content: table }, { id: "dashboard", label: "متابعة الصف", content: dashboard }, tasks, warnings, { id: "reports", label: "تقارير الصف", content: reports }, { id: "changes", label: "آخر التغييرات", content: changes }, { id: "rules", label: "القواعد والمواعيد", content: rulesTab }];
  const selected = tabs.some(t => t.id === tab) ? tab : layer && !door.archived && roster.homerooms.length === 0 ? "build" : tabs[0].id;   // BGR44: an empty layer opens on its building

  return (
    <div className="eb-bg-page">
      {picker}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {fresh && fresh.scopeKey === seenKey(scopeRef) && fresh.students.length > 0 && !cardStudent && (
        <p className="eb-bg-fresh">
          منذ زيارتك السابقة على هذا الجهاز تغيّر سجل {fresh.students.length === 1 ? "طالب واحد" : <><bdi>{fresh.students.length}</bdi> طلاب</>}.{" "}
          <button type="button" className="eb-bg-link" onClick={() => void selectTab("changes")}>عرض آخر التغييرات</button>{" "}
          <button type="button" className="eb-bg-link" onClick={() => setFresh(null)}>إخفاء</button>
        </p>
      )}
      {alertLine && !cardStudent && selected !== "tasks" && <p className="eb-bg-fresh">{alertLine}. <button type="button" className="eb-bg-link" onClick={() => void selectTab("tasks")}>عرض المهام والمواعيد</button></p>}
      {layer && missing.length > 0 && <p className="eb-bg-warning" role="status">تنقص حسابك صلاحيات: {missing.map((m, i) => <span key={m.id}>{i > 0 && "، "}«<bdi>{m.label}</bdi>»</span>)}. يضيفها مالك المنصة في صفحتك عنده، من تبويب «الصلاحيات»، ثم أعد تحميل الصفحة.</p>}
      {door.archived && <p className="eb-bg-warning" role="status">هذه الطبقة مؤرشفة: تُقرأ فقط، ولا يُحفظ فيها أي تغيير.</p>}
      <OpenLists.Provider value={openLists}>
      {cardStudent
        ? <BagrutStudentCard key={cardStudent} token={token} scopeRef={scopeRef} compiled={compiled} studentId={cardStudent} classIds={cardClasses} sessions={rules.settings.sessions} canDelete={layer} onBack={closeCard} onChanged={reload} onTasksChanged={onTasksChanged} />
        : <Tabs label="أقسام بجروتي+" tabs={tabs} selectedId={selected} onSelect={t => void selectTab(t)} />}
      </OpenLists.Provider>
      {confirmDialog}
    </div>
  );
}
