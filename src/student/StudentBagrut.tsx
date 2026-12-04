import SectionHeader from "../ui/SectionHeader";
import StatusBadge from "../ui/StatusBadge";
import { IconChevronBack } from "../icons";
import "./student-bagrut.css";
import {
  attemptText, certificateWords, componentText, dateText, examAskText, nameOf, reasonText, standingWords, subjectLine, weightText,
  type SbComponent, type SbQuestionnaire, type StudentBagrutCard
} from "./studentBagrutView";

/**
 * BGR6 — «بطاقتي في البجروت» (docs/enterprise-bagrut-bgr-plan.md §8, §20): the student's own Bagrut record, read from
 * GET /api/student-bagrut. A page of its own, apart from «علاماتي» (the class gradebook): nothing of one is shown inside the other.
 *
 * The server decides everything: who the student is (the session — the request names nothing), whether there is a card, and every
 * number on it (the engine's answer for the cohort's rule set). Nothing here computes a grade; a missing component is written in
 * words, never as a zero. The manual estimate, the staff note and who entered a grade are not in the answer at all.
 *
 * A student of no Bagrut cohort — or a failed first read — sees nothing: no entry, no empty page.
 */
/** The first exam still ahead, or null. */
const nextExam = (card: StudentBagrutCard) => (card.exams.length ? card.exams[0] : null);

/** The entry in the student's «التقدم» view: the status in words and the way into the page. Nothing without a card. */
export function StudentBagrutEntry({ card, onOpen }: { card: StudentBagrutCard | null; onOpen: () => void }) {
  if (!card) return null;
  const words = certificateWords(card.certificate.status), next = nextExam(card);
  return (
    <section className="eb-sp-panel eb-sbg-entry" aria-labelledby="eb-sbg-entry-title">
      <SectionHeader level={2} id="eb-sbg-entry-title" title="بطاقتي في البجروت" description="علاماتك في امتحانات البجروت، ما ينقصك للشهادة، ومواعيد امتحاناتك القادمة."
        actions={<button type="button" className="eb-button is-primary is-small" onClick={onOpen}>افتح بطاقتي</button>} />
      <p className="eb-sbg-entry-line">
        <span>حالة الشهادة:</span> <StatusBadge tone={words.tone}>{words.label}</StatusBadge>
        {next && <span className="eb-sbg-entry-next">امتحانك القادم: <bdi>{dateText(next.date)}</bdi> — <bdi>{nameOf(next.labels)}</bdi></span>}
      </p>
    </section>
  );
}

function Attempts({ item }: { item: SbQuestionnaire }) {
  // One attempt with no magen and no session is already the cell's own text (its grade, or its status in words); anything more
  // (a retake, a magen, the session it was sat in) is spelled out.
  const plain = item.attempts.length === 1 && item.attempts[0].magen === null && !item.attempts[0].session;
  if (!item.attempts.length || plain) return null;
  return (
    <ul className="eb-sbg-attempts" aria-label={"محاولاتي — " + nameOf(item.labels)}>
      {item.attempts.map((a, i) => (
        <li key={i}>
          <span>{attemptText(a)}</span>
          {a.session && <span className="eb-sbg-muted">{a.session}</span>}
          {a.counted && item.attempts.length > 1 && <span className="eb-sbg-counted">المحتسبة</span>}
        </li>
      ))}
    </ul>
  );
}

function ComponentRows({ components }: { components: SbComponent[] }) {
  return (
    <>
      {components.map(c => (c.kind === "subject" ? (
        <li key={"s:" + c.subjectId} className="eb-sbg-part is-source">
          <div className="eb-sbg-part-row">
            <span className="eb-sbg-part-name"><bdi>{nameOf(c.labels)}</bdi> <span className="eb-sbg-muted">(العلامة النهائية لهذه المادة)</span></span>
            <span className="eb-sbg-weight">{weightText(c.weightPermille)}</span>
            <span className={"eb-sbg-mark" + (c.state === "counted" ? "" : " is-words")}>{componentText(c)}</span>
          </div>
          <ul className="eb-sbg-parts is-nested" aria-label={"مكوّنات " + nameOf(c.labels)}><ComponentRows components={c.components} /></ul>
        </li>
      ) : (
        <li key={"q:" + c.key} className="eb-sbg-part">
          <div className="eb-sbg-part-row">
            <span className="eb-sbg-part-name"><bdi>{nameOf(c.labels)}</bdi>{c.codes.length > 0 && <span className="eb-sbg-code"><bdi>{c.codes.join(" · ")}</bdi></span>}</span>
            <span className="eb-sbg-weight">{c.weightPermille !== null ? weightText(c.weightPermille) : ""}</span>
            <span className={"eb-sbg-mark" + (c.state === "counted" ? "" : " is-words")}>{componentText(c)}</span>
          </div>
          <Attempts item={c} />
        </li>
      )))}
    </>
  );
}

/** The page: a full view over the portal, like the Games and Messages pages; «العودة إلى لوحتي» returns. */
export default function StudentBagrutPage({ card, stale, onBack }: { card: StudentBagrutCard; stale: boolean; onBack: () => void }) {
  const words = certificateWords(card.certificate.status);
  const { units, fiveUnitSubjects } = card.certificate;
  return (
    <main className="student-portal eb-student-shell eb-sbg-surface" dir="rtl">
      <div className="eb-sbg-bar">
        <button type="button" className="eb-button is-quiet is-small" onClick={onBack}>
          <IconChevronBack size={18} className="eb-flip-rtl" aria-hidden="true" />العودة إلى لوحتي
        </button>
      </div>
      <header className="eb-sbg-head">
        <h1 id="eb-sbg-title" className="eb-sbg-title">بطاقتي في البجروت</h1>
        <p className="eb-sbg-sub">
          <span>{card.cohort.label}</span>{card.className && <span> · {card.className}</span>}
          {card.track && <span> · المسار: <bdi>{nameOf(card.track.labels)}</bdi></span>}
        </p>
      </header>
      {stale && <p className="platform-notice" role="status">تعذّر تحديث البطاقة الآن. المعروض آخر ما قُرئ في هذه الجلسة.</p>}

      <section className="eb-sbg-panel" aria-labelledby="eb-sbg-cert-title">
        <h2 id="eb-sbg-cert-title" className="eb-sbg-h2">حالة الشهادة</h2>
        <p className="eb-sbg-status"><StatusBadge tone={words.tone}>{words.label}</StatusBadge> <span>{words.line}</span></p>
        <dl className="eb-sbg-counts">
          <div><dt>الوحدات المنجَزة</dt><dd>{units.earned} من {units.min}</dd></div>
          <div><dt>مواد 5 وحدات</dt><dd>{fiveUnitSubjects.earned} من {fiveUnitSubjects.min}</dd></div>
        </dl>
        {card.certificate.reasons.length > 0 && (
          <>
            <h3 className="eb-sbg-h3">ما ينقصك</h3>
            <ul className="eb-sbg-reasons">{card.certificate.reasons.map((r, i) => <li key={i}>{reasonText(r)}</li>)}</ul>
          </>
        )}
      </section>

      <section className="eb-sbg-panel" aria-labelledby="eb-sbg-exams-title">
        <h2 id="eb-sbg-exams-title" className="eb-sbg-h2">امتحاناتي القادمة</h2>
        {card.exams.length === 0
          ? <p className="eb-sbg-muted">لا موعد امتحان قادم مسجَّل لمكوّن ينقصك.</p>
          : (
            <ul className="eb-sbg-exams">
              {card.exams.map((e, i) => (
                <li key={i} className="eb-sbg-exam">
                  <span className="eb-sbg-exam-date"><bdi>{dateText(e.date)}</bdi>{e.session && <span className="eb-sbg-muted"> · {e.session}</span>}</span>
                  <span className="eb-sbg-exam-name"><bdi>{nameOf(e.labels)}</bdi>{e.codes.length > 0 && <span className="eb-sbg-code"><bdi>{e.codes.join(" · ")}</bdi></span>}</span>
                  <ul className="eb-sbg-exam-asks">
                    {e.subjects.map(s => <li key={s.subjectId}><bdi>{nameOf(s.labels)}</bdi>: {examAskText(s.required)}{e.magen !== null && s.required.kind === "required" ? " في الامتحان (مجينك " + e.magen + ")" : ""}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className="eb-sbg-panel" aria-labelledby="eb-sbg-subjects-title">
        <h2 id="eb-sbg-subjects-title" className="eb-sbg-h2">موادي</h2>
        {card.subjects.length === 0 && <p className="eb-sbg-muted">لم تُحدَّد موادك بعد. راجع مربّي صفك.</p>}
        {card.subjects.map(s => {
          const standing = standingWords(s.standing);
          return (
            <article key={s.subjectId} className="eb-sbg-subject" aria-labelledby={"eb-sbg-subject-" + s.subjectId}>
              <div className="eb-sbg-subject-head">
                <h3 id={"eb-sbg-subject-" + s.subjectId} className="eb-sbg-h3"><bdi>{nameOf(s.labels)}</bdi></h3>
                {s.units !== null && <span className="eb-sbg-muted">{s.units} وحدات</span>}
                <StatusBadge tone={standing.tone}>{standing.label}</StatusBadge>
                {s.final !== null && <span className="eb-sbg-final" aria-label={"العلامة النهائية: " + s.final}>{s.final}</span>}
              </div>
              <p className="eb-sbg-subject-line">{subjectLine(s, card.passMark)}</p>
              <div className="eb-sbg-parts-head" aria-hidden="true"><span>المكوّن</span><span>الوزن</span><span>علامتي</span></div>
              <ul className="eb-sbg-parts" aria-label={"مكوّنات " + nameOf(s.labels)}><ComponentRows components={s.components} /></ul>
            </article>
          );
        })}
      </section>

      {card.others.length > 0 && (
        <section className="eb-sbg-panel" aria-labelledby="eb-sbg-others-title">
          <h2 id="eb-sbg-others-title" className="eb-sbg-h2">علامات أخرى مسجَّلة</h2>
          <p className="eb-sbg-muted">علامات مسجَّلة لك في استمارات ليست ضمن مواد خطتك الآن.</p>
          <ul className="eb-sbg-parts" aria-label="علامات أخرى مسجَّلة"><ComponentRows components={card.others} /></ul>
        </section>
      )}

      {card.schoolItems.length > 0 && (
        <section className="eb-sbg-panel" aria-labelledby="eb-sbg-items-title">
          <h2 id="eb-sbg-items-title" className="eb-sbg-h2">التقييمات المدرسية</h2>
          <ul className="eb-sbg-items">
            {card.schoolItems.map(item => <li key={item.itemId}><bdi>{nameOf(item.labels)}</bdi><StatusBadge tone={item.done ? "success" : "neutral"}>{item.done ? "أُنجز" : "لم يُنجَز بعد"}</StatusBadge></li>)}
          </ul>
        </section>
      )}

      <p className="eb-sbg-foot">العلامات يُدخلها طاقم المدرسة، والحسابات بحسب قواعد طبقتك. إن رأيت علامة ناقصة أو خطأً فراجع مربّي صفك.</p>
    </main>
  );
}
