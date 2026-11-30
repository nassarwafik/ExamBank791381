// DG21 «أرفق بالاستمارة» from the BOOK's diagram editor (docs/enterprise-diagram-editor-design.md §34) — the student draws in the course
// book's tool bar; this panel sends the picture to an image question of one of the student's project exam forms. It finds the projects
// with a form through the student's own project read (/api/student-project-tracker), lets the student pick one when there are several,
// then is exactly the project page's attach panel (DG8, DiagramAttachPanel): the server decides everything (the student's own form only,
// still open, the question's image count, the bytes sanitised). Shown to a STUDENT only (the book's reader passes the student session);
// a teacher reading the book and an exam page never get it. Loaded lazily by the tool bar on the first «أرفق بالاستمارة».
import { useEffect, useState, type ReactNode } from "react";
import DiagramAttachPanel from "./DiagramAttachPanel";

type FormProject = { projectCode: string; title: string; formTitle: string; state: string };
type Load = { status: "loading" } | { status: "failed" } | { status: "ready"; projects: FormProject[]; readOnly: boolean };

/** The student's projects that carry an exam form the teacher opened (the summary the project read already sends), in its order. */
export function formProjectsOf(data: unknown): FormProject[] {
  const projects = data && typeof data === "object" && Array.isArray((data as { projects?: unknown }).projects) ? (data as { projects: unknown[] }).projects : [];
  const out: FormProject[] = [];
  for (const p of projects) {
    if (!p || typeof p !== "object") continue;
    const { projectCode, title, examForm } = p as { projectCode?: unknown; title?: unknown; examForm?: { title?: unknown; state?: unknown } | null };
    if (typeof projectCode !== "string" || !/^\d{6}$/.test(projectCode) || !examForm || typeof examForm !== "object") continue;
    out.push({ projectCode, title: typeof title === "string" && title ? title : "مشروع " + projectCode, formTitle: typeof examForm.title === "string" ? examForm.title : "", state: examForm.state === "open" ? "open" : "closed" });
  }
  return out;
}

export default function BookDiagramAttach({ token, picture, title, onClose, onAttached }: {
  /** The student's session (the book reader's own). */
  token: string;
  picture: Blob;
  title: string;
  onClose: () => void;
  onAttached?: () => void;
}) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    let live = true;
    fetch("/api/student-project-tracker", { headers: { "x-student-token": token, Authorization: "Bearer " + token } })
      .then(async r => {
        if (!live) return;
        const j = r.ok ? await r.json().catch(() => null) : null;
        if (!live) return;
        if (!j || j.ok !== true) { setLoad({ status: "failed" }); return; }
        const projects = formProjectsOf(j);
        setLoad({ status: "ready", projects, readOnly: j.readOnly === true });
        if (projects.length === 1) setChosen(projects[0].projectCode);
      })
      .catch(() => { if (live) setLoad({ status: "failed" }); });
    return () => { live = false; };
  }, [token]);

  const shell = (body: ReactNode) => (
    <section className="eb-sp-attach" aria-label="أرفق صورة المخطط باستمارة مشروعك" data-testid="book-diagram-attach">
      <div className="eb-sp-attach-head">
        <h3 className="eb-sp-attach-title">أرفق صورة المخطط باستمارة مشروعك</h3>
        <button type="button" className="eb-button is-quiet is-small" onClick={onClose}>إغلاق</button>
      </div>
      {body}
    </section>
  );

  if (load.status === "loading") return shell(<p className="eb-muted" role="status">جارٍ البحث عن استمارات مشاريعك…</p>);
  if (load.status === "failed") return shell(<p className="platform-error" role="alert" data-testid="book-diagram-attach-failed">تعذّر تحميل مشاريعك الآن. جرّب مرة أخرى بعد قليل.</p>);
  if (load.readOnly) return shell(<p className="platform-warning" data-testid="book-diagram-attach-none">صفّك مؤرشف: الاستمارات للعرض فقط.</p>);
  if (!load.projects.length) return shell(<p className="platform-warning" data-testid="book-diagram-attach-none">لا استمارة مشروع لك الآن: لم يفتح معلمك استمارة لمشاريع صفّك بعد. احفظ المخطط صورة أو في ملف، وأرفقه لاحقًا.</p>);

  // several projects with a form: the student picks one, then the project page's own attach panel
  const picker = load.projects.length > 1 && (
    <div className="eb-sp-attach-body" role="group" aria-label="اختر المشروع" data-testid="book-diagram-attach-projects">
      <p className="eb-muted">لأي مشروع تُرفق المخطط؟</p>
      {load.projects.map(p => (
        <button key={p.projectCode} type="button" className={"eb-button is-small" + (p.projectCode === chosen ? " is-primary" : "")} aria-pressed={p.projectCode === chosen}
          onClick={() => setChosen(p.projectCode)} data-testid={"book-diagram-attach-project-" + p.projectCode}>{p.title}</button>
      ))}
    </div>
  );
  if (!chosen) return shell(picker);
  return (
    <>
      {picker && shell(picker)}
      <DiagramAttachPanel key={chosen} token={token} projectCode={chosen} picture={picture} title={title} onClose={onClose} onAttached={onAttached} />
    </>
  );
}
