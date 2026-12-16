import EmptyState from "../ui/EmptyState";
import StatusBadge from "../ui/StatusBadge";
import { IconChevronBack } from "../icons";
import type { ProjectMeta } from "./types";
import { projectLook } from "./projectLook";
import ProjectIcon from "./projectIcons";
import "../projects-pro.css";
import "./projects-cards.css";

type Props = {
  /** The registry catalog already loaded by App at teacher boot (one read); the hub never re-fetches it. */
  projects: ProjectMeta[];
  status: "loading" | "ready" | "error";
  /** Ready-for-review counts per project from the existing global projects-summary read. */
  readyByProject: Record<string, number>;
  /** Phase P6 — stages the students marked as done that wait for the teacher's confirmation, per project (same read). */
  selfReportedByProject?: Record<string, number>;
  onRetry?: () => void;
  onOpenProject: (projectCode: string) => void;
};

// Landing page for "المشاريع": one card per registered project. The shell owns the page title, so the hub
// starts directly with content (no hero / eyebrow).
export default function ProjectHub({ projects, status, readyByProject, selfReportedByProject = {}, onRetry, onOpenProject }: Props) {
  if (status === "error") {
    return (
      <section className="eb-projects-hub" aria-label="المشاريع">
        <div className="platform-error assignment-inline-message" role="alert">
          تعذر تحميل قائمة المشاريع.{" "}
          {onRetry && <button type="button" className="eb-button is-small" onClick={onRetry}>إعادة المحاولة</button>}
        </div>
      </section>
    );
  }
  if (status === "loading" && !projects.length) {
    return <section className="eb-projects-hub" aria-label="المشاريع"><p className="eb-muted" role="status">جارٍ تحميل المشاريع...</p></section>;
  }
  if (!projects.length) {
    return <section className="eb-projects-hub" aria-label="المشاريع"><EmptyState title="لا توجد مشاريع مسجّلة." description="تظهر المشاريع هنا تلقائيًا عند إضافتها إلى سجل المشاريع." /></section>;
  }
  return (
    <section className="eb-projects-hub" aria-label="المشاريع">
      <ul className="eb-project-cards">
        {projects.map(p => {
          const ready = Number(readyByProject[p.projectCode]) || 0;
          const self = Number(selfReportedByProject[p.projectCode]) || 0;
          // PC1 — the card's look (tone, topic icon) comes from a static table keyed by the project code; the content is unchanged.
          const look = projectLook(p.projectCode);
          const waiting = ready > 0 || self > 0;
          return (
            <li key={p.projectCode} className={"eb-project-card eb-pc-hub" + (waiting ? " is-waiting" : "")} data-tone={look.tone}>
              <div className="eb-pc-band" aria-hidden="true" />
              <div className="eb-project-card-head">
                <span className="eb-project-card-icon eb-pc-cover" aria-hidden="true"><ProjectIcon icon={look.icon} size={34} /></span>
                <p className="eb-project-card-meta eb-pc-code">الرمز {p.projectCode}</p>
              </div>
              <div className="eb-project-card-text">
                <h2 className="eb-project-card-title">{p.title}</h2>
                {look.topic && <p className="eb-pc-topic">{look.topic}</p>}
              </div>
              <ul className="eb-project-card-tracks" aria-label={"مسارات " + p.title}>
                {p.tracks.map(t => <li key={t.trackId}><StatusBadge tone="neutral">{t.title}</StatusBadge></li>)}
              </ul>
              <div className="eb-project-card-foot">
                <span className="eb-project-card-attention">
                  {ready > 0
                    ? <StatusBadge tone="info">{ready} مراحل بانتظار الفحص</StatusBadge>
                    : <span className="eb-muted eb-project-card-quiet">لا مراحل بانتظار الفحص</span>}
                  {self > 0 && <StatusBadge tone="warn">{self} حدّدها الطلاب بانتظار تأكيدك</StatusBadge>}
                </span>
                <button type="button" className="eb-button is-primary" onClick={() => onOpenProject(p.projectCode)}>فتح المشروع<IconChevronBack size={16} aria-hidden="true" /></button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
