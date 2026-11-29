// DG19 «نماذج المخططات» (docs/enterprise-diagram-editor-design.md §32) — for each image question of the class's form, the teacher may
// pick one of the diagram editor's ready-made templates: the student's «ارسم في محرّر المخططات» opens it as the start of the diagram
// the question asks for. Only on a form already opened (its questions are frozen then); a question the class does not see is not
// offered. Saving sends the whole choice; the server checks every entry and the class's questions (this page only names them).
import { useEffect, useMemo, useRef, useState } from "react";
import { trackerGet, trackerPost } from "../api";
import { diagramStartLabel, START_KINDS, START_PROJECTS } from "./diagramStarts";
import { TEMPLATE_PROJECTS } from "../../studentTools/templates/kit";
import type { TeacherFormQuestions } from "./teacherTypes";

type FormState = { diagramStarts?: Record<string, string>; hiddenQuestionIds?: string[] };
type Props = {
  token: string; projectCode: string; classId: string;
  /** What the class's form holds now (from the control's state). */
  starts: Record<string, string>;
  hiddenQuestionIds: string[];
  onSaved: (examForm: unknown) => void;
  disabled?: boolean;
};

export default function ExamFormDiagramStarts({ token, projectCode, classId, starts, hiddenQuestionIds, onSaved, disabled = false }: Props) {
  const [data, setData] = useState<TeacherFormQuestions | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<Record<string, string>>(starts);
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    let live = true;
    trackerGet<TeacherFormQuestions>(token, projectCode, "exam-form-questions", { classId })
      .then(r => { if (live && mine === seq.current) { setData(r); setError(""); } })
      .catch(e => { if (live && mine === seq.current) setError(e instanceof Error ? e.message : "تعذر تحميل الأسئلة."); });
    return () => { live = false; };
  }, [token, projectCode, classId]);

  const hidden = useMemo(() => new Set(hiddenQuestionIds), [hiddenQuestionIds]);
  const questions = useMemo(() => (data ? data.sections.flatMap(s => s.questions.filter(q => q.kind === "image" && !hidden.has(q.questionId)).map(q => ({ ...q, section: s.title }))) : []), [data, hidden]);

  if (error) return <p className="platform-error assignment-inline-message" role="alert">{error}</p>;
  if (!data) return <p className="eb-muted" role="status">جارٍ تحميل الأسئلة...</p>;

  const changed = JSON.stringify(Object.entries(choice).sort()) !== JSON.stringify(Object.entries(starts).sort());
  const set = (questionId: string, id: string) => {
    setNotice("");
    setChoice(c => { const next = { ...c }; if (id) next[questionId] = id; else delete next[questionId]; return next; });
  };
  async function save() {
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await trackerPost<{ examForm?: FormState }>(token, projectCode, { action: "examForm.diagramStarts", classId, starts: choice });
      if (r.examForm) { onSaved(r.examForm); setChoice(r.examForm.diagramStarts ?? {}); }
      const n = Object.keys(r.examForm?.diagramStarts ?? choice).length;
      setNotice(n ? "حُفظت نماذج المخططات: يجدها الطلاب في أسئلة الصور." : "أُزيلت نماذج المخططات من أسئلة الصور.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر حفظ نماذج المخططات.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="eb-project-form-picker" data-testid="exam-form-diagram-starts">
      <p className="eb-muted">
        لكل سؤال صورة يرسم فيه الطالب مخططًا، اختر نموذجًا جاهزًا من محرّر المخططات يبدأ منه: يجد الطالب في السؤال زر «ارسم في محرّر المخططات»
        فيُفتح النموذج، ثم يغيّر أسماءه وتفاصيله لمشروعه ويرفق صورته بالسؤال. يبقى التصحيح كما هو.
      </p>
      {!questions.length && <p className="eb-muted" role="status">لا سؤال صورة في استمارة هذا الصف.</p>}
      {questions.length > 0 && (
        <ul className="eb-project-form-rows">
          {questions.map(q => (
            <li key={q.questionId} className="eb-project-form-row">
              <span className="eb-project-form-row-text">
                <span className="eb-muted">{q.section}</span>
                <span className="eb-project-form-row-name" dir="auto" id={"dgs-" + q.questionId}>{q.prompt}</span>
              </span>
              <span className="eb-project-class-field">
                <select value={choice[q.questionId] ?? ""} disabled={disabled || busy} onChange={e => set(q.questionId, e.target.value)}
                  aria-labelledby={"dgs-" + q.questionId} data-testid={"diagram-start-" + q.questionId}>
                  <option value="">بلا نموذج (يرسم الطالب من البداية)</option>
                  {START_PROJECTS.map(p => (
                    <optgroup key={p} label={TEMPLATE_PROJECTS[p].label}>
                      {START_KINDS.map(k => <option key={k.kind} value={p + "." + k.kind}>{diagramStartLabel(p + "." + k.kind)}</option>)}
                    </optgroup>
                  ))}
                </select>
              </span>
            </li>
          ))}
        </ul>
      )}
      {questions.length > 0 && (
        <p className="eb-project-form-picker-count">
          <button type="button" className="eb-button is-small is-primary" disabled={disabled || busy || !changed} onClick={() => void save()} data-testid="diagram-starts-save">
            {busy ? "جارٍ الحفظ..." : "حفظ نماذج المخططات"}
          </button>
        </p>
      )}
      {notice && <p className="platform-notice assignment-inline-message" role="status">{notice}</p>}
    </div>
  );
}
