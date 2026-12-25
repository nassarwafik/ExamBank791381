import { nameOf, type SbMaterial } from "./studentBagrutView";

/**
 * BGR58 — the learning materials the teacher sent for a paper the student still needs (docs/enterprise-bagrut-bgr-plan.md §69), beside the exam.
 * The server lists only what is open to the student now; opening one asks the learning route again. `named`: the paper is said here, where the
 * list does not stand under its exam.
 */
export default function StudentBagrutMaterials({ materials, named = false, onOpen }: { materials: readonly SbMaterial[]; named?: boolean; onOpen?: (courseId: string, moduleId: string) => void }) {
  if (!materials.length) return null;
  return (
    <ul className="eb-sbg-materials" aria-label={named ? "مواد من معلّمك لاستمارات أخرى" : "مواد من معلّمك لهذا الامتحان"}>
      {materials.map(m => (
        <li key={m.questionnaire + m.courseId}>
          {named && <p><bdi>{nameOf(m.labels)}</bdi>{m.codes.length > 0 && <span className="eb-sbg-code"><bdi>{m.codes.join(" · ")}</bdi></span>}</p>}
          <p><span className="eb-sbg-muted">من معلّمك:</span> <strong><bdi>{m.title}</bdi></strong></p>
          {m.note && <p className="eb-sbg-material-note"><bdi>{m.note}</bdi></p>}
          {onOpen && (
            <p className="eb-sbg-material-links">
              {m.modules.map(x => (
                <button key={x.moduleId} type="button" className="eb-button is-small" onClick={() => onOpen(m.courseId, x.moduleId)} aria-label={m.whole ? "افتح المادة: " + m.title : "افتح " + m.title + ": " + x.title}>
                  {m.whole ? "افتح المادة" : <bdi>{x.title}</bdi>}
                </button>
              ))}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
