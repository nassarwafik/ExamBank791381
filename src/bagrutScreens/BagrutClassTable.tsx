import { useMemo, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { errorText } from "../userFacingErrors";
import StatusBadge from "../ui/StatusBadge";
import type { CompiledRules, StudentGrades } from "../bagrut/engine";
import { bagrutApi, type BagrutHomeroom, type BagrutScopeRef, type SaveItem, type SaveResult } from "./bagrutApi";
import { CERTIFICATE_LABEL, CERTIFICATE_TONE, questionnaireCode, questionnaireName, requiredText, subjectCode, subjectName } from "./bagrutText";
import BagrutClassSubjects from "./BagrutClassSubjects";
import { draftKey, entryCell, entryColumns, studentDraft, studentTakes, subjectCell, subjectsInUse, weightText, type Drafts } from "./bagrutView";

/**
 * BGR5 — «بجروتي+»: the class table (design record §8, §19): close to the sheet the homeroom teacher keeps today.
 *
 *   «نظرة عامة»      every student of the class against the subjects in use: the final where there is one, in words where there is not,
 *                    and the certificate status. Read only.
 *   one subject      FAST ENTRY: a column per component of the subject, a cell per student. A number is the grade; the school's status
 *                    words (חסם / חשד / غائب / معفى) are statuses; Enter moves down like a sheet. ONE save bar sends every changed cell,
 *                    each student with the revision the table was read at: a record changed elsewhere is refused for that student
 *                    alone and her cells stay on the screen. The final beside the cells is the ENGINE's, before and after the save.
 *
 * BGR10 — «مواضيع الصف» chooses the class's subjects once for all its students (BagrutClassSubjects.tsx). The overview and the entry
 * views follow each student's own subjects: a subject's entry lists only the students who learn it (or have a grade in it, or have
 * no subject chosen yet), and «كل طلاب الصف» shows the others. The questionnaire numbers are shown beside the names.
 *
 * A questionnaire that holds several attempts is not edited here: the cell says so and opens the student's card. An emptied cell
 * changes nothing (a grade is removed in the card, by the coordinator). Nothing here writes a zero for a missing grade.
 */
const SAVE_CHUNK = 60;
/** The view of the class's subjects (no subject id starts with "_": rules.ts ID_RE). */
const CLASS_SUBJECTS = "_class-subjects";
const REFUSAL: Record<string, string> = {
  BAGRUT_STALE: "تغيّر سجله منذ فتح الجدول", BAGRUT_GRADE_INVALID: "علامة أو حالة غير صالحة", BAGRUT_NOT_FOUND: "لم يعد في هذا الصف",
  BAGRUT_QUESTIONNAIRE_UNKNOWN: "استمارة غير معروفة في القواعد", BAGRUT_OPERATION_UNKNOWN: "عملية غير معروفة"
};

type Props = {
  token: string; scopeRef: BagrutScopeRef; compiled: CompiledRules | null; homerooms: BagrutHomeroom[];
  drafts: Drafts; onDrafts: Dispatch<SetStateAction<Drafts>>; onSaved: () => Promise<void>; onOpenStudent: (studentId: string) => void;
};

export default function BagrutClassTable({ token, scopeRef, compiled, homerooms, drafts, onDrafts, onSaved, onOpenStudent }: Props) {
  const [classId, setClassId] = useState(homerooms[0] ? homerooms[0].classId : "");
  const [view, setView] = useState("overview");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [everyone, setEveryone] = useState(false);
  const room = homerooms.find(h => h.classId === classId) || homerooms[0] || null;
  const students = useMemo(() => (room ? room.students : []), [room]);
  const subjects = useMemo(() => (compiled ? subjectsInUse(compiled, students) : []), [compiled, students]);
  const allQuestionnaires = useMemo(() => (compiled ? compiled.rules.questionnaires.map(q => q.key) : []), [compiled]);
  // Every student of the SCOPE with something typed: the one save bar sends them all, whichever class or subject is on screen.
  const pending = useMemo(() => {
    if (!compiled) return [];
    return homerooms.flatMap(h => h.students).map(s => ({ student: s, draft: studentDraft(compiled, s.userId, s.record, drafts, allQuestionnaires) })).filter(x => x.draft.ops.length || x.draft.invalid.length);
  }, [compiled, homerooms, drafts, allQuestionnaires]);
  const invalid = useMemo(() => new Set(pending.flatMap(p => p.draft.invalid)), [pending]);
  const changed = pending.filter(p => p.draft.ops.length);
  const cells = changed.reduce((n, p) => n + p.draft.ops.length, 0);
  const draftCount = Object.keys(drafts).length;

  if (!room) return <p className="eb-muted">لا يوجد صف تربوي في هذا النطاق بعد.</p>;

  function type(key: string, text: string) {
    const next = { ...drafts };
    if (text === "") delete next[key]; else next[key] = text;
    onDrafts(next);
    setNotice("");
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const { row, col } = e.currentTarget.dataset;
    const next = document.querySelector<HTMLInputElement>(`input[data-row="${Number(row) + 1}"][data-col="${col}"]`);
    if (next) { next.focus(); next.select(); }
  }

  async function save() {
    if (busy || !changed.length || invalid.size) return;
    setBusy(true); setError(""); setNotice("");
    const items: SaveItem[] = changed.map(p => ({ studentId: p.student.userId, expectedRev: p.student.record.rev, ops: p.draft.ops }));
    const results: SaveResult[] = [];
    try {
      for (let i = 0; i < items.length; i += SAVE_CHUNK) results.push(...(await bagrutApi.save(token, scopeRef, items.slice(i, i + SAVE_CHUNK))).results);
    } catch (e) {
      setError(errorText(e, "تعذّر حفظ العلامات."));
    }
    // The class is read again BEFORE the typed cells leave: until the stored grades are on screen the table stays busy, so a saved
    // cell never shows its old grade and nothing is typed over a record the table has not read yet.
    if (results.length) await onSaved();
    // A saved student's cells leave the draft; a refused student's stay, with the reason beside her name.
    const saved = new Set(results.filter(r => r.ok).map(r => r.studentId));
    // Only what THIS save sent leaves: a cell typed since (the table was left and opened again meanwhile) stays.
    onDrafts(now => Object.fromEntries(Object.entries(now).filter(([key, text]) => !(saved.has(key.split("|")[0]) && drafts[key] === text))));
    setRefused(Object.fromEntries(results.filter(r => !r.ok).map(r => [r.studentId, REFUSAL[r.code || ""] || "تعذّر الحفظ"])));
    if (saved.size) setNotice("حُفظت علامات " + saved.size + (saved.size === 1 ? " طالب." : " طلاب."));
    setBusy(false);
  }

  const entry = compiled !== null && view !== "overview" && view !== CLASS_SUBJECTS && compiled.subject.has(view);
  const columns = compiled && entry ? entryColumns(compiled, view) : [];
  // A subject's entry: the students who learn it, have a grade in it, or have no subject chosen yet; «كل طلاب الصف» shows all.
  const rows = compiled && entry && !everyone ? students.filter(s => s.record.plan.subjects.length === 0 || studentTakes(compiled, s.record, view)) : students;
  const codeOf = (code: string) => (code ? <span className="eb-bg-code" dir="ltr">{code}</span> : null);
  return (
    <div className="eb-bg-table-wrap">
      <div className="eb-bg-tools">
        {homerooms.length > 1 && (
          <label className="eb-bg-field is-inline"><span>الصف</span>
            <select value={room.classId} onChange={e => setClassId(e.target.value)}>{homerooms.map(h => <option key={h.classId} value={h.classId}>{h.name} ({h.students.length})</option>)}</select>
          </label>
        )}
        <label className="eb-bg-field is-inline"><span>العرض</span>
          <select value={view} onChange={e => setView(e.target.value)} disabled={!compiled}>
            <option value="overview">نظرة عامة على المواد</option>
            <option value={CLASS_SUBJECTS}>مواضيع الصف</option>
            {compiled && subjects.map(id => <option key={id} value={id}>إدخال علامات: {subjectName(compiled, id)}{subjectCode(compiled, id) ? " (" + subjectCode(compiled, id) + ")" : ""}</option>)}
          </select>
        </label>
        {entry && (
          <label className="eb-bg-field is-inline"><input type="checkbox" checked={everyone} onChange={e => setEveryone(e.target.checked)} /> <span>كل طلاب الصف{!everyone && rows.length < students.length ? " (" + (students.length - rows.length) + " لا يتعلّمون هذا الموضوع)" : ""}</span></label>
        )}
      </div>
      {!compiled && <p className="eb-bg-warning" role="status">لم تُفعَّل قواعد لهذه الطبقة بعد، فلا تُحسب نتائج ولا تُدخَل علامات. يفعّلها مركّز الطبقة من «القواعد والمواعيد».</p>}

      {draftCount > 0 && (
        <div className="eb-bg-savebar" role="region" aria-label="حفظ العلامات">
          <p>{invalid.size ? invalid.size + " خانة غير صالحة: تُقبل علامة صحيحة من 0 إلى 100 أو كلمة حالة." : cells ? cells + " خانة غير محفوظة لـ" + changed.length + (changed.length === 1 ? " طالب." : " طلاب.") : "ما كتبته يطابق المحفوظ."}</p>
          <button type="button" className="eb-button is-primary" disabled={busy || !cells || invalid.size > 0} onClick={() => void save()}>حفظ العلامات ({cells})</button>
          <button type="button" className="eb-button" disabled={busy} onClick={() => { onDrafts({}); setRefused({}); }}>تجاهل غير المحفوظ</button>
        </div>
      )}
      {notice && <p className="eb-bg-done" role="status">{notice}</p>}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}

      {compiled && view === CLASS_SUBJECTS ? (
        <BagrutClassSubjects token={token} scopeRef={scopeRef} compiled={compiled} room={room} busy={busy} onBusy={setBusy} onSaved={onSaved} />
      ) : students.length === 0 ? <p className="eb-muted">لا يوجد طلاب في هذا الصف بعد.</p> : !entry || !compiled ? (
        <div className="eb-bg-scroll" role="region" aria-label={"نظرة عامة: " + room.name} tabIndex={0}>
          <table className="eb-bg-table">
            <caption className="eb-visually-hidden">نهائيات المواد وحالة الشهادة لطلاب {room.name}</caption>
            <thead><tr>
              <th scope="col" className="eb-bg-sticky">الطالب</th>
              <th scope="col">الشهادة</th>
              {compiled && subjects.map(id => <th key={id} scope="col"><bdi>{subjectName(compiled, id)}</bdi>{codeOf(subjectCode(compiled, id))}</th>)}
            </tr></thead>
            <tbody>
              {students.map(s => (
                <tr key={s.userId}>
                  <th scope="row" className="eb-bg-sticky"><button type="button" className="eb-bg-student" onClick={() => onOpenStudent(s.userId)}><bdi>{s.displayName}</bdi></button></th>
                  <td>{s.results ? <StatusBadge tone={CERTIFICATE_TONE[s.results.certificate.status]}>{CERTIFICATE_LABEL[s.results.certificate.status]}</StatusBadge> : "—"}</td>
                  {compiled && subjects.map(id => {
                    if (!studentTakes(compiled, s.record, id)) return <td key={id} className="eb-bg-cell is-none" />;
                    const cell = subjectCell(compiled, s.record.grades as StudentGrades, id);
                    return <td key={id} className={"eb-bg-cell is-" + cell.tone} title={requiredText(cell.required)}>{cell.text}{cell.tone === "fail" && cell.result.final !== null ? <span className="eb-bg-cell-note">راسب</span> : null}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="eb-bg-scroll" role="region" aria-label={"إدخال علامات " + subjectName(compiled, view) + ": " + room.name} tabIndex={0}>
          <table className="eb-bg-table is-entry">
            <caption className="eb-visually-hidden">علامات {subjectName(compiled, view)} لطلاب {room.name}</caption>
            <thead><tr>
              <th scope="col" className="eb-bg-sticky">الطالب</th>
              {columns.map(col => (
                <th key={col.kind === "questionnaire" ? col.key : "s:" + col.subjectId} scope="col">
                  <bdi>{col.kind === "questionnaire" ? questionnaireName(compiled, col.key) : "نهائي " + subjectName(compiled, col.subjectId)}</bdi>
                  {codeOf(col.kind === "questionnaire" ? questionnaireCode(compiled, col.key) : subjectCode(compiled, col.subjectId))}
                  <span className="eb-bg-weight">{weightText(col.weightPermille)}</span>
                </th>
              ))}
              <th scope="col">النهائي</th>
              <th scope="col">المطلوب</th>
            </tr></thead>
            <tbody>
              {rows.map((s, rowIndex) => {
                const draft = studentDraft(compiled, s.userId, s.record, drafts, allQuestionnaires);
                const saved = subjectCell(compiled, s.record.grades as StudentGrades, view);
                const after = draft.ops.length ? subjectCell(compiled, draft.grades, view) : null;
                return (
                  <tr key={s.userId}>
                    <th scope="row" className="eb-bg-sticky">
                      <button type="button" className="eb-bg-student" onClick={() => onOpenStudent(s.userId)}><bdi>{s.displayName}</bdi></button>
                      {refused[s.userId] && <span className="eb-bg-cell-note is-error" role="alert">لم يُحفظ: {refused[s.userId]}</span>}
                    </th>
                    {columns.map((col, colIndex) => {
                      if (col.kind === "subject") { const source = subjectCell(compiled, s.record.grades as StudentGrades, col.subjectId); return <td key={"s:" + col.subjectId} className={"eb-bg-cell is-" + source.tone}>{source.text}</td>; }
                      const cell = entryCell(compiled, s.record, col.key);
                      const name = questionnaireName(compiled, col.key);
                      if (!cell.editable) return <td key={col.key} className="eb-bg-cell"><span>{cell.shown}</span><button type="button" className="eb-bg-link" onClick={() => onOpenStudent(s.userId)}>{cell.attempts} محاولات: افتح البطاقة</button></td>;
                      const examKey = draftKey(s.userId, col.key), magenKey = draftKey(s.userId, col.key, "magen");
                      const typed = Object.prototype.hasOwnProperty.call(drafts, examKey), typedMagen = Object.prototype.hasOwnProperty.call(drafts, magenKey);
                      return (
                        <td key={col.key} className={"eb-bg-cell is-edit" + (typed || typedMagen ? " is-dirty" : "") + (invalid.has(examKey) || invalid.has(magenKey) ? " is-invalid" : "")}>
                          <input type="text" className="eb-bg-input" dir="auto" inputMode="text" autoComplete="off" aria-label={"علامة " + s.displayName + " في «" + name + "»"} aria-invalid={invalid.has(examKey) || undefined}
                            data-row={rowIndex} data-col={colIndex + ":e"} value={typed ? drafts[examKey] : cell.shown} disabled={busy} onChange={e => type(examKey, e.target.value === cell.shown ? "" : e.target.value)} onKeyDown={onKey} />
                          {col.hasMagen && (
                            <input type="text" className="eb-bg-input is-magen" dir="auto" inputMode="numeric" autoComplete="off" placeholder="مجين" aria-label={"مجين " + s.displayName + " في «" + name + "»"} aria-invalid={invalid.has(magenKey) || undefined}
                              data-row={rowIndex} data-col={colIndex + ":m"} value={typedMagen ? drafts[magenKey] : cell.magenShown} disabled={busy} onChange={e => type(magenKey, e.target.value === cell.magenShown ? "" : e.target.value)} onKeyDown={onKey} />
                          )}
                          {(invalid.has(examKey) || invalid.has(magenKey)) && <span className="eb-bg-cell-note is-error">غير صالح</span>}
                        </td>
                      );
                    })}
                    <td className={"eb-bg-cell is-final is-" + saved.tone}>{saved.text}{after && after.text !== saved.text ? <span className="eb-bg-cell-note">بعد الحفظ: {after.text}</span> : null}</td>
                    <td className="eb-bg-cell is-required">{requiredText((after || saved).required)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {entry && <p className="eb-bg-hint">اكتب العلامة (0–100) أو كلمة الحالة: <bdi>חסם</bdi> / محجوب، <bdi>חשד</bdi> / اشتباه، غائب، معفى. مفتاح Enter ينتقل إلى الطالب التالي. الخانة الفارغة لا تُحسب صفرًا.</p>}
    </div>
  );
}
