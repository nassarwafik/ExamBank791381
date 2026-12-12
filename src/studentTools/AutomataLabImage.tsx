import { useEffect, useRef } from "react";
import { KIND_LABEL, type AutomatonKind } from "./automataLab";
import type { LabReview } from "./automataLabImage";
import type { LabPictureState } from "./useLabPicture";

/** «الأوتومات المنتهي، وأوتومات المكدّس، وآلة تورنغ»: what a lab of these kinds reads from a picture. */
function readKinds(kinds: readonly AutomatonKind[]): string {
  const names = [kinds.some(k => k === "DFA" || k === "NFA") && "الأوتومات المنتهي", kinds.includes("PDA") && "أوتومات المكدّس", kinds.includes("TM") && "آلة تورنغ"].filter(Boolean);
  return names.join("، و");
}

/**
 * AUTO-I1 (docs/enterprise-automata-image-i1.md; owner decision 2026-12-11) — «آلة من صورة» in the TEACHER's automata lab of a course
 * book: ONE chosen picture, from the choice to the review.
 *   ١ the picture is copied on this device (reduced, re-encoded: automataLabImage.ts) and SHOWN — nothing is sent yet;
 *   ٢ the teacher is told what pressing «اقرأ الآلة من الصورة» does (the picture goes to an outside AI service, each picture is counted,
 *     no students' names or personal data in it, the machine in the lab is replaced) and presses it — or «إلغاء»: nothing was sent;
 *   ٣ the answer is read strictly (the lab's own file reader) and handed to the lab as a DRAFT; the panel stays with the picture, what
 *     was read and the server's notes, so the teacher compares and corrects. «أخفِ الصورة» closes it.
 * The picture lives here only (an object URL, released when the panel closes): never stored, never in the saved machine.
 * useLabPicture.ts holds the picture's state in the LAB (so it survives the lab's change of layout); this component only shows it.
 * AUTO-I2 (docs/enterprise-automata-image-i2.md) — the kinds this lab opens are read (a finite automaton, a push-down automaton, a Turing
 * machine); the states are drawn where the picture has them when their places were read; and «راجِع هذه أولًا» names the states and the
 * arrows that were not read with confidence — a press chooses one on the drawing where the drawing is beside the panel (`onPick`).
 * A mark is a hint to look, said so: what carries no mark is compared with the picture too.
 */
export default function AutomataLabImage({ state, kinds, marks, built, studio, onRead, onRestore, onPick, onClose }: {
  state: LabPictureState;
  /** The kinds of machine this lab opens: what is read from a picture. */
  kinds: readonly AutomatonKind[];
  /** What to look at first, of the machine as it is NOW in the lab (a state or an arrow the teacher removed is no longer named). */
  marks: LabReview;
  /** Chooses a state on the drawing — given only where the drawing is beside this panel. */
  onPick?: (state: string) => void;
  /** A machine is being built in the lab: reading replaces it (said before the teacher confirms). */
  built: boolean;
  studio: boolean;
  onRead: (picture: Blob) => void;
  /** «أعد آلتي السابقة»: given by the lab after a reading replaced a machine being built. */
  onRestore?: () => void;
  onClose: () => void;
}) {
  const { phase, url } = state;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const picture = url && <img className="alab-image-picture" src={url} alt="الصورة التي اخترتها لرسم الآلة" data-testid="alab-image-picture" />;
  return (
    <section className={"alab-image" + (studio ? " is-studio" : "")} aria-labelledby="alab-image-title" data-testid="alab-image" data-phase={phase.at}>
      <h4 id="alab-image-title" ref={heading} tabIndex={-1} className="alab-image-title">{phase.at === "review" ? "آلة من صورة: مسودة للمراجعة" : "آلة من صورة"}</h4>
      {phase.at === "preparing" && <p className="stt-hint" role="status">جارٍ تجهيز الصورة على جهازك…</p>}
      {(phase.at === "confirm" || phase.at === "reading") && <>
        {picture}
        <ul className="alab-list alab-image-terms" data-testid="alab-image-terms">
          <li>عند الضغط تُرسل هذه الصورة إلى خدمة ذكاء اصطناعي خارجية لتُقرأ منها الآلة. المنصة لا تحفظ الصورة.</li>
          <li>القراءة خدمة مدفوعة، وتُحسب كل صورة.</li>
          <li>لا ترفع صورة فيها أسماء طلاب أو بيانات شخصية: الرسم وحده.</li>
          <li>يُقرأ من الصورة ما يفتحه هذا المختبر: {readKinds(kinds)}. ما يُقرأ مسودة قد تخطئ: راجعها بجانب الصورة قبل استعمالها.</li>
          {built && <li><strong>في المختبر آلة تعمل عليها: ستحلّ الآلة المقروءة محلّها.</strong> يمكنك إعادتها بعد القراءة.</li>}
        </ul>
        <div className="stt-row">
          <button type="button" className="stt-btn is-primary" disabled={phase.at === "reading"} onClick={() => onRead(phase.picture)} data-testid="alab-image-read">اقرأ الآلة من الصورة</button>
          <button type="button" className="stt-btn" onClick={onClose} data-testid="alab-image-cancel">إلغاء</button>
        </div>
        {phase.at === "reading" && <p className="stt-hint" role="status">جارٍ قراءة الصورة… قد يستغرق ذلك نصف دقيقة.</p>}
      </>}
      {phase.at === "review" && <>
        <p className="alab-image-read" role="status" data-testid="alab-image-result">
          قُرئ من الصورة: {KIND_LABEL[phase.kind]}، {phase.summary}. <strong>هذه مسودة</strong>: قارنها بالصورة حالةً حالةً وسهمًا سهمًا، وصحّح ما يلزم في المختبر.
          {phase.states > 1 && (phase.placed ? " الحالات مرسومة بترتيبها في الصورة." : " لم تُؤخذ أماكن الحالات من الصورة: رتّبها المختبر، وحرّكها كما تشاء.")}
        </p>
        {marks.states.length + marks.arrows.length > 0 && (
          <div className="alab-image-marks" data-testid="alab-image-marks">
            <p className="stt-label">راجِع هذه أولًا</p>
            <p className="stt-hint">لم تُقرأ بثقة، أو قُرئت ناقصة.{onPick ? " اضغط اسمًا ليُختار على الرسم." : ""} العلامة تلميح فقط: ما لا علامة عليه يُقارَن بالصورة أيضًا.</p>
            {marks.states.length > 0 && (
              <p className="alab-image-marked" data-testid="alab-image-marked-states">
                <span className="alab-picks-label">حالات:</span>
                {marks.states.map(q => onPick
                  ? <button key={q} type="button" dir="ltr" className="learning-autodesign-target" aria-label={"اختر " + q + " على الرسم"} onClick={() => onPick(q)}>{q}</button>
                  : <bdi key={q} dir="ltr" className="alab-image-mark">{q}</bdi>)}
              </p>
            )}
            {marks.arrows.length > 0 && (
              <p className="alab-image-marked" data-testid="alab-image-marked-arrows">
                <span className="alab-picks-label">أسهم:</span>
                {marks.arrows.map(([from, to]) => onPick
                  ? <button key={from + " " + to} type="button" dir="ltr" className="learning-autodesign-target" aria-label={"السهم من " + from + " إلى " + to + ": اختر " + from + " على الرسم"} onClick={() => onPick(from)}>{from} → {to}</button>
                  : <bdi key={from + " " + to} dir="ltr" className="alab-image-mark">{from} → {to}</bdi>)}
              </p>
            )}
          </div>
        )}
        {phase.notes.length > 0 && (
          <div data-testid="alab-image-notes">
            <p className="stt-label">ملاحظات القراءة</p>
            <ul className="alab-list">{phase.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
        )}
        {picture}
        <div className="stt-row">
          {onRestore && <button type="button" className="stt-btn" onClick={onRestore} data-testid="alab-image-restore">أعد آلتي السابقة</button>}
          <button type="button" className="stt-btn" onClick={onClose} data-testid="alab-image-close">أخفِ الصورة</button>
        </div>
      </>}
      {phase.at === "failed" && <>
        <p className="stt-error" role="alert" data-testid="alab-image-failed">{phase.message}</p>
        {picture}
        <div className="stt-row">
          {phase.again && <button type="button" className="stt-btn" onClick={() => onRead(phase.again!)} data-testid="alab-image-retry">أعد المحاولة</button>}
          <button type="button" className="stt-btn" onClick={onClose} data-testid="alab-image-close">إغلاق</button>
        </div>
      </>}
    </section>
  );
}
