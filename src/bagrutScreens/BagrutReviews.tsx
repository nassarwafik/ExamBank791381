import { useCallback, useEffect, useRef, useState } from "react";
import { REVIEW_ANSWER, REVIEW_REASON, reviewDay } from "../student/studentBagrutReviewWords";
import { nameOf } from "../student/studentBagrutView";
import { TeacherHttpError } from "../teacherFetch";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, bagrutApi, type BagrutReviewList, type BagrutScopeRef, type OpenReview, type ReviewAnswer, type ReviewMark } from "./bagrutApi";
import { attemptText } from "./bagrutText";

const marksText = (marks: ReviewMark[]): string => (marks.length ? marks.map(m => attemptText(m) + (m.status !== "graded" && m.magen !== null ? " (مجين " + m.magen + ")" : "")).join("، ") : "لا علامة مسجَّلة");

/**
 * BGR57 — «طلبات مراجعة العلامات» of a scope (design record §65): what the students asked to have checked, and the staff's answer. An answer
 * changes no grade: a grade is corrected on the student's card, and the server takes «صُحّحت العلامة» only once it was. Whoever answers
 * first — the homeroom teacher or the coordinator — closes the request.
 */
export default function BagrutReviews({ token, scopeRef, archived, run, onOpenStudent, onAnswered }: {
  token: string; scopeRef: BagrutScopeRef; archived: boolean; run: <T>(action: () => Promise<T>) => Promise<T>; onOpenStudent: (studentId: string) => void; onAnswered?: () => void;
}) {
  const [read, setRead] = useState<{ ref: BagrutScopeRef; list: BagrutReviewList | null; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const said = useRef<HTMLParagraphElement>(null);
  const load = useCallback((ask: () => Promise<BagrutReviewList>, live: () => boolean) =>
    ask().then(list => { if (live()) setRead({ ref: scopeRef, list, error: "" }); }, e => { if (live() && !(e instanceof SecondFactorCancelled)) setRead({ ref: scopeRef, list: null, error: errorText(e, "تعذّر تحميل طلبات المراجعة.") }); }), [scopeRef]);
  useEffect(() => {
    let live = true;
    void load(() => bagrutApi.reviews(token, scopeRef), () => live);
    return () => { live = false; };
  }, [token, scopeRef, load]);
  const again = () => load(() => run(() => bagrutApi.reviews(token, scopeRef)), () => true);

  async function send(r: OpenReview, answer: ReviewAnswer) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await run(() => bagrutApi.answerReview(token, scopeRef, { studentId: r.studentId, reviewId: r.reviewId, answer, seen: r.now }));
      setNotice("أُرسل الردّ إلى " + r.displayName + ": " + REVIEW_ANSWER[answer] + ".");
      onAnswered?.();
      await again();
      said.current?.focus();
    } catch (e) {
      if (!(e instanceof SecondFactorCancelled)) setError(errorText(e, "تعذّر إرسال الردّ."));
      if (e instanceof TeacherHttpError && (e.status === 409 || e.status === 404)) await again();   // somebody answered or changed it first
    } finally { setBusy(false); }
  }

  const here = read && read.ref === scopeRef ? read : null, list = here ? here.list : null;
  return (
    <section aria-labelledby="eb-bg-reviews-title">
      <h3 id="eb-bg-reviews-title">طلبات مراجعة العلامات{list ? " (" + list.open.length + ")" : ""}</h3>
      <p role="status" ref={said} tabIndex={-1} className="eb-bg-only">{notice}</p>
      {error && <p className="eb-bg-error" role="alert">{error}</p>}
      {!here ? <p className="eb-muted" role="status">جارٍ التحميل...</p>
        : !list ? <p className="eb-bg-error" role="alert">{here.error} <button type="button" className="eb-bg-link" onClick={() => void again()}>إعادة المحاولة</button></p>
        : list.open.length === 0 ? <p className="eb-muted">لا طلب مفتوح. يطلب الطالب مراجعة علامة من بطاقته.</p>
        : (
          <ul className="eb-bg-warned-list" aria-label="طلبات المراجعة المفتوحة">
            {list.open.map(r => {
              const paper = nameOf(r.labels, r.questionnaire), about = paper + " — " + r.displayName;
              return (
                <li key={r.reviewId} className="eb-bg-warned eb-bg-task is-calm">
                  <p className="eb-bg-warned-head">
                    <button type="button" className="eb-bg-link eb-bg-student" onClick={() => onOpenStudent(r.studentId)}><bdi>{r.displayName}</bdi></button>
                    <span className="eb-muted"><bdi>{r.className}</bdi> · أُرسل في <bdi>{reviewDay(r.askedAt)}</bdi></span>
                  </p>
                  <p><bdi>{paper}</bdi>{r.codes.length > 0 && <> <bdi dir="ltr">{r.codes.join(" · ")}</bdi></>}: <strong>{REVIEW_REASON[r.reason]}</strong>{r.expected !== null && <> — يظنّها الطالب {r.expected}</>}</p>
                  <p>المسجَّل الآن: <strong>{marksText(r.now)}</strong>{r.changed && <> · كان عند الطلب: {marksText(r.was)}</>}</p>
                  {!archived && (
                    <>
                      <p className="eb-bg-task-actions" role="group" aria-label={"الردّ على: " + about}>
                        {(["corrected", "confirmed", "seeTeacher"] as ReviewAnswer[]).map(a => (
                          <button key={a} type="button" className="eb-bg-link" disabled={busy || (a === "corrected" && !r.changed)} onClick={() => void send(r, a)}>{REVIEW_ANSWER[a]}</button>
                        ))}
                      </p>
                      {!r.changed && <p className="eb-muted">إن كانت العلامة خطأ فصحّحها في بطاقة الطالب أولًا، ثم اختر «{REVIEW_ANSWER.corrected}».</p>}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      {list && list.answered.length > 0 && (
        <details>
          <summary>طلبات رُدّ عليها في آخر {list.days} يومًا ({list.answered.length})</summary>
          <ul aria-label="طلبات رُدّ عليها">
            {list.answered.map(r => <li key={r.reviewId}><bdi>{r.displayName}</bdi> · <bdi>{nameOf(r.labels, r.questionnaire)}</bdi>: {REVIEW_ANSWER[r.answer]} — <bdi>{r.answeredByName || "—"}</bdi>، <bdi>{reviewDay(r.answeredAt)}</bdi></li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
