import "./revision-notes.css";
// Tadris+ TU3 — what a student sees of a task returned for revision (docs/enterprise-individual-tutoring-tu-plan.md §3.4, §9). Everything
// comes from the server's `state.revision` (the returned questions, the teacher's comments on THOSE questions, the overall note): never a
// mark. The lock itself is the server's (every save writes the other answers back); disabling the inputs here is presentation only.
import { commentsFor, isReturned, type RevisionView } from "./revisionView";

/** The banner: the round, how many questions to revise, and the teacher's overall note. `numbers` = the display numbers of the returned questions. */
export function RevisionBanner({ revision, numbers }: { revision: RevisionView; numbers: (number | string)[] }) {
  return (
    <section className="iex-revision-banner" role="note" aria-labelledby="iex-revision-title" data-testid="revision-banner">
      <h2 id="iex-revision-title">أعاد معلمك هذه المهمة للتعديل{revision.round > 1 ? " (الجولة " + revision.round + ")" : ""}</h2>
      <p>عدّل {numbers.length === 1 ? "السؤال " + numbers[0] : numbers.length > 1 ? "الأسئلة " + numbers.join("، ") : revision.questionIds.length === 1 ? "السؤال الذي أعاده معلمك" : "الأسئلة التي أعادها معلمك"} فقط. إجاباتك على باقي الأسئلة محفوظة ومقبولة كما هي.</p>
      {revision.feedback && <p className="iex-revision-feedback"><strong>ملاحظة المعلم: </strong>{revision.feedback}</p>}
      {revision.dueAt && <p>موعد التعديل: {new Date(revision.dueAt).toLocaleString("ar")}</p>}
    </section>
  );
}

/** Above one question of a running revision attempt: «للتعديل» with the teacher's comments, or «مقبول» (read only). */
export function RevisionQuestionNote({ revision, questionId }: { revision: RevisionView; questionId: string }) {
  if (!revision.started) return null;
  if (isReturned(revision, questionId)) {
    const notes = commentsFor(revision, questionId);
    return (
      <div className="iex-revision-q is-returned" role="note" data-testid="revision-q-returned">
        <strong>أعاد معلمك هذا السؤال للتعديل</strong>
        {notes.map((n, i) => <p key={i}>{n}</p>)}
      </div>
    );
  }
  return <div className="iex-revision-q is-locked" role="note" data-testid="revision-q-locked"><strong>إجابتك على هذا السؤال مقبولة</strong><span>لا يحتاج تعديلًا، ولا يمكن تغييره في هذه المحاولة.</span></div>;
}
