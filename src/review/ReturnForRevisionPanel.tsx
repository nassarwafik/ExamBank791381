import "./return-for-revision.css";
import { useState } from "react";

// Tadris+ TU3 — «إرجاع للتعديل» in the review of a TUTORING class (docs/enterprise-individual-tutoring-tu-plan.md §3.4, §9). The teacher picks
// the questions to return (the ones short of full marks are suggested), optionally a new personal deadline, and confirms; the SERVER decides
// everything (tutoring class, latest attempt, the review revision the teacher saw, coding settled, rounds) — this panel only mirrors it.
// While a request is open it shows its state instead. Unsaved grading edits must be saved first: the student sees the SAVED comments.
export type RevisionState = { open: { round: number; fromAttempt: number; questionIds: string[]; requestedAt: string; dueAt?: string } | null; roundsUsed: number; maxRounds: number;
  /** Tadris+ TU9 — the assignment has parametric questions: the revision keeps the numbers the student answered on. */
  parametric?: boolean };
export type RevisionQuestion = { questionId: string; questionNumber: number; full: boolean };

export default function ReturnForRevisionPanel({ revision, questions, attemptNumber, latestAttempt, dirty, busy, onReturn }: {
  revision: RevisionState; questions: RevisionQuestion[]; attemptNumber: number; latestAttempt: number; dirty: boolean; busy: boolean;
  onReturn: (questionIds: string[], dueAt: string) => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(questions.filter(q => !q.full).map(q => q.questionId)));
  const [due, setDue] = useState("");
  const numberOf = (id: string) => questions.find(q => q.questionId === id)?.questionNumber;
  if (revision.open) {
    const nums = revision.open.questionIds.map(numberOf).filter(n => n !== undefined).join("، ");
    return (
      <section className="rv-revision is-open" aria-labelledby="rv-revision-title" data-testid="rv-revision-open">
        <h3 id="rv-revision-title">أُرجعت للتعديل · الجولة {revision.open.round} من {revision.maxRounds}</h3>
        <p>الأسئلة المُرجَعة: {nums || "—"}. بانتظار أن يسلّم الطالب التعديل؛ تظهر محاولته الجديدة هنا عند التسليم.</p>
        {revision.open.dueAt && <p>موعد التعديل: {new Date(revision.open.dueAt).toLocaleString("ar")}</p>}
      </section>
    );
  }
  if (attemptNumber !== latestAttempt) return null;
  const left = revision.maxRounds - revision.roundsUsed;
  const toggle = (id: string) => setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ids = questions.filter(q => picked.has(q.questionId)).map(q => q.questionId);
  const blocked = left <= 0 || dirty || busy || ids.length === 0;
  return (
    <section className="rv-revision" aria-labelledby="rv-revision-title">
      <h3 id="rv-revision-title">إرجاع للتعديل</h3>
      {left <= 0 ? <p>استُخدمت جولات التعديل كلها ({revision.maxRounds}) لهذه المهمة.</p> : <>
        <p className="rv-revision-lead">اختر الأسئلة التي يعدّلها الطالب. تبقى إجاباته وعلاماتك وملاحظاتك على الأسئلة الأخرى كما هي، ويرى ملاحظاتك على الأسئلة المُرجَعة فورًا. المتبقي: {left} من {revision.maxRounds} جولات.</p>
        {revision.parametric && <p className="rv-revision-param" role="note" data-testid="rv-revision-param">في هذا الواجب أسئلة بأرقام متغيّرة: سيعدّل الطالب على الأرقام نفسها التي أجاب عليها، ولن تتغيّر أرقام الأسئلة المقبولة.</p>}
        <fieldset className="rv-revision-questions">
          <legend>الأسئلة المُرجَعة</legend>
          {questions.map(q => (
            <label key={q.questionId}><input type="checkbox" checked={picked.has(q.questionId)} onChange={() => toggle(q.questionId)} disabled={busy} />السؤال {q.questionNumber}{q.full ? "" : " (لم يحصل على العلامة كاملة)"}</label>
          ))}
        </fieldset>
        <label className="rv-revision-due">موعد جديد للطالب (اختياري؛ يلزم إذا انتهى موعد الواجب)
          <input type="datetime-local" value={due} onChange={e => setDue(e.target.value)} disabled={busy} />
        </label>
        {dirty && <p className="rv-revision-hint" role="note">احفظ التصحيح أولًا: يرى الطالب ملاحظاتك المحفوظة فقط.</p>}
        <button type="button" className="platform-primary" disabled={blocked} onClick={() => onReturn(ids, due ? new Date(due).toISOString() : "")}>
          إرجاع الأسئلة المحددة للتعديل ({ids.length})
        </button>
      </>}
    </section>
  );
}
