import { useEffect, useState, type FormEvent } from "react";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, volunteerApi, type Project, type RosterClass, type VolunteerScopeRef } from "./volunteerApi";

/**
 * TV9 — «تطوعي+»: group projects (GET /api/volunteer-projects; design record §5.5.4).
 *   the officer             creates a project, names its supervisor (a teacher of the school, never an officer: who attests is not who
 *                           verifies), adds and removes members (a removed member stays in the history), closes it;
 *   the project supervisor  reads the project and its members (their hours are confirmed in «الساعات»).
 */
type Supervisor = { accountId: string; displayName: string };

export default function VolunteerProjects({ token, scopeRef, run }: { token: string; scopeRef: VolunteerScopeRef; run: <T>(action: () => Promise<T>) => Promise<T> }) {
  const officer = scopeRef.scope === "center";
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [roster, setRoster] = useState<RosterClass[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ projectId?: string; title: string; description: string; supervisorId: string } | null>(null);

  useEffect(() => {
    let live = true;
    const load = officer
      ? Promise.all([volunteerApi.projects(token, scopeRef.centerId), volunteerApi.roster(token, scopeRef)]).then(([r, k]) => { if (live) { setProjects(r.projects); setSupervisors(r.supervisors || []); setRoster(k.classes); } })
      : volunteerApi.project(token, scopeRef).then(r => { if (live) setProjects([r.project]); });
    load.then(() => { if (live) setError(""); }, e => { if (live) setError(errorText(e, "تعذّر تحميل المشاريع.")); });
    return () => { live = false; };
  }, [token, scopeRef, officer, nonce]);

  async function act(call: () => Promise<unknown>, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true); setError(""); setNotice("");
    try { await run(call); setNotice(done); setNonce(n => n + 1); return true; }
    catch (e) { if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر تنفيذ الإجراء.")); return false; }
    finally { setBusy(false); }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.title.trim()) { setError("اكتب اسم المشروع."); return; }
    if (!editing.supervisorId) { setError("اختر مشرف المشروع."); return; }
    const body = { title: editing.title.trim(), description: editing.description.trim(), supervisorId: editing.supervisorId };
    const id = editing.projectId;
    void act(() => (id ? volunteerApi.updateProject(token, scopeRef.centerId, { projectId: id, ...body }) : volunteerApi.createProject(token, scopeRef.centerId, body)), id ? "حُفظ المشروع." : "أُنشئ المشروع. أضف إليه الطلاب.")
      .then(ok => { if (ok) setEditing(null); });
  }

  if (error && !projects) return <div className="eb-vt-state" role="alert"><p>{error}</p><button type="button" className="eb-button" onClick={() => setNonce(n => n + 1)}>إعادة المحاولة</button></div>;
  if (!projects) return <p className="eb-muted" role="status">جارٍ التحميل...</p>;

  return (
    <section className="eb-vt-section" aria-labelledby="eb-vt-projects-title">
      <div className="eb-vt-tools">
        <h3 id="eb-vt-projects-title">{officer ? "المشاريع الجماعية" : "المشروع"}</h3>
        {officer && !editing && <button type="button" className="eb-button" onClick={() => setEditing({ title: "", description: "", supervisorId: "" })}>مشروع جديد</button>}
      </div>
      {error && <p className="eb-vt-error" role="alert">{error}</p>}
      {notice && <p className="eb-vt-done" role="status">{notice}</p>}
      {officer && editing && (
        <form className="eb-vt-page" onSubmit={save} aria-label={editing.projectId ? "تعديل المشروع" : "مشروع جديد"} noValidate>
          <div className="eb-vt-grid">
            <label className="eb-vt-field"><span>اسم المشروع</span><input type="text" maxLength={120} value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} /></label>
            <label className="eb-vt-field"><span>مشرف المشروع</span>
              <select value={editing.supervisorId} onChange={e => setEditing({ ...editing, supervisorId: e.target.value })}>
                <option value="">{supervisors.length ? "اختر المعلّم" : "لا معلّمين متاحين في المدرسة"}</option>
                {supervisors.map(t => <option key={t.accountId} value={t.accountId}>{t.displayName}</option>)}
              </select></label>
          </div>
          <label className="eb-vt-field"><span>وصف</span><textarea maxLength={500} value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} /></label>
          <p className="eb-vt-hint">المشرف يؤكد ساعات أعضاء المشروع من حسابه، وأنت تعتمدها. لذلك لا يكون مسؤول التطوع مشرفًا لمشروع.</p>
          <div className="eb-vt-actions">
            <button type="submit" className="eb-button is-primary" disabled={busy}>حفظ المشروع</button>
            <button type="button" className="eb-button is-quiet" onClick={() => setEditing(null)}>إلغاء</button>
          </div>
        </form>
      )}
      {projects.length === 0 ? <p className="eb-vt-hint">لا مشاريع بعد.</p> : (
        <ul className="eb-vt-list">
          {projects.map(pr => <ProjectCard key={pr.projectId} project={pr} officer={officer} busy={busy} roster={roster}
            onEdit={() => setEditing({ projectId: pr.projectId, title: pr.title, description: pr.description || "", supervisorId: pr.supervisorId })}
            onAdd={ids => act(() => volunteerApi.addMembers(token, scopeRef.centerId, pr.projectId, ids), "أُضيف الطلاب إلى المشروع.")}
            onRemove={id => act(() => volunteerApi.removeMember(token, scopeRef.centerId, pr.projectId, id), "أُزيل الطالب من المشروع. ساعاته المسجّلة محفوظة.")}
            onClose={() => act(() => volunteerApi.closeProject(token, scopeRef.centerId, pr.projectId), "أُغلق المشروع: ساعاته محفوظة ولا تُسجَّل فيه ساعات جديدة.")} />)}
        </ul>
      )}
    </section>
  );
}

function ProjectCard({ project, officer, busy, roster, onEdit, onAdd, onRemove, onClose }: {
  project: Project; officer: boolean; busy: boolean; roster: RosterClass[];
  onEdit: () => void; onAdd: (ids: string[]) => Promise<boolean>; onRemove: (id: string) => void; onClose: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [closing, setClosing] = useState(false);
  const current = project.members.filter(m => !m.removedAt);
  const inProject = new Set(current.map(m => m.userId));
  const active = project.status === "active";
  return (
    <li className="eb-vt-item" aria-label={"مشروع " + project.title}>
      <div className="eb-vt-item-head">
        <strong><bdi>{project.title}</bdi></strong>
        <span className={"eb-vt-badge" + (active ? " is-good" : "")}>{active ? "فعّال" : "مغلق"}</span>
      </div>
      {project.description && <p><bdi>{project.description}</bdi></p>}
      <p className="eb-vt-hint">المشرف: <bdi>{project.supervisorName || "—"}</bdi> — {current.length} طلاب</p>
      {current.length > 0 && (
        <ul>{current.map(m => (
          <li key={m.userId}><bdi>{m.studentName || "طالب"}</bdi>{m.className && <small className="eb-vt-hint"> — <bdi>{m.className}</bdi></small>}
            {officer && active && <> <button type="button" className="eb-vt-link is-danger" disabled={busy} onClick={() => onRemove(m.userId)} aria-label={"إزالة " + (m.studentName || "الطالب") + " من المشروع"}>إزالة</button></>}</li>
        ))}</ul>
      )}
      {officer && active && !adding && !closing && (
        <div className="eb-vt-actions">
          <button type="button" className="eb-button" disabled={busy} onClick={() => { setChosen(new Set()); setAdding(true); }}>إضافة طلاب</button>
          <button type="button" className="eb-button" disabled={busy} onClick={onEdit}>تعديل</button>
          <button type="button" className="eb-button is-quiet" disabled={busy} onClick={() => setClosing(true)}>إغلاق المشروع</button>
        </div>
      )}
      {closing && (
        <div className="eb-vt-tools" role="group" aria-label="تأكيد إغلاق المشروع">
          <p>بعد الإغلاق لا تُسجَّل ساعات جديدة في المشروع. الساعات المسجّلة تبقى.</p>
          <button type="button" className="eb-button" disabled={busy} onClick={() => { setClosing(false); onClose(); }}>إغلاق</button>
          <button type="button" className="eb-button is-quiet" onClick={() => setClosing(false)}>إلغاء</button>
        </div>
      )}
      {adding && (
        <form className="eb-vt-page" aria-label={"إضافة طلاب إلى " + project.title} onSubmit={e => { e.preventDefault(); if (chosen.size) void onAdd([...chosen]).then(ok => { if (ok) setAdding(false); }); }}>
          {roster.map(k => {
            const free = k.students.filter(s => !inProject.has(s.userId));
            if (!free.length) return null;
            return (
              <fieldset key={k.classId} className="eb-vt-criterion"><legend><bdi>{k.name}</bdi></legend>
                <div className="eb-vt-grid">{free.map(s => (
                  <label key={s.userId}><input type="checkbox" checked={chosen.has(s.userId)} onChange={e => setChosen(prev => { const n = new Set(prev); if (e.target.checked) n.add(s.userId); else n.delete(s.userId); return n; })} /> <bdi>{s.displayName}</bdi></label>
                ))}</div>
              </fieldset>
            );
          })}
          <div className="eb-vt-actions">
            <button type="submit" className="eb-button is-primary" disabled={busy || chosen.size === 0}>إضافة ({chosen.size})</button>
            <button type="button" className="eb-button is-quiet" onClick={() => setAdding(false)}>إلغاء</button>
          </div>
        </form>
      )}
    </li>
  );
}
