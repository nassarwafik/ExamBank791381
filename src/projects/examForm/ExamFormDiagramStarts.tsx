// DG19 «نماذج المخططات» (docs/enterprise-diagram-editor-design.md §32) — for each image question of the class's form, the teacher may
// pick one of the diagram editor's ready-made templates: the student's «ارسم في محرّر المخططات» opens it as the start of the diagram
// the question asks for. Only on a form already opened (its questions are frozen then); a question the class does not see is not
// offered. Saving sends the whole choice; the server checks every entry and the class's questions (this page only names them).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { trackerGet, trackerPost } from "../api";
import { diagramStartLabel, MAX_STARTS_PER_QUESTION, START_KINDS, START_PROJECTS, startIds } from "./diagramStarts";
import { lazyWithRetry } from "../../lazyWithRetry";

const TemplatePreview = lazy(lazyWithRetry(() => import("./TemplatePreview"), "exam-form-template-preview"));
import { TEMPLATE_PROJECTS } from "../../studentTools/templates/kit";
import type { TeacherFormQuestions } from "./teacherTypes";

type Starts = Record<string, string | string[]>;
type FormState = { diagramStarts?: Starts; hiddenQuestionIds?: string[] };
type Props = {
  token: string; projectCode: string; classId: string;
  /** What the class's form holds now (from the control's state). */
  starts: Starts;
  hiddenQuestionIds: string[];
  onSaved: (examForm: unknown) => void;
  disabled?: boolean;
};

export default function ExamFormDiagramStarts({ token, projectCode, classId, starts, hiddenQuestionIds, onSaved, disabled = false }: Props) {
  const [data, setData] = useState<TeacherFormQuestions | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  // the choice as lists, in the teacher's order (sent as one id when one, as the server stores it)
  const [choice, setChoice] = useState<Record<string, string[]>>(() => Object.fromEntries(Object.entries(starts).map(([q, v]) => [q, startIds(v)])));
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

  const wire = (c: Record<string, string[]>): Starts => Object.fromEntries(Object.entries(c).filter(([, ids]) => ids.length).map(([q, ids]) => [q, ids.length === 1 ? ids[0] : ids]));
  const same = (a: Starts, b: Starts) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  const changed = !same(wire(choice), wire(Object.fromEntries(Object.entries(starts).map(([q, v]) => [q, startIds(v)]))));
  /** The `slot`-th template of a question: `id` sets it, "" removes it (the ones after it move up). */
  const set = (questionId: string, slot: number, id: string) => {
    setNotice("");
    setChoice(c => {
      const ids = [...(c[questionId] ?? [])];
      ids[slot] = id;
      // an emptied choice drops out (the ones after it move up), and a template is never kept twice
      return { ...c, [questionId]: ids.filter((x, i) => x && ids.indexOf(x) === i) };
    });
  };
  async function save() {
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await trackerPost<{ examForm?: FormState }>(token, projectCode, { action: "examForm.diagramStarts", classId, starts: wire(choice) });
      if (r.examForm) { onSaved(r.examForm); setChoice(Object.fromEntries(Object.entries(r.examForm.diagramStarts ?? {}).map(([q, v]) => [q, startIds(v)]))); }
      const n = Object.keys(r.examForm?.diagramStarts ?? wire(choice)).length;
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
              <span className="eb-project-form-starts" role="group" aria-labelledby={"dgs-" + q.questionId}>
                {(() => {
                  const ids = choice[q.questionId] ?? [];
                  // the chosen ones, then one empty choice to add another (up to three)
                  const slots = ids.length < MAX_STARTS_PER_QUESTION ? [...ids, ""] : ids;
                  return slots.map((value, slot) => (
                    <span key={slot} className="eb-project-form-start">
                      <span className="eb-project-class-field">
                        <select value={value} disabled={disabled || busy} onChange={e => set(q.questionId, slot, e.target.value)}
                          aria-label={(slot === 0 ? "النموذج" : "النموذج " + (slot + 1)) + " لهذا السؤال"} data-testid={"diagram-start-" + q.questionId + (slot ? "-" + (slot + 1) : "")}>
                          <option value="">{slot === 0 ? "بلا نموذج (يرسم الطالب من البداية)" : value ? "إزالة هذا النموذج" : "أضف نموذجًا آخر (لمخطط آخر في السؤال)"}</option>
                          {START_PROJECTS.map(p => (
                            <optgroup key={p} label={TEMPLATE_PROJECTS[p].label}>
                              {START_KINDS.map(k => {
                                const id = p + "." + k.kind;
                                // a template already chosen for this question is not offered again in another choice
                                return ids.includes(id) && id !== value ? null : <option key={k.kind} value={id}>{diagramStartLabel(id)}</option>;
                              })}
                            </optgroup>
                          ))}
                        </select>
                      </span>
                      {value && (
                        <Suspense fallback={<span className="eb-project-form-start-preview is-loading" aria-hidden="true" />}>
                          <TemplatePreview id={value} />
                        </Suspense>
                      )}
                    </span>
                  ));
                })()}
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
