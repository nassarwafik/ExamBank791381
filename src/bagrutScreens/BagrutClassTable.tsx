import { Fragment, useMemo, useState, type ChangeEvent, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { errorText } from "../userFacingErrors";
import StatusBadge from "../ui/StatusBadge";
import type { CompiledRules, StudentGrades } from "../bagrut/engine";
import { bagrutApi, type BagrutHomeroom, type BagrutScopeRef, type SaveItem, type SaveResult } from "./bagrutApi";
import { CERTIFICATE_LABEL, CERTIFICATE_TONE, questionnaireCode, questionnaireName, requiredText, subjectCode, subjectName } from "./bagrutText";
import BagrutClassSubjects from "./BagrutClassSubjects";
import { GRADES_JSON_MAX_BYTES, applyGradesJson, gradesTemplate, issueText, parseGradesJson, type GradesApplied } from "./bagrutJsonGrades";
import { draftKey, entryCell, partName, entryTakes, sheetColumns, studentDraft, studentTakes, subjectCell, subjectsInUse, weightText, type Drafts, type EntryColumn } from "./bagrutView";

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
 * BGR13 — «إدخال العلامات في الجدول» (owner request 2026-12-07, design record §27): the overview itself becomes the sheet. Every subject
 * of the class opens into its components — a cell per questionnaire (and its magen), its final beside them — for every student at
 * once, so the homeroom teacher types a whole class without opening a student or a subject. The cells are the SAME drafts as the
 * subject's entry: one save bar, one save, the same revision checks. A subject a student does not learn is a grey cell, not an input
 * (a student with no subject chosen yet gets every subject, as in a subject's entry). Tab moves along the student's row, Enter down
 * the column, Shift+Enter up.
 *
 * BGR15 — simpler entry (owner request 2026-12-07, design record §29): the class opens on the sheet itself («عرض النهائيات فقط» goes back
 * to the finals); a column's head is a short word (خارجي / بديل / مشروع …, numbered when a subject has two of a kind) and its full name,
 * questionnaire number and weight are its title and its accessible name; the magen cells are hidden until «إظهار خانات المجين» — a
 * stored or typed magen still shows as a note, an invalid one keeps its cell open, and hiding never drops or changes a magen; and a row
 * of subject buttons shows one subject of the sheet at a time («كل المواضيع» shows them all). Nothing of the save changes.
 *
 * BGR16 — a questionnaire whose name says which PART of the subject it is (physics: «מכניקה», «חשמל», «מעבדה רגילה או מעבדת חקר»)
 * is headed by that part, not by its kind: the subject's own words and the «(הערכה …)» note are taken off its name, and what is
 * left heads the column. A name that says nothing more than its subject (or only a number) keeps the kind word (BGR15).
 *
 * BGR18 — «إدخال من JSON» (owner request 2026-12-08, design record §32): a JSON file of the class's grades is read in the browser and
 * only FILLS the sheet's unsaved cells, as typing them would (bagrutJsonGrades.ts); the teacher sees them and saves them with the same
 * save bar. What the file holds that cannot be applied is listed, never guessed. «تنزيل قالب JSON» gives the class as a file to fill.
 *
 * A questionnaire that holds several attempts is not edited here: the cell says so and opens the student's card. An emptied cell
 * changes nothing (a grade is removed in the card, by the coordinator). Nothing here writes a zero for a missing grade.
 */
const SAVE_CHUNK = 60;
/** BGR15: the short head of a questionnaire column — the kind of the questionnaire (rules.ts QUESTIONNAIRE_KINDS). */
const KIND_SHORT: Record<string, string> = { external: "خارجي", alternative: "بديل", internal: "داخلي", oral: "شفهي", lab: "مختبر", project: "مشروع", school: "مدرسي" };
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
  // BGR15: the class opens on the sheet (entry), the magen cells hidden, every subject shown.
  const [sheet, setSheet] = useState(true);
  const [magen, setMagen] = useState(false);
  const [only, setOnly] = useState<string | null>(null);
  // BGR18: what the last JSON file put in the sheet, and what it could not
  const [fromJson, setFromJson] = useState<(GradesApplied & { file: string }) | null>(null);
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
  // Enter: the same cell of the next student who has it (a student who does not learn the subject is skipped); Shift+Enter: back up.
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const { col } = e.currentTarget.dataset;
    const same = Array.from(document.querySelectorAll<HTMLInputElement>("input.eb-bg-input[data-col]")).filter(i => i.dataset.col === col);
    const next = same[same.indexOf(e.currentTarget) + (e.shiftKey ? -1 : 1)];
    if (next) { next.focus(); next.select(); }
  }

  // BGR18: a JSON file fills the cells of THIS class; nothing is sent until «حفظ العلامات».
  async function readJson(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!chosen || !compiled || busy) return;
    setError(""); setNotice(""); setFromJson(null);
    if (chosen.size > GRADES_JSON_MAX_BYTES) { setError("الملف أكبر من الحد المسموح (1 ميغابايت)."); return; }
    let text = "";
    try { text = await chosen.text(); } catch { setError("تعذّرت قراءة الملف."); return; }
    const parsed = parseGradesJson(text);
    if (!parsed.ok) { setError(parsed.error); return; }
    const applied = applyGradesJson(compiled, students, parsed.students, drafts);
    onDrafts(applied.drafts);
    setFromJson({ ...applied, file: chosen.name });
  }
  function downloadTemplate() {
    if (!compiled || !room) return;
    const blob = new Blob([JSON.stringify(gradesTemplate(compiled, room.name, students), null, 2) + "\n"], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "علامات " + room.name.replace(/[\\/:*?"<>|]+/g, " ").trim() + ".json";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 0);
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
    if (saved.size) setFromJson(null);   // BGR18: what the file put in the sheet is saved (or refused, beside the student)
    setBusy(false);
  }

  const entry = compiled !== null && view !== "overview" && view !== CLASS_SUBJECTS && compiled.subject.has(view);
  const columns = compiled && entry ? sheetColumns(compiled, view) : [];
  // A subject's entry: the students who learn it, have a grade in it, or have no subject chosen yet; «كل طلاب الصف» shows all.
  const rows = compiled && entry && !everyone ? students.filter(s => entryTakes(compiled, s.record, view)) : students;
  const codeOf = (code: string) => (code ? <span className="eb-bg-code" dir="ltr">{code}</span> : null);
  const columnKey = (col: EntryColumn) => (col.via ? col.via + ">" : "") + (col.kind === "questionnaire" ? col.key : "s:" + col.subjectId);
  /**
   * BGR15: a column's head — a short word on screen; the full name, number and weight as its title and as what a screen reader says.
   * `group` is every column of the same table head, so a subject with two external questionnaires shows «خارجي 1» and «خارجي 2».
   */
  const columnHead = (c: CompiledRules, col: EntryColumn, group: readonly EntryColumn[], subjectId: string) => {
    const name = col.kind === "questionnaire" ? questionnaireName(c, col.key) : "نهائي " + subjectName(c, col.subjectId);
    const code = col.kind === "questionnaire" ? questionnaireCode(c, col.key) : subjectCode(c, col.subjectId);
    const kindOf = (x: EntryColumn) => (x.kind === "questionnaire" ? c.questionnaire.get(x.key)?.kind || "" : "");
    // BGR16: the part the name names (its own subject: the lower level for a column `via` one); else the kind word, numbered among the
    // columns headed by the same kind word
    const part = (x: EntryColumn) => (x.kind === "questionnaire" ? partName(questionnaireName(c, x.key), subjectName(c, x.via || subjectId)) : "");
    const same = col.kind === "questionnaire" && !part(col) ? group.filter(x => x.kind === "questionnaire" && !part(x) && kindOf(x) === kindOf(col)) : [];
    const word = col.kind === "questionnaire" ? part(col) || KIND_SHORT[kindOf(col)] || name : "نهائي";
    const short = same.length > 1 ? word + " " + (same.indexOf(col) + 1) : word;
    const title = [name, code, weightText(col.weightPermille) + (col.via ? " من " + subjectName(c, col.via) : "")].filter(Boolean).join(" · ");
    return (
      <th key={columnKey(col)} scope="col" title={title} className="eb-bg-head">
        <span aria-hidden="true">{short}</span>
        <span className="eb-visually-hidden">
          <bdi>{name}</bdi>{codeOf(code)}<span className="eb-bg-weight">{weightText(col.weightPermille)}{col.via ? <> من <bdi>{subjectName(c, col.via)}</bdi></> : null}</span>
        </span>
      </th>
    );
  };
  /** One component of one student: the cells typed into (exam, and magen where the rule has one), or what stands there. */
  const componentCell = (c: CompiledRules, s: (typeof students)[number], col: EntryColumn, dataCol: string) => {
    if (col.kind === "subject") { const source = subjectCell(c, s.record.grades as StudentGrades, col.subjectId); return <td key={columnKey(col)} className={"eb-bg-cell is-" + source.tone}>{source.text}</td>; }
    const cell = entryCell(c, s.record, col.key);
    const name = questionnaireName(c, col.key);
    if (!cell.editable) return <td key={columnKey(col)} className="eb-bg-cell"><span>{cell.shown}</span><button type="button" className="eb-bg-link" onClick={() => onOpenStudent(s.userId)}>{cell.attempts} محاولات: افتح البطاقة</button></td>;
    const examKey = draftKey(s.userId, col.key), magenKey = draftKey(s.userId, col.key, "magen");
    const typed = Object.prototype.hasOwnProperty.call(drafts, examKey), typedMagen = Object.prototype.hasOwnProperty.call(drafts, magenKey);
    return (
      <td key={columnKey(col)} className={"eb-bg-cell is-edit" + (typed || typedMagen ? " is-dirty" : "") + (invalid.has(examKey) || invalid.has(magenKey) ? " is-invalid" : "")}>
        <input type="text" className="eb-bg-input" dir="auto" inputMode="text" autoComplete="off" aria-label={"علامة " + s.displayName + " في «" + name + "»"} aria-invalid={invalid.has(examKey) || undefined}
          data-col={dataCol + ":e"} value={typed ? drafts[examKey] : cell.shown} disabled={busy} onChange={e => type(examKey, e.target.value === cell.shown ? "" : e.target.value)} onKeyDown={onKey} />
        {col.hasMagen && (magen || invalid.has(magenKey)) ? (
          <input type="text" className="eb-bg-input is-magen" dir="auto" inputMode="numeric" autoComplete="off" placeholder="مجين" aria-label={"مجين " + s.displayName + " في «" + name + "»"} aria-invalid={invalid.has(magenKey) || undefined}
            data-col={dataCol + ":m"} value={typedMagen ? drafts[magenKey] : cell.magenShown} disabled={busy} onChange={e => type(magenKey, e.target.value === cell.magenShown ? "" : e.target.value)} onKeyDown={onKey} />
        ) : col.hasMagen && (typedMagen ? drafts[magenKey] : cell.magenShown) ? (
          // hidden, never dropped: a stored or typed magen stays in the grade and says so
          <span className="eb-bg-cell-note">مجين {typedMagen ? drafts[magenKey] : cell.magenShown}</span>
        ) : null}
        {(invalid.has(examKey) || invalid.has(magenKey)) && <span className="eb-bg-cell-note is-error">غير صالح</span>}
      </td>
    );
  };
  /** The final of one subject before the save, and after it when something typed changes it. */
  const finalCell = (c: CompiledRules, s: (typeof students)[number], subjectId: string) => {
    const draft = studentDraft(c, s.userId, s.record, drafts, allQuestionnaires);
    const saved = subjectCell(c, s.record.grades as StudentGrades, subjectId);
    const after = draft.ops.length ? subjectCell(c, draft.grades, subjectId) : null;
    return { saved, after, td: <td key={"f:" + subjectId} className={"eb-bg-cell is-final is-" + saved.tone}>{saved.text}{after && after.text !== saved.text ? <span className="eb-bg-cell-note">بعد الحفظ: {after.text}</span> : null}</td> };
  };
  const studentHead = (s: (typeof students)[number]) => (
    <th scope="row" className="eb-bg-sticky">
      <button type="button" className="eb-bg-student" onClick={() => onOpenStudent(s.userId)}><bdi>{s.displayName}</bdi></button>
      {refused[s.userId] && <span className="eb-bg-cell-note is-error" role="alert">لم يُحفظ: {refused[s.userId]}</span>}
    </th>
  );
  const onSheet = compiled !== null && sheet && view === "overview" && students.length > 0;
  // BGR15: the subjects the sheet shows — one when a subject button is pressed (and still a subject of the class), else all.
  const shown = only !== null && subjects.includes(only) ? [only] : subjects;
  const magenInView = compiled !== null && (entry ? columns : onSheet ? shown.flatMap(id => sheetColumns(compiled, id)) : []).some(col => col.kind === "questionnaire" && col.hasMagen);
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
        {compiled && view === "overview" && students.length > 0 && (
          <button type="button" className={"eb-button" + (sheet ? "" : " is-primary")} aria-pressed={sheet} onClick={() => setSheet(!sheet)}>{sheet ? "عرض النهائيات فقط" : "إدخال العلامات في الجدول"}</button>
        )}
        {magenInView && (
          <label className="eb-bg-field is-inline"><input type="checkbox" checked={magen} onChange={e => setMagen(e.target.checked)} /> <span>إظهار خانات المجين</span></label>
        )}
        {compiled && (entry || onSheet) && (
          <>
            <label className={"eb-button" + (busy ? " is-disabled" : "")}>إدخال من JSON
              <input className="eb-visually-hidden" type="file" accept=".json,application/json" disabled={busy} onChange={e => void readJson(e)} aria-label="إدخال علامات الصف من ملف JSON" />
            </label>
            <button type="button" className="eb-button" onClick={downloadTemplate}>تنزيل قالب JSON</button>
          </>
        )}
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
      {compiled && fromJson && (() => {
        const notStudied = fromJson.issues.filter(i => i.kind === "notStudied"), others = fromJson.issues.filter(i => i.kind !== "notStudied");
        return (
          <div className="eb-bg-section eb-bg-json" role="region" aria-label="نتيجة ملف JSON">
            <p role="status">
              من الملف <bdi>{fromJson.file}</bdi>: {fromJson.cells ? fromJson.cells + " خانة لـ" + fromJson.students + (fromJson.students === 1 ? " طالب" : " طلاب") + " في الجدول، غير محفوظة بعد: راجعها ثم اضغط «حفظ العلامات»." : "لا خانة جديدة في الجدول."}
              {fromJson.unchanged ? " " + fromJson.unchanged + " خانة تطابق المحفوظ." : ""}
            </p>
            {others.length > 0 && (
              <details open><summary>لم يُطبَّق ({others.length})</summary>
                <ul className="eb-bg-findings">{others.slice(0, 200).map((i, n) => <li key={n}>{issueText(compiled, i)}</li>)}{others.length > 200 && <li>و{others.length - 200} أخرى</li>}</ul>
              </details>
            )}
            {notStudied.length > 0 && (
              <details><summary>{notStudied.length} علامة لمواضيع لا يدرسها الطالب لم تُطبَّق</summary>
                <ul className="eb-bg-findings">{notStudied.slice(0, 200).map((i, n) => <li key={n}>{issueText(compiled, i)}</li>)}{notStudied.length > 200 && <li>و{notStudied.length - 200} أخرى</li>}</ul>
              </details>
            )}
            <button type="button" className="eb-button" onClick={() => setFromJson(null)}>إخفاء</button>
          </div>
        );
      })()}
      {error && <p className="eb-bg-error" role="alert">{error}</p>}

      {compiled && view === CLASS_SUBJECTS ? (
        <BagrutClassSubjects token={token} scopeRef={scopeRef} compiled={compiled} room={room} busy={busy} onBusy={setBusy} onSaved={onSaved} />
      ) : students.length === 0 ? <p className="eb-muted">لا يوجد طلاب في هذا الصف بعد.</p> : compiled && onSheet ? (
        <>
        {subjects.length > 1 && (
          <div className="eb-bg-subject-pick" role="group" aria-label="المواضيع المعروضة">
            <button type="button" className={"eb-button" + (shown.length > 1 ? " is-primary" : "")} aria-pressed={shown.length > 1} onClick={() => setOnly(null)}>كل المواضيع</button>
            {subjects.map(id => <button key={id} type="button" className={"eb-button" + (shown.length === 1 && shown[0] === id ? " is-primary" : "")} aria-pressed={shown.length === 1 && shown[0] === id} onClick={() => setOnly(id)}><bdi>{subjectName(compiled, id)}</bdi></button>)}
          </div>
        )}
        <div className="eb-bg-scroll is-sheet" role="region" aria-label={"إدخال علامات كل المواد: " + room.name} tabIndex={0}>
          <table className="eb-bg-table is-entry is-sheet">
            <caption className="eb-visually-hidden">علامات كل المواد لطلاب {room.name}: مكوّنات كل مادة ونهائيها</caption>
            <thead>
              <tr>
                <th scope="col" rowSpan={2} className="eb-bg-sticky">الطالب</th>
                {shown.map(id => <th key={id} scope="colgroup" colSpan={sheetColumns(compiled, id).length + 1} className="eb-bg-group"><bdi>{subjectName(compiled, id)}</bdi>{codeOf(subjectCode(compiled, id))}</th>)}
              </tr>
              <tr>
                {shown.map(id => (
                  <Fragment key={id}>
                    {sheetColumns(compiled, id).map((col, _i, group) => columnHead(compiled, col, group, id))}
                    <th scope="col" className="eb-bg-group-end">النهائي</th>
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map(s => (
                <tr key={s.userId}>
                  {studentHead(s)}
                  {shown.map(id => {
                    const columns = sheetColumns(compiled, id);
                    if (!entryTakes(compiled, s.record, id)) return <td key={id} colSpan={columns.length + 1} className="eb-bg-cell is-none" aria-label={"لا يتعلّم «" + subjectName(compiled, id) + "»"} />;
                    return (
                      <Fragment key={id}>
                        {columns.map(col => componentCell(compiled, s, col, id + ":" + columnKey(col)))}
                        {finalCell(compiled, s, id).td}
                      </Fragment>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      ) : !entry || !compiled ? (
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
              {columns.map(col => columnHead(compiled, col, columns, view))}
              <th scope="col">النهائي</th>
              <th scope="col">المطلوب</th>
            </tr></thead>
            <tbody>
              {rows.map(s => {
                const { saved, after } = finalCell(compiled, s, view);
                return (
                  <tr key={s.userId}>
                    {studentHead(s)}
                    {columns.map(col => componentCell(compiled, s, col, view + ":" + columnKey(col)))}
                    <td className={"eb-bg-cell is-final is-" + saved.tone}>{saved.text}{after && after.text !== saved.text ? <span className="eb-bg-cell-note">بعد الحفظ: {after.text}</span> : null}</td>
                    <td className="eb-bg-cell is-required">{requiredText((after || saved).required)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {(entry || onSheet) && <p className="eb-bg-hint">اكتب العلامة (0–100) أو كلمة الحالة: <bdi>חסם</bdi> / محجوب، <bdi>חשד</bdi> / اشتباه، غائب، معفى. مفتاح Enter ينتقل إلى الطالب التالي (Shift+Enter إلى السابق)، ومفتاح Tab إلى الخانة التالية للطالب نفسه. مرّر المؤشر على رأس العمود لترى اسم الاستمارة ورقمها ووزنها. الخانة الفارغة لا تُحسب صفرًا، والمحفوظ يُرسَل بزر «حفظ العلامات» مرة واحدة لكل الصف.</p>}
    </div>
  );
}
