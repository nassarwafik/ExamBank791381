// ES8 — «الانتقال إلى الواجبات» from a finalized exam in the Exam Studio: App hands the assignments workspace a transient target (the exam's id and
// a sequence, like the lesson's «مهمة جديدة لهذه الحصة»), and the EXISTING wizard opens with that exam as its content and no class chosen. Nothing
// is created, assigned or published by it; nothing is persisted; a consumed target never replays.
export type ExamCompose = { examId: string; seq: number };
export const examComposeNote = (title: string) => "✓ اختير الامتحان «" + title + "». حدّد الصف والموعد ثم راجع قبل الإنشاء.";
export const EXAM_COMPOSE_LOST = "لم يعد الامتحان الذي جئت منه مفتوحًا. اختره من «اختيار الامتحان».";
