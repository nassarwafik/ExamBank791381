import { useState, type ReactNode } from "react";
import SectionHeader from "../ui/SectionHeader";
import StatusBadge from "../ui/StatusBadge";
import { IconCheck, IconChevronBack, IconGraduation, IconInfo, IconWarning } from "../icons";
import { downloadFile } from "../studentTools/csharpDrafts";
import { useSchoolDay } from "../bagrutScreens/useSchoolDay";
import { schoolDay } from "../bagrutScreens/bagrutInterventions";
import { inDays } from "../bagrutScreens/examDays";
import StudentBagrutMaterials from "./StudentBagrutMaterials";   // BGR58
import StudentBagrutReviews from "./StudentBagrutReviews";
import StudentBagrutWhatIf from "./StudentBagrutWhatIf";
import "./student-bagrut.css";
import {
  attemptText, bagrutPlan, calendarFile, certificateWords, changeText, componentText, coveredText, dateText, examAskText, examsAhead, nameOf, papersOf,
  reasonText, retakesOf, standingCounts, standingWords, subjectLine, weightText, type PlanStep, type PlanTone, type SbComponent, type SbCount, type SbQuestionnaire, type SbSitting, type StudentBagrutCard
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
 *
 * BGR19 (owner decision 2026-12-09, design record §33) — the card is the highlighted portal view «بجروتي+» (after «التقدم»), and the
 * page reads as a report: the certificate at a glance, «خطتي للبجروت الكامل» (what is left, the most urgent first, in the server's
 * numbers), a summary of every subject, then the details. The plan is wording only (studentBagrutView.ts → bagrutPlan).
 *
 * BGR50 (owner decision 2026-12-23, design record §63) — a quick look at the top, the days left to each exam with a calendar file, the
 * development of the grades, and the student's own «ماذا لو؟» (StudentBagrutWhatIf.tsx).
 */
/** The entry in the student's «التقدم» view: the status in words and the way into the page. Nothing without a card. */
export function StudentBagrutEntry({ card, onOpen }: { card: StudentBagrutCard | null; onOpen: () => void }) {
  const today = useSchoolDay();
  if (!card) return null;
  const words = certificateWords(card.certificate.status), next = examsAhead(card, today)[0];
  return (
    <section className="eb-sp-panel eb-sbg-entry" aria-labelledby="eb-sbg-entry-title">
      <SectionHeader level={2} id="eb-sbg-entry-title" title="بطاقتي في البجروت" description="علاماتك في امتحانات البجروت، ما ينقصك للشهادة، ومواعيد امتحاناتك القادمة."
        actions={<button type="button" className="eb-button is-primary is-small" onClick={onOpen}>افتح بطاقتي</button>} />
      <p className="eb-sbg-entry-line">
        <span>حالة الشهادة:</span> <StatusBadge tone={words.tone}>{words.label}</StatusBadge>
        {next && <span className="eb-sbg-entry-next">امتحانك القادم: <bdi>{dateText(next.date)}</bdi> — <bdi>{nameOf(next.labels)}</bdi> ({inDays(next.days)})</span>}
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

function ComponentRows({ components, onReview }: { components: SbComponent[]; onReview: ((key: string) => void) | null }) {
  return (
    <>
      {components.map(c => (c.kind === "subject" ? (
        <li key={"s:" + c.subjectId} className="eb-sbg-part is-source">
          <div className="eb-sbg-part-row">
            <span className="eb-sbg-part-name"><bdi>{nameOf(c.labels)}</bdi> <span className="eb-sbg-muted">(العلامة النهائية لهذه المادة)</span></span>
            <span className="eb-sbg-weight">{weightText(c.weightPermille)}</span>
            <span className={"eb-sbg-mark" + (c.state === "counted" ? "" : " is-words")}>{componentText(c)}</span>
          </div>
          <ul className="eb-sbg-parts is-nested" aria-label={"مكوّنات " + nameOf(c.labels)}><ComponentRows components={c.components} onReview={onReview} /></ul>
        </li>
      ) : (
        <li key={"q:" + c.key} className="eb-sbg-part">
          <div className="eb-sbg-part-row">
            <span className="eb-sbg-part-name"><bdi>{nameOf(c.labels)}</bdi>{c.codes.length > 0 && <span className="eb-sbg-code"><bdi>{c.codes.join(" · ")}</bdi></span>}</span>
            <span className="eb-sbg-weight">{c.weightPermille !== null ? weightText(c.weightPermille) : ""}</span>
            <span className={"eb-sbg-mark" + (c.state === "counted" ? "" : " is-words")}>{componentText(c)}</span>
          </div>
          <Attempts item={c} />
          {onReview && <button type="button" className="eb-sbg-review-link" onClick={() => onReview(c.key)} aria-label={"اطلب مراجعة العلامة: " + nameOf(c.labels)}>اطلب مراجعة</button>}
        </li>
      )))}
    </>
  );
}

/** A count of the certificate as a bar: what is earned, up to what is required (the server's numbers; the bar is decoration). */
function CountMeter({ count }: { count: SbCount }) {
  const max = Math.max(count.min, count.earned, 1);
  const pct = Math.round((Math.min(count.earned, max) / max) * 100);
  return <span className={"eb-sbg-meter" + (count.earned >= count.min ? " is-met" : "")} aria-hidden="true"><span style={{ inlineSize: pct + "%" }} /></span>;
}

const STEP_WORD: Record<PlanTone, string> = { danger: "عاجل", warn: "انتبه", todo: "المطلوب", wait: "بانتظار", done: "أُنجز" };
function StepIcon({ tone }: { tone: PlanTone }) {
  if (tone === "done") return <IconCheck size={18} aria-hidden="true" />;
  if (tone === "danger" || tone === "warn") return <IconWarning size={18} aria-hidden="true" />;
  return <IconInfo size={18} aria-hidden="true" />;
}
function Step({ step }: { step: PlanStep }) {
  return (
    <li className={"eb-sbg-step is-" + step.tone}>
      <span className="eb-sbg-step-icon"><StepIcon tone={step.tone} /></span>
      <div className="eb-sbg-step-body">
        <p className="eb-sbg-step-title"><span className="eb-sbg-step-tag">{STEP_WORD[step.tone]}</span>{step.title && <bdi>{step.title}</bdi>}</p>
        <p className="eb-sbg-step-text">{step.text}</p>
        {step.details.map((d, i) => <p key={i} className="eb-sbg-step-detail">{d}</p>)}
        {step.next && <p className="eb-sbg-step-next">{step.next}</p>}
      </div>
    </li>
  );
}

/** A link inside the page: it scrolls and moves the keyboard there, and never touches the address (the portal's address names the view). */
function Jump({ to, children }: { to: string; children: ReactNode }) {
  return <a href={"#" + to} onClick={e => { e.preventDefault(); const el = document.getElementById(to); if (el instanceof HTMLDetailsElement) { el.open = true; el.querySelector("summary")?.focus({ preventScroll: true }); } else if (el) { el.tabIndex = -1; el.focus({ preventScroll: true }); } el?.scrollIntoView?.({ block: "start" }); }}>{children}</a>;
}

/** «تطوّر علاماتي»: what was sat more than once, then every sitting, oldest first. Nothing without an exam grade. */
function Development({ timeline }: { timeline: SbSitting[] }) {
  const retakes = retakesOf(timeline);
  return (
    <section id="eb-sbg-development" className="eb-sbg-panel" aria-labelledby="eb-sbg-development-title">
      <h2 id="eb-sbg-development-title" className="eb-sbg-h2">تطوّر علاماتي</h2>
      {retakes.length > 0 && (
        <ul className="eb-sbg-retakes" aria-label="امتحانات أعدتها">
          {retakes.map(r => (
            <li key={r.key}><bdi>{nameOf(r.labels)}</bdi>: <strong>{r.steps.map(s => s.exam).join("، ثم ")}</strong>
              {r.change !== null && <span className={"eb-sbg-change" + (r.change > 0 ? " is-up" : "")}>{changeText(r.change)}</span>}</li>
          ))}
        </ul>
      )}
      <ol className="eb-sbg-timeline" aria-label="علاماتي بحسب المواعيد">
        {timeline.map((t, i) => (
          <li key={i}>
            <p className="eb-sbg-timeline-when"><strong>{t.session || "بلا موعد مسجَّل"}</strong>{t.date && <span className="eb-sbg-muted"> · <bdi>{dateText(t.date)}</bdi></span>}</p>
            <ul>{t.grades.map((g, j) => <li key={j}><bdi>{nameOf(g.labels)}</bdi>: <strong>{attemptText({ status: g.status, exam: g.exam, magen: g.magen, session: "", counted: g.counted })}</strong></li>)}</ul>
          </li>
        ))}
      </ol>
      {timeline.some(t => !t.date) && <p className="eb-sbg-muted">العلامات التي لم تسجّل المدرسة تاريخ امتحانها تأتي في الآخر.</p>}
    </section>
  );
}

/**
 * The page. Standalone (`onBack`) it is a full view with «العودة إلى لوحتي»; `embedded` it is the portal's «بجروتي+» view (the
 * portal's own view bar is the way back).
 */
export default function StudentBagrutPage({ card, stale, token, onBack, onOpenMaterial, embedded = false }: { card: StudentBagrutCard; stale: boolean; token: string; onOpenMaterial?: (courseId: string, moduleId: string) => void; onBack?: () => void; embedded?: boolean }) {
  const words = certificateWords(card.certificate.status);
  const { units, fiveUnitSubjects } = card.certificate;
  const plan = bagrutPlan(card), counts = standingCounts(card);
  const today = useSchoolDay(), exams = examsAhead(card, today), next = exams[0];
  const papers = papersOf(card), timeline = Array.isArray(card.timeline) ? card.timeline : [];
  const [picked, setPicked] = useState<{ key: string } | null>(null), [asking, setAsking] = useState(true);   // BGR57
  const review = asking ? (key: string) => setPicked({ key }) : null;
  // BGR58: what the teacher sent stands under the paper's first exam ahead; the papers without a date ahead are listed after them.
  const sent = card.materials || [], dated = new Set(exams.map(e => e.questionnaire));
  const Title = embedded ? "h2" : "h1";
  const content = (
    <>
      {!embedded && onBack && (
        <div className="eb-sbg-bar">
          <button type="button" className="eb-button is-quiet is-small" onClick={onBack}>
            <IconChevronBack size={18} className="eb-flip-rtl" aria-hidden="true" />العودة إلى لوحتي
          </button>
        </div>
      )}
      <header className={"eb-sbg-head eb-sbg-hero is-" + words.tone}>
        <span className="eb-sbg-hero-icon" aria-hidden="true"><IconGraduation size={28} /></span>
        <div className="eb-sbg-hero-text">
          <p className="eb-sbg-eyebrow">بجروتي+</p>
          <Title id="eb-sbg-title" className="eb-sbg-title">بطاقتي في البجروت</Title>
          <p className="eb-sbg-sub">
            <span>{card.cohort.label}</span>{card.className && <span> · {card.className}</span>}
            {card.track && <span> · المسار: <bdi>{nameOf(card.track.labels)}</bdi></span>}
          </p>
        </div>
      </header>
      {stale && <p className="platform-notice" role="status">تعذّر تحديث البطاقة الآن. المعروض آخر ما قُرئ في هذه الجلسة.</p>}

      <section className="eb-sbg-panel eb-sbg-glance" aria-labelledby="eb-sbg-glance-title">
        <h2 id="eb-sbg-glance-title" className="eb-sbg-h2">نظرة سريعة</h2>
        <ul className="eb-sbg-tiles">
          <li><span>مواد نجحت فيها</span><strong>{counts.passed} من {card.subjects.length}</strong></li>
          <li><span>استمارات لها علامة</span><strong>{papers.filter(p => p.paper.state === "counted").length} من {papers.length}</strong></li>
          <li className={next && next.days <= 7 ? "is-soon" : undefined}><span>امتحانك القادم</span><strong>{next ? inDays(next.days) : "لا موعد لما ينقصك"}</strong>{next && <span className="eb-sbg-muted"><bdi>{nameOf(next.labels)}</bdi></span>}</li>
        </ul>
        <nav className="eb-sbg-jumps" aria-label="أقسام البطاقة">
          <Jump to="eb-sbg-plan">خطتي</Jump><Jump to="eb-sbg-exams">{sent.length > 0 ? "امتحاناتي ومواد معلّمي" : "امتحاناتي"}</Jump>{timeline.length > 0 && <Jump to="eb-sbg-development">تطوّر علاماتي</Jump>}<Jump to="eb-sbg-whatif">ماذا لو؟</Jump><Jump to="eb-sbg-reviews">مراجعة علامة</Jump><Jump to="eb-sbg-subjects">موادي</Jump>
        </nav>
      </section>

      <section className={"eb-sbg-panel eb-sbg-cert is-" + words.tone} aria-labelledby="eb-sbg-cert-title">
        <h2 id="eb-sbg-cert-title" className="eb-sbg-h2">حالة الشهادة</h2>
        <p className="eb-sbg-status"><StatusBadge tone={words.tone}>{words.label}</StatusBadge> <span>{words.line}</span></p>
        <dl className="eb-sbg-counts">
          <div><dt>الوحدات المنجَزة</dt><dd>{units.earned} من {units.min}</dd><CountMeter count={units} /></div>
          <div><dt>مواد 5 وحدات</dt><dd>{fiveUnitSubjects.earned} من {fiveUnitSubjects.min}</dd><CountMeter count={fiveUnitSubjects} /></div>
        </dl>
        {card.subjects.length > 0 && (
          <ul className="eb-sbg-tally" aria-label="موادي بحسب موقفها">
            <li className="is-success"><strong>{counts.passed}</strong><span>ناجحة</span></li>
            <li className="is-neutral"><strong>{counts.open}</strong><span>لم تكتمل</span></li>
            {counts.attention > 0 && <li className="is-danger"><strong>{counts.attention}</strong><span>تحتاج انتباهًا</span></li>}
            {counts.waiting > 0 && <li className="is-info"><strong>{counts.waiting}</strong><span>بانتظار قرار</span></li>}
          </ul>
        )}
        {card.certificate.reasons.length > 0 && (
          <>
            <h3 className="eb-sbg-h3">ما ينقصك</h3>
            <ul className="eb-sbg-reasons">{card.certificate.reasons.map((r, i) => <li key={i}>{reasonText(r)}</li>)}</ul>
          </>
        )}
      </section>

      <section id="eb-sbg-plan" className="eb-sbg-panel eb-sbg-plan" aria-labelledby="eb-sbg-plan-title">
        <h2 id="eb-sbg-plan-title" className="eb-sbg-h2">خطتي للبجروت الكامل</h2>
        <div className={"eb-sbg-verdict is-" + plan.tone}>
          <p className="eb-sbg-verdict-title">{plan.title}</p>
          <p className="eb-sbg-verdict-text">{plan.text}</p>
        </div>
        {plan.steps.length > 0 && (
          <>
            <h3 className="eb-sbg-h3">ما عليّ فعله</h3>
            <ol className="eb-sbg-steps" aria-label="ما عليّ فعله">{plan.steps.map(st => <Step key={st.key} step={st} />)}</ol>
          </>
        )}
        {plan.done.length > 0 && (
          <>
            <h3 className="eb-sbg-h3">ما أنجزته</h3>
            <ul className="eb-sbg-steps is-done" aria-label="ما أنجزته">{plan.done.map(st => <Step key={st.key} step={st} />)}</ul>
          </>
        )}
      </section>

      {card.subjects.length > 0 && (
        <section className="eb-sbg-panel" aria-labelledby="eb-sbg-summary-title">
          <h2 id="eb-sbg-summary-title" className="eb-sbg-h2">ملخّص علاماتي</h2>
          <div className="eb-sbg-table-wrap">
            <table className="eb-sbg-table">
              <thead><tr><th scope="col">المادة</th><th scope="col">الوحدات</th><th scope="col" className="is-cover">ما أُنجز من وزنها</th><th scope="col">العلامة النهائية</th><th scope="col">الموقف</th></tr></thead>
              <tbody>
                {card.subjects.map(s => {
                  const standing = standingWords(s.standing);
                  return (
                    <tr key={s.subjectId} className={"is-" + standing.tone}>
                      <th scope="row"><a href={"#eb-sbg-subject-" + s.subjectId} onClick={e => { e.preventDefault(); document.getElementById("eb-sbg-subject-" + s.subjectId)?.scrollIntoView?.({ block: "start" }); }}><bdi>{nameOf(s.labels)}</bdi></a></th>
                      <td data-label="الوحدات">{s.units !== null ? s.units : "—"}</td>
                      <td className="is-cover" data-label="ما أُنجز من وزنها"><span className="eb-sbg-cover-cell"><span className="eb-sbg-cover" aria-hidden="true"><span style={{ inlineSize: coveredText(s.coveredWeightPermille) }} /></span>{coveredText(s.coveredWeightPermille)}</span></td>
                      <td className="eb-sbg-table-final" data-label="العلامة النهائية">{s.final !== null ? s.final : "—"}</td>
                      <td data-label="الموقف"><StatusBadge tone={standing.tone}>{standing.label}</StatusBadge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section id="eb-sbg-exams" tabIndex={-1} className="eb-sbg-panel" aria-labelledby="eb-sbg-exams-title">
        <h2 id="eb-sbg-exams-title" className="eb-sbg-h2">امتحاناتي القادمة</h2>
        {exams.length === 0
          ? <p className="eb-sbg-muted">لا موعد امتحان قادم مسجَّل لمكوّن ينقصك.</p>
          : (
            <ul className="eb-sbg-exams">
              {exams.map((e, i) => (
                <li key={i} className="eb-sbg-exam">
                  <span className="eb-sbg-exam-date"><bdi>{dateText(e.date)}</bdi>{e.session && <span className="eb-sbg-muted"> · {e.session}</span>}<span className={"eb-sbg-countdown" + (e.days <= 7 ? " is-soon" : "")}>{inDays(e.days)}</span></span>
                  <span className="eb-sbg-exam-name"><bdi>{nameOf(e.labels)}</bdi>{e.codes.length > 0 && <span className="eb-sbg-code"><bdi>{e.codes.join(" · ")}</bdi></span>}</span>
                  <ul className="eb-sbg-exam-asks">
                    {e.subjects.map(s => <li key={s.subjectId}><bdi>{nameOf(s.labels)}</bdi>: {examAskText(s.required)}{e.magen !== null && s.required.kind === "required" ? " في الامتحان (مجينك " + e.magen + ")" : ""}</li>)}
                  </ul>
                  {exams.findIndex(x => x.questionnaire === e.questionnaire) === i && <StudentBagrutMaterials materials={sent.filter(m => m.questionnaire === e.questionnaire)} onOpen={onOpenMaterial} />}
                </li>
              ))}
            </ul>
          )}
        <StudentBagrutMaterials named materials={sent.filter(m => !dated.has(m.questionnaire))} onOpen={onOpenMaterial} />
        {card.materials === null && <p className="eb-sbg-muted" role="status">تعذّر الآن تحميل ما أرسله معلّمك من مواد. افتح البطاقة من جديد بعد قليل.</p>}
        {exams.length > 0 && (
          <p className="eb-sbg-calendar">
            <button type="button" className="eb-button is-small" onClick={() => downloadFile(new Blob([calendarFile(examsAhead(card, schoolDay(Date.now())), Date.now())], { type: "text/calendar;charset=utf-8" }), "bagrut-exams.ics")}>أضف المواعيد إلى تقويمي</button>
            <span className="eb-sbg-muted">ملف تفتحه بتطبيق التقويم في هاتفك أو حاسوبك. إن غيّرت المدرسة موعدًا فنزّله من جديد، واحذف الموعد القديم إن بقي في تقويمك.</span>
          </p>
        )}
      </section>

      {timeline.length > 0 && <Development timeline={timeline} />}

      <StudentBagrutWhatIf key={token} card={card} token={token} />

      <StudentBagrutReviews key={"r" + token} card={card} token={token} picked={picked} onWritable={setAsking} />

      <section id="eb-sbg-subjects" className="eb-sbg-panel" aria-labelledby="eb-sbg-subjects-title">
        <h2 id="eb-sbg-subjects-title" className="eb-sbg-h2">موادي بالتفصيل</h2>
        {card.subjects.length === 0 && <p className="eb-sbg-muted">لم تُحدَّد موادك بعد. راجع مربّي صفك.</p>}
        {card.subjects.map(s => {
          const standing = standingWords(s.standing);
          return (
            <article key={s.subjectId} id={"eb-sbg-subject-" + s.subjectId} className={"eb-sbg-subject is-" + standing.tone} aria-labelledby={"eb-sbg-subject-h-" + s.subjectId}>
              <div className="eb-sbg-subject-head">
                <h3 id={"eb-sbg-subject-h-" + s.subjectId} className="eb-sbg-h3"><bdi>{nameOf(s.labels)}</bdi></h3>
                {s.units !== null && <span className="eb-sbg-muted">{s.units} وحدات</span>}
                <StatusBadge tone={standing.tone}>{standing.label}</StatusBadge>
                {s.final !== null && <span className="eb-sbg-final" aria-label={"العلامة النهائية: " + s.final}>{s.final}</span>}
              </div>
              <p className="eb-sbg-subject-line">{subjectLine(s, card.passMark)}</p>
              <div className="eb-sbg-parts-head" aria-hidden="true"><span>المكوّن</span><span>الوزن</span><span>علامتي</span></div>
              <ul className="eb-sbg-parts" aria-label={"مكوّنات " + nameOf(s.labels)}><ComponentRows components={s.components} onReview={review} /></ul>
            </article>
          );
        })}
      </section>

      {card.others.length > 0 && (
        <section className="eb-sbg-panel" aria-labelledby="eb-sbg-others-title">
          <h2 id="eb-sbg-others-title" className="eb-sbg-h2">علامات أخرى مسجَّلة</h2>
          <p className="eb-sbg-muted">علامات مسجَّلة لك في استمارات ليست ضمن مواد خطتك الآن.</p>
          <ul className="eb-sbg-parts" aria-label="علامات أخرى مسجَّلة"><ComponentRows components={card.others} onReview={review} /></ul>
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

      <p className="eb-sbg-foot">العلامات يُدخلها طاقم المدرسة، والحسابات بحسب قواعد طبقتك. الخطة أعلاه مبنية على هذه العلامات نفسها. إن رأيت علامة ناقصة أو خطأً فراجع مربّي صفك.</p>
    </>
  );
  return embedded
    ? <div className="eb-sbg-surface is-embedded">{content}</div>
    : <main className="student-portal eb-student-shell eb-sbg-surface" dir="rtl">{content}</main>;
}
