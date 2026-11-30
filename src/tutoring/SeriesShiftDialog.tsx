import { useState } from "react";
import Dialog from "../ui/Dialog";
import type { TeacherLesson } from "./tutoringApi";
import { isoToLocalInput, lessonWhen, lessonsCount, localInputToIso } from "./lessonTime";

// Tadris+ TU11 — «نقل هذه الحصة وما بعدها»: the teacher picks the NEW time of this lesson; the later planned lessons of its series move
// by the same amount (the server computes and checks it; this dialog only says how many and to when).
export default function SeriesShiftDialog({ lesson, following, busy, error, onClose, onSubmit }: {
  lesson: TeacherLesson; following: number; busy: boolean; error: string; onClose: () => void; onSubmit: (toAt: string) => void;
}) {
  const [when, setWhen] = useState(isoToLocalInput(lesson.scheduledAt));
  const toAt = localInputToIso(when);
  const changed = !!toAt && when !== isoToLocalInput(lesson.scheduledAt);   // compared as the teacher sees it (to the minute)
  const future = !!toAt && Date.parse(toAt) > Date.now();
  const canSubmit = !busy && changed && future;
  const total = following + 1;
  const formId = "eb-series-shift-form";
  return (
    <Dialog open title="نقل هذه الحصة وما بعدها" onClose={onClose} size="sm"
      footer={<><button type="button" className="eb-button" onClick={onClose}>إلغاء</button><button type="submit" form={formId} className="eb-button is-primary" disabled={!canSubmit}>{"نقل " + (total === 2 ? "الحصتين" : lessonsCount(total))}</button></>}>
      {error && <div className="platform-error" role="alert">{error}</div>}
      <form id={formId} className="eb-form-grid eb-lesson-form" onSubmit={e => { e.preventDefault(); if (canSubmit) onSubmit(toAt); }}>
        <p className="eb-dialog-lead eb-form-wide">الموعد الحالي: {lessonWhen(lesson.scheduledAt)}</p>
        <label className="eb-form-wide">الموعد الجديد لهذه الحصة<input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></label>
        <p className="eb-muted eb-form-wide" data-testid="series-shift-hint" aria-live="polite">{!changed ? "اختر موعدًا غير الموعد الحالي." : !future ? "الموعد الجديد يجب أن يكون في المستقبل." :
          (following > 0 ? "تنتقل هذه الحصة و" + (following === 1 ? "الحصة التي بعدها" : lessonsCount(following) + " بعدها") + " بالمقدار نفسه. " : "") + "تبقى الحصص المنتهية والملغاة كما هي، ويصل الطلاب إشعار بالموعد الجديد."}</p>
      </form>
    </Dialog>
  );
}
