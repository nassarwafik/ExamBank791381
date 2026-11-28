import { useState } from "react";
import Dialog from "../ui/Dialog";
import { SAVE_LABELS } from "../teacher/saveLabels";
import type { LessonFields, TeacherLesson } from "./tutoringApi";
import type { LessonRosterStudent } from "./LazyTutoringLessons";
import { isoToLocalInput, localInputToIso } from "./lessonTime";

// Tadris+ TU1 — one dialog for a lesson, in three modes:
//   create  the title, the time, the length and the teacher's private note;
//   edit    the same, for a lesson already planned (only the fields that changed are sent);
//   finish  after the lesson: the summary for the class and a note for each student; «حفظ وإنهاء الحصة» saves them and marks it done.
export type LessonDialogMode = "create" | "edit" | "finish";

const TITLE_MAX = 120, NOTE_MAX = 4000, STUDENT_NOTE_MAX = 2000;

export default function LessonDialog({ mode, lesson, students, busy, error, onClose, onSubmit }: {
  mode: LessonDialogMode; lesson: TeacherLesson | null; students: LessonRosterStudent[]; busy: boolean; error: string;
  onClose: () => void; onSubmit: (fields: LessonFields) => void;
}) {
  const [title, setTitle] = useState(lesson?.title || "");
  const [when, setWhen] = useState(isoToLocalInput(lesson?.scheduledAt || ""));
  const [duration, setDuration] = useState(lesson?.durationMinutes ? String(lesson.durationMinutes) : "60");
  const [teacherNote, setTeacherNote] = useState(lesson?.teacherNote || "");
  const [summary, setSummary] = useState(lesson?.studentSummary || "");
  const [notes, setNotes] = useState<Record<string, string>>({ ...(lesson?.studentNotes || {}) });
  const formId = "eb-lesson-form";
  const durationNumber = duration.trim() === "" ? 0 : Number(duration);
  const durationOk = Number.isInteger(durationNumber) && durationNumber >= 0 && durationNumber <= 600;
  const canSubmit = !busy && (mode === "finish" || (title.trim() !== "" && durationOk));
  const people = students.filter(s => !s.archived);

  function fields(): LessonFields {
    if (mode === "finish") {
      const clean: Record<string, string> = {};
      for (const [id, text] of Object.entries(notes)) if (text.trim()) clean[id] = text;
      return { studentSummary: summary, studentNotes: clean };
    }
    const all: LessonFields = { title: title.trim(), scheduledAt: localInputToIso(when), durationMinutes: durationNumber, teacherNote };
    if (mode === "create" || !lesson) return all;
    const changed: LessonFields = {};
    if (all.title !== lesson.title) changed.title = all.title;
    if (all.scheduledAt !== lesson.scheduledAt) changed.scheduledAt = all.scheduledAt;
    if (all.durationMinutes !== lesson.durationMinutes) changed.durationMinutes = all.durationMinutes;
    if (teacherNote !== lesson.teacherNote) changed.teacherNote = teacherNote;
    return changed;
  }

  const title_ = mode === "create" ? "حصة جديدة" : mode === "edit" ? "تعديل الحصة" : "إنهاء الحصة: " + (lesson?.title || "");
  const submitLabel = mode === "create" ? "إنشاء الحصة" : mode === "edit" ? SAVE_LABELS.saveChanges : "حفظ وإنهاء الحصة";
  return (
    <Dialog open title={title_} onClose={onClose} size="md"
      footer={<><button type="button" className="eb-button" onClick={onClose}>إلغاء</button><button type="submit" form={formId} className="eb-button is-primary" disabled={!canSubmit}>{submitLabel}</button></>}>
      {error && <div className="platform-error" role="alert">{error}</div>}
      <form id={formId} className="eb-form-grid eb-lesson-form" onSubmit={e => { e.preventDefault(); if (canSubmit) onSubmit(fields()); }}>
        {mode !== "finish" ? <>
          <label>عنوان الحصة<input value={title} onChange={e => setTitle(e.target.value)} maxLength={TITLE_MAX} placeholder="مثال: الحلقات التكرارية" autoComplete="off" /></label>
          <label>الموعد<input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} /></label>
          <label>المدة بالدقائق<input type="number" inputMode="numeric" min={0} max={600} step={5} value={duration} onChange={e => setDuration(e.target.value)} aria-invalid={!durationOk} /></label>
          <label className="eb-form-wide">ملاحظتي (لا يراها الطلاب)
            <textarea value={teacherNote} onChange={e => setTeacherNote(e.target.value)} maxLength={NOTE_MAX} rows={4} placeholder="ما أريد التركيز عليه في هذه الحصة" />
          </label>
        </> : <>
          <p className="eb-dialog-lead eb-form-wide">يظهر الملخص وملاحظة كل طالب له بعد إنهاء الحصة. كل طالب يرى ملاحظته فقط.</p>
          <label className="eb-form-wide">ملخص الحصة للطلاب
            <textarea value={summary} onChange={e => setSummary(e.target.value)} maxLength={NOTE_MAX} rows={4} placeholder="ما تعلّمناه اليوم وما المطلوب قبل الحصة القادمة" />
          </label>
          {people.length > 0 && <fieldset className="eb-form-wide eb-lesson-student-notes">
            <legend>ملاحظة لكل طالب (اختيارية)</legend>
            {people.map(s => (
              <label key={s.userId}>{s.displayName}
                <textarea value={notes[s.userId] || ""} onChange={e => setNotes(n => ({ ...n, [s.userId]: e.target.value }))} maxLength={STUDENT_NOTE_MAX} rows={2} />
              </label>
            ))}
          </fieldset>}
        </>}
      </form>
    </Dialog>
  );
}
