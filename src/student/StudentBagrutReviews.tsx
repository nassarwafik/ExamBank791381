import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { REVIEW_ANSWER, REVIEW_REASON, reviewDay } from "./studentBagrutReviewWords";
import { componentText, gradeOf, nameOf, papersOf, type SbLabels, type SbQuestionnaire, type StudentBagrutCard } from "./studentBagrutView";

/**
 * BGR57 — «طلبات مراجعة العلامات» (docs/enterprise-bagrut-bgr-plan.md §65; owner decisions 2026-12-24): the student asks the school to check
 * one questionnaire of their card — a reason of a fixed list and, if they wish, the grade they think is right — and reads the answer. The
 * server decides who the student is, what may be asked and when again; a request changes no grade.
 */
type Review = { questionnaire: string; labels: SbLabels; codes: string[]; reason: string; expected: number | null; askedAt: string; status: string; answer: string | null; answeredAt: string | null };
type Answer = { ok?: unknown; writable?: unknown; magen?: unknown; againAt?: unknown; reviews?: unknown; error?: unknown };
type Read = { card: StudentBagrutCard; reviews: Review[] | null; writable: boolean; magen: string[] };

/** The reasons that fit what is on record (the server refuses the others too). */
const reasonsFor = (paper: SbQuestionnaire, magen: string[]): string[] => Object.keys(REVIEW_REASON).filter(r =>
  r === "exam" ? paper.attempts.some(a => a.exam !== null) : r === "status" ? paper.attempts.some(a => a.status !== "graded") : r === "magen" ? magen.includes(paper.key) || paper.attempts.some(a => a.magen !== null) : true);
const readOf = (card: StudentBagrutCard, j: Answer | null): Read => ({ card, reviews: j && j.ok === true && Array.isArray(j.reviews) ? (j.reviews as Review[]) : null, writable: Boolean(j && j.writable === true), magen: j && Array.isArray(j.magen) ? (j.magen as string[]) : [] });

export default function StudentBagrutReviews({ card, token, picked, onWritable }: { card: StudentBagrutCard; token: string; picked: { key: string } | null; onWritable: (writable: boolean) => void }) {
  const papers = useMemo(() => [...papersOf(card).map(p => p.paper), ...card.others], [card]);
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<Read | null>(null);
  const [retry, setRetry] = useState(0);
  const [questionnaire, setQuestionnaire] = useState("");
  const [reason, setReason] = useState("");
  const [expected, setExpected] = useState("");
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDetailsElement>(null), first = useRef<HTMLSelectElement>(null);
  const waits = useRef<{ key: string } | null>(null);   // a pick made before its form was on screen

  useEffect(() => {
    let live = true;
    fetch("/api/student-bagrut-review", { headers: { "x-student-token": token, Authorization: "Bearer " + token } })
      .then(async r => (r.ok ? ((await r.json()) as Answer) : null)).catch(() => null).then(j => {
        if (!live) return;
        // A failed re-read keeps the list this card already has.
        setRead(prev => (!j && prev && prev.reviews && prev.card === card ? prev : readOf(card, j)));
        if (j && j.ok === true) onWritable(j.writable === true);
      });
    return () => { live = false; };
  }, [card, token, retry, onWritable]);

  // «اطلب مراجعة» beside a grade opens the form on that questionnaire.
  const [taken, setTaken] = useState(picked);
  if (picked !== taken) { setTaken(picked); if (picked) { setQuestionnaire(picked.key); setReason(""); setExpected(""); setProblem(""); setSent(""); setOpen(true); } }
  // The list may still be loading when the student presses it: the summary holds the focus until the form is there, and then the form's
  // first field takes it — in the same commit that shows the form — unless the student has moved the focus on, or closed the box, meanwhile.
  useLayoutEffect(() => { if (picked) { box.current?.scrollIntoView?.({ block: "start" }); (first.current || box.current?.querySelector("summary"))?.focus({ preventScroll: true }); waits.current = first.current ? null : picked; } }, [picked]);
  const formShown = open && Boolean(read && read.reviews && read.writable) && papers.length > 0;
  useLayoutEffect(() => {
    if (!picked || waits.current !== picked || !first.current) return;
    waits.current = null;
    const at = document.activeElement;
    if (!at || at === document.body || at === box.current?.querySelector("summary")) first.current.focus({ preventScroll: true });
  }, [formShown, picked]);

  const list = read ? read.reviews : null;
  const waiting = (list || []).filter(r => r.status === "open"), last = (list || []).filter(r => r.answer).sort((a, b) => String(b.answeredAt).localeCompare(String(a.answeredAt)))[0];
  const paper = papers.find(p => p.key === questionnaire), asked = waiting.some(r => r.questionnaire === questionnaire);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = expected.trim() && reason !== "status" ? gradeOf(expected) : null;
    setSent("");
    if (!paper) { setProblem("اختر الاستمارة أولًا."); return; }
    if (asked) { setProblem("لك طلب مفتوح لهذه الاستمارة. انتظر الردّ عليه."); return; }
    if (!reason) { setProblem("اختر سبب الطلب."); return; }
    if (expected.trim() && reason !== "status" && value === null) { setProblem("العلامة رقم من 0 إلى 100، أو اترك الخانة فارغة."); return; }
    setBusy(true); setProblem("");
    try {
      const r = await fetch("/api/student-bagrut-review", { method: "POST", headers: { "Content-Type": "application/json", "x-student-token": token, Authorization: "Bearer " + token }, body: JSON.stringify({ questionnaire, reason, expected: value }) });
      const j = (await r.json().catch(() => null)) as Answer | null;
      if (r.ok && j && j.ok === true) { setRead(readOf(card, j)); setSent("أُرسل طلبك إلى المدرسة. يظهر الردّ هنا."); setQuestionnaire(""); setReason(""); setExpected(""); }
      else {
        setProblem(r.status === 401 ? "انتهت جلستك. سجّل الدخول من جديد ثم أعد الإرسال." : j && typeof j.error === "string" ? j.error + (typeof j.againAt === "string" ? " يمكنك الطلب من جديد في " + reviewDay(j.againAt) + "." : "") : "تعذّر إرسال الطلب. أعد المحاولة.");
        setRetry(n => n + 1);
      }
    } catch { setProblem("تعذّر التأكد من إرسال الطلب. راجع «طلباتي» ثم أعد المحاولة إن لم يظهر فيها."); setRetry(n => n + 1); }   // it may have arrived: the list says
    finally { setBusy(false); }
  }

  return (
    <details className="eb-sbg-panel eb-sbg-whatif" id="eb-sbg-reviews" ref={box} open={open} onToggle={e => { setOpen(e.currentTarget.open); if (!e.currentTarget.open) waits.current = null; }}>
      <summary>
        <h2 className="eb-sbg-h2">طلبات مراجعة العلامات</h2>
        <span className="eb-sbg-muted">{waiting.length > 0 ? "بانتظار الردّ: " + waiting.length + "." : last ? "آخر ردّ: " + (REVIEW_ANSWER[last.answer || ""] || "—") + "." : "علامة تظنّها غير صحيحة؟ اطلب من المدرسة أن تراجعها."}</span>
      </summary>
      {!open ? null : !read ? <p className="eb-sbg-muted" role="status">جارٍ التحميل…</p> : (
        <>
          {!list && <p className="eb-sbg-whatif-problem" role="alert">تعذّر تحميل طلباتك. <button type="button" className="eb-button is-quiet is-small" onClick={() => { setRead(null); setRetry(n => n + 1); }}>أعد المحاولة</button></p>}
          {list && !read.writable && <p className="eb-sbg-muted">طبقتك مؤرشفة: لا تُرسل فيها طلبات جديدة.</p>}
          {list && read.writable && (papers.length === 0 ? <p className="eb-sbg-muted">لا استمارات في بطاقتك الآن.</p> : (
            <form className="eb-sbg-whatif-form" onSubmit={e => void send(e)} noValidate aria-label="طلب مراجعة علامة">
              <label className="is-wide">الاستمارة
                <select ref={first} value={questionnaire} onChange={e => { setQuestionnaire(e.target.value); setReason(""); setExpected(""); setProblem(""); }}>
                  <option value="">— اختر —</option>
                  {papers.map(p => <option key={p.key} value={p.key}>{nameOf(p.labels, "استمارة") + (p.codes.length ? " " + p.codes.join(" · ") : "") + " (" + componentText(p) + ")"}</option>)}
                </select>
              </label>
              <label className="is-wide">السبب
                <select value={reason} disabled={!paper} onChange={e => { setReason(e.target.value); setProblem(""); }}>
                  <option value="">— اختر —</option>
                  {paper && reasonsFor(paper, read.magen).map(r => <option key={r} value={r}>{REVIEW_REASON[r]}</option>)}
                </select>
              </label>
              {reason !== "status" && <label>العلامة التي تظنّها صحيحة (اختياري)<input inputMode="numeric" dir="ltr" maxLength={3} value={expected} onChange={e => setExpected(e.target.value)} /></label>}
              <button type="submit" className="eb-button" disabled={busy}>أرسل الطلب</button>
            </form>
          ))}
          {problem && <p className="eb-sbg-whatif-problem" role="alert">{problem}</p>}
          <p role="status" className="eb-sbg-sent">{sent}</p>
          <p className="eb-sbg-muted">يصل الطلب إلى مربّي صفك ومركّز الطبقة. الطلب لا يغيّر علامة؛ إن صُحّحت ظهرت في بطاقتك.</p>
          {list && list.length > 0 && (
            <ul className="eb-sbg-reviews" aria-label="طلباتي">
              {list.map(r => (
                <li key={r.questionnaire + r.askedAt}>
                  <p><strong><bdi>{nameOf(r.labels, "استمارة")}</bdi></strong> — {REVIEW_REASON[r.reason] || "—"}{r.expected !== null && <> (أظنّها {r.expected})</>}</p>
                  <p className="eb-sbg-muted">أُرسل في <bdi>{reviewDay(r.askedAt)}</bdi></p>
                  <p>{r.answer ? <>الردّ في <bdi>{reviewDay(r.answeredAt || "")}</bdi>: <strong>{REVIEW_ANSWER[r.answer] || "—"}</strong></> : "بانتظار الردّ"}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </details>
  );
}
