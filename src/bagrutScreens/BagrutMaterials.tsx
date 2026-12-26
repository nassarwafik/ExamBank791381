import { useEffect, useRef, useState, type FormEvent } from "react";
import { reviewDay } from "../student/studentBagrutReviewWords";
import { dateText, nameOf } from "../student/studentBagrutView";
import { TeacherHttpError } from "../teacherFetch";
import { errorText } from "../userFacingErrors";
import { SecondFactorCancelled, bagrutApi, type BagrutMaterialsAnswer, type BagrutScopeRef, type MaterialCourse, type MaterialPaper } from "./bagrutApi";

/**
 * BGR58 — «مواد مقترحة للطالب» on the student's card (design record §69; owner decisions 2026-12-24): the learning materials that fit each paper
 * the student still needs. A suggestion only: the student sees nothing until the teacher sends it. What is not open to the student's class is
 * shown and cannot be sent, with where it is opened; nothing is opened from here. The server decides all of it; this only asks and sends.
 */
type Pick = { questionnaire: string; courseId: string; moduleIds: string[]; note: string };
const MAX_NOTE = 160;
const CLOSED = "غير منشورة لصف الطالب. ينشرها معلّم الصف من صفحة الصف، «المواد التعليمية لهذا الصف»، ثم تُرسل من هنا.";
const NOT_ENTITLED = "غير متاحة لمعلّم الصف. يتيحها مالك المنصة في صفحة المعلم، ثم تُنشر للصف.";

const HIDDEN = {
  done: "لم تعد هذه الاستمارة ناقصة.", closed: "لم تعد منشورة لصفه.", archived: "أرشف مالك المنصة هذه المادة.", notEntitled: "لم تعد متاحة لمعلّم الصف."
};

export default function BagrutMaterials({ token, scopeRef, studentId, run, rev }: {
  token: string; scopeRef: BagrutScopeRef; studentId: string; run: <T>(action: () => Promise<T>) => Promise<T>; rev: number;
}) {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState<BagrutMaterialsAnswer | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pick, setPick] = useState<Pick | null>(null);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const said = useRef<HTMLParagraphElement>(null);

  // The focus follows the form: into it when it opens, back to its button when it is cancelled (after sending it goes to what was said).
  const form = useRef<HTMLFormElement>(null), cancelled = useRef<string | null>(null), root = useRef<HTMLDetailsElement>(null);
  const pickKey = pick ? pick.questionnaire + "/" + pick.courseId : "";
  useEffect(() => {
    if (pickKey) form.current?.focus();
    else if (cancelled.current) (root.current?.querySelector<HTMLElement>('[data-pick="' + cancelled.current + '"]') || root.current?.querySelector<HTMLElement>("summary"))?.focus();   // BGR56: its button is gone when the course closed meanwhile
    cancelled.current = null;
  }, [pickKey]);

  // Read once it is opened, and again after a grade was saved (`rev`): what the student misses may have changed.
  useEffect(() => {
    if (!open) return;
    let live = true;
    run(() => bagrutApi.materials(token, scopeRef, studentId)).then(a => { if (live) { setAnswer(a); setError(""); } }, e => { if (live) { setAnswer(null); setError(e instanceof SecondFactorCancelled ? "لم يُؤكَّد دخولك." : errorText(e, "تعذّر تحميل المواد المقترحة.")); } });
    return () => { live = false; };
    // `run` is a new function in every render of the card
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, token, scopeRef, studentId, rev, retry]);

  async function act(action: () => Promise<BagrutMaterialsAnswer>, done: (a: BagrutMaterialsAnswer) => string) {
    if (busy) return;
    setBusy(true); setProblem(""); setNotice("");
    try {
      const a = await run(action);
      setAnswer(a); setPick(null); setNotice(done(a));
      said.current?.focus();
    } catch (e) {
      if (!(e instanceof SecondFactorCancelled)) setProblem(errorText(e, "تعذّر تنفيذ الطلب."));
      if (e instanceof TeacherHttpError && (e.status === 409 || e.status === 404)) setRetry(n => n + 1);   // it changed meanwhile: what was chosen stays
    } finally { setBusy(false); }
  }
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (pick) void act(() => bagrutApi.sendMaterial(token, scopeRef, studentId, pick), a => "أُرسلت المادة: تظهر في بطاقة الطالب" + (a.notified ? " ووصله إشعار." : "، لكن الإشعار لم يُسجَّل. أخبره بنفسك."));
  };

  const courseRow = (paper: MaterialPaper, course: MaterialCourse) => {
    const here = pick && pick.questionnaire === paper.questionnaire && pick.courseId === course.courseId ? pick : null;
    const about = course.title + " — " + nameOf(paper.labels, paper.questionnaire), count = course.modules.filter(m => m.open).length;
    return (
      <li key={course.courseId}>
        <p className="eb-bg-material-head">
          <strong><bdi>{course.title}</bdi></strong>
          {course.state === "open" && <span className="eb-muted">منشور لصفه: {count} من {course.modules.length} فصلًا</span>}
          {course.state === "open" && answer?.writable && !here && (
            <button type="button" className="eb-button is-small" data-pick={paper.questionnaire + "/" + course.courseId} disabled={busy} aria-label={"أرسل للطالب: " + about} onClick={() => { setProblem(""); setNotice(""); setPick({ questionnaire: paper.questionnaire, courseId: course.courseId, moduleIds: [], note: "" }); }}>أرسل للطالب…</button>
          )}
        </p>
        {course.state !== "open" && <p className="eb-muted">{course.state === "closed" ? CLOSED : NOT_ENTITLED}</p>}
        {here && (
          <form ref={form} tabIndex={-1} className="eb-bg-material-form" onSubmit={send} aria-label={"إرسال: " + about}>
            <fieldset className="eb-bg-checks">
              <legend>الفصول (بلا اختيار: المادة كلها)</legend>
              {course.modules.map(m => (
                <label key={m.moduleId}><input type="checkbox" disabled={!m.open && !here.moduleIds.includes(m.moduleId)} checked={here.moduleIds.includes(m.moduleId)} onChange={() => { if (!m.open) form.current?.focus(); setPick({ ...here, moduleIds: here.moduleIds.includes(m.moduleId) ? here.moduleIds.filter(x => x !== m.moduleId) : [...here.moduleIds, m.moduleId] }); }} /> <bdi>{m.title}</bdi>{!m.open && " (غير منشور لصفه)"}</label>
              ))}
            </fieldset>
            <label className="eb-bg-field"><span>سطر للطالب (اختياري)</span><input type="text" maxLength={MAX_NOTE} value={here.note} onChange={e => setPick({ ...here, note: e.target.value })} /></label>
            <div className="eb-bg-actions">
              <button type="submit" className="eb-button is-primary" disabled={busy}>{here.moduleIds.length ? "أرسل الفصول المختارة (" + here.moduleIds.length + ")" : "أرسل المادة كلها"}</button>
              <button type="button" className="eb-button" onClick={() => { cancelled.current = pickKey; setPick(null); setProblem(""); }}>إلغاء</button>
            </div>
          </form>
        )}
      </li>
    );
  };

  const papers = (answer?.papers || []).filter(p => p.courses.length > 0);
  return (
    <details ref={root} className="eb-bg-section eb-bg-fold" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><h3 id="eb-bg-card-materials">مواد مقترحة للطالب</h3><span className="eb-bg-fold-hint">من مواد «Tadris+» لما ينقصه. لا يرى شيئًا حتى ترسله.</span></summary>
      {open && (
        <>
          <p role="status" ref={said} tabIndex={-1} className="eb-bg-only">{notice}</p>
          {problem && <p className="eb-bg-error" role="alert">{problem}</p>}
          {error && <p className="eb-bg-error" role="alert">{error} <button type="button" className="eb-bg-link" onClick={() => { setError(""); setRetry(n => n + 1); }}>إعادة المحاولة</button></p>}
          {!answer && !error && <p className="eb-muted" role="status">جارٍ التحميل...</p>}
          {answer && !answer.writable && <p className="eb-muted">الطبقة مؤرشفة: للقراءة فقط.</p>}
          {answer && papers.length === 0 && <p className="eb-muted">{answer.planned ? "لا مادة في «Tadris+» لما ينقص الطالب الآن." : "لا مواد في خطة الطالب بعد. حدّد خطته أولًا لتظهر المواد المقترحة."}</p>}
          {papers.map(p => (
            <section key={p.questionnaire} className="eb-bg-material" aria-label={"مواد لـ " + nameOf(p.labels, p.questionnaire)}>
              <h4><bdi>{nameOf(p.labels, p.questionnaire)}</bdi> {p.codes.length > 0 && <bdi dir="ltr" className="eb-muted">{p.codes.join(" · ")}</bdi>}</h4>
              <p className="eb-muted">{p.why === "low" ? "العلامة المسجَّلة دون علامة النجاح" : "بلا علامة محتسبة بعد"}{p.date && <> · الامتحان في <bdi>{dateText(p.date)}</bdi></>}</p>
              <ul className="eb-bg-material-list">{p.courses.map(c => courseRow(p, c))}</ul>
            </section>
          ))}
          {answer && answer.sent.length > 0 && (
            <section className="eb-bg-material" aria-labelledby="eb-bg-material-sent">
              <h4 id="eb-bg-material-sent">أُرسل إلى الطالب ({answer.sent.length})</h4>
              <ul className="eb-bg-material-list">
                {answer.sent.map(s => (
                  <li key={s.sendId}>
                    <p className="eb-bg-material-head">
                      <strong><bdi>{s.title || s.courseId}</bdi></strong> <span className="eb-muted">لـ <bdi>{nameOf(s.labels, s.questionnaire)}</bdi> · <bdi>{s.sentByName || "—"}</bdi>، <bdi>{reviewDay(s.sentAt)}</bdi></span>
                      {answer.writable && <button type="button" className="eb-bg-link is-danger" disabled={busy} aria-label={"اسحب " + (s.title || s.courseId) + " — " + nameOf(s.labels, s.questionnaire)} onClick={() => void act(() => bagrutApi.withdrawMaterial(token, scopeRef, studentId, s.sendId), () => "سُحبت المادة: لم تعد تظهر للطالب.")}>اسحب</button>}
                    </p>
                    {s.modules.length > 0 && <p>الفصول: {s.modules.map((m, i) => <span key={i}>{i > 0 && "، "}<bdi>{m.title}</bdi>{!m.open && s.hidden === null && " (لم يعد منشورًا لصفه)"}</span>)}</p>}
                    {s.note && <p>«<bdi>{s.note}</bdi>»</p>}
                    {s.hidden && <p className="eb-bg-warning">{"لا تظهر للطالب الآن: " + HIDDEN[s.hidden]}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </details>
  );
}
