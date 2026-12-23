import type { BuildView } from "./bagrutApi";

/** BGR45 — «ما ينقص الطبقة»: read from what is already on the page; each line opens the place where it is completed. */
export type MissingPlace = { tab: "rules" | "table" } | { classId: string } | { section: "classes" | "teachers" | "subject-teachers" };
export type StudentTwice = { name: string; classes: { classId: string; name: string }[] };
type Line = { key: string; text: string; go: MissingPlace; label: string };

function missingLines(view: BuildView, withoutSubjects: readonly string[], twice: readonly StudentTwice[]): Line[] {
  const rooms = view.homerooms.filter(c => !c.archived), named = (list: string[]) => list.map(n => "«" + n + "»").join("، ");
  const pending = view.teachers.filter(t => t.reinvite).map(t => t.displayName);
  const others = [...new Set(rooms.filter(c => c.teacherPending && c.teacherName && !pending.includes(c.teacherName)).map(c => c.teacherName))];
  const taught = new Set(view.subjectTeachers.flatMap(t => t.subjectIds)), free = view.subjects.filter(s => !taught.has(s.subjectId));
  return [
    ...(view.subjects.length ? [] : [{ key: "subjects", text: "لم تُفعَّل مواضيع الطبقة.", go: { tab: "rules" } as const, label: "تفعيل المواضيع" }]),
    ...(rooms.length ? [] : [{ key: "classes", text: "لا صف في الطبقة.", go: { section: "classes" } as const, label: "إنشاء صف" }]),
    ...rooms.filter(c => c.students === 0).map(c => ({ key: "empty-" + c.classId, text: "لا طلاب في الصف «" + c.name + "».", go: { classId: c.classId }, label: "إضافة طلاب " + c.name })),
    ...(view.subjects.length ? rooms.filter(c => withoutSubjects.includes(c.classId)).map(c => ({ key: "plan-" + c.classId, text: "لم تُختر مواضيع الصف «" + c.name + "».", go: { tab: "table" } as const, label: "اختيار مواضيع " + c.name })) : []),
    ...twice.map((t, i) => ({ key: "twice-" + i, text: t.name + " في أكثر من صف (" + t.classes.map(c => "«" + c.name + "»").join("، ") + ") فيُعدّ مرتين. " + (t.classes.every(c => rooms.some(r => r.classId === c.classId)) ? "أزله من الصف الذي أُضيف إليه بحسابه." : "أحد صفوفه مؤرشف: يخرجه المالك من الطبقة."), go: { section: "classes" } as const, label: "صفوف " + t.name })),
    ...(pending.length ? [{ key: "pending", text: "لم يفعّل حسابه بعد: " + named(pending) + ".", go: { section: "teachers" } as const, label: "روابط الدعوة" }] : []),
    ...(others.length ? [{ key: "pending-owner", text: "لم يفعّل حسابه بعد: " + named(others) + ". يصدر المالك رابطًا جديدًا له إذا انتهى رابطه.", go: { section: "classes" } as const, label: "صفوف الطبقة" }] : []),
    ...(free.length ? [{ key: "free", text: (free.length === view.subjects.length ? "لا معلّم مادة معيَّن" : "مواضيع بلا معلّم مادة: " + free.length) + " (اختياري: يُدخل المركّز والمربّي علاماتها).", go: { section: "subject-teachers" } as const, label: "تعيين معلّم مادة" }] : [])
  ];
}

export default function BagrutBuildMissing({ view, withoutSubjects, twice, onGo }: { view: BuildView; twice: readonly StudentTwice[]; withoutSubjects: readonly string[]; onGo: (place: MissingPlace) => void }) {
  const lines = missingLines(view, withoutSubjects, twice);
  return (
    <section className="eb-bg-section" aria-labelledby="eb-bg-build-missing">
      <h3 id="eb-bg-build-missing">ما ينقص الطبقة</h3>
      {lines.length === 0 ? <p className="eb-bg-hint">لا ينقصها شيء: الصفوف والطلاب والمواضيع والمعلمون مكتملون.</p> : (
        <ul className="eb-bg-build-list" aria-label="ما ينقص الطبقة">
          {lines.map(l => (
            <li key={l.key} className="eb-bg-build-row"><span>{l.text}</span><button type="button" className="eb-button is-small" onClick={() => onGo(l.go)}>{l.label}</button></li>
          ))}
        </ul>
      )}
    </section>
  );
}
