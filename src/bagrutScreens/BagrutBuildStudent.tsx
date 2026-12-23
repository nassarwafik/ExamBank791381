import { useState, type FormEvent } from "react";
import { bagrutBuildApi, type BuildClass, type BuildStudent } from "./bagrutApi";
import type { Run } from "./BagrutBuild";

/** BGR45 — one student of a class: corrects his name, moves him to another class of the layer, or takes a joined account out of it. */
export default function BagrutBuildStudent({ token, cohortId, room, classes, student, busy, act, confirm, onDone }: {
  token: string; cohortId: string; room: BuildClass; classes: BuildClass[]; student: BuildStudent; busy: boolean; act: Run;
  confirm: (ask: { title: string; message: string; confirmLabel: string }) => Promise<boolean>; onDone: (text: string) => void;
}) {
  const [open, setOpen] = useState<"" | "name" | "move">("");
  const [name, setName] = useState({ firstName: "", familyName: "", expectedProfileRevision: 0 });   // the version is the one these names were read at
  const [to, setTo] = useState("");
  const targets = classes.filter(c => c.classId !== room.classId && !c.archived);
  const s = student, show = (what: "name" | "move") => { setName({ firstName: s.firstName || "", familyName: s.familyName || "", expectedProfileRevision: s.profileRevision ?? 0 }); setTo(""); setOpen(open === what ? "" : what); };

  function rename(e: FormEvent) {
    e.preventDefault();
    void act(() => bagrutBuildApi.renameStudent(token, cohortId, room.classId, { userId: s.userId, ...name }), () => { setOpen(""); onDone("صُحّح الاسم."); }, "تعذّر تصحيح الاسم.");
  }
  async function move(e: FormEvent) {
    e.preventDefault();
    const target = targets.find(c => c.classId === to);
    if (!target) return;
    let pending = -1;
    await act(() => bagrutBuildApi.movePreview(token, cohortId, room.classId, to, s.userId), d => { pending = d.pendingGrading; }, "تعذّرت معاينة النقل.");
    if (pending < 0) return;
    if (pending > 0) { await confirm({ title: "لا يُنقل الآن", message: "لدى " + s.displayName + " أعمال تنتظر التصحيح في «" + room.name + "»: " + pending + ". يصحّحها مربّيه أولًا، ثم تنقله.", confirmLabel: "حسنًا" }); return; }
    if (!(await confirm({ title: "نقل الطالب", message: "ينتقل " + s.displayName + " من «" + room.name + "» إلى «" + target.name + "»" + (target.teacherName ? " عند المربّي " + target.teacherName : "") + ". حسابه وكلمة مروره وعلاماته في «بجروتي+» لا تتغيّر.", confirmLabel: "نقل" }))) return;
    await act(() => bagrutBuildApi.moveStudent(token, cohortId, room.classId, to, s.userId), () => { setOpen(""); onDone("انتقل " + s.displayName + " إلى «" + target.name + "»."); }, "تعذّر نقل الطالب.");
  }
  async function unenroll() {
    if (!(await confirm({ title: "إزالة الطالب من الصف", message: "يخرج " + s.displayName + " من هذا الصف. حسابه وصفه الأصلي ونتائجه هناك لا تتغيّر.", confirmLabel: "إزالة" }))) return;
    await act(() => bagrutBuildApi.unenrollStudent(token, cohortId, room.classId, s.userId), () => onDone("أُزيل " + s.displayName + " من الصف."), "تعذّرت إزالة الطالب.");
  }
  return (
    <li>
      <div className="eb-bg-build-row">
        <span><bdi>{s.displayName}</bdi>{s.shared && " · أُضيف بحسابه السابق"}</span>
        <span className="eb-bg-actions">
          {s.shared ? <button type="button" className="eb-button is-small" disabled={busy} aria-label={"إزالة " + s.displayName + " من الصف"} onClick={() => void unenroll()}>إزالة من الصف</button> : <>
            <button type="button" className="eb-button is-small" aria-expanded={open === "name"} aria-label={"تصحيح اسم " + s.displayName} onClick={() => show("name")}>تصحيح الاسم</button>
            {targets.length > 0 && <button type="button" className="eb-button is-small" aria-expanded={open === "move"} aria-label={"نقل " + s.displayName} onClick={() => show("move")}>نقل</button>}
          </>}
        </span>
      </div>
      {open === "name" && (
        <form className="eb-bg-build-form" aria-label={"تصحيح اسم " + s.displayName} onSubmit={rename}>
          <label className="eb-bg-field"><span>الاسم الشخصي</span><input required maxLength={80} value={name.firstName} onChange={e => setName(n => ({ ...n, firstName: e.target.value }))} /></label>
          <label className="eb-bg-field"><span>اسم العائلة</span><input required maxLength={80} value={name.familyName} onChange={e => setName(n => ({ ...n, familyName: e.target.value }))} /></label>
          <button type="submit" className="eb-button" disabled={busy}>حفظ الاسم</button>
        </form>
      )}
      {open === "move" && (
        <form className="eb-bg-build-form" aria-label={"نقل " + s.displayName} onSubmit={e => void move(e)}>
          <label className="eb-bg-field"><span>إلى الصف</span><select required value={to} onChange={e => setTo(e.target.value)}><option value="">اختر الصف</option>{targets.map(c => <option key={c.classId} value={c.classId}>{c.name}</option>)}</select></label>
          <button type="submit" className="eb-button" disabled={busy || !to}>معاينة النقل</button>
        </form>
      )}
    </li>
  );
}
